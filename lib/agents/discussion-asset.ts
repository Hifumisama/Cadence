import { isDeepStrictEqual } from "node:util";
import { copyFile, mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { dirname, extname, join } from "node:path";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { agentConversations, agentRuns, assetGenerations, assets, briefs } from "../../db/schema";
import type { Tx } from "../clips/clip-order";
import { TYPES_ASSET } from "../assets/assetCode";
import { editionImposee } from "../assets/asset-state";
import { formatParDefaut } from "../assets/asset-generation";
import { poserGeneration } from "../assets/generation-launch";
import { MEDIA_ROOT, cheminAssetMedia, cheminGenerationMedia, cheminSourceImportMedia, estImage } from "../media";
import { entreePromptAsset } from "./context";
import { detailsDuBrief } from "./registry";
import { historiqueDiscussion } from "./discussion-plan";
import { champsBriefActuels, champsBriefDe, traiterSortieAsset, type ChampBrief, type PropositionAsset } from "./discussion-asset-output";
import type { ContexteTourDiscussion } from "./discussion-output";
import { creerRun } from "./runs";
import { conversationParUuid, ouvrirConversation } from "./service-conversation";
import { ERR, refusSiTacheActive } from "./service-shared";
import type { BriefContenu, MessageConversation, Resultat } from "./types";
import type { CarteDiscussion } from "./discussion-card";
import type { Db } from "./appliers/common";

/** The concept artist's discussion about ONE asset (2026-12-15), modelled on the assistant director's plan discussion (lib/agents/discussion-plan.ts):
 * a persistent thread per asset (`agent_conversations`, scope `asset`, depth `discussion`), turns as `agent_runs`, at most one card per answer. The card is
 * the agreement before the graphics card is spent: it carries the complete rewritten prompt and, optionally, corrections of the brief entry.
 * « Accepter » writes the prompt into the asset, applies the ticked corrections, and queues the attempt, all in one transaction. */

export const SKILL_DISCUSSION_ASSET = "discussion-asset";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_MESSAGE = 4_000;
const MAX_ESSAIS_LISTES = 10;
const MAX_PROMPT_HISTORIQUE = 400;

/** What a card is checked against when it is accepted: if one of these moved, the card was written for another situation. */
type EtatAsset = { prompt: string; dernierEssaiId: number | null; brief: Record<string, string> | null };

type EtatCarteAsset = "proposee" | "acceptee" | "refusee" | "perimee" | "remplacee";

export type CarteAsset = PropositionAsset & {
  id: string;
  etat: EtatCarteAsset;
  observe: EtatAsset;
  /** Number (rank in arrival order) of the attempt the author was looking at when the card was written. */
  essaiNumero: number | null;
  erreur?: string;
};

type MessageAsset = MessageConversation & { discussion?: { contexte: ContexteTourDiscussion; carteId?: string } };

export type VueDiscussionAsset = {
  uuid: string;
  messages: MessageAsset[];
  cartes: CarteAsset[];
  tour: { statut: typeof agentRuns.$inferSelect["statut"]; erreur: string | null } | null;
};

const CARTE_ASSET_PERIMEE = "L’asset a changé depuis cette carte (un autre essai, un autre prompt ou le brief). Demande une nouvelle proposition.";

// The column is typed for the plan discussion's cards: this thread stores its own.
const cartesDe = (fil: { cartesDiscussion: CarteDiscussion[] }) => fil.cartesDiscussion as unknown as CarteAsset[];
const versColonne = (cartes: CarteAsset[]) => cartes as unknown as CarteDiscussion[];

const resumeCarte = (c: CarteAsset) => ({
  etat: c.etat,
  decisions: {
    methode: c.methode,
    prompt: c.prompt.length > MAX_PROMPT_HISTORIQUE ? `${c.prompt.slice(0, MAX_PROMPT_HISTORIQUE)}…` : c.prompt,
    brief: c.brief.map((b) => ({ champ: b.champ, valeur: b.valeur })),
  },
  raisons: { prompt: c.raisonPrompt, ...Object.fromEntries(c.brief.map((b) => [b.champ, b.raison])) },
});

// --- the asset's state --------------------------------------------------------

/** Where the asset's brief entry lives in the stored brief. */
function situerEntreeBrief(contenu: BriefContenu | null, asset: { code: string; type: string }) {
  const details = contenu ? detailsDuBrief(contenu, asset) : null;
  if (!contenu || !details) return null;
  const liste = (contenu[details.section] ?? []) as { nom?: string }[];
  const index = liste.findIndex((e) => e.nom === details.entree.nom);
  return index < 0 ? null : { section: details.section, index, entree: liste[index]! };
}

/** The asset, its brief entry and the fields a card is checked against. `verrou`: lock the rows (accepting). */
async function lireEtatAsset(d: Db, projectId: number, assetId: number, verrou: boolean) {
  const lecture = d.select().from(assets).where(and(eq(assets.id, assetId), eq(assets.projectId, projectId)));
  const [asset] = verrou ? await lecture.for("update") : await lecture;
  if (!asset) return null;
  const [{ dernier } = { dernier: null }] = await d.select({ dernier: sql<number | null>`max(${assetGenerations.id})` }).from(assetGenerations).where(eq(assetGenerations.assetId, assetId));
  const lectureBrief = d.select().from(briefs).where(eq(briefs.projectId, projectId));
  const [brief] = verrou ? await lectureBrief.for("update") : await lectureBrief;
  const contenu = (brief?.contenu ?? null) as BriefContenu | null;
  const entree = situerEntreeBrief(contenu, asset);
  const etat: EtatAsset = {
    prompt: asset.promptGeneration ?? "",
    dernierEssaiId: dernier,
    brief: entree ? champsBriefActuels(entree.section, entree.entree) : null,
  };
  return { asset, brief: brief ?? null, contenu, entree, etat };
}

// --- opening ------------------------------------------------------------------

export async function ouvrirDiscussionAsset(assetId: number) {
  const [asset] = await db.select({ projectId: assets.projectId, type: assets.type, deriveDeId: assets.deriveDeId }).from(assets).where(eq(assets.id, assetId));
  if (!asset) return ERR("Asset introuvable.");
  if (!(TYPES_ASSET as readonly string[]).includes(asset.type)) return ERR("Cet asset n’a pas d’image à discuter.");
  if (editionImposee(asset)) return ERR("Cet état part toujours de l’image de son parent : pas de discussion de prompt pour lui.");
  return ouvrirConversation(asset.projectId, "asset", { id: assetId }, "discussion");
}

function filDiscussion(tx: Tx, uuid: string) {
  return tx.select().from(agentConversations).where(and(
    eq(agentConversations.uuid, uuid),
    eq(agentConversations.portee, "asset"),
    eq(agentConversations.profondeur, "discussion"),
  )).for("update");
}

export async function nouvelleDiscussionAsset(assetId: number): Promise<Resultat<{ conversationUuid: string }>> {
  const ouverte = await ouvrirDiscussionAsset(assetId);
  if (!ouverte.ok) return ouverte;
  return db.transaction(async (tx) => {
    const [fil] = await filDiscussion(tx, ouverte.conversationUuid);
    if (!fil) return ERR("Discussion introuvable.");
    const refus = await refusSiTacheActive(fil.id, "Un tour est déjà en cours. Attends la réponse.", ["tour"], tx);
    if (refus) return refus;
    await tx.update(agentConversations).set({ messages: [], cartesDiscussion: [], updatedAt: new Date() }).where(eq(agentConversations.id, fil.id));
    return { ok: true, conversationUuid: fil.uuid };
  });
}

// --- a turn -------------------------------------------------------------------

/** What the model receives for a turn: the registry's concept-artist input (asset, brief entry, style), the attempts, the one being looked at. The image
 * itself is not stored: only its path, which the worker turns into a reduced JPEG (worker/agents/preparation.ts). */
async function entreeTour(d: Db, asset: typeof assets.$inferSelect, message: string, historique: unknown[], regard: string | null) {
  const base = await entreePromptAsset(d, asset.projectId, asset.id, "");
  if (!base) return null;
  const essais = await d.select({
    id: assetGenerations.id, uuid: assetGenerations.uuid, methode: assetGenerations.methode, statut: assetGenerations.statut,
    consigne: assetGenerations.consigne, prompt: assetGenerations.prompt, fichier: assetGenerations.fichier, createdAt: assetGenerations.createdAt,
  }).from(assetGenerations).where(eq(assetGenerations.assetId, asset.id)).orderBy(asc(assetGenerations.id));
  const numero = new Map(essais.map((e, i) => [e.uuid, i + 1]));

  let image: string | null = null;
  let essaiRegarde: Record<string, unknown> | null = null;
  let numeroRegarde: number | null = null;
  if (regard === "actuelle") {
    if (!asset.fichier || !estImage(asset.fichier)) return { erreur: "Cet asset n’a pas d’image actuelle à regarder." };
    image = cheminAssetMedia(asset.fichier);
    essaiRegarde = { quoi: "l’image actuelle de l’asset", prompt: asset.promptGeneration ?? "" };
  } else if (regard) {
    const e = essais.find((x) => x.uuid === regard);
    if (!e || e.statut !== "termine" || !e.fichier) return { erreur: "Cet essai n’a pas d’image à regarder." };
    image = cheminGenerationMedia(asset.id, e.fichier);
    numeroRegarde = numero.get(e.uuid) ?? null;
    essaiRegarde = { quoi: `l’essai n°${numeroRegarde}`, numero: numeroRegarde, methode: e.methode, consigne: e.consigne, prompt: e.prompt, date: e.createdAt.toISOString() };
  }

  const { consigne: _consigne, retourUtilisateur: _retour, ...entree } = base.entree as Record<string, unknown>;
  void _consigne; void _retour;
  const brief = await lireEtatAsset(d, asset.projectId, asset.id, false);
  const section = brief?.entree;
  return {
    entree: {
      ...entree,
      message,
      historiqueDiscussion: historique,
      essais: essais.slice(-MAX_ESSAIS_LISTES).map((e) => ({ numero: numero.get(e.uuid), methode: e.methode, consigne: e.consigne, statut: e.statut, date: e.createdAt.toISOString() })),
      essaiRegarde,
      baseEdition: regard ? { essai: regard } : null,
      champsBrief: section ? { section: section.section, champs: champsBriefActuels(section.section, section.entree) } : null,
      ...(image ? { image: { fichier: image } } : {}),
    },
    contexte: base.contexte,
    numeroRegarde,
    observe: brief?.etat,
  };
}

export async function envoyerTourAsset(uuid: string, texte: string, regard: string | null): Promise<Resultat<{ runUuid: string }>> {
  if (!UUID.test(uuid)) return ERR("Discussion introuvable.");
  const content = texte.trim();
  if (!content) return ERR("Le message est vide.");
  if (content.length > MAX_MESSAGE) return ERR("Message trop long (4 000 caractères au plus).");
  return db.transaction(async (tx) => {
    const [fil] = await filDiscussion(tx, uuid);
    if (!fil || fil.cibleId == null) return ERR("Discussion introuvable.");
    const refus = await refusSiTacheActive(fil.id, "Un tour est déjà en cours. Attends la réponse.", ["tour"], tx);
    if (refus) return refus;
    const [asset] = await tx.select().from(assets).where(and(eq(assets.id, fil.cibleId), eq(assets.projectId, fil.projectId)));
    if (!asset) return ERR("Asset introuvable.");
    const precedent = fil.messages as MessageAsset[];
    // Writing instead of accepting declines the open card (test feedback 2026-12-15): the artist reads it as refused and may offer a new one.
    const cartes = cartesDe(fil).map((c): CarteAsset => (c.etat === "proposee" ? { ...c, etat: "refusee" } : c));
    const historique = historiqueDiscussion(precedent, cartes, resumeCarte);
    const tour = await entreeTour(tx, asset, content, historique, regard);
    if (!tour) return ERR("Asset introuvable.");
    if ("erreur" in tour) return ERR(tour.erreur!);
    const contexte: ContexteTourDiscussion = {
      sources: tour.contexte,
      omissions: historique.length < precedent.length ? ["Les messages les plus anciens ont été omis."] : [],
      essaiNumero: tour.numeroRegarde,
    };
    const run = await creerRun(tx, {
      skill: SKILL_DISCUSSION_ASSET, but: "tour", projectId: fil.projectId, conversationId: fil.id,
      entree: tour.entree,
      options: { contexteDiscussion: contexte, observe: tour.observe },
      libelleSousTache: "Discussion de l’asset",
    });
    const message: MessageAsset = { role: "user", content, at: new Date().toISOString() };
    await tx.update(agentConversations).set({ messages: [...precedent, message], cartesDiscussion: versColonne(cartes), updatedAt: new Date() }).where(eq(agentConversations.id, fil.id));
    return { ok: true, runUuid: run.uuid };
  });
}

/** The worker's side (worker/agents/postProcessing.ts, inside its transaction): the reply joins the thread, a valid card goes beside it. */
export async function enregistrerTourAsset(tx: Tx, run: { uuid: string; conversationId: number; entree: unknown; options: unknown }, sortie: unknown) {
  const { reponse, carte } = traiterSortieAsset(sortie, run.entree);
  const [fil] = await tx.select().from(agentConversations)
    .where(and(eq(agentConversations.id, run.conversationId), eq(agentConversations.portee, "asset"), eq(agentConversations.profondeur, "discussion"))).for("update");
  if (!fil) return;
  const { contexteDiscussion: contexte, observe } = (run.options ?? {}) as { contexteDiscussion?: ContexteTourDiscussion; observe?: EtatAsset };
  const proposition: CarteAsset | null = carte && contexte && observe
    ? { ...carte, id: run.uuid, observe, essaiNumero: contexte.essaiNumero, etat: "proposee" }
    : null;
  const message: MessageAsset = {
    role: "assistant", content: reponse, at: new Date().toISOString(),
    ...(contexte ? { discussion: { contexte, carteId: proposition?.id } } : {}),
  };
  const cartes = cartesDe(fil);
  await tx.update(agentConversations).set({
    messages: [...(fil.messages as MessageAsset[]), message],
    ...(proposition ? { cartesDiscussion: versColonne([...cartes.map((c): CarteAsset => c.etat === "proposee" ? { ...c, etat: "remplacee" } : c), proposition]) } : {}),
    updatedAt: new Date(),
  }).where(eq(agentConversations.id, fil.id));
}

// --- accepting, refusing --------------------------------------------------------

/** Copies the image an edit retouches next to the attempt, as `lancerEssai` does (the attempt keeps what it started from). */
async function copierBaseEdition(asset: typeof assets.$inferSelect, base: string): Promise<string | null> {
  let relatif: string | null = null;
  if (base === "actuelle") relatif = asset.fichier && estImage(asset.fichier) ? cheminAssetMedia(asset.fichier) : null;
  else {
    const [essai] = await db.select({ fichier: assetGenerations.fichier, statut: assetGenerations.statut }).from(assetGenerations)
      .where(and(eq(assetGenerations.uuid, base), eq(assetGenerations.assetId, asset.id)));
    relatif = essai?.statut === "termine" && essai.fichier ? cheminGenerationMedia(asset.id, essai.fichier) : null;
  }
  if (!relatif) return null;
  const origine = join(MEDIA_ROOT, relatif);
  const nom = `${randomUUID()}${extname(origine).toLowerCase() || ".png"}`;
  const cible = join(MEDIA_ROOT, cheminSourceImportMedia(asset.id, nom));
  try {
    await mkdir(dirname(cible), { recursive: true });
    await copyFile(origine, cible);
  } catch {
    return null;
  }
  return nom;
}

/** Aborts the transaction (nothing written) with a message for the author. */
class Refus extends Error {}

export type DepsAcceptation = { poser?: typeof poserGeneration; copierBase?: typeof copierBaseEdition };

/** « Accepter » on a card: one click is the agreement and the GPU go-ahead. In one transaction: the card is still valid, the prompt of a generation
 * replaces the asset's, the TICKED corrections replace the brief entry's fields, and the attempt is queued with the method of the card. Nothing is
 * written if the queue refuses. An edit's prompt stays on its attempt: the asset keeps the prompt of its generations. */
export async function accepterCarteAsset(uuid: string, carteId: string, champsCoches: string[], deps: DepsAcceptation = {}): Promise<Resultat<{ carte: CarteAsset }>> {
  if (!UUID.test(uuid)) return ERR("Discussion introuvable.");
  const poser = deps.poser ?? poserGeneration;
  const copier = deps.copierBase ?? copierBaseEdition;
  try {
    return await db.transaction(async (tx) => {
      const [fil] = await filDiscussion(tx, uuid);
      if (!fil || fil.cibleId == null) return ERR("Discussion introuvable.");
      const cartes = cartesDe(fil);
      const carte = cartes.find((c) => c.id === carteId);
      if (!carte) return ERR("Cette carte n’est plus dans la discussion.");
      if (carte.etat === "acceptee") return { ok: true, carte };
      if (carte.etat !== "proposee") return ERR(carte.erreur ?? (carte.etat === "refusee" ? "Cette carte a été refusée." : "Cette carte a été remplacée."));
      const refus = await refusSiTacheActive(fil.id, "Un tour est déjà en cours. Attends la réponse.", ["tour"], tx);
      if (refus) return refus;

      const courant = await lireEtatAsset(tx, fil.projectId, fil.cibleId, true);
      if (!courant) return ERR("Asset introuvable.");
      const marquer = (suivante: CarteAsset) => tx.update(agentConversations).set({ cartesDiscussion: versColonne(cartes.map((c) => c.id === carteId ? suivante : c)), updatedAt: new Date() }).where(eq(agentConversations.id, fil.id));
      if (!isDeepStrictEqual(carte.observe, courant.etat)) {
        await marquer({ ...carte, etat: "perimee", erreur: CARTE_ASSET_PERIMEE });
        return ERR(CARTE_ASSET_PERIMEE);
      }
      const corrections = carte.brief.filter((b: ChampBrief) => champsCoches.includes(b.champ));
      if (corrections.some((b) => !champsBriefDe(courant.entree!.section).includes(b.champ))) return ERR("Champ du brief inconnu.");

      const { asset } = courant;
      if (carte.methode === "generation") {
        await tx.update(assets).set({ promptGeneration: carte.prompt }).where(eq(assets.id, asset.id));
      }
      if (corrections.length > 0 && courant.brief && courant.entree && courant.contenu) {
        const { section, index } = courant.entree;
        const liste = [...((courant.contenu[section] ?? []) as Record<string, unknown>[])];
        liste[index] = { ...liste[index], ...Object.fromEntries(corrections.map((b) => [b.champ, b.valeur])) };
        await tx.update(briefs).set({
          contenu: { ...(courant.brief.contenu as Record<string, unknown>), [section]: liste },
          version: courant.brief.version + 1,
          updatedAt: new Date(),
        }).where(eq(briefs.id, courant.brief.id));
      }

      const format = formatParDefaut(asset.type);
      const base = { prompt: carte.prompt, aspect: format.aspect, megapixels: format.megapixels };
      let demande: Parameters<typeof poserGeneration>[1] = { mode: "texte", ...base, sources: [] };
      if (carte.methode === "edition") {
        const nom = await copier(asset, carte.base ?? "actuelle");
        if (!nom) throw new Refus("L’image à retoucher n’est plus disponible : demande une nouvelle proposition.");
        demande = { mode: "images", ...base, sources: [{ origine: "import", fichier: nom }] };
      }
      const lancement = await poser(asset.id, demande, undefined, false, tx);
      if (!lancement.ok) throw new Refus(lancement.erreur);

      const suivante: CarteAsset = { ...carte, etat: "acceptee", erreur: undefined };
      await marquer(suivante);
      return { ok: true, carte: suivante };
    });
  } catch (e) {
    if (e instanceof Refus) return ERR(e.message);
    throw e;
  }
}

export async function refuserCarteAsset(uuid: string, carteId: string): Promise<Resultat<{ carte: CarteAsset }>> {
  if (!UUID.test(uuid)) return ERR("Discussion introuvable.");
  return db.transaction(async (tx) => {
    const [fil] = await filDiscussion(tx, uuid);
    if (!fil) return ERR("Discussion introuvable.");
    const cartes = cartesDe(fil);
    const carte = cartes.find((c) => c.id === carteId);
    if (!carte) return ERR("Cette carte n’est plus dans la discussion.");
    if (carte.etat !== "proposee") return { ok: true, carte };
    const suivante: CarteAsset = { ...carte, etat: "refusee" };
    await tx.update(agentConversations).set({ cartesDiscussion: versColonne(cartes.map((c) => c.id === carteId ? suivante : c)), updatedAt: new Date() }).where(eq(agentConversations.id, fil.id));
    return { ok: true, carte: suivante };
  });
}

// --- reading --------------------------------------------------------------------

export async function lireDiscussionAsset(uuid: string): Promise<VueDiscussionAsset | null> {
  const fil = await conversationParUuid(uuid);
  if (!fil || fil.profondeur !== "discussion" || fil.portee !== "asset" || fil.cibleId == null) return null;
  const [dernier] = await db.select({ statut: agentRuns.statut, erreur: agentRuns.erreur }).from(agentRuns)
    .where(and(eq(agentRuns.conversationId, fil.id), eq(agentRuns.skill, SKILL_DISCUSSION_ASSET))).orderBy(desc(agentRuns.id)).limit(1);
  return { uuid, messages: fil.messages as MessageAsset[], cartes: cartesDe(fil), tour: dernier ?? null };
}
