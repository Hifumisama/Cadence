"use server";

import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { agentRuns } from "@/db/schema";
import { creerRun, etatTache } from "@/lib/agents/runs";
import {
  CARD_DOCUMENTS,
  CHANGE_MAX,
  DOCUMENT_KEYS,
  GENRE_MAX,
  IDEA_MAX,
  TITLE_MAX,
  TONE_MAX,
  canRequestReview,
  cardSource,
  isReachable,
  isValidated,
  isWriting,
  pitchProblem,
  projectDraft,
  readDraft,
  sequenceSource,
  startTask,
  taskBase,
  type FormDraft,
  type DocumentKey,
  type PendingTask,
} from "@/lib/form/draft";
import { createFormProject as insertFormProject, readForm, settleTasks, updateForm, validateCards, validateMusic, validatePitch, validateSequence, validateStyle, type FormSnapshot } from "@/lib/form/draft-db";
import { readImageViews, redoImage, syncRegistry, type ImageView } from "@/lib/form/images-db";
import { DraftEditConflict, applyEditBatch } from "@/lib/form/edit-batch";
import { SKILL_FORM_CAST, buildCastRequest } from "@/lib/form/cast-request";
import { taskKeyOf, type FormAsk } from "@/lib/form/ask";
import { openImpact, type ImpactFlag } from "@/lib/form/impact";
import { SKILL_FORM_IMPACT, standardImpactAsk, type WritingAsk } from "@/lib/form/impact-request";
import { SKILL_FORM_MUSIC, hasMusicDraft, musicRequestInput, musicSource } from "@/lib/form/music";
import { SKILL_FORM_REVIEW, reviewContext } from "@/lib/form/review";
import { SKILL_FORM_SEQUENCE, buildSequenceRequest, type SequenceRequest } from "@/lib/form/sequence-request";
import { SKILL_FORM_ELEMENTS, buildElementsRequest } from "@/lib/form/elements-request";
import { PIECES_MAX, placedPieces } from "@/lib/form/sequence";
import { SKILL_FORM_SETS, buildSetsRequest } from "@/lib/form/sets-request";
import { SKILL_FORM_PITCH, SKILL_PITCH_IDEA, buildPitchRequest, type PitchRequest } from "@/lib/form/pitch-request";
import { PITCH_MAX_LENGTH, PITCH_MODEL, reasoningOptions } from "@/lib/pitch/pitch";
import { GENRES } from "@/lib/projects/design";
import { listerStyles } from "@/lib/styles/styles-db";
import { demanderAnnulation } from "@/lib/tasks/cancellation-db";
import { idSchema, uuidSchema, verifier } from "@/lib/validation/args";
import { sequenceAskSchemas, sequenceOpSchemas } from "./sequence-schemas";
import { musicOpSchemas, musicReviewAskSchemas } from "./music-review-schemas";

/** Actions of the film form (pitch, style, the card steps (cast, sets) and the sequence). Each returns `{ ok: true, … } | { ok: false, erreur }`: never an exception for a
 * business case. Before the first validation of the pitch there is no project: the draft then comes from the browser session. */

type Failure = { ok: false; erreur: string };
type Saved = { ok: true; snapshot: FormSnapshot } | Failure;

const failure = (e: unknown): Failure => ({ ok: false, erreur: e instanceof Error ? e.message : "L’enregistrement a échoué." });

const impactDocument = z.enum(["style", "cast", "sets", "sequence", "elements", "music", "review"]);
const impactTarget = { document: impactDocument, key: z.string().min(1).max(85), token: z.string().regex(/^[0-9a-f]{8}$/) };

const opSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("keepImpact"), ...impactTarget }),
  z.object({ type: z.literal("impactRevert"), document: z.enum(["style", "review"]) }),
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
        // The prompts are cut to their ceiling by the reducer: a long paste never blocks the saves.
        z.object({ source: z.literal("libre"), nom: z.string().max(120), promptImage: z.string().max(1_000_000), clause: z.string().max(1_000_000), image: z.string().max(120).optional() }),
      ])
      .nullable(),
  }),
  z.object({ type: z.literal("step"), step: z.enum(DOCUMENT_KEYS) }),
  z.object({ type: z.literal("dropTask"), key: z.string().max(80), runUuid: z.string().max(40) }),
  z.object({ type: z.literal("cardEdit"), document: z.enum(CARD_DOCUMENTS), id: z.string().min(1).max(40), patch: z.record(z.string().max(40), z.string().max(18000)) }),
  z.object({ type: z.enum(["cardAdd", "cardRemove", "cardFirst", "cardRevert"]), document: z.enum(CARD_DOCUMENTS), id: z.string().min(1).max(40) }),
  z.object({ type: z.literal("cardsRevert"), document: z.enum(CARD_DOCUMENTS) }),
  z.object({ type: z.literal("extrasPieces"), pieces: z.array(z.string().min(1).max(60)).max(PIECES_MAX) }),
  ...sequenceOpSchemas,
  ...musicOpSchemas,
]);

/** `refused`: these changes will never be accepted; the screen drops them instead of sending them again. */
export async function saveDraft(projectId: number, batch: unknown): Promise<Saved | (Failure & { refused: true })> {
  const v = verifier(z.object({
    projectId: idSchema,
    batch: z.object({
      id: z.string().regex(/^[a-z0-9]{8,48}$/),
      base: z.partialRecord(z.enum([...DOCUMENT_KEYS, "inputs", "step"]), z.string().min(1).max(20)),
      ops: z.array(opSchema).min(1).max(200),
    }),
  }), { projectId, batch });
  if (!v.ok) return { ...v, refused: true };
  try {
    // The server checks the run before removing a task, whatever the screen asks.
    if (v.data.batch.ops.some((op) => op.type === "dropTask")) await settleTasks(db, v.data.projectId);
    return { ok: true, snapshot: await updateForm(db, v.data.projectId, (draft) => applyEditBatch(draft, v.data.batch)) };
  } catch (e) {
    return e instanceof DraftEditConflict ? { ...failure(e), refused: true } : failure(e);
  }
}

export async function loadDraft(projectId: number): Promise<Saved> {
  const v = verifier(idSchema, projectId);
  if (!v.ok) return v;
  const snapshot = await settleTasks(db, v.data);
  return snapshot ? { ok: true, snapshot } : { ok: false, erreur: "Ce projet n’a pas de formulaire." };
}

const changeSchema = z.string().max(CHANGE_MAX, `Reste court : ${CHANGE_MAX} caractères au plus.`);

const askSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("impactUpdate"), ...impactTarget }),
  z.object({ kind: z.literal("idea") }),
  z.object({ kind: z.literal("pitch") }),
  z.object({ kind: z.literal("revision"), change: changeSchema }),
  // `auto`: asked by arriving on an empty step; silently nothing to do when it is not empty any more.
  z.object({ kind: z.literal("cards"), document: z.enum(CARD_DOCUMENTS), auto: z.boolean().optional() }),
  z.object({ kind: z.literal("cardsRevision"), document: z.enum(CARD_DOCUMENTS), change: changeSchema }),
  z.object({ kind: z.literal("cardRevision"), document: z.enum(CARD_DOCUMENTS), card: z.string().min(1).max(40), change: changeSchema }),
  ...sequenceAskSchemas(changeSchema),
  ...musicReviewAskSchemas(changeSchema),
]);

/** The style the user validated, if any. */
async function chosenStyle(draft: FormDraft) {
  const chosen = isValidated(draft.documents.style) ? draft.documents.style.current : null;
  return !chosen ? null : chosen.source === "libre" ? chosen : ((await listerStyles()).find((s) => s.id === chosen.styleId) ?? null);
}

/** The request as the draft states it, with the style once the user has chosen one (background only for the pitch). */
async function writingRequest(draft: FormDraft, ask: WritingAsk): Promise<Writing | Failure> {
  if (ask.kind === "music" || ask.kind === "musicRevision") {
    const current = draft.documents.music.current;
    if (!current || current.intention === "aucune") return { ok: false, erreur: "Choisis une musique discrète ou présente." };
    if (ask.kind === "musicRevision" && (!ask.change.trim() || !hasMusicDraft(current))) return { ok: false, erreur: "Indique ce que tu veux changer dans la direction musicale." };
    return { ok: true, skill: SKILL_FORM_MUSIC, input: musicRequestInput(draft, ask), kind: ask.kind, thinking: false };
  }
  if (ask.kind === "review") {
    if (!canRequestReview(draft)) return { ok: false, erreur: "Valide les étapes précédentes avant de lancer la relecture." };
    const input = reviewContext(draft);
    return input
      ? { ok: true, skill: SKILL_FORM_REVIEW, input, kind: ask.kind, thinking: false }
      : { ok: false, erreur: "Il faut une séquence à relire." };
  }
  const style = await chosenStyle(draft);
  const name = style ? style.nom || "Style libre" : "";
  if (ask.kind === "sequence" || ask.kind === "sequenceRevision" || ask.kind === "piecesRevision") return buildSequenceRequest(draft, ask, name ? { visualStyle: name } : {});
  if (ask.kind === "cards" || ask.kind === "cardsRevision" || ask.kind === "cardRevision") {
    if (ask.document === "elements") return buildElementsRequest(draft, ask, name || undefined);
    return ask.document === "sets" ? buildSetsRequest(draft, ask, name ? { visualStyle: name } : {}) : buildCastRequest(draft, ask, name ? { visualStyle: name } : {});
  }
  return buildPitchRequest(draft, ask, {
    ...(style ? { visualStyle: `${name}${style.clause ? ` (${style.clause})` : ""}` } : {}),
    randomGenre: GENRES[randomInt(GENRES.length)]!.nom,
  });
}

async function impactRequest(draft: FormDraft, flag: ImpactFlag): Promise<Writing | Failure> {
  const pitch = draft.documents.pitch.current;
  const special = (kind: "impactStyle" | "impactLine" | "impactMusic", input: object, targets?: string[]): Writing =>
    ({ ok: true, skill: SKILL_FORM_IMPACT, thinking: false, kind, input: JSON.stringify(input), targets });
  if (flag.kind === "style") {
    const styles = (await listerStyles()).map(({ id, nom, categories }) => ({ id, nom, categories }));
    if (!styles.length) return { ok: false, erreur: "La bibliothèque de styles est vide." };
    return special("impactStyle", { operation: "style", pitch: pitch?.text, styleActuel: draft.documents.style.current, styles }, styles.map(({ id }) => id));
  }
  if (flag.kind === "line") {
    const action = placedPieces(draft.documents.sequence.current).flatMap(({ piece }) => piece.actions).find(({ id }) => id === flag.action);
    const line = action?.lines[flag.index];
    if (!line) return { ok: false, erreur: "Cette réplique n’existe plus." };
    return special("impactLine", { operation: "line", language: draft.inputs.language, speaker: line.name, line: line.text, action: action.text }, [flag.action, String(flag.index)]);
  }
  if (flag.kind === "music" && draft.documents.music.current?.intention === "aucune") {
    return special("impactMusic", { operation: "music", pitch: pitch?.text, tone: pitch?.tone });
  }
  const standard = standardImpactAsk(flag);
  return standard ? writingRequest(draft, standard) : { ok: false, erreur: "Cet élément n’est plus disponible." };
}

/** Posts the writing in the worker's queue (the graphics card is shared with the renders). Without a conversation: nothing of it is read
 * as the author's words, and the screen shows its progress itself. */
type Writing = Extract<PitchRequest | SequenceRequest, { ok: true }>
  | { ok: true; skill: typeof SKILL_FORM_REVIEW; input: NonNullable<ReturnType<typeof reviewContext>>; kind: "review"; thinking: false };

async function postWriting(d: Parameters<typeof creerRun>[0], request: Writing, projectId: number | null) {
  const run = await creerRun(d, {
    skill: request.skill,
    entree: typeof request.input === "string" ? [{ role: "user", content: request.input }] : request.input,
    but: "formulaire",
    projectId,
    conversationId: null,
    options: { modele: PITCH_MODEL, ...reasoningOptions(request.thinking), ...("maxTokens" in request && request.maxTokens ? { maxTokens: request.maxTokens } : {}) },
  });
  return run.uuid;
}

/** The task as the draft records it, with the state it was asked from (`draft`: the one the request was built on). */
function taskOf(runUuid: string, request: Writing, draft: FormDraft, ask: FormAsk): PendingTask {
  let source: string | undefined;
  if ("document" in ask && ask.document !== "review" && ask.document !== "style") {
    source = ask.document === "music" ? musicSource(draft) : ask.document === "sequence" ? sequenceSource(draft) : cardSource(draft, ask.document);
  }
  const targets = "targets" in request && request.targets ? { targets: request.targets } : {};
  return { runUuid, kind: request.kind, since: Date.now(), base: taskBase(draft, taskKeyOf(ask), request.kind), ...(source === undefined ? {} : { source }), ...targets, ...(ask.kind === "impactUpdate" ? { impactKey: ask.key } : {}) };
}

/** A writing before the project exists: the screen keeps the task and applies its result to its own draft. */
export async function requestFirstWriting(draft: unknown, ask: unknown): Promise<{ ok: true; task: PendingTask } | Failure> {
  const v = verifier(askSchema, ask);
  if (!v.ok) return v;
  // The card steps only exist once the project does.
  if ("document" in v.data) return { ok: false, erreur: "Valide d’abord ton pitch." };
  const read = readDraft(draft);
  const request = await writingRequest(read, v.data);
  if (!request.ok) return request;
  return { ok: true, task: taskOf(await postWriting(db, request, null), request, read, v.data) };
}

/** A writing on a saved draft: the task is kept in the draft, and the worker writes its result there. */
function hasWrittenDraft(draft: FormDraft, ask: FormAsk): boolean {
  if (ask.kind === "cards" && ask.auto) return draft.documents[ask.document].current != null;
  if (ask.kind === "sequence" && ask.auto) return draft.documents.sequence.current != null;
  if (ask.kind === "music" && ask.auto) {
    const current = draft.documents.music.current;
    return current?.byHand === true || hasMusicDraft(current);
  }
  return false;
}

export async function requestWriting(projectId: number, ask: unknown): Promise<Saved> {
  const v = verifier(z.object({ projectId: idSchema, ask: askSchema }), { projectId, ask });
  if (!v.ok) return v;
  try {
    const form = await settleTasks(db, v.data.projectId);
    if (!form) return { ok: false, erreur: "Ce projet n’a pas de formulaire." };
    const asked = v.data.ask;
    const document: DocumentKey = "document" in asked ? asked.document : "pitch";
    if (hasWrittenDraft(form.draft, asked) || ("auto" in asked && asked.auto && isWriting(form.draft, document))) return { ok: true, snapshot: form };
    if (isWriting(form.draft, document)) return { ok: false, erreur: "Le scénariste écrit déjà." };
    if (!isReachable(form.draft, document)) return { ok: false, erreur: "Valide d’abord les étapes précédentes." };
    const findFlag = (draft: FormDraft) => asked.kind === "impactUpdate"
      ? openImpact(draft).find((flag) => flag.document === asked.document && flag.key === asked.key && flag.token === asked.token)
      : undefined;
    const flag = findFlag(form.draft);
    if (asked.kind === "impactUpdate" && !flag) return { ok: false, erreur: "Ce point a changé. Vérifie le brouillon avant de le mettre à jour." };
    const request = asked.kind === "impactUpdate" ? await impactRequest(form.draft, flag!) : await writingRequest(form.draft, asked);
    if (!request.ok) return request;
    // Run and task in one transaction: the worker cannot finish a run the draft does not know yet.
    const snapshot = await db.transaction(async (tx) => {
      const runUuid = await postWriting(tx, request, v.data.projectId);
      const key = taskKeyOf(asked);
      const task = taskOf(runUuid, request, form.draft, asked);
      return updateForm(tx, v.data.projectId, (draft) => {
        if (isWriting(draft, document)) throw new Error("Le scénariste écrit déjà.");
        if (hasWrittenDraft(draft, asked)) throw new Error("Cette étape est déjà renseignée.");
        const ready = document === "review" ? canRequestReview(draft) : isReachable(draft, document);
        if ((asked.kind === "impactUpdate" || document === "elements" || document === "music" || document === "review") && (!ready || task.base !== taskBase(draft, key, task.kind) || (asked.kind === "impactUpdate" && !findFlag(draft)))) {
          throw new Error("Le brouillon a changé. Relance la demande.");
        }
        return startTask(draft, key, task);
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
  if (!run || run.but !== "formulaire" || ![SKILL_FORM_PITCH, SKILL_PITCH_IDEA, SKILL_FORM_CAST, SKILL_FORM_SETS, SKILL_FORM_SEQUENCE, SKILL_FORM_ELEMENTS, SKILL_FORM_MUSIC, SKILL_FORM_REVIEW, SKILL_FORM_IMPACT].includes(run.skill)) return { ok: false, erreur: "Cette demande n’existe plus." };
  if (run.statut === "termine") return { ok: true, followUp: { statut: "termine", result: run.resultat } };
  if (run.statut === "en_attente") return { ok: true, followUp: { statut: "en_attente", rang: (await etatTache(run.id))?.positionFile ?? null } };
  if (run.statut === "en_cours") return { ok: true, followUp: { statut: "en_cours" } };
  return { ok: true, followUp: { statut: run.statut === "annulee" ? "annulee" : "echoue", erreur: run.erreur ?? "" } };
}

/** Only a writing of the form: another run of the application is never cancelled from here. */
export async function cancelWriting(runUuid: string): Promise<void> {
  const v = verifier(uuidSchema, runUuid);
  if (!v.ok) return;
  const [run] = await db.select({ but: agentRuns.but }).from(agentRuns).where(eq(agentRuns.uuid, v.data));
  if (run?.but === "formulaire") await demanderAnnulation(`llm:${v.data}`);
}

/** First validation of the pitch: the project is created with its form (lib/form/draft-db.ts). Only the pitch and its inputs are taken
 * from the browser. */
export async function createFormProject(raw: unknown): Promise<{ ok: true; projectId: number } | Failure> {
  const read = readDraft(raw);
  const problem = pitchProblem(read);
  if (problem) return { ok: false, erreur: problem };
  try {
    const projectId = await insertFormProject(db, projectDraft(raw));
    revalidatePath("/", "layout");
    return { ok: true, projectId };
  } catch (e) {
    return failure(e);
  }
}

export async function validateStep(projectId: number, step: "pitch" | "style" | "cast" | "sets" | "sequence" | "elements" | "music"): Promise<Saved> {
  const v = verifier(z.object({ projectId: idSchema, step: z.enum(["pitch", "style", "sequence", "music", ...CARD_DOCUMENTS]) }), { projectId, step });
  if (!v.ok) return v;
  try {
    const { step: asked, projectId: id } = v.data;
    const validation = asked === "pitch" ? validatePitch : asked === "style" ? validateStyle : asked === "sequence" ? validateSequence : asked === "music" ? validateMusic : null;
    const snapshot = await (validation ? validation(db, id) : validateCards(db, id, asked as (typeof CARD_DOCUMENTS)[number], syncRegistry));
    revalidatePath("/", "layout");
    return { ok: true, snapshot };
  } catch (e) {
    return failure(e);
  }
}

export async function readImages(projectId: number): Promise<{ ok: true; views: Record<string, ImageView> } | Failure> {
  const v = verifier(idSchema, projectId);
  return v.ok ? { ok: true, views: await readImageViews(db, v.data) } : v;
}

/** The card's button: a new image for this card only. */
export async function requestImage(projectId: number, key: string): Promise<Saved> {
  const v = verifier(z.object({ projectId: idSchema, key: z.string().min(1).max(80) }), { projectId, key });
  if (!v.ok) return v;
  try {
    const snapshot = await redoImage(db, v.data.projectId, v.data.key);
    revalidatePath("/", "layout");
    return { ok: true, snapshot };
  } catch (e) {
    return failure(e);
  }
}
