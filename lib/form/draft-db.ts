import { and, eq, inArray, sql } from "drizzle-orm";
import { agentConversations, agentRuns, briefs, formulaires, projects } from "../../db/schema";
import type { Db } from "../agents/appliers/common";
import { FREE_STYLE_IMAGE_PATTERN, resoudreStyle, validerConception, type Conception } from "../projects/design";
import { ecrireConception, lireConception, poserStyleDuProjet } from "../projects/design-db";
import { insertFilm } from "../projects/insert-film";
import { fichierApercuStyle } from "../styles/library";
import { listerStyles } from "../styles/styles-db";
import { applyOp, applyTask, cardStepProblem, designFromDraft, musicStepProblem, pitchProblem, projectName, readDraft, sequenceStepProblem, styleProblem, validateDocument, type CardDocument, type FormDraft } from "./draft";
import { musicForProduction } from "./music";

/** Database access for the form's drafts (`formulaires`: one per project). */

type FormStatus = "en_cours" | "clappe";
export type FormSnapshot = { draft: FormDraft; version: number; status: FormStatus };

const CONFLICT_RETRIES = 5;

export async function readForm(db: Db, projectId: number): Promise<FormSnapshot | null> {
  const [row] = await db.select().from(formulaires).where(eq(formulaires.projectId, projectId));
  return row ? { draft: readDraft(row.contenu), version: row.version, status: row.statut as FormStatus } : null;
}

/** The draft of a project just created from the form, with the project's conversation, left empty: the later steps (poster, clap)
 * post their tasks on it, and with no message nothing is read as the author's words. */
async function createForm(db: Db, projectId: number, draft: FormDraft): Promise<void> {
  await db.insert(formulaires).values({ projectId, contenu: draft });
  await db.insert(agentConversations).values({ projectId, portee: "projet", profondeur: "complete", etape: "conversation" }).onConflictDoNothing();
}

/** Changes the draft of a project still being filled in. `change` may run again: when another writer (the worker, another tab) saved
 * in the meantime, it is applied to the newer draft (`version`). */
export async function updateForm(db: Db, projectId: number, change: (draft: FormDraft) => FormDraft): Promise<FormSnapshot> {
  for (let attempt = 0; attempt < CONFLICT_RETRIES; attempt++) {
    const before = await readForm(db, projectId);
    if (!before) throw new Error("Ce projet n'a pas de formulaire.");
    if (before.status !== "en_cours") throw new Error("Ce formulaire est terminé : il ne change plus.");
    const draft = change(before.draft);
    if (draft === before.draft) return before;
    const written = await db
      .update(formulaires)
      .set({ contenu: draft, version: before.version + 1, updatedAt: new Date() })
      .where(and(eq(formulaires.projectId, projectId), eq(formulaires.version, before.version)))
      .returning({ id: formulaires.id });
    if (written.length) return { draft, version: before.version + 1, status: before.status };
  }
  throw new Error("Le brouillon change trop vite : réessaie.");
}

/** Creates the project of a draft, in one transaction: the project, its episode, its form and its empty conversation. The same attempt
 * asked again (double click, lost answer) gives the project already made. */
export async function createFormProject(db: Db, draft: FormDraft): Promise<number> {
  return db.transaction(async (tx) => {
    if (draft.attempt) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${draft.attempt}))`);
      const [made] = await tx.select({ projectId: formulaires.projectId }).from(formulaires).where(sql`${formulaires.contenu} ->> 'attempt' = ${draft.attempt}`);
      if (made) return made.projectId;
    }
    const projectId = await insertFilm(tx, projectName(draft));
    await createForm(tx, projectId, draft);
    return projectId;
  });
}

/** A validation: the draft's row is held while the project, its design and its brief are written, so that they all tell the same draft.
 * Validations of a project go one at a time, and a save made meanwhile is applied after them. All or nothing. The clap goes through it
 * too; after it, only the images still in the making may write (`evenClapped`). */
export async function transactForm(db: Db, projectId: number, work: (tx: Db, draft: FormDraft) => Promise<FormDraft>, options: { evenClapped?: boolean } = {}): Promise<FormSnapshot> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(formulaires).where(eq(formulaires.projectId, projectId)).for("update");
    if (!row) throw new Error("Ce projet n'a pas de formulaire.");
    if (row.statut !== "en_cours" && !options.evenClapped) throw new Error("Ce formulaire est terminé : il ne change plus.");
    const before = readDraft(row.contenu);
    const status = row.statut as FormStatus;
    const draft = await work(tx, before);
    if (draft === before) return { draft, version: row.version, status };
    await tx.update(formulaires).set({ contenu: draft, version: row.version + 1, updatedAt: new Date() }).where(eq(formulaires.id, row.id));
    return { draft, version: row.version + 1, status };
  });
}

/** Validation of the pitch step: the project takes the title; once the style has been validated, its design follows the pitch. */
export async function validatePitch(db: Db, projectId: number): Promise<FormSnapshot> {
  return transactForm(db, projectId, async (tx, before) => {
    const problem = pitchProblem(before);
    if (problem) throw new Error(problem);
    const draft: FormDraft = { ...validateDocument(before, "pitch"), step: "style" };
    await tx.update(projects).set({ nom: projectName(draft) }).where(eq(projects.id, projectId));
    await followPitch(tx, projectId, draft);
    return draft;
  });
}

/** The design exists once the style has been validated: it then follows the pitch, and keeps its style (changed only by its step). */
async function followPitch(db: Db, projectId: number, draft: FormDraft): Promise<void> {
  const design = await lireConception(db, projectId);
  if (!design) return;
  const own = design.style.source === "bibliotheque" ? [{ id: design.style.styleId }] : [];
  await ecrireConception(db, projectId, checkedDesign({ musique: design.musique, ...designFromDraft(draft), style: design.style }, own));
}

/** Validation of the style step: the project's design is written (P1: it requires a style), and the style set in its partial brief. */
export async function validateStyle(db: Db, projectId: number): Promise<FormSnapshot> {
  const library = await listerStyles();
  return transactForm(db, projectId, async (tx, before) => {
    const problem = styleProblem(before, (id) => library.some((s) => s.id === id));
    if (problem) throw new Error(problem);
    const existing = await lireConception(tx, projectId);
    const design = checkedDesign({ musique: existing?.musique, ...designFromDraft(before) }, library);
    const chosen = design.style;
    if (chosen.source === "libre" && chosen.image && !FREE_STYLE_IMAGE_PATTERN.test(chosen.image)) throw new Error("Image de style invalide : dépose-la à nouveau.");
    const resolved = resoudreStyle(design, library);
    if (!resolved.ok) throw new Error(resolved.erreur);
    // For a library style, the image is its showcase (if generated), relative to the `styles/` folder.
    const image = chosen.source === "libre" ? chosen.image : fichierApercuStyle(chosen.styleId);
    // The review step wrote a draft brief: it is dropped, and written again when the review is opened.
    await tx.delete(briefs).where(and(eq(briefs.projectId, projectId), eq(briefs.statut, "brouillon")));
    const set = await poserStyleDuProjet(tx, projectId, { ...resolved.style, ...(image ? { image } : {}) });
    if (!set.ok) throw new Error(set.erreur);
    await ecrireConception(tx, projectId, design);
    return { ...validateDocument(before, "style"), step: "cast" };
  });
}

/** Validation of a card step: the document is kept as validated, and the registry follows its cards (`sync`: images-db.ts), which
 * asks for the missing images. A rename may reach the pitch: the project and its design follow. */
export async function validateCards(db: Db, projectId: number, document: CardDocument, sync: RegistrySync): Promise<FormSnapshot> {
  return transactForm(db, projectId, async (tx, before) => {
    const problem = cardStepProblem(before, document);
    if (problem) throw new Error(problem);
    const draft = await sync(tx, projectId, validateDocument(before, document), document);
    if (draft.documents.pitch.revision !== before.documents.pitch.revision) {
      await tx.update(projects).set({ nom: projectName(draft) }).where(eq(projects.id, projectId));
      await followPitch(tx, projectId, draft);
    }
    return draft;
  });
}

type RegistrySync = (db: Db, projectId: number, draft: FormDraft, document: CardDocument) => Promise<FormDraft>;

/** Validation of the sequence step: kept as validated in the draft. The plans are written at the clap. */
export async function validateSequence(db: Db, projectId: number): Promise<FormSnapshot> {
  return updateForm(db, projectId, (draft) => {
    const problem = sequenceStepProblem(draft);
    if (problem) throw new Error(problem);
    return validateDocument(draft, "sequence");
  });
}

/** Validate the musical intent with the draft. The review step assembles the brief from the validated documents. */
export async function validateMusic(db: Db, projectId: number): Promise<FormSnapshot> {
  return transactForm(db, projectId, async (tx, draft) => {
    const problem = musicStepProblem(draft);
    if (problem) throw new Error(problem);
    const design = await lireConception(tx, projectId);
    if (!design) throw new Error("Le projet n’a pas encore de conception.");
    await ecrireConception(tx, projectId, { ...design, ...musicForProduction(draft.documents.music.current).design });
    return { ...validateDocument(draft, "music"), step: "review" };
  });
}

/** A design as the application accepts it. `styles`: the library, or the design's own style (which may have left the library since). */
function checkedDesign(raw: Record<string, unknown>, styles: readonly { id: string }[]): Conception {
  const valid = validerConception(raw, styles);
  if (!valid.ok) throw new Error(valid.erreurs.join(" "));
  return valid.valeur;
}

/** Brings a draft's pending writings up to their runs, whether or not a screen is open: a failed, cancelled or purged run leaves the
 * draft, a finished one joins it. A run still waiting or running is never dropped. */
export async function settleTasks(db: Db, projectId: number): Promise<FormSnapshot | null> {
  const form = await readForm(db, projectId);
  const pending = Object.entries(form?.draft.tasks ?? {});
  if (!form || form.status !== "en_cours" || !pending.length) return form;
  // Read after the draft: a run and its task are written in one transaction.
  const runs = await db
    .select({ uuid: agentRuns.uuid, statut: agentRuns.statut, resultat: agentRuns.resultat })
    .from(agentRuns)
    .where(inArray(agentRuns.uuid, pending.map(([, t]) => t.runUuid)));
  const over = pending.flatMap(([key, t]) => {
    const run = runs.find((r) => r.uuid === t.runUuid);
    if (run && (run.statut === "en_attente" || run.statut === "en_cours")) return [];
    return [{ key, runUuid: t.runUuid, result: run?.statut === "termine" ? run.resultat : undefined }];
  });
  if (!over.length) return form;
  return updateForm(db, projectId, (draft) =>
    over.reduce((d, t) => (t.result === undefined ? applyOp(d, { type: "dropTask", key: t.key, runUuid: t.runUuid }) : applyTask(d, t.runUuid, t.result)), draft),
  );
}

/** The worker's pass over the forms with a writing pending. */
export async function settleForms(db: Db): Promise<void> {
  const rows = await db
    .select({ projectId: formulaires.projectId })
    .from(formulaires)
    .where(and(eq(formulaires.statut, "en_cours"), sql`${formulaires.contenu} -> 'tasks' <> '{}'::jsonb`));
  for (const row of rows) {
    try {
      await settleTasks(db, row.projectId);
    } catch (error) {
      console.error(`[formulaire] Rédactions du projet ${row.projectId} :`, error);
    }
  }
}

/** What a finished form task becomes, inside the transaction that writes its result (worker/agents/postProcessing.ts). A writing
 * posted before the project exists has nothing to write: the screen reads its result. */
export async function applyFormRun(db: Db, run: { uuid: string; projectId: number | null }, result: unknown): Promise<void> {
  if (run.projectId == null) return;
  const form = await readForm(db, run.projectId);
  if (!form || form.status !== "en_cours") return;
  await updateForm(db, run.projectId, (draft) => applyTask(draft, run.uuid, result));
}
