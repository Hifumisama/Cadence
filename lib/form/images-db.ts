import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { agentRuns, assetGenerations, assetGenerationSources, assets, formulaires, planRefs, projects } from "../../db/schema";
import type { Db } from "../agents/appliers/common";
import { entreePromptAsset } from "../agents/context";
import { creerRun } from "../agents/runs";
import { assetCodeForName } from "../assets/asset-name";
import { PREFIXE_PAR_TYPE, type TypeAsset } from "../assets/assetCode";
import { formatParDefaut, nouvelleSeed } from "../assets/asset-generation";
import { avecGabarit } from "../assets/sheet-templates";
import { horsAffiches } from "../assets/assets-visible";
import { PITCH_MODEL, reasoningOptions } from "../pitch/pitch";
import { styleDesImages } from "../projects/design";
import { urlAssetMedia } from "../media";
import { CARD_DOCUMENTS, isReachable, type CardDocument, type FormDraft } from "./draft";
import { readForm, transactForm, type FormSnapshot } from "./draft-db";
import { canRemoveCardAsset, displayedImageSource, documentOfImage, planImages, type ImageEntry, type ImageJob, type Images } from "./images";
import { briefExtract, registryAssetForCard, registryItem, registryItems, type RegistryItem } from "./registry-items";
import { renameInDraft, type Rename } from "./rename";

/** The database side of the form's images: the living registry (one asset per card) and the making of the images (images.ts). Every
 * write holds the form's row (`transactForm`), so that the screen's actions and the worker never undo each other. */

type Asset = typeof assets.$inferSelect;

const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

// --- one image -----------------------------------------------------------------

/** Posts the writing of an asset's image prompt: the `prompt-asset` skill, on the form's model, in a task without conversation (hidden
 * from the tasks panel, applied by `pilotForms`). The card is given as the brief entry: the form's project has no written brief yet. */
async function askPrompt(db: Db, projectId: number, draft: FormDraft, assetId: number, item: RegistryItem): Promise<ImageJob> {
  const base = await entreePromptAsset(db, projectId, assetId, "");
  if (!base) throw new Error("Asset introuvable dans le registre.");
  const input = base.entree as { asset: Record<string, unknown>; briefExtrait: Record<string, unknown>; clauseStyleDuProjet?: string };
  const portrait = item.assetType === "personnage";
  const run = await creerRun(db, {
    skill: base.skill,
    entree: {
      ...(portrait
        ? { portraitFormulaire: true, clauseStyleDuProjet: input.clauseStyleDuProjet }
        : base.entree),
      // Drawn anew from the card: the prompt of an earlier try would bring its traits back.
      asset: { ...input.asset, methodeGeneration: "generation", promptActuel: "" },
      detailsDuBrief: item.details,
      ...(item.assetType === "oth" ? { consigne: item.description } : {}),
      ...(!portrait ? { briefExtrait: { ...input.briefExtrait, ...briefExtract(draft) } } : {}),
    },
    but: "formulaire",
    projectId,
    conversationId: null,
    libelleSousTache: item.name,
    options: { variante: "generation", modele: PITCH_MODEL, ...reasoningOptions(false) },
  });
  return { phase: "prompt", source: item.source, runUuid: run.uuid };
}

/** Queues the drawing of an asset from its prompt, adopted automatically (it becomes the asset's image). Returns the generation's id. */
async function queueDrawing(db: Db, projectId: number, asset: Asset): Promise<number> {
  const [project] = await db.select({ clauseStyle: projects.clauseStyle, stylePromptImage: projects.stylePromptImage }).from(projects).where(eq(projects.id, projectId));
  const [generation] = await db
    .insert(assetGenerations)
    .values({
      assetId: asset.id,
      methode: "generation",
      prompt: asset.promptGeneration ?? "",
      clauseStyle: styleDesImages(project),
      ...formatParDefaut(asset.type),
      seed: nouvelleSeed(),
      adoptionAuto: true,
    })
    .returning({ id: assetGenerations.id });
  return generation!.id;
}

/** Gives up a making: what waits is cancelled, what runs is asked to stop. */
async function giveUp(db: Db, job: ImageJob | null): Promise<void> {
  if (!job) return;
  const now = new Date();
  await db.update(agentRuns).set({ statut: "annulee", finishedAt: now }).where(and(eq(agentRuns.uuid, job.runUuid), eq(agentRuns.statut, "en_attente")));
  await db.update(agentRuns).set({ annulationDemandeeAt: now }).where(and(eq(agentRuns.uuid, job.runUuid), eq(agentRuns.statut, "en_cours")));
  if (!("generationId" in job) || job.generationId === undefined) return;
  await db.update(assetGenerations).set({ statut: "annulee", finishedAt: now }).where(and(eq(assetGenerations.id, job.generationId), eq(assetGenerations.statut, "en_attente")));
  await db.update(assetGenerations).set({ annulationDemandeeAt: now }).where(and(
    eq(assetGenerations.id, job.generationId),
    or(eq(assetGenerations.statut, "en_cours"), and(eq(assetGenerations.statut, "termine"), isNull(assetGenerations.adopteAt))),
  ));
}

// --- the living registry --------------------------------------------------------

/** A code no asset of the project holds: the name's, otherwise the same with a number (a renamed card keeps the code of its old name). */
function freeCode(item: RegistryItem, taken: ReadonlySet<string>): string {
  const base = assetCodeForName(item.assetType, item.name, item.rank) || `${PREFIXE_PAR_TYPE[item.assetType as TypeAsset] ?? ""}p${item.rank}`;
  let code = base;
  for (let n = 2; taken.has(code.toLowerCase()); n++) code = `${base}_${n}`;
  return code;
}

/** Media and generation sources keep their registry code reserved after a card is removed. */
async function removeEmptyOwnedAsset(db: Db, entry: ImageEntry, asset: Asset): Promise<boolean> {
  if (!canRemoveCardAsset(entry, asset)) return false;
  const [cited] = await db.select({ id: planRefs.id }).from(planRefs).where(eq(planRefs.assetId, asset.id)).limit(1);
  if (cited) return false;
  const [generation] = await db.select({ id: assetGenerations.id }).from(assetGenerations).where(eq(assetGenerations.assetId, asset.id)).limit(1);
  if (generation) return false;
  const [source] = await db.select({ id: assetGenerationSources.generationId }).from(assetGenerationSources).where(eq(assetGenerationSources.assetId, asset.id)).limit(1);
  if (source) return false;
  await db.update(assets).set({ deriveDeId: null }).where(eq(assets.deriveDeId, asset.id));
  const deleted = await db.delete(assets).where(and(eq(assets.id, asset.id), isNull(assets.fichier), isNull(assets.fichierAt))).returning({ id: assets.id });
  return deleted.length > 0;
}

/** The names replaced in a card do not make its image « à refaire »: what was drawn from the text before follows it. */
function followSource(entry: ImageEntry, before: string, after: string): ImageEntry {
  const follow = (source: string) => (source === before ? after : source);
  return { ...entry, made: entry.made && follow(entry.made), job: entry.job && { ...entry.job, source: follow(entry.job.source) } };
}

/** A rename also rewrites the cards of the OTHER documents (« La chambre de Maya »): their assets and images follow. */
async function followRename(db: Db, before: FormDraft, after: FormDraft, images: Images, renamed: CardDocument): Promise<void> {
  for (const document of CARD_DOCUMENTS) {
    if (document === renamed) continue;
    for (const item of registryItems(after, document)) {
      const entry = images[item.key];
      const old = registryItem(before, item.key);
      if (!entry || !old || (old.name === item.name && old.description === item.description && old.source === item.source)) continue;
      await db.update(assets).set({ label: item.name.slice(0, 120), description: item.description }).where(eq(assets.id, entry.assetId));
      images[item.key] = { ...followSource(entry, old.source, item.source), name: item.name };
    }
  }
}

/** Brings the registry up to the cards of a document: one asset per card (label = its name, code kept for good), the assets of the
 * removed cards retired (deleted if newly created here and empty), a rename carried into the texts, and an image asked for every card that never had one. An image that failed or
 * whose card changed is never asked again here: that is the card's button. Returns the draft to save. */
export async function syncRegistry(db: Db, projectId: number, before: FormDraft, document: CardDocument): Promise<FormDraft> {
  const lines = await db.select().from(assets).where(and(eq(assets.projectId, projectId), horsAffiches));
  const byId = new Map(lines.map((a) => [a.id, a]));
  const items = registryItems(before, document);
  const wanted = new Set(items.map((i) => i.key));
  const images: Images = { ...before.images };

  // Entries without their card: taken over by a card of the same name (a card remade by hand), otherwise removed.
  const replaced = items.filter((item) => {
    const entry = images[item.key];
    const asset = entry && byId.get(entry.assetId);
    return asset && asset.type !== item.assetType;
  }).map((item) => item.key);
  const orphans = Object.keys(images).filter((k) => documentOfImage(k) === document && (!wanted.has(k) || replaced.includes(k)));
  for (const item of items) {
    if (images[item.key]) continue;
    const old = orphans.find((k) => images[k] && byId.get(images[k].assetId)?.type === item.assetType && sameName(images[k].name, item.name));
    if (!old) continue;
    images[item.key] = images[old]!;
    delete images[old];
  }
  for (const key of orphans) {
    const entry = images[key];
    if (!entry) continue;
    await giveUp(db, entry.job);
    const asset = byId.get(entry.assetId);
    if (asset && await removeEmptyOwnedAsset(db, entry, asset)) byId.delete(asset.id);
    delete images[key];
  }
  // An asset deleted from the registry page: its card starts again.
  for (const [key, entry] of Object.entries(images)) {
    if (byId.has(entry.assetId)) continue;
    await giveUp(db, entry.job);
    delete images[key];
  }

  const renames: Rename[] = items.flatMap((i) => (images[i.key] && images[i.key]!.name !== i.name ? [{ from: images[i.key]!.name, to: i.name, ...(document === "sets" ? { set: true } : {}) }] : []));
  let draft: FormDraft = renames.length ? renameInDraft({ ...before, images }, renames) : { ...before, images };
  if (renames.length) await followRename(db, { ...before, images }, draft, images, document);

  const renamed = registryItems(draft, document);
  const linked = new Set(Object.values(images).map((e) => e.assetId));
  const codes = new Set([...byId.values()].map((a) => a.code.toLowerCase()));
  for (const item of renamed) {
    const label = item.name.slice(0, 120);
    const entry = images[item.key];
    if (entry) {
      await db.update(assets).set({ label, description: item.description }).where(eq(assets.id, entry.assetId));
      images[item.key] = { ...followSource(entry, items.find((i) => i.key === item.key)!.source, item.source), name: item.name };
      continue;
    }
    const found = registryAssetForCard(item, [...byId.values()].filter((a) => !linked.has(a.id)));
    let asset: Asset;
    if (found) {
      [asset] = (await db.update(assets).set({ label, description: item.description }).where(eq(assets.id, found.id)).returning()) as [Asset];
    } else {
      const code = freeCode(item, codes);
      codes.add(code.toLowerCase());
      [asset] = (await db.insert(assets).values({ projectId, code, type: item.assetType, label, description: item.description, methodeGeneration: "generation" }).returning()) as [Asset];
    }
    byId.set(asset.id, asset);
    linked.add(asset.id);
    const fresh: ImageEntry = { assetId: asset.id, name: item.name, ...(found ? {} : { owned: true }), made: asset.fichier ? item.source : null, ...(asset.fichierAt ? { madeAt: asset.fichierAt.getTime() } : {}), job: null };
    images[item.key] = asset.fichier ? fresh : { ...fresh, job: await askPrompt(db, projectId, { ...draft, images }, asset.id, item) };
  }
  return { ...draft, images };
}

/** The card's button: a new image from the card as it is now, for this card only. */
export async function redoImage(db: Db, projectId: number, key: string): Promise<FormSnapshot> {
  return transactForm(db, projectId, async (tx, draft) => {
    const entry = draft.images[key];
    const item = registryItem(draft, key);
    if (!entry || !item) throw new Error("Valide d’abord les cartes : cette image n’a pas encore sa place au registre.");
    if (!isReachable(draft, documentOfImage(key) as CardDocument)) throw new Error("Valide d’abord les étapes précédentes.");
    const [asset] = await tx.select({ id: assets.id, type: assets.type }).from(assets).where(and(eq(assets.id, entry.assetId), eq(assets.projectId, projectId)));
    if (!asset) throw new Error("Cet asset n’existe plus : revalide les cartes.");
    if (asset.type !== item.assetType) throw new Error("Valide le nouveau type de la carte avant de refaire son image.");
    await giveUp(tx, entry.job);
    await tx.update(assets).set({ description: item.description }).where(eq(assets.id, asset.id));
    const job = await askPrompt(tx, projectId, draft, asset.id, item);
    return { ...draft, images: { ...draft.images, [key]: { ...entry, job } } };
  });
}

// --- the pilot ------------------------------------------------------------------

async function queueStates(db: Db, images: Images) {
  const jobs = Object.values(images).flatMap((e) => (e.job ? [e.job] : []));
  const uuids = jobs.map((j) => j.runUuid);
  const ids = jobs.flatMap((j) => (j.phase === "image" ? [j.generationId] : []));
  const runs = uuids.length
    ? await db.select({ uuid: agentRuns.uuid, statut: agentRuns.statut, resultat: agentRuns.resultat, erreur: agentRuns.erreur }).from(agentRuns).where(inArray(agentRuns.uuid, uuids))
    : [];
  const drawings = ids.length ? await db.select().from(assetGenerations).where(inArray(assetGenerations.id, ids)) : [];
  return {
    runs: new Map(runs.map((r) => [r.uuid, r])),
    drawings: new Map(drawings.map((g) => [g.id, { statut: g.statut, erreur: g.erreur, adoptedAt: g.adopteAt, finishedAt: g.finishedAt, progress: g.progressionMax ? Math.round((100 * (g.progressionValeur ?? 0)) / g.progressionMax) : null }])),
  };
}

/** One step of the images of a form: the prompts that arrived are written on their assets; once a document's prompts are all over, its
 * images are queued; the finished drawings are noted. */
async function advanceImages(db: Db, projectId: number): Promise<boolean> {
  const snapshot = await readForm(db, projectId);
  if (!snapshot) return false;
  const before = snapshot.draft.images;
  const states = await queueStates(db, before);
  const pending = planImages(before, states.runs, states.drawings, Date.now());
  if (pending.images === before && !pending.queue.length) return false;
  let moved = false;
  const step = async (tx: Db, draft: FormDraft): Promise<FormDraft> => {
    const { runs, drawings } = await queueStates(tx, draft.images);
    const plan = planImages(draft.images, runs, drawings, Date.now());
    if (plan.images === draft.images && !plan.queue.length) return draft;
    moved = true;
    const images = { ...plan.images };
    for (const { key, prompt } of plan.prompts) {
      const [asset] = await tx.select().from(assets).where(eq(assets.id, images[key]!.assetId));
      const landmark = registryItem(draft, key)?.landmark;
      if (asset) await tx.update(assets).set({ promptGeneration: avecGabarit(prompt, asset.type, "generation", landmark), methodeGeneration: "generation" }).where(eq(assets.id, asset.id));
    }
    for (const key of plan.queue) {
      const entry = images[key]!;
      const job = entry.job!;
      const [asset] = await tx.select().from(assets).where(eq(assets.id, entry.assetId));
      images[key] = {
        ...entry,
        job: asset
          ? { phase: "image", source: job.source, runUuid: job.runUuid, generationId: await queueDrawing(tx, projectId, asset) }
          : { phase: "failed", source: job.source, runUuid: job.runUuid, error: "Cet asset n’existe plus." },
      };
    }
    return { ...draft, images };
  };
  await transactForm(db, projectId, step, { evenClapped: true });
  return moved;
}

/** The worker's pass over the forms with an image in the making, whether or not a screen is open (P7), clapped ones included: the
 * plans already cite their assets. True when something moved. */
export async function pilotForms(db: Db): Promise<boolean> {
  const rows = await db
    .select({ projectId: formulaires.projectId })
    .from(formulaires)
    .where(sql`jsonb_path_exists(${formulaires.contenu}, '$.images.*.job ? (@.phase != "failed")')`);
  let moved = false;
  for (const row of rows) {
    try {
      moved = (await advanceImages(db, row.projectId)) || moved;
    } catch (e) {
      console.error(`[formulaire] Images du projet ${row.projectId} :`, e);
    }
  }
  return moved;
}

// --- what the screen shows ------------------------------------------------------

export type ImageView = {
  /** `none`: no image and nothing on the way. */
  state: "none" | "prompt" | "waiting" | "rendering" | "done" | "failed";
  /** The asset's image, once it has one (the one before stays while a new one is made). */
  src: string | null;
  /** What the image on screen is drawn from. */
  drawnFrom: string | null;
  requestedFrom: string | null;
  note: string;
};

export async function readImageViews(db: Db, projectId: number): Promise<Record<string, ImageView>> {
  const form = await readForm(db, projectId);
  const entries = Object.entries(form?.draft.images ?? {});
  if (!entries.length) return {};
  const lines = await db.select({ id: assets.id, fichier: assets.fichier, fichierAt: assets.fichierAt }).from(assets).where(inArray(assets.id, entries.map(([, e]) => e.assetId)));
  const files = new Map(lines.map((a) => [a.id, a]));
  const { runs, drawings } = await queueStates(db, form!.draft.images);
  return Object.fromEntries(
    entries.map(([key, entry]) => {
      const asset = files.get(entry.assetId);
      const fileAt = asset?.fichierAt?.getTime();
      const src = asset?.fichier ? urlAssetMedia(asset.fichier) + (fileAt === undefined ? "" : `?v=${fileAt}`) : null;
      const job = entry.job;
      const drawing = job?.phase === "image" ? drawings.get(job.generationId) : undefined;
      const drawnFrom = src ? displayedImageSource(entry, fileAt, drawing) : null;
      const view = (state: ImageView["state"], note = ""): ImageView => ({ state, src, drawnFrom, requestedFrom: job?.source ?? null, note });
      if (!job) return [key, view(src ? "done" : "none")];
      if (job.phase === "failed") return [key, view("failed", job.error)];
      if (job.phase === "prompt") {
        return [key, runs.get(job.runUuid)?.statut === "en_cours" ? view("prompt", "Écriture du prompt…") : view("waiting", "En attente du modèle de texte…")];
      }
      if (job.phase !== "image") return [key, view("waiting", "Prompt écrit : on attend les autres…")];
      if (drawing?.adoptedAt && drawing.adoptedAt.getTime() === fileAt) return [key, view("done")];
      if (drawing?.statut === "en_cours") return [key, view("rendering", `Génération de l’image…${drawing.progress != null ? ` ${drawing.progress} %` : ""}`)];
      return [key, view("waiting", "Image en file d’attente…")];
    }),
  );
}
