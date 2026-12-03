import { and, asc, eq } from "drizzle-orm";
import { agentConversations, assets, briefs, episodes, formulaires, plans, projects, scenes } from "../../db/schema";
import type { Db } from "../agents/appliers/common";
import { ecrireBrouillon } from "../agents/brief-db";
import { depuisScenarioEpisode } from "../agents/conversion";
import { ecrireSansProposition } from "../agents/proposal-db";
import { ficheCourante } from "../agents/sheet-db";
import { squeletteDepuisBrief } from "../agents/skeleton";
import type { BriefContenu, StatutChamp } from "../agents/types";
import { horsAffiches } from "../assets/assets-visible";
import { ecrireReferencesPlan } from "../h3ir/references-write";
import { resoudreStyle } from "../projects/design";
import { lireConception } from "../projects/design-db";
import { listerStyles } from "../styles/styles-db";
import { briefFromDraft, clapProblem, clapWarnings, elementsBrief, musicBrief } from "./clap";
import { chooseReferences, planSubjects } from "./clap-references";
import { TITLE_MAX, isReachable, isValidated, projectName, type FormDraft } from "./draft";
import { readForm, settleTasks, transactForm, type FormSnapshot } from "./draft-db";
import { readSetCards } from "./sequence";
import { sequenceToScreenplay } from "./sequence-plans";

/** The database side of « Relecture et clap »: the project's brief written from the draft, then the clap, which turns the draft into
 * the production's scenes, plans and reference images. No model, no image is asked for here. */

type WrittenBrief = { contenu: BriefContenu; statuts: Record<string, StatutChamp>; validated: boolean };

/** Writes the project's brief as a draft, from the validated documents (P3: the title and the poster read it). A brief already
 * validated from its page receives the form’s elements and music at the clap. */
async function writeBrief(db: Db, projectId: number, draft: FormDraft, clapping = false): Promise<WrittenBrief> {
  const read = async () => (await db.select().from(briefs).where(eq(briefs.projectId, projectId)).for("update"))[0];
  const existing = await read();
  const before = existing?.contenu as BriefContenu | undefined;
  if (existing?.statut === "valide") {
    const statuts = existing.statuts as Record<string, StatutChamp>;
    const elements = clapping ? elementsBrief(draft) : undefined;
    const musique = clapping ? musicBrief(draft) : undefined;
    if (!elements && !musique) return { contenu: before!, statuts, validated: true };
    const contenu = { ...before!, ...(elements ? { elements } : {}), ...(musique ? { musique } : {}) };
    const nextStatuts: Record<string, StatutChamp> = { ...statuts };
    if (elements) nextStatuts.elements = "fourni";
    if (musique) nextStatuts.musique = "fourni";
    await db.update(briefs).set({ contenu, statuts: nextStatuts, version: existing.version + 1, updatedAt: new Date() }).where(eq(briefs.id, existing.id));
    return { contenu, statuts: nextStatuts, validated: true };
  }
  let style = before?.style;
  if (!style?.nom) {
    const design = await lireConception(db, projectId);
    const resolved = design && resoudreStyle(design, await listerStyles());
    if (!resolved?.ok) throw new Error("Valide d’abord le style.");
    style = resolved.style;
  }
  const written = briefFromDraft(draft, style);
  // Notes set by hand are not part of the draft: they stay.
  if (before?.notes) {
    written.contenu.notes = before.notes;
    written.statuts.notes = "fourni";
  }
  await ecrireBrouillon(db, projectId, written);
  const after = (await read())!;
  return { contenu: after.contenu as BriefContenu, statuts: after.statuts as Record<string, StatutChamp>, validated: false };
}

/** On opening the review step. */
export async function openReview(db: Db, projectId: number): Promise<FormSnapshot> {
  return transactForm(db, projectId, async (tx, draft) => {
    if (isReachable(draft, "review")) await writeBrief(tx, projectId, draft);
    return draft;
  });
}

/** The title corrected on the review step: the pitch keeps its validation (nothing is written from the title). */
export async function renameFilm(db: Db, projectId: number, title: string): Promise<FormSnapshot> {
  return transactForm(db, projectId, async (tx, draft) => {
    const doc = draft.documents.pitch;
    const typed = title.trim().slice(0, TITLE_MAX);
    if (!isValidated(doc) || !typed || typed === doc.current!.title) return draft;
    const next: FormDraft = { ...draft, documents: { ...draft.documents, pitch: { ...doc, current: { ...doc.current!, title: typed, titleByHand: true } } } };
    await tx.update(projects).set({ nom: projectName(next) }).where(eq(projects.id, projectId));
    if (isReachable(next, "review")) await writeBrief(tx, projectId, next);
    return next;
  });
}

type Clap = { episodeId: number; warnings: string[] };

async function filmEpisode(db: Db, projectId: number) {
  const [episode] = await db.select().from(episodes).where(eq(episodes.projectId, projectId)).orderBy(asc(episodes.numero)).limit(1);
  if (!episode) throw new Error("Ce projet n’a pas d’épisode.");
  return episode;
}

/** Everything the clap writes, inside the transaction that holds the form: all of it, or nothing. */
async function materialise(tx: Db, projectId: number, draft: FormDraft): Promise<Clap> {
  // The appliers write in a transaction.
  const t = tx as Parameters<typeof ecrireSansProposition>[0];
  const episode = await filmEpisode(t, projectId);
  const [scene] = await t.select({ id: scenes.id }).from(scenes).where(eq(scenes.episodeId, episode.id)).limit(1);
  const [plan] = await t.select({ id: plans.id }).from(plans).where(eq(plans.episodeId, episode.id)).limit(1);
  if (scene || plan) throw new Error("Le film a déjà des scènes ou des plans : supprime-les avant le clap, pour qu’ils ne se mêlent pas à la séquence.");

  const brief = await writeBrief(t, projectId, draft, true);
  // The poster reads the project's conversation sheet, which stops following the brief once it is validated: kept now.
  const [conversation] = await t.select().from(agentConversations).where(and(eq(agentConversations.projectId, projectId), eq(agentConversations.portee, "projet")));
  if (conversation && !brief.validated) await t.update(agentConversations).set({ fiche: await ficheCourante(t, conversation) }).where(eq(agentConversations.id, conversation.id));

  const skeleton = squeletteDepuisBrief(brief.contenu, brief.statuts, {
    episodes: [{ id: episode.id, numero: episode.numero, titre: episode.titre, resume: episode.resume, vide: true }],
    briefValide: brief.validated ? brief.contenu : null,
  });
  await ecrireSansProposition(t, projectId, skeleton);

  const written = await filmEpisode(t, projectId);
  const sets = readSetCards(draft.documents.sets.current);
  const characters = (draft.documents.cast.current?.cards ?? []).map((c) => (c.fields.name ?? "").trim()).filter(Boolean);
  const { screenplay, plans: subjects } = sequenceToScreenplay(draft.documents.sequence.current!, { title: written.titre, summary: written.resume, characters, sets });
  await ecrireSansProposition(t, projectId, depuisScenarioEpisode(screenplay, { id: written.id, titre: written.titre, resume: written.resume, scenes: [], plans: [] }));

  const lines = await t.select({ id: plans.id, titre: plans.titre }).from(plans).where(eq(plans.episodeId, written.id));
  const registry = await t.select({ id: assets.id, code: assets.code, type: assets.type, label: assets.label }).from(assets).where(and(eq(assets.projectId, projectId), horsAffiches));
  const missing = new Set<string>();
  const full: string[] = [];
  for (const subject of subjects) {
    const line = lines.find((l) => l.titre === subject.title);
    if (!line) throw new Error(`Le plan « ${subject.title} » n’a pas été écrit.`);
    const chosen = chooseReferences(planSubjects(subject, draft.documents.elements.current), draft.images, registry);
    chosen.missing.forEach((name) => missing.add(name));
    if (chosen.dropped) full.push(`« ${subject.title} » : sans référence faute de place : ${chosen.dropped.join(", ")}.`);
    if (chosen.codes.length) await ecrireReferencesPlan(t, line.id, chosen.codes);
  }
  const absent = [...missing].map((name) => `« ${name} » n’est pas au registre : ses plans ne l’ont pas en référence.`);
  return { episodeId: written.id, warnings: [...clapWarnings(draft), ...absent, ...full] };
}

/** The clap: the draft becomes the production, and the form closes in the same transaction. Asked again, it only says where the film is. */
export async function clapForm(db: Db, projectId: number): Promise<Clap> {
  const already = async (): Promise<Clap | null> => ((await readForm(db, projectId))?.status === "clappe" ? { episodeId: (await filmEpisode(db, projectId)).id, warnings: [] } : null);
  const done = await already();
  if (done) return done;
  await settleTasks(db, projectId);
  let clap: Clap | undefined;
  try {
    await transactForm(db, projectId, async (tx, draft) => {
      const problem = clapProblem(draft);
      if (problem) throw new Error(problem);
      clap = await materialise(tx, projectId, draft);
      await tx.update(formulaires).set({ statut: "clappe" }).where(eq(formulaires.projectId, projectId));
      const doc = draft.documents.review;
      const revision = doc.revision + 1;
      const review = { ...doc, current: { ...doc.current, clappedAt: new Date().toISOString(), warnings: clap.warnings }, revision, validatedRevision: revision };
      return { ...draft, documents: { ...draft.documents, review } };
    });
  } catch (e) {
    // A double click: the other request struck it first.
    const struck = await already();
    if (struck) return struck;
    throw e;
  }
  return clap!;
}
