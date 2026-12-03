import { PITCH_MAX_LENGTH, PITCH_MIN_LENGTH } from "../pitch/pitch";
import { IDEES_RETENUES, styleComplet, type StyleChoisi } from "../projects/design-ui";
import {
  DUREE_MIN_SECONDES,
  DUREE_PAR_DEFAUT_SECONDES,
  LANGUAGE_CHOICES,
  type IntentionMusique,
  LANGUE_PAR_DEFAUT,
  RYTHME_PAR_DEFAUT,
  SANS_DIALOGUE,
} from "../projects/design";
import {
  addCard,
  applyCards,
  cardSources,
  cardsProblem,
  editCard,
  findCard,
  fingerprint,
  moveCardFirst,
  readCards,
  removeCard,
  revertCard,
  revertCards,
  type CardSpec,
  type CardsValue,
  type CardsVersions,
} from "./cards";
import { CAST_SPEC } from "./cast";
import { keptAdditions } from "./additions";
import { SETS_SPEC, castReadBySets } from "./sets";
import { applyElements, elementCards, emptyElements, elementsProblem, ELEMENTS_SPEC, extrasWithPieces, readElements, EXTRAS_ID } from "./elements";
import { readImageEntries, type Images } from "./images";
import { applyMusic, chooseMusic, editMusic, musicForProduction, musicProblem, musicSource, readMusic, revertMusic, type MusicValue } from "./music";
import { applyReview, readReview, reviewSource, type ReviewValue } from "./review";
import {
  applySequence,
  editSequence,
  readSequence,
  readOutput,
  placedPieces,
  readSetCards,
  revertSequence,
  sequenceProblem,
  sequenceSources,
  rewriteLine,
  LINE_TEXT_MAX,
  type SequenceEdit,
  type SequenceValue,
  type SequenceVersions,
} from "./sequence";
import { followRenamedImpact, keepImpact, lineImpactKey, pieceImpactKey, refreshImpact, seedImpact } from "./impact";
import { readImpactStamp, type ImpactStamp } from "./impact-stamp";

/** The draft of a film created through the form (`formulaires.contenu`; before the project exists, the browser session holds it).
 * Pure: shape, tolerant reading, edits, versions. THE CONTRACT of the form's lots: .scratch/formulaire-test/contracts.md. */

const DRAFT_SCHEMA = 1;
const DISCARDED_KEPT = 5;
export const FORM_MAX_SECONDS = 180;
export const TITLE_MAX = 80;
export const TONE_MAX = 80;
export const GENRE_MAX = 60;
export const IDEA_MAX = 600;
export const CHANGE_MAX = 600;
const STYLE_PROMPT_MAX = 20_000;
const ATTEMPT_MAX = 40;
export const UNTITLED = "Sans titre";
const GENRE_TONE_MAX = 120; // the ceiling of `conception.pitch.genreTon`

/** One document per step, in the order of the steps. */
export const DOCUMENT_KEYS = ["pitch", "style", "cast", "sets", "sequence", "elements", "music", "review"] as const;
export type DocumentKey = (typeof DOCUMENT_KEYS)[number];

export const STEP_LABELS: Record<DocumentKey, string> = {
  pitch: "Pitch",
  style: "Style",
  cast: "Personnages",
  sets: "Décors",
  sequence: "Séquence",
  elements: "Objets et effets",
  music: "Musique",
  review: "Relecture et clap",
};

/** The steps that work; the others are shown as coming. A lot that delivers a step adds it here. */
export const AVAILABLE_STEPS: readonly DocumentKey[] = ["pitch", "style", "cast", "sets", "sequence", "elements", "music", "review"];

/** The documents made of cards (cards.ts). A lot adding one lists it here, with its spec. */
export const CARD_DOCUMENTS = ["cast", "sets", "elements"] as const;
export type CardDocument = (typeof CARD_DOCUMENTS)[number];
export const CARD_SPECS: Record<CardDocument, CardSpec> = { cast: CAST_SPEC, sets: SETS_SPEC, elements: ELEMENTS_SPEC };

export type Versioned<T> = {
  current: T | null;
  /** One previous version, to go back to. */
  previous: T | null;
  /** Bumped by every change of the document (and of the inputs it is validated with). */
  revision: number;
  /** The revision the user validated; the document is validated while it equals `revision`. */
  validatedRevision: number | null;
  /** Fingerprint of the sources each card or item was written from (`_`: the whole document). Written and read by later lots. */
  sources: Record<string, string>;
  impact?: ImpactStamp;
  previousImpact?: ImpactStamp;
};

type PitchValue = {
  text: string;
  additions: { ingredient: string; added: string }[];
  tone: string;
  title: string;
  /** The user typed in this version: further typing stays in it. */
  byHand: boolean;
  /** Typed by the user: a new proposal keeps it. */
  toneByHand: boolean;
  titleByHand: boolean;
};

type Documents = {
  pitch: Versioned<PitchValue>;
  style: Versioned<StyleChoisi>;
  cast: Versioned<CardsValue>;
  sets: Versioned<CardsValue>;
  sequence: Versioned<SequenceValue>;
  elements: Versioned<CardsValue>;
  music: Versioned<MusicValue>;
  review: Versioned<ReviewValue>;
};

/** What the user sets on the pitch screen, outside the versioned text. */
type FormInputs = {
  durationSeconds: number;
  /** A dialogue language, or « Sans dialogue ». */
  language: string;
  genre: string;
  idea: string;
  /** The ideas the model proposed (while the field holds one, another may replace it). */
  proposedIdeas: string[];
  /** Reasoning, for the creation of the pitch only. */
  thinking: boolean;
};

const TASK_KINDS = ["idea", "pitch", "revision", "cards", "cardsRevision", "cardRevision", "sequence", "sequenceRevision", "piecesRevision", "music", "musicRevision", "review", "impactLine", "impactStyle", "impactMusic"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];
/** `base`: fingerprint of what the writing was asked from (`taskBase`); if the draft no longer matches, its result is not taken.
 * `source`: fingerprint of the sources the written cards come from. `targets`: the pieces of the sequence asked to be rewritten. */
export type PendingTask = { runUuid: string; kind: TaskKind; since: number; base?: string; source?: string; targets?: string[]; impactKey?: string };

export type FormDraft = {
  schema: typeof DRAFT_SCHEMA;
  /** Where to resume. */
  step: DocumentKey;
  inputs: FormInputs;
  documents: Documents;
  /** Writings under way in the worker's queue, by task key: a document (`pitch`, `cast`) or one of its cards (`cast:<card>`). */
  tasks: Record<string, PendingTask>;
  /** The last writings whose result was not taken, the draft having changed meanwhile: the screen says so. */
  discarded: string[];
  /** Recent client save identifiers, persisted with the edits they applied. */
  savedBatches: string[];
  /** Identifier of the project's creation, chosen by the screen: asking twice makes one project. */
  attempt?: string;
  /** The registry asset and image of each card that has one (images.ts): written by the server only, never by an operation. */
  images: Images;
};

const emptyDocument = <T>(): Versioned<T> => ({ current: null, previous: null, revision: 0, validatedRevision: null, sources: {} });

const EMPTY_PITCH: PitchValue = { text: "", additions: [], tone: "", title: "", byHand: true, toneByHand: false, titleByHand: false };

export function emptyDraft(): FormDraft {
  return {
    schema: DRAFT_SCHEMA,
    step: "pitch",
    inputs: { durationSeconds: DUREE_PAR_DEFAUT_SECONDES, language: LANGUE_PAR_DEFAUT, genre: "", idea: "", proposedIdeas: [], thinking: true },
    documents: {
      pitch: emptyDocument(),
      style: emptyDocument(),
      cast: emptyDocument(),
      sets: emptyDocument(),
      sequence: emptyDocument(),
      elements: emptyDocument(),
      music: emptyDocument(),
      review: emptyDocument(),
    },
    tasks: {},
    discarded: [],
    savedBatches: [],
    images: {},
  };
}

// --- reading -----------------------------------------------------------------

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const isObj = (v: unknown): boolean => v != null && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
const natural = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);

function readPitchValue(v: unknown): PitchValue | null {
  if (!isObj(v)) return null;
  const o = obj(v);
  const additions = (Array.isArray(o.additions) ? o.additions : [])
    .map(obj)
    .map((a) => ({ ingredient: str(a.ingredient, 40), added: str(a.added, 200) }))
    .filter((a) => a.ingredient && a.added)
    .slice(0, 10);
  return {
    text: str(o.text, PITCH_MAX_LENGTH),
    additions,
    tone: str(o.tone, TONE_MAX),
    title: str(o.title, TITLE_MAX),
    byHand: o.byHand === true,
    toneByHand: o.toneByHand === true,
    titleByHand: o.titleByHand === true,
  };
}

function readStyleValue(v: unknown): StyleChoisi | null {
  const o = obj(v);
  if (o.source === "bibliotheque" && typeof o.styleId === "string") return { source: "bibliotheque", styleId: str(o.styleId, 120) };
  if (o.source !== "libre") return null;
  const image = str(o.image, 120);
  return { source: "libre", nom: str(o.nom, 120), promptImage: str(o.promptImage, STYLE_PROMPT_MAX), clause: str(o.clause, STYLE_PROMPT_MAX), ...(image ? { image } : {}) };
}


function readDocument<T>(v: unknown, read: (x: unknown) => T | null): Versioned<T> {
  const o = obj(v);
  const impact = readImpactStamp(o.impact);
  const previousImpact = readImpactStamp(o.previousImpact);
  return {
    current: read(o.current),
    previous: read(o.previous),
    revision: natural(o.revision) ?? 0,
    validatedRevision: natural(o.validatedRevision),
    sources: Object.fromEntries(Object.entries(obj(o.sources)).filter((e): e is [string, string] => typeof e[1] === "string")),
    ...(impact ? { impact } : {}),
    ...(previousImpact ? { previousImpact } : {}),
  };
}

function readInputs(v: unknown): FormInputs {
  const o = obj(v);
  const start = emptyDraft().inputs;
  const duration = natural(o.durationSeconds);
  return {
    durationSeconds: duration != null && duration >= DUREE_MIN_SECONDES && duration <= FORM_MAX_SECONDS ? duration : start.durationSeconds,
    language: typeof o.language === "string" && LANGUAGE_CHOICES.includes(o.language) ? o.language : start.language,
    genre: str(o.genre, GENRE_MAX),
    idea: str(o.idea, IDEA_MAX),
    proposedIdeas: (Array.isArray(o.proposedIdeas) ? o.proposedIdeas : []).map((i) => str(i, IDEA_MAX)).filter(Boolean).slice(-IDEES_RETENUES),
    thinking: o.thinking !== false,
  };
}

function readTasks(v: unknown): Record<string, PendingTask> {
  const read = Object.entries(obj(v)).flatMap(([key, t]): [string, PendingTask][] => {
    const o = obj(t);
    const known = (TASK_KINDS as readonly unknown[]).includes(o.kind);
    if (typeof o.runUuid !== "string" || typeof o.since !== "number" || !known) return [];
    const marks = Object.fromEntries(["base", "source", "impactKey"].flatMap((k) => (typeof o[k] === "string" ? [[k, o[k]]] : [])));
    const targets = Array.isArray(o.targets) ? { targets: o.targets.filter((x): x is string => typeof x === "string") } : {};
    return [[key, { runUuid: o.runUuid, kind: o.kind as TaskKind, since: o.since, ...marks, ...targets }]];
  });
  return Object.fromEntries(read);
}

export const SAVED_BATCHES_KEPT = 64;
const readSavedBatches = (v: unknown): string[] => Array.isArray(v)
  ? v.filter((id): id is string => typeof id === "string" && id.length <= 48).slice(-SAVED_BATCHES_KEPT)
  : [];

/** Reads a draft from the database or the browser session. An unexpected value falls back to its starting value, never an error. */
export function readDraft(raw: unknown): FormDraft {
  const o = obj(raw);
  const d = obj(o.documents);
  return {
    schema: DRAFT_SCHEMA,
    step: (DOCUMENT_KEYS as readonly unknown[]).includes(o.step) ? (o.step as DocumentKey) : "pitch",
    inputs: readInputs(o.inputs),
    documents: {
      pitch: readDocument(d.pitch, readPitchValue),
      style: readDocument(d.style, readStyleValue),
      cast: readDocument(d.cast, (v) => readCards(CAST_SPEC, v)),
      sets: readDocument(d.sets, (v) => readCards(SETS_SPEC, v)),
      sequence: readDocument(d.sequence, readSequence),
      elements: readDocument(d.elements, readElements),
      music: readDocument(d.music, readMusic),
      review: readDocument(d.review, readReview),
    },
    tasks: readTasks(o.tasks),
    discarded: (Array.isArray(o.discarded) ? o.discarded : []).filter((x): x is string => typeof x === "string").slice(-DISCARDED_KEPT),
    savedBatches: readSavedBatches(o.savedBatches),
    ...(typeof o.attempt === "string" && o.attempt ? { attempt: o.attempt.slice(0, ATTEMPT_MAX) } : {}),
    images: readImageEntries(o.images),
  };
}

/** The draft a new project starts with, from what the browser held before it existed: the inputs and the pitch, nothing else. What is
 * validated is decided by the server, and the later documents start empty. */
export function projectDraft(raw: unknown): FormDraft {
  const read = readDraft(raw);
  const { current, previous, revision } = read.documents.pitch;
  const start = emptyDraft();
  const kept: FormDraft = {
    ...start,
    inputs: read.inputs,
    documents: { ...start.documents, pitch: { ...start.documents.pitch, current, previous, revision } },
    ...(read.attempt ? { attempt: read.attempt } : {}),
  };
  return { ...validateDocument(kept, "pitch"), step: "style" };
}

// --- documents ---------------------------------------------------------------

export const isValidated = (doc: Versioned<unknown>): boolean => doc.current != null && doc.validatedRevision === doc.revision;

const withDocument = <K extends DocumentKey>(draft: FormDraft, key: K, doc: Documents[K]): FormDraft => ({ ...draft, documents: { ...draft.documents, [key]: doc } });

export function validateDocument(draft: FormDraft, key: DocumentKey): FormDraft {
  if (key === "elements") {
    const doc = draft.documents.elements;
    const source = cardSource(draft, key);
    const current = { ...(doc.current ?? emptyElements(source)), source };
    // Validating the list accepts it against the sequence as it is.
    return refreshImpact(withDocument(draft, key, { ...doc, current, sources: cardSources(current), validatedRevision: doc.revision }), (item) => item.key === key);
  }
  const doc = draft.documents[key];
  return withDocument(draft, key, { ...doc, validatedRevision: doc.revision });
}

/** Whether there is a previous version worth going back to. */
export const canRevertPitch = (draft: FormDraft): boolean => Boolean(draft.documents.pitch.previous?.text.trim());

/** Each step opens once the ones it is written from are validated. */
export const isReachable = (draft: FormDraft, step: DocumentKey): boolean =>
  step === "pitch" ||
  (AVAILABLE_STEPS.includes(step) &&
    isValidated(draft.documents.pitch) &&
    (step === "style" || isValidated(draft.documents.style)) &&
    (step !== "sets" || isValidated(draft.documents.cast)) &&
    (step !== "sequence" || sequenceSubjectsValidated(draft)) &&
    (step !== "elements" || (sequenceSubjectsValidated(draft) && isValidated(draft.documents.sequence))) &&
    (step !== "music" || musicSubjectsValidated(draft)));

/** The sequence is written from the cast, and from the sets once their step works (P8). */
const sequenceSubjectsValidated = (draft: FormDraft): boolean => isValidated(draft.documents.cast) && (!AVAILABLE_STEPS.includes("sets") || isValidated(draft.documents.sets));

const musicSubjectsValidated = (draft: FormDraft): boolean => sequenceSubjectsValidated(draft) && isValidated(draft.documents.sequence) && elementsValidated(draft);

/** The review screen opens early with a checklist. The model reviews the sequence once the form is ready for that pass. */
export const canRequestReview = (draft: FormDraft): boolean => isReachable(draft, "review") && isReachable(draft, "music") && isValidated(draft.documents.music);

/** The step that follows among those that work, if any. */
export const nextAvailableStep = (step: DocumentKey): DocumentKey | undefined => DOCUMENT_KEYS.slice(DOCUMENT_KEYS.indexOf(step) + 1).find((k) => AVAILABLE_STEPS.includes(k));

export const resumeStep = (draft: FormDraft): DocumentKey => (isReachable(draft, draft.step) ? draft.step : "pitch");

// --- edits -------------------------------------------------------------------

type PitchPatch = Partial<Pick<PitchValue, "text" | "tone" | "title">>;

/** What the screen changes in the draft. The same reducer runs in the browser (shown at once) and on the server (saved), so that a
 * save never overwrites what the worker wrote in the meantime. */
export type DraftOp =
  | { type: "inputs"; patch: Partial<Omit<FormInputs, "proposedIdeas">> }
  | { type: "pitchEdit"; patch: PitchPatch }
  | { type: "pitchRevert" }
  | { type: "style"; style: StyleChoisi | null }
  | { type: "step"; step: DocumentKey }
  | { type: "dropTask"; key: string; runUuid: string }
  | { type: "cardEdit"; document: CardDocument; id: string; patch: Record<string, string> }
  | { type: "cardAdd" | "cardRemove" | "cardFirst" | "cardRevert"; document: CardDocument; id: string }
  | { type: "cardsRevert"; document: CardDocument }
  | { type: "sequenceEdit"; edit: SequenceEdit }
  | { type: "sequenceRevert" }
  | { type: "extrasPieces"; pieces: string[] }
  | { type: "musicChoice"; intention: IntentionMusique }
  | { type: "musicEdit"; patch: Partial<Pick<MusicValue, "fr" | "en">> }
  | { type: "musicRevert" }
  | { type: "keepImpact"; document: Exclude<DocumentKey, "pitch">; key: string; token: string }
  | { type: "impactRevert"; document: "style" | "review" };

/** Typing opens ONE hand-made version (going back returns to the text as it was), then keeps writing in it. */
function editPitch(doc: Versioned<PitchValue>, patch: PitchPatch): Versioned<PitchValue> {
  const base = doc.current ?? EMPTY_PITCH;
  const current: PitchValue = {
    ...base,
    ...patch,
    byHand: true,
    toneByHand: patch.tone === undefined ? base.toneByHand : patch.tone.trim() !== "",
    titleByHand: patch.title === undefined ? base.titleByHand : patch.title.trim() !== "",
  };
  const previous = doc.current && !doc.current.byHand && doc.current.text.trim() ? doc.current : doc.previous;
  return { ...doc, current, previous, revision: doc.revision + 1 };
}

const sameStyle = (a: StyleChoisi | null, b: StyleChoisi | null) => JSON.stringify(a) === JSON.stringify(b);
const styleIdentity = (s: StyleChoisi | null) => (!s ? "" : s.source === "libre" ? "libre" : s.styleId);

export function applyOp(draft: FormDraft, op: DraftOp): FormDraft {
  if (op.type === "step" || op.type === "dropTask" || op.type === "keepImpact") return applyDraftOp(draft, op);
  const before = seedImpact(draft);
  const next = applyDraftOp(before, op);
  if (next === before) return draft;
  // Associating pieces by hand is the author's own answer: a card that was up to date stays so.
  const byHand = op.type === "extrasPieces" || (op.type === "cardEdit" && op.document === "elements" && op.patch.pieces !== undefined);
  return seedImpact(byHand ? followRenamedImpact(before, next) : next);
}

function applyDraftOp(draft: FormDraft, op: DraftOp): FormDraft {
  switch (op.type) {
    case "inputs": {
      const inputs = readInputs({ ...draft.inputs, ...op.patch });
      // Format and genre are validated with the pitch (the project's design holds them).
      const bumps = (["durationSeconds", "language", "genre"] as const).some((k) => inputs[k] !== draft.inputs[k]);
      const next = { ...draft, inputs };
      return bumps ? withDocument(next, "pitch", { ...draft.documents.pitch, revision: draft.documents.pitch.revision + 1 }) : next;
    }
    case "pitchEdit":
      return withDocument(draft, "pitch", editPitch(draft.documents.pitch, op.patch));
    case "pitchRevert": {
      const doc = draft.documents.pitch;
      if (!canRevertPitch(draft)) return draft;
      // A swap: going back twice returns to where one was.
      return withDocument(draft, "pitch", { ...doc, current: doc.previous, previous: doc.current, revision: doc.revision + 1 });
    }
    case "style": {
      const doc = draft.documents.style;
      // Cut to the ceilings here, so that the screen shows what is saved.
      const style = op.style ? readStyleValue(op.style) : null;
      if (sameStyle(doc.current, style)) return draft;
      const previous = doc.current && styleIdentity(doc.current) !== styleIdentity(style) ? doc.current : doc.previous;
      const { impact, previousImpact, ...version } = doc;
      const prior = previous === doc.current ? impact : previousImpact;
      return withDocument(draft, "style", { ...version, current: style, previous, ...(prior ? { previousImpact: prior } : {}), revision: doc.revision + 1 });
    }
    case "step":
      return isReachable(draft, op.step) ? { ...draft, step: op.step } : draft;
    case "dropTask":
      return draft.tasks[op.key]?.runUuid === op.runUuid ? { ...draft, tasks: withoutTask(draft.tasks, op.key) } : draft;
    case "cardEdit":
      if (op.document === "elements" && op.id === EXTRAS_ID) return draft;
      return onCards(draft, op.document, (v, spec) => editCard(v, spec, op.id, op.patch));
    case "cardAdd":
      if (op.document === "elements") {
        if (op.id === EXTRAS_ID || elementCards(draft.documents.elements.current).length >= ELEMENTS_SPEC.maxCards) return draft;
        return onCards(draft, op.document, (v, spec) => addCard(v, { ...spec, maxCards: spec.maxCards + 1 }, op.id, cardSource(draft, op.document)));
      }
      return onCards(draft, op.document, (v, spec) => addCard(v, spec, op.id, cardSource(draft, op.document)));
    case "cardRemove":
      if (op.document === "elements" && op.id === EXTRAS_ID) return draft;
      return onCards(draft, op.document, (v) => removeCard(v, op.id));
    case "cardFirst":
      if (op.document === "elements") return draft;
      return onCards(draft, op.document, (v) => moveCardFirst(v, op.id));
    case "cardRevert":
      return onCards(draft, op.document, (v) => revertCard(v, op.id));
    case "cardsRevert":
      return onCards(draft, op.document, (v) => revertCards(v));
    case "sequenceEdit":
      return onSequence(draft, (v) => editSequence(v, op.edit, sequenceSource(draft)));
    case "sequenceRevert":
      return onSequence(draft, revertSequence);
    case "extrasPieces": {
      if (!isReachable(draft, "elements")) return draft;
      const source = cardSource(draft, "elements");
      const wanted = new Set(op.pieces);
      const pieces = placedPieces(draft.documents.sequence.current).filter(({ piece }) => wanted.has(piece.id)).map(({ piece }) => piece.id);
      return onCards(draft, "elements", (v) => ({ ...v, current: extrasWithPieces(v.current ?? emptyElements(""), pieces, source) }));
    }
    case "musicChoice":
      return onMusic(draft, (doc) => chooseMusic(doc, op.intention, musicSource(draft)));
    case "musicEdit":
      return onMusic(draft, (doc) => editMusic(doc, op.patch));
    case "musicRevert":
      return onMusic(draft, revertMusic);
    case "keepImpact":
      return keepImpact(draft, op.document, op.key, op.token);
    case "impactRevert":
      if (isWriting(draft, op.document) || !draft.documents[op.document].previous) return draft;
      if (op.document === "style") return withDocument(draft, "style", swapImpactVersion(draft.documents.style, null, {}));
      return withDocument(draft, "review", swapImpactVersion(draft.documents.review, draft.documents.review.validatedRevision,
        draft.documents.review.previous?.model ? { _: draft.documents.review.previous.model.source } : {}));
  }
}

function swapImpactVersion<T>(doc: Versioned<T>, validatedRevision: number | null, sources: Record<string, string>): Versioned<T> {
  const { impact, previousImpact, ...version } = doc;
  return {
    ...version, current: doc.previous, previous: doc.current,
    ...(previousImpact ? { impact: previousImpact } : {}), ...(impact ? { previousImpact: impact } : {}),
    revision: doc.revision + 1, validatedRevision, sources,
  };
}

// --- cards -------------------------------------------------------------------

/** The fingerprint of what a card document is written from today (P14). Cast and sets come from the pitch's text: genre, tone, style
 * and format do not make their cards stale (design notes, §5), nor does the cast the sets. */
export function cardSource(draft: FormDraft, document: CardDocument): string {
  switch (document) {
    case "cast":
    case "sets":
      return fingerprint(draft.documents.pitch.current?.text ?? "");
    case "elements": {
      const sequence = (draft.documents.sequence.current?.scenes ?? []).map((scene) => ({
        ...scene, pieces: scene.pieces.map(({ source: _source, ...piece }) => piece),
      }));
      const cast = (draft.documents.cast.current?.cards ?? []).map((c) => c.fields);
      return fingerprint(writingContext(draft), JSON.stringify(cast), JSON.stringify(sequence, (key, value: unknown) => key === "impact" ? undefined : value));
    }
  }
}

export const elementsValidated = (draft: FormDraft): boolean => isValidated(draft.documents.elements);

/** A change of a card document: a new revision, and its sources mirroring the cards'. */
function onCards(draft: FormDraft, key: CardDocument, change: (v: CardsVersions, spec: CardSpec) => CardsVersions): FormDraft {
  const doc = draft.documents[key];
  const before: CardsVersions = { current: doc.current, previous: doc.previous };
  const after = change(before, CARD_SPECS[key]);
  if (after === before) return draft;
  return withDocument(draft, key, { ...doc, ...after, revision: doc.revision + 1, sources: cardSources(after.current) });
}

// --- sequence ----------------------------------------------------------------

/** The fingerprint of what the sequence is written from as a whole (P14): genre and style do not make it stale (design notes, §5).
 * Of the sets: which ones there are and their landmarks; not their names (a rename follows) nor their looks. */
export function sequenceSource({ inputs, documents }: FormDraft): string {
  const sets = (documents.sets.current?.cards ?? []).filter((c) => c.fields.name?.trim()).map((c) => `${c.id} ${c.fields.landmarks ?? ""}`);
  return fingerprint(documents.pitch.current?.text ?? "", documents.pitch.current?.tone ?? "", String(inputs.durationSeconds), inputs.language, ...sets);
}

/** A change of the sequence: a new revision, and its sources mirroring the pieces'. */
function onSequence(draft: FormDraft, change: (v: SequenceVersions) => SequenceVersions): FormDraft {
  const doc = draft.documents.sequence;
  const before: SequenceVersions = { current: doc.current, previous: doc.previous };
  const after = change(before);
  if (after === before) return draft;
  return withDocument(draft, "sequence", { ...doc, ...after, revision: doc.revision + 1, sources: sequenceSources(after.current) });
}

function onMusic(draft: FormDraft, change: (doc: Documents["music"]) => Documents["music"]): FormDraft {
  const before = draft.documents.music;
  const after = change(before);
  return after === before ? draft : withDocument(draft, "music", after);
}

// --- tasks -------------------------------------------------------------------

const withoutTask = (tasks: FormDraft["tasks"], key: string) => Object.fromEntries(Object.entries(tasks).filter(([k]) => k !== key));

export const startTask = (draft: FormDraft, key: string, task: PendingTask): FormDraft => ({ ...draft, tasks: { ...draft.tasks, [key]: task } });

/** The document a task writes in: `cast:<card>` → `cast`. */
export const documentOfTask = (key: string): string => key.split(":")[0]!;

export const isWriting = (draft: FormDraft, document: DocumentKey): boolean => Object.keys(draft.tasks).some((k) => documentOfTask(k) === document);

/** What a card document is written from, besides its own cards. */
const writingContext = ({ inputs, documents }: FormDraft): string =>
  JSON.stringify([documents.pitch.current?.text ?? "", documents.pitch.current?.tone ?? "", inputs.genre, inputs.durationSeconds, inputs.language, documents.style.current]);

/** The state a writing is asked from: what it would overwrite and what it reads. Recorded with the task, compared at its return.
 * For one card, the other cards may change meanwhile. */
export function taskBase(draft: FormDraft, key: string, kind: TaskKind): string {
  if (kind === "idea") return fingerprint(draft.inputs.idea, draft.inputs.genre);
  if (key === "pitch") return fingerprint(String(draft.documents.pitch.revision), draft.inputs.idea);
  if (key === "music") return fingerprint(String(draft.documents.music.revision), musicSource(draft));
  if (key === "review") return reviewSource(draft);
  if (key === "style") return fingerprint(String(draft.documents.style.revision), draft.documents.pitch.current?.text ?? "");
  if (key === "sequence") {
    const cast = (draft.documents.cast.current?.cards ?? []).map((c) => ["name", "role", "size", "movement", "weapons", "powers"].map((f) => c.fields[f]));
    return fingerprint(String(draft.documents.sequence.revision), writingContext(draft), JSON.stringify([cast, readSetCards(draft.documents.sets.current)]));
  }
  const document = CARD_DOCUMENTS.find((d) => d === documentOfTask(key))!;
  const doc = draft.documents[document];
  const cardId = key.slice(document.length + 1);
  const context = document === "sets" ? [JSON.stringify(castReadBySets(draft.documents.cast.current?.cards ?? []))]
    : document === "elements" ? [cardSource(draft, document)] : [];
  return fingerprint(cardId ? JSON.stringify(findCard(doc.current, cardId)?.fields ?? null) : String(doc.revision), writingContext(draft), ...context);
}

/** What a finished writing brings, whatever it wrote. A result nothing waits for (cancelled, replaced) is ignored; a result asked
 * from a draft that has changed since never becomes current. */
export function applyTask(draft: FormDraft, runUuid: string, result: unknown): FormDraft {
  const found = Object.entries(draft.tasks).find(([, t]) => t.runUuid === runUuid);
  if (!found) return draft;
  const [key, task] = found;
  draft = seedImpact(draft, key === "review" || key === "music" ? (item) => item.key === key : undefined);
  const done = { ...draft, tasks: withoutTask(draft.tasks, key) };
  if (task.base !== undefined && task.base !== taskBase(draft, key, task.kind)) return discardTask(done, runUuid);
  if (task.kind === "impactStyle") {
    const styleId = obj(result).styleId;
    if (typeof styleId !== "string" || !task.targets?.includes(styleId)) return done;
    const doc = done.documents.style;
    return refreshImpact(withDocument(done, "style", {
      ...doc, current: { source: "bibliotheque", styleId }, previous: doc.current, previousImpact: doc.impact,
      revision: doc.revision + 1,
    }), (item) => item.key === "style");
  }
  if (task.kind === "impactLine") {
    const [action, rawIndex] = task.targets ?? [];
    if (!action || rawIndex === undefined) return done;
    const index = Number(rawIndex);
    if (!Number.isInteger(index) || index < 0) return done;
    const text = obj(result).text;
    const silent = draft.inputs.language === SANS_DIALOGUE;
    if (silent ? text !== null : typeof text !== "string" || !text.trim() || text.length > LINE_TEXT_MAX) return done;
    const next = onSequence(done, (versions) => rewriteLine(versions, action, index, typeof text === "string" ? text.trim() : null));
    return silent ? next : refreshImpact(next, (item) => item.key === lineImpactKey(action, index));
  }
  if (key === "music") {
    const source = task.source ?? musicSource(draft);
    const next = onMusic(done, (doc) => {
      if (task.kind !== "impactMusic") return applyMusic(doc, result, source);
      if (obj(result).intention === "aucune" && doc.current?.intention === "aucune") {
        return { ...doc, current: { ...doc.current, source }, previous: doc.current, revision: doc.revision + 1, sources: { _: source } };
      }
      const direction = applyMusic({ ...doc, current: { intention: "discrete", byHand: false, fr: "", en: "", source } }, result, source);
      return direction.current?.fr ? { ...direction, previous: doc.current } : doc;
    });
    return next === done ? done : refreshImpact(next, (item) => item.key === "music");
  }
  if (key === "review") {
    const model = applyReview(result, task.base ?? reviewSource(draft));
    if (!model) return done;
    const doc = done.documents.review;
    const { previousImpact: _prior, ...version } = doc;
    return refreshImpact(withDocument(done, "review", {
      ...version, current: { ...doc.current, model }, previous: doc.current, ...(doc.impact ? { previousImpact: doc.impact } : {}),
      revision: doc.revision + 1, sources: { _: model.source },
    }), (item) => item.key === "review");
  }
  if (key === "pitch") return applyPitchTask(draft, runUuid, result);
  if (key === "sequence") return seedImpact(onSequence(done, (v) => {
    if (task.impactKey?.startsWith("piece:") && readOutput(result).pieces.length !== 1) return v;
    return applySequence(v, result, { targets: task.targets, source: task.source ?? "", idPrefix: runUuid.slice(0, 8) });
  }));
  const document = CARD_DOCUMENTS.find((d) => d === documentOfTask(key));
  if (!document) return done;
  const cardId = key.slice(document.length + 1) || undefined;
  if (task.impactKey && cardId) {
    const cards = document === "elements" ? elementCards(draft.documents.elements.current) : draft.documents[document].current?.cards ?? [];
    const rank = cards.findIndex((card) => card.id === cardId) + 1;
    const answer = obj(result).cards;
    if (!rank || !Array.isArray(answer) || answer.length !== 1 || obj(answer[0]).number !== rank) return done;
  }
  const writing = { cardId, source: task.source ?? "", idPrefix: runUuid.slice(0, 8), acceptSource: Boolean(task.impactKey) };
  const next = onCards(done, document, (v, spec) => document === "elements"
    ? applyElements(v, result, draft.documents.sequence.current, { ...writing, refresh: task.kind === "cards", extrasOnly: task.impactKey === `elements:${EXTRAS_ID}` })
    : applyCards(v, spec, result, writing));
  const searched = key === "elements" && !task.impactKey;
  return next === done ? done : refreshImpact(next, (item) => (item.kind === "elements" && searched)
    || (item.kind === "card" && item.document === document && (!cardId || item.id === cardId) && (!task.impactKey || task.impactKey === item.key)));
}

const discardTask = (draft: FormDraft, runUuid: string): FormDraft => ({ ...draft, discarded: [...draft.discarded, runUuid].slice(-DISCARDED_KEPT) });

export type PitchResult = { pitch: string; additions: { ingredient: string; added: string }[]; tone: string; title: string };

/** What a finished writing brings: a new idea in the field, or a new version of the pitch. A result whose task is no longer the
 * pending one (cancelled, replaced) is ignored. */
export function applyPitchTask(draft: FormDraft, runUuid: string, result: unknown): FormDraft {
  const task = draft.tasks.pitch;
  if (task?.runUuid !== runUuid) return draft;
  const done = { ...draft, tasks: withoutTask(draft.tasks, "pitch") };
  if (task.kind === "idea") {
    const idea = str(obj(result).idea, IDEA_MAX).trim();
    if (!idea) return done;
    return { ...done, inputs: { ...done.inputs, idea, proposedIdeas: [...done.inputs.proposedIdeas, idea].slice(-IDEES_RETENUES) } };
  }
  const r = result as PitchResult;
  const doc = done.documents.pitch;
  const before = doc.current;
  // A new proposal keeps the tone and title the user typed; a change they asked for may move them.
  const keepTone = task.kind === "pitch" && before?.toneByHand === true;
  const keepTitle = task.kind === "pitch" && before?.titleByHand === true;
  const current = readPitchValue({
    text: str(r.pitch, PITCH_MAX_LENGTH).trim(),
    // After a requested change, the former additions the pitch still says are kept even if the model dropped them.
    additions: task.kind === "revision" && before ? keptAdditions(before.additions, Array.isArray(r.additions) ? r.additions : [], str(r.pitch, PITCH_MAX_LENGTH)) : r.additions,
    tone: keepTone ? before.tone : str(r.tone, TONE_MAX).trim(),
    title: keepTitle ? before.title : str(r.title, TITLE_MAX).trim(),
    byHand: false,
    toneByHand: keepTone,
    titleByHand: keepTitle,
  })!;
  const previous = before?.text.trim() ? before : doc.previous;
  return withDocument(done, "pitch", { ...doc, current, previous, revision: doc.revision + 1 });
}

// --- validation --------------------------------------------------------------

export function pitchProblem(draft: FormDraft): string | null {
  if (draft.tasks.pitch) return "Le scénariste écrit encore.";
  const length = draft.documents.pitch.current?.text.trim().length ?? 0;
  if (length < PITCH_MIN_LENGTH) return "Fais proposer un pitch, ou écris le tien.";
  return length > PITCH_MAX_LENGTH ? `Le pitch fait au plus ${PITCH_MAX_LENGTH} caractères.` : null;
}

export function styleProblem(draft: FormDraft, usable: (id: string) => boolean): string | null {
  if (!isValidated(draft.documents.pitch)) return "Valide d'abord ton pitch.";
  return styleComplet(draft.documents.style.current, usable) ? null : "Choisis un style, ou écris le tien.";
}

export function cardStepProblem(draft: FormDraft, document: CardDocument): string | null {
  if (isWriting(draft, document)) return "Le scénariste écrit encore.";
  if (!isReachable(draft, document)) return "Valide d'abord les étapes précédentes.";
  return document === "elements" ? elementsProblem(draft.documents.elements.current) : cardsProblem(CARD_SPECS[document], draft.documents[document].current);
}

export function sequenceStepProblem(draft: FormDraft): string | null {
  if (isWriting(draft, "sequence")) return "Le scénariste écrit encore.";
  if (!isReachable(draft, "sequence")) return "Valide d'abord les étapes précédentes.";
  return sequenceProblem(draft.documents.sequence.current);
}

export function musicStepProblem(draft: FormDraft): string | null {
  if (isWriting(draft, "music")) return "La direction musicale est en cours de rédaction.";
  if (!isReachable(draft, "music")) return "Valide d’abord les étapes précédentes.";
  return musicProblem(draft.documents.music.current);
}

export const projectName = (draft: FormDraft): string => draft.documents.pitch.current?.title.trim() || UNTITLED;

/** The project's design as the form states it (raw: `validerConception` checks it). Written only once the style is validated. */
export function designFromDraft(draft: FormDraft): Record<string, unknown> {
  const { inputs, documents } = draft;
  const pitch = documents.pitch.current;
  const genreTon = [inputs.genre.trim(), pitch?.tone.trim()].filter(Boolean).join(" · ").slice(0, GENRE_TONE_MAX);
  return {
    genres: [],
    dureeSecondes: inputs.durationSeconds,
    rythme: RYTHME_PAR_DEFAUT,
    dureeChoisie: true,
    langue: inputs.language,
    langueChoisie: true,
    style: documents.style.current ?? undefined,
    ...(isValidated(documents.music) ? musicForProduction(documents.music.current).design : {}),
    ...(pitch?.text.trim() ? { pitch: { texte: pitch.text.trim(), ...(genreTon ? { genreTon } : {}) } } : {}),
  };
}
