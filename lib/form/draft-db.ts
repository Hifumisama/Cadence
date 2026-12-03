import { and, eq, inArray, sql } from "drizzle-orm";
import { agentConversations, agentRuns, formulaires, projects } from "../../db/schema";
import type { Db } from "../agents/appliers/common";
import { FREE_STYLE_IMAGE_PATTERN, resoudreStyle, validerConception, type Conception } from "../projects/design";
import { ecrireConception, lireConception, poserStyleDuProjet } from "../projects/design-db";
import { fichierApercuStyle } from "../styles/library";
import { listerStyles } from "../styles/styles-db";
import { applyOp, applyTask, cardStepProblem, designFromDraft, pitchProblem, projectName, readDraft, sequenceStepProblem, styleProblem, validateDocument, type CardDocument, type FormDraft } from "./draft";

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
export async function createForm(db: Db, projectId: number, draft: FormDraft): Promise<void> {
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

/** Validation of the pitch step: the project takes the title; once the style has been validated, its design follows the pitch. */
export async function validatePitch(db: Db, projectId: number): Promise<FormSnapshot> {
  const snapshot = await updateForm(db, projectId, (draft) => {
    const problem = pitchProblem(draft);
    if (problem) throw new Error(problem);
    return { ...validateDocument(draft, "pitch"), step: "style" };
  });
  await db.update(projects).set({ nom: projectName(snapshot.draft) }).where(eq(projects.id, projectId));
  // The design exists once the style has been validated: it then follows the pitch, and keeps its style (changed only by its step).
  const design = await lireConception(db, projectId);
  if (design) {
    const own = design.style.source === "bibliotheque" ? [{ id: design.style.styleId }] : [];
    await ecrireConception(db, projectId, checkedDesign({ ...designFromDraft(snapshot.draft), style: design.style }, own));
  }
  return snapshot;
}

/** Validation of the style step: the project's design is written (P1: it requires a style), and the style set in its partial brief. */
export async function validateStyle(db: Db, projectId: number): Promise<FormSnapshot> {
  const library = await listerStyles();
  const form = await readForm(db, projectId);
  if (!form) throw new Error("Ce projet n'a pas de formulaire.");
  const problem = styleProblem(form.draft, (id) => library.some((s) => s.id === id));
  if (problem) throw new Error(problem);

  const design = checkedDesign(designFromDraft(form.draft), library);
  const chosen = design.style;
  if (chosen.source === "libre" && chosen.image && !FREE_STYLE_IMAGE_PATTERN.test(chosen.image)) throw new Error("Image de style invalide : dépose-la à nouveau.");
  const resolved = resoudreStyle(design, library);
  if (!resolved.ok) throw new Error(resolved.erreur);
  // For a library style, the image is its showcase (if generated), relative to the `styles/` folder.
  const image = chosen.source === "libre" ? chosen.image : fichierApercuStyle(chosen.styleId);
  const set = await poserStyleDuProjet(db, projectId, { ...resolved.style, ...(image ? { image } : {}) });
  if (!set.ok) throw new Error(set.erreur);
  await ecrireConception(db, projectId, design);

  return updateForm(db, projectId, (draft) => {
    if (draft.documents.style.revision !== form.draft.documents.style.revision) throw new Error("Le style a changé entre-temps : valide à nouveau.");
    return { ...validateDocument(draft, "style"), step: "cast" };
  });
}

/** Validation of a card step: the document is kept as validated in the draft. Nothing else is written (no asset, no image). */
export async function validateCards(db: Db, projectId: number, document: CardDocument): Promise<FormSnapshot> {
  return updateForm(db, projectId, (draft) => {
    const problem = cardStepProblem(draft, document);
    if (problem) throw new Error(problem);
    return validateDocument(draft, document);
  });
}

/** Validation of the sequence step: kept as validated in the draft. The plans are written at the clap. */
export async function validateSequence(db: Db, projectId: number): Promise<FormSnapshot> {
  return updateForm(db, projectId, (draft) => {
    const problem = sequenceStepProblem(draft);
    if (problem) throw new Error(problem);
    return validateDocument(draft, "sequence");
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
  for (const row of rows) await settleTasks(db, row.projectId);
}

/** What a finished form task becomes, inside the transaction that writes its result (worker/agents/postProcessing.ts). A writing
 * posted before the project exists has nothing to write: the screen reads its result. */
export async function applyFormRun(db: Db, run: { uuid: string; projectId: number | null }, result: unknown): Promise<void> {
  if (run.projectId == null) return;
  const form = await readForm(db, run.projectId);
  if (!form || form.status !== "en_cours") return;
  await updateForm(db, run.projectId, (draft) => applyTask(draft, run.uuid, result));
}
