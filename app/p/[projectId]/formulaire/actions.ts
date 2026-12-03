"use server";

import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { creerProjetSansRedirection } from "@/app/projects/actions";
import { db } from "@/db";
import { agentRuns, projects } from "@/db/schema";
import { creerRun, etatTache } from "@/lib/agents/runs";
import {
  CHANGE_MAX,
  DOCUMENT_KEYS,
  GENRE_MAX,
  IDEA_MAX,
  TITLE_MAX,
  TONE_MAX,
  applyOp,
  isValidated,
  pitchProblem,
  projectName,
  readDraft,
  startTask,
  validateDocument,
  type FormDraft,
  type PendingTask,
} from "@/lib/form/draft";
import { createForm, readForm, updateForm, validatePitch, validateStyle, type FormSnapshot } from "@/lib/form/draft-db";
import { SKILL_FORM_PITCH, SKILL_PITCH_IDEA, buildPitchRequest, type PitchRequest } from "@/lib/form/pitch-request";
import { PITCH_MAX_LENGTH, PITCH_MODEL, reasoningOptions } from "@/lib/pitch/pitch";
import { GENRES } from "@/lib/projects/design";
import { listerStyles } from "@/lib/styles/styles-db";
import { demanderAnnulation } from "@/lib/tasks/cancellation-db";
import { idSchema, uuidSchema, verifier } from "@/lib/validation/args";

/** Actions of the film form (pitch and style). Each returns `{ ok: true, … } | { ok: false, erreur }`: never an exception for a
 * business case. Before the first validation of the pitch there is no project: the draft then comes from the browser session. */

type Failure = { ok: false; erreur: string };
type Saved = { ok: true; snapshot: FormSnapshot } | Failure;

const failure = (e: unknown): Failure => ({ ok: false, erreur: e instanceof Error ? e.message : "L’enregistrement a échoué." });

const opSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("inputs"),
    patch: z.object({
      durationSeconds: z.number().int().optional(),
      language: z.string().max(40).optional(),
      genre: z.string().max(GENRE_MAX).optional(),
      idea: z.string().max(IDEA_MAX).optional(),
      thinking: z.boolean().optional(),
    }),
  }),
  z.object({ type: z.literal("pitchEdit"), patch: z.object({ text: z.string().max(PITCH_MAX_LENGTH).optional(), tone: z.string().max(TONE_MAX).optional(), title: z.string().max(TITLE_MAX).optional() }) }),
  z.object({ type: z.literal("pitchRevert") }),
  z.object({
    type: z.literal("style"),
    style: z
      .discriminatedUnion("source", [
        z.object({ source: z.literal("bibliotheque"), styleId: z.string().max(120) }),
        z.object({ source: z.literal("libre"), nom: z.string().max(120), promptImage: z.string().max(20_000), clause: z.string().max(20_000), image: z.string().max(120).optional() }),
      ])
      .nullable(),
  }),
  z.object({ type: z.literal("step"), step: z.enum(DOCUMENT_KEYS) }),
  z.object({ type: z.literal("dropTask"), key: z.string().max(80), runUuid: z.string().max(40) }),
]);

export async function saveDraft(projectId: number, ops: unknown[]): Promise<Saved> {
  const v = verifier(z.object({ projectId: idSchema, ops: z.array(opSchema).max(200) }), { projectId, ops });
  if (!v.ok) return v;
  try {
    return { ok: true, snapshot: await updateForm(db, v.data.projectId, (draft) => v.data.ops.reduce(applyOp, draft)) };
  } catch (e) {
    return failure(e);
  }
}

export async function loadDraft(projectId: number): Promise<Saved> {
  const v = verifier(idSchema, projectId);
  if (!v.ok) return v;
  const snapshot = await readForm(db, v.data);
  return snapshot ? { ok: true, snapshot } : { ok: false, erreur: "Ce projet n’a pas de formulaire." };
}

const askSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("idea") }),
  z.object({ kind: z.literal("pitch") }),
  z.object({ kind: z.literal("revision"), change: z.string().max(CHANGE_MAX, `Reste court : ${CHANGE_MAX} caractères au plus.`) }),
]);

/** The request as the draft states it, with the style once the user has chosen one (background only). */
async function pitchRequest(draft: FormDraft, ask: z.infer<typeof askSchema>): Promise<PitchRequest> {
  const chosen = isValidated(draft.documents.style) ? draft.documents.style.current : null;
  const style = !chosen ? null : chosen.source === "libre" ? chosen : (await listerStyles()).find((s) => s.id === chosen.styleId);
  return buildPitchRequest(draft, ask, {
    ...(style ? { visualStyle: `${style.nom || "Style libre"}${style.clause ? ` (${style.clause})` : ""}` } : {}),
    randomGenre: GENRES[randomInt(GENRES.length)]!.nom,
  });
}

/** Posts the writing in the worker's queue (the graphics card is shared with the renders). Without a conversation: nothing of it is read
 * as the author's words, and the screen shows its progress itself. */
async function postWriting(d: Parameters<typeof creerRun>[0], request: Extract<PitchRequest, { ok: true }>, projectId: number | null) {
  const run = await creerRun(d, {
    skill: request.skill,
    entree: [{ role: "user", content: request.input }],
    but: "formulaire",
    projectId,
    conversationId: null,
    options: { modele: PITCH_MODEL, ...reasoningOptions(request.thinking) },
  });
  return run.uuid;
}

const taskOf = (runUuid: string, request: Extract<PitchRequest, { ok: true }>): PendingTask => ({ runUuid, kind: request.kind, since: Date.now() });

/** A writing before the project exists: the screen keeps the task and applies its result to its own draft. */
export async function requestFirstWriting(draft: unknown, ask: unknown): Promise<{ ok: true; task: PendingTask } | Failure> {
  const v = verifier(askSchema, ask);
  if (!v.ok) return v;
  const request = await pitchRequest(readDraft(draft), v.data);
  if (!request.ok) return request;
  return { ok: true, task: taskOf(await postWriting(db, request, null), request) };
}

/** A writing on a saved draft: the task is kept in the draft, and the worker writes its result there. */
export async function requestWriting(projectId: number, ask: unknown): Promise<Saved> {
  const v = verifier(z.object({ projectId: idSchema, ask: askSchema }), { projectId, ask });
  if (!v.ok) return v;
  try {
    const form = await readForm(db, v.data.projectId);
    if (!form) return { ok: false, erreur: "Ce projet n’a pas de formulaire." };
    if (form.draft.tasks.pitch) return { ok: false, erreur: "Le scénariste écrit déjà." };
    const request = await pitchRequest(form.draft, v.data.ask);
    if (!request.ok) return request;
    // Run and task in one transaction: the worker cannot finish a run the draft does not know yet.
    const snapshot = await db.transaction(async (tx) => {
      const runUuid = await postWriting(tx, request, v.data.projectId);
      return updateForm(tx, v.data.projectId, (draft) => {
        if (draft.tasks.pitch) throw new Error("Le scénariste écrit déjà.");
        return startTask(draft, "pitch", taskOf(runUuid, request));
      });
    });
    return { ok: true, snapshot };
  } catch (e) {
    return failure(e);
  }
}

export type TaskFollowUp =
  | { statut: "en_attente"; rang: number | null }
  | { statut: "en_cours" }
  | { statut: "termine"; result: unknown }
  | { statut: "echoue" | "annulee"; erreur: string };

export async function readWriting(runUuid: string): Promise<{ ok: true; followUp: TaskFollowUp } | Failure> {
  const v = verifier(uuidSchema, runUuid);
  if (!v.ok) return v;
  const [run] = await db.select().from(agentRuns).where(eq(agentRuns.uuid, v.data));
  if (!run || run.but !== "formulaire" || (run.skill !== SKILL_FORM_PITCH && run.skill !== SKILL_PITCH_IDEA)) return { ok: false, erreur: "Cette demande n’existe plus." };
  if (run.statut === "termine") return { ok: true, followUp: { statut: "termine", result: run.resultat } };
  if (run.statut === "en_attente") return { ok: true, followUp: { statut: "en_attente", rang: (await etatTache(run.id))?.positionFile ?? null } };
  if (run.statut === "en_cours") return { ok: true, followUp: { statut: "en_cours" } };
  return { ok: true, followUp: { statut: run.statut === "annulee" ? "annulee" : "echoue", erreur: run.erreur ?? "" } };
}

export async function cancelWriting(runUuid: string): Promise<void> {
  const v = verifier(uuidSchema, runUuid);
  if (v.ok) await demanderAnnulation(`llm:${v.data}`);
}

/** First validation of the pitch: the project is created (with its episode), then the form's draft and the empty project
 * conversation. All or nothing: on failure the project is deleted (the other tables follow by cascade). */
export async function createFormProject(raw: unknown): Promise<{ ok: true; projectId: number } | Failure> {
  const draft = readDraft(raw);
  const problem = pitchProblem(draft);
  if (problem) return { ok: false, erreur: problem };
  const { projectId } = await creerProjetSansRedirection({ nom: projectName(draft) });
  try {
    await db.transaction((tx) => createForm(tx, projectId, { ...validateDocument(draft, "pitch"), step: "style", tasks: {} }));
  } catch (e) {
    await db.delete(projects).where(eq(projects.id, projectId));
    return failure(e);
  }
  revalidatePath("/", "layout");
  return { ok: true, projectId };
}

export async function validateStep(projectId: number, step: "pitch" | "style"): Promise<Saved> {
  const v = verifier(z.object({ projectId: idSchema, step: z.enum(["pitch", "style"]) }), { projectId, step });
  if (!v.ok) return v;
  try {
    const snapshot = await (v.data.step === "pitch" ? validatePitch : validateStyle)(db, v.data.projectId);
    revalidatePath("/", "layout");
    return { ok: true, snapshot };
  } catch (e) {
    return failure(e);
  }
}
