import { normalizeName } from "../assets/asset-name";
import { slugifyCode } from "../assets/assetCode";
import { DUREE_GENERATION_MAX, DUREE_GENERATION_MIN } from "../clips/clip-checks";
import { readImpactStamp, type ImpactStamp } from "./impact-stamp";

/** The sequence of the film form: a screenplay of visible and audible actions, grouped by scenes and cut into pieces of 4 to 10 s
 * (one piece is one plan to shoot). Stored nested (scene → pieces → actions), so that a piece always covers a contiguous run of
 * actions and no action is ever lost or told twice. Pure: the draft (draft.ts) gives the document its revision. */

export const PIECE_MIN_SECONDS = DUREE_GENERATION_MIN;
export const PIECE_MAX_SECONDS = DUREE_GENERATION_MAX;
const SCENES_MAX = 12;
export const PIECES_MAX = 48;
const ACTIONS_MAX = 20;
const LINES_MAX = 6;
export const TITLE_MAX_LENGTH = 80;
export const SET_MAX = 120;
export const AMBIANCE_MAX = 300;
export const ACTION_MAX = 600;
export const LINE_NAME_MAX = 60;
export const LINE_TEXT_MAX = 300;
export const START_MAX = 600;
export const DIRECTIVE_MAX = 400;
export const VOICE_OVER_NAME = "voix off";
const NOTE_MAX = 240;
const NOTES_MAX = 12;
const NEW_PIECE_SECONDS = 6;

type Link = "coupe" | "suite";
export type SequenceLine = { name: string; text: string; impact?: ImpactStamp };
export type SequenceAction = { id: string; text: string; lines: SequenceLine[] };
export type SequencePiece = {
  id: string;
  /** Unique in the film: it becomes the plan's title. */
  title: string;
  seconds: number;
  /** How it links to the piece before; the first piece of a scene is always a cut. */
  link: Link;
  /** « Au départ »: where everyone is when the piece opens. Only used after a cut. */
  start: string;
  /** The author's directive for this piece, sent verbatim with the plan. */
  directive: string;
  /** Characters seen in the piece, besides those named in its actions and lines. */
  cast: string[];
  /** Fingerprint of the sources it was written from (P14). */
  source: string;
  impact?: ImpactStamp;
  actions: SequenceAction[];
};
/** `set`: the name of a set card, or the place in words. */
export type SequenceScene = { id: string; title: string; set: string; ambiance: string; pieces: SequencePiece[] };

type SequenceReport = { notes: string[]; added: string[]; changed: string[]; removed: string[] };

export type SequenceValue = {
  scenes: SequenceScene[];
  source: string;
  impact?: ImpactStamp;
  /** The user typed in this version: further typing stays in it. */
  byHand: boolean;
  report: SequenceReport | null;
};

/** The current sequence and the one before the last writing, or the last change of structure. */
export type SequenceVersions = { current: SequenceValue | null; previous: SequenceValue | null };

export type SetCard = { name: string; appearance: string; light: string; landmarks: string };

// --- small readers -----------------------------------------------------------

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
const strings = (v: unknown, max: number): string[] => list(v).filter((x): x is string => typeof x === "string").map((x) => x.slice(0, max));
const oneLine = (v: unknown, max: number): string => str(v, max * 2).replace(/\s+/g, " ").trim().slice(0, max);

const clampSeconds = (v: unknown): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(PIECE_MAX_SECONDS, Math.max(PIECE_MIN_SECONDS, n)) : NEW_PIECE_SECONDS;
};

/** Case, accents, punctuation and a leading article aside: « Le Toit gelé » and « toit gelé » are the same place. */
export const nameKey = (name: string): string => slugifyCode(name.trim().replace(/^(?:l['’]|(?:le|la|les|un|une)\s+)/i, "")) || name.trim().toLowerCase();

export const isVoiceOverSpeaker = (name: string): boolean => nameKey(name) === "voix_off";

/** The set cards of the draft (lot 4), read through the contract; [] while there are none. */
export function readSetCards(value: unknown): SetCard[] {
  return list(obj(value).cards)
    .map((c) => obj(obj(c).fields))
    .map((f) => ({ name: oneLine(f.name, SET_MAX), appearance: oneLine(f.appearance, 800), light: oneLine(f.light, 300), landmarks: oneLine(f.landmarks, 400) }))
    .filter((s) => s.name)
    .slice(0, 4);
}

export function matchingSets<T extends { name: string }>(set: string, sets: readonly T[]): T[] {
  const exact = normalizeName(set);
  if (!exact) return [];
  const exactMatches = sets.filter((candidate) => normalizeName(candidate.name) === exact);
  if (exactMatches.length) return exactMatches;
  const loose = nameKey(set);
  return loose ? sets.filter((candidate) => nameKey(candidate.name) === loose) : [];
}

export function findSet<T extends { name: string }>(set: string, sets: readonly T[]): T | undefined {
  const matches = matchingSets(set, sets);
  return matches.length === 1 ? matches[0] : undefined;
}

// --- traversal ---------------------------------------------------------------

type PlacedPiece = { scene: SequenceScene; sceneIndex: number; pieceIndex: number; piece: SequencePiece; /** From 1, across the film. */ number: number };

export function placedPieces(value: SequenceValue | null): PlacedPiece[] {
  let number = 0;
  return (value?.scenes ?? []).flatMap((scene, sceneIndex) => scene.pieces.map((piece, pieceIndex) => ({ scene, sceneIndex, pieceIndex, piece, number: ++number })));
}

export const totalSeconds = (value: SequenceValue | null): number => placedPieces(value).reduce((sum, p) => sum + p.piece.seconds, 0);

const allActions = (piece: SequencePiece): string => [piece.start, ...piece.actions.map((a) => a.text)].join(" ");

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether a text names this character (whole word, accents and case aside). */
function namesCharacter(text: string, name: string): boolean {
  const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const wanted = plain(name).trim();
  return wanted !== "" && new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(wanted)}(?![\\p{L}\\p{N}])`, "u").test(plain(text));
}

/** The characters of a piece: those its actions name or who speak in it, and those the cast lists. In the order of `characters`;
 * a name that is no longer a character is left out. */
export function pieceCharacters(piece: SequencePiece, characters: readonly string[]): { name: string; implied: boolean; present: boolean }[] {
  const text = allActions(piece);
  const speakers = new Set(piece.actions.flatMap((a) => a.lines.map((l) => nameKey(l.name))));
  const listed = new Set(piece.cast.map(nameKey));
  return characters.map((name) => {
    const implied = speakers.has(nameKey(name)) || namesCharacter(text, name);
    return { name, implied, present: implied || listed.has(nameKey(name)) };
  });
}

// --- reading -----------------------------------------------------------------

function readLine(v: unknown): SequenceLine {
  const o = obj(v);
  const impact = readImpactStamp(o.impact);
  return { name: str(o.name, LINE_NAME_MAX), text: str(o.text, LINE_TEXT_MAX), ...(impact ? { impact } : {}) };
}

const readActions = (v: unknown): SequenceAction[] =>
  list(v)
    .map(obj)
    .filter((a) => typeof a.id === "string" && a.id)
    .map((a) => ({ id: str(a.id, 40), text: str(a.text, ACTION_MAX), lines: list(a.lines).map(readLine).slice(0, LINES_MAX) }))
    .slice(0, ACTIONS_MAX);

function readPiece(v: unknown): SequencePiece | null {
  const o = obj(v);
  const impact = readImpactStamp(o.impact);
  const id = str(o.id, 40);
  if (!id) return null;
  return {
    id,
    title: str(o.title, TITLE_MAX_LENGTH),
    seconds: clampSeconds(o.seconds),
    link: o.link === "suite" ? "suite" : "coupe",
    start: str(o.start, START_MAX),
    directive: str(o.directive, DIRECTIVE_MAX),
    cast: strings(o.cast, LINE_NAME_MAX).slice(0, 8),
    source: str(o.source, 40),
    ...(impact ? { impact } : {}),
    actions: readActions(o.actions),
  };
}

/** The first piece of a scene is a cut (a scene opens its own moment). */
const withSceneCuts = (scenes: SequenceScene[]): SequenceScene[] =>
  scenes.map((s) => (s.pieces[0] && s.pieces[0].link !== "coupe" ? { ...s, pieces: [{ ...s.pieces[0], link: "coupe" }, ...s.pieces.slice(1)] } : s));

/** Tolerant reading of a stored sequence; null when there is none. */
export function readSequence(v: unknown): SequenceValue | null {
  if (!Array.isArray(obj(v).scenes)) return null;
  const o = obj(v);
  const seen = new Set<string>();
  const fresh = (id: string) => !seen.has(id) && Boolean(seen.add(id));
  const scenes = list(o.scenes)
    .flatMap((raw): SequenceScene[] => {
      const s = obj(raw);
      const id = str(s.id, 40);
      if (!id || !fresh(id)) return [];
      const pieces = list(s.pieces)
        .map(readPiece)
        .filter((p): p is SequencePiece => p != null && fresh(p.id))
        .map((p) => ({ ...p, actions: p.actions.filter((a) => fresh(a.id)) }));
      return [{ id, title: str(s.title, TITLE_MAX_LENGTH), set: str(s.set, SET_MAX), ambiance: str(s.ambiance, AMBIANCE_MAX), pieces }];
    })
    .slice(0, SCENES_MAX);
  const r = o.report ? obj(o.report) : null;
  const report = r ? { notes: strings(r.notes, NOTE_MAX), added: strings(r.added, 80), changed: strings(r.changed, 80), removed: strings(r.removed, 80) } : null;
  const impact = readImpactStamp(o.impact);
  return { scenes: withSceneCuts(scenes), source: str(o.source, 40), byHand: o.byHand === true, report, ...(impact ? { impact } : {}) };
}

/** The sources of the current sequence, as the document keeps them (`_`: the whole of it). */
export const sequenceSources = (value: SequenceValue | null): Record<string, string> =>
  value ? { _: value.source, ...Object.fromEntries(placedPieces(value).map((p) => [p.piece.id, p.piece.source])) } : {};

// --- hand edits --------------------------------------------------------------

/** What the user changes by hand. The screen chooses the ids of what it adds, so that its next changes find it on the server. */
export type SequenceEdit =
  | { kind: "scene"; scene: string; patch: Partial<Pick<SequenceScene, "title" | "set" | "ambiance">> }
  | { kind: "piece"; piece: string; patch: Partial<Pick<SequencePiece, "title" | "seconds" | "link" | "start" | "directive">> }
  | { kind: "pieceCast"; piece: string; name: string; present: boolean }
  | { kind: "action"; action: string; text: string }
  | { kind: "actionAdd"; piece: string; id: string }
  | { kind: "actionRemove"; action: string }
  | { kind: "lineAdd"; action: string; name: string }
  | { kind: "line"; action: string; index: number; patch: Partial<SequenceLine> }
  | { kind: "lineRemove"; action: string; index: number }
  | { kind: "sceneAdd"; id: string }
  | { kind: "pieceAdd"; scene: string; id: string }
  | { kind: "pieceRemove"; piece: string }
  /** The piece gives its last action to the next one, or takes the next one's first action. */
  | { kind: "boundary"; piece: string; move: "give" | "take" }
  /** A new piece starts at this action. */
  | { kind: "split"; action: string; id: string }
  /** The action goes to another scene: at the start of a later one, at the end of an earlier one. */
  | { kind: "actionMove"; action: string; scene: string }
  /** The next piece of the scene joins this one. */
  | { kind: "merge"; piece: string };

/** Edits that remove or move things: the sequence as it was stays one step back. */
const STRUCTURAL: readonly SequenceEdit["kind"][] = ["actionRemove", "lineRemove", "pieceRemove", "boundary", "split", "merge", "actionMove"];

const EMPTY: SequenceValue = { scenes: [], source: "", byHand: true, report: null };

/** `title`, or `title (2)`… so that it is not already taken. */
export function uniqueTitle(title: string, taken: readonly string[]): string {
  const used = new Set(taken.map((t) => t.trim().toLowerCase()));
  const base = title.trim().slice(0, TITLE_MAX_LENGTH - 5) || "Sans titre";
  let candidate = title.trim() && !used.has(title.trim().toLowerCase()) ? title.trim() : base;
  for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${base} (${n})`;
  return candidate;
}

const pieceTitles = (scenes: SequenceScene[]) => scenes.flatMap((s) => s.pieces.map((p) => p.title));

const newPiece = (id: string, title: string, source: string, actions: SequenceAction[]): SequencePiece => ({
  id,
  title,
  seconds: NEW_PIECE_SECONDS,
  link: "coupe",
  start: "",
  directive: "",
  cast: [],
  source,
  actions,
});

const emptyAction = (id: string): SequenceAction => ({ id, text: "", lines: [] });

/** Replaces the pieces of the scene holding `pieceId`; the same list when `change` returns null. */
function onScenePieces(scenes: SequenceScene[], pieceId: string, change: (pieces: SequencePiece[], at: number) => SequencePiece[] | null): SequenceScene[] {
  const scene = scenes.find((s) => s.pieces.some((p) => p.id === pieceId));
  if (!scene) return scenes;
  const pieces = change(scene.pieces, scene.pieces.findIndex((p) => p.id === pieceId));
  return pieces ? scenes.map((s) => (s === scene ? { ...s, pieces } : s)) : scenes;
}

const onPiece = (scenes: SequenceScene[], pieceId: string, change: (piece: SequencePiece) => SequencePiece | null): SequenceScene[] =>
  onScenePieces(scenes, pieceId, (pieces, at) => {
    const next = change(pieces[at]!);
    return next ? pieces.map((p, i) => (i === at ? next : p)) : null;
  });

const pieceOfAction = (scenes: SequenceScene[], actionId: string) => scenes.flatMap((s) => s.pieces).find((p) => p.actions.some((a) => a.id === actionId));

function onAction(scenes: SequenceScene[], actionId: string, change: (a: SequenceAction) => SequenceAction | null): SequenceScene[] {
  const piece = pieceOfAction(scenes, actionId);
  if (!piece) return scenes;
  return onPiece(scenes, piece.id, (p) => {
    const at = p.actions.findIndex((a) => a.id === actionId);
    const next = change(p.actions[at]!);
    return next ? { ...p, actions: p.actions.map((a, i) => (i === at ? next : a)) } : null;
  });
}

const sameFields = <T extends object>(before: T, patch: Partial<T>): boolean => Object.entries(patch).every(([k, v]) => (before as Record<string, unknown>)[k] === v);

const without = (scenes: SequenceScene[]): SequenceScene[] => scenes.filter((s) => s.pieces.length);

function applyToScenes(scenes: SequenceScene[], edit: SequenceEdit, source: string): SequenceScene[] {
  switch (edit.kind) {
    case "scene": {
      const scene = scenes.find((s) => s.id === edit.scene);
      if (!scene || sameFields(scene, edit.patch)) return scenes;
      return scenes.map((s) => (s === scene ? { ...s, ...edit.patch } : s));
    }
    case "piece":
      return onPiece(scenes, edit.piece, (p) => {
        const patch = { ...edit.patch, ...(edit.patch.seconds === undefined ? {} : { seconds: clampSeconds(edit.patch.seconds) }) };
        return sameFields(p, patch) ? null : { ...p, ...patch };
      });
    case "pieceCast":
      return onPiece(scenes, edit.piece, (p) => {
        const key = nameKey(edit.name);
        const listed = p.cast.some((n) => nameKey(n) === key);
        if (listed === edit.present) return null;
        return { ...p, cast: edit.present ? [...p.cast, edit.name] : p.cast.filter((n) => nameKey(n) !== key) };
      });
    case "action":
      return onAction(scenes, edit.action, (a) => (a.text === edit.text ? null : { ...a, text: edit.text.slice(0, ACTION_MAX) }));
    case "actionAdd":
      if (pieceOfAction(scenes, edit.id)) return scenes;
      return onPiece(scenes, edit.piece, (p) => (p.actions.length >= ACTIONS_MAX ? null : { ...p, actions: [...p.actions, emptyAction(edit.id)] }));
    case "actionRemove": {
      const piece = pieceOfAction(scenes, edit.action);
      if (!piece) return scenes;
      // A piece without any action disappears, and a scene without any piece with it.
      if (piece.actions.length === 1) return without(onScenePieces(scenes, piece.id, (pieces) => pieces.filter((p) => p.id !== piece.id)));
      return onPiece(scenes, piece.id, (p) => ({ ...p, actions: p.actions.filter((a) => a.id !== edit.action) }));
    }
    case "lineAdd":
      return onAction(scenes, edit.action, (a) => (a.lines.length >= LINES_MAX ? null : { ...a, lines: [...a.lines, { name: edit.name.slice(0, LINE_NAME_MAX), text: "" }] }));
    case "line":
      return onAction(scenes, edit.action, (a) => {
        const line = a.lines[edit.index];
        if (!line || sameFields(line, edit.patch)) return null;
        return { ...a, lines: a.lines.map((l) => (l === line ? readLine({ ...l, ...edit.patch }) : l)) };
      });
    case "lineRemove":
      return onAction(scenes, edit.action, (a) => (a.lines[edit.index] ? { ...a, lines: a.lines.filter((_, i) => i !== edit.index) } : null));
    case "sceneAdd": {
      if (scenes.length >= SCENES_MAX || scenes.some((s) => s.id === edit.id)) return scenes;
      const piece = newPiece(`${edit.id}-p`, uniqueTitle("Nouveau morceau", pieceTitles(scenes)), source, [emptyAction(`${edit.id}-a`)]);
      return [...scenes, { id: edit.id, title: uniqueTitle("Nouvelle scène", scenes.map((s) => s.title)), set: "", ambiance: "", pieces: [piece] }];
    }
    case "pieceAdd": {
      const scene = scenes.find((s) => s.id === edit.scene);
      if (!scene || pieceTitles(scenes).length >= PIECES_MAX || scenes.some((s) => s.pieces.some((p) => p.id === edit.id))) return scenes;
      const piece = newPiece(edit.id, uniqueTitle("Nouveau morceau", pieceTitles(scenes)), source, [emptyAction(`${edit.id}-a`)]);
      return scenes.map((s) => (s === scene ? { ...s, pieces: [...s.pieces, piece] } : s));
    }
    case "pieceRemove":
      return without(onScenePieces(scenes, edit.piece, (pieces) => pieces.filter((p) => p.id !== edit.piece)));
    case "boundary":
      return onScenePieces(scenes, edit.piece, (pieces, at) => {
        const here = pieces[at]!;
        const next = pieces[at + 1];
        if (!next) return null;
        const giving = edit.move === "give";
        const from = giving ? here : next;
        const to = giving ? next : here;
        // A piece keeps at least one action (merging is its own gesture).
        if (from.actions.length < 2 || to.actions.length >= ACTIONS_MAX) return null;
        const moved = giving ? here.actions.at(-1)! : next.actions[0]!;
        const left = giving ? { ...here, actions: here.actions.slice(0, -1) } : { ...here, actions: [...here.actions, moved] };
        const right = giving ? { ...next, actions: [moved, ...next.actions] } : { ...next, actions: next.actions.slice(1) };
        return pieces.map((p, i) => (i === at ? left : i === at + 1 ? right : p));
      });
    case "split": {
      const piece = pieceOfAction(scenes, edit.action);
      if (!piece || pieceTitles(scenes).length >= PIECES_MAX || scenes.some((s) => s.pieces.some((p) => p.id === edit.id))) return scenes;
      const cut = piece.actions.findIndex((a) => a.id === edit.action);
      if (cut < 1) return scenes;
      const share = cut / piece.actions.length;
      const first = clampSeconds(piece.seconds * share);
      const second: SequencePiece = {
        ...newPiece(edit.id, uniqueTitle(`${piece.title.trim() || "Morceau"} (suite)`, pieceTitles(scenes)), piece.source, piece.actions.slice(cut)),
        seconds: clampSeconds(piece.seconds * (1 - share)),
        link: "suite",
        cast: piece.cast,
      };
      return onScenePieces(scenes, piece.id, (pieces, at) => [...pieces.slice(0, at), { ...piece, seconds: first, actions: piece.actions.slice(0, cut) }, second, ...pieces.slice(at + 1)]);
    }
    case "actionMove": {
      const from = pieceOfAction(scenes, edit.action);
      const source = scenes.findIndex((s) => s.pieces.some((p) => p === from));
      const target = scenes.findIndex((s) => s.id === edit.scene);
      if (!from || target < 0 || target === source) return scenes;
      const later = target > source;
      const to = later ? scenes[target]!.pieces[0] : scenes[target]!.pieces.at(-1);
      if (!to || to.actions.length >= ACTIONS_MAX) return scenes;
      const moved = from.actions.find((a) => a.id === edit.action)!;
      const added = onPiece(scenes, to.id, (p) => ({ ...p, actions: later ? [moved, ...p.actions] : [...p.actions, moved] }));
      // A piece left without any action disappears, and a scene without any piece with it.
      if (from.actions.length === 1) return without(onScenePieces(added, from.id, (pieces) => pieces.filter((p) => p.id !== from.id)));
      return onPiece(added, from.id, (p) => ({ ...p, actions: p.actions.filter((a) => a.id !== edit.action) }));
    }
    case "merge":
      return onScenePieces(scenes, edit.piece, (pieces, at) => {
        const here = pieces[at]!;
        const next = pieces[at + 1];
        if (!next || here.actions.length + next.actions.length > ACTIONS_MAX) return null;
        const merged: SequencePiece = {
          ...here,
          seconds: clampSeconds(here.seconds + next.seconds),
          directive: [here.directive.trim(), next.directive.trim()].filter(Boolean).join(" ").slice(0, DIRECTIVE_MAX),
          cast: [...new Set([...here.cast, ...next.cast])],
          actions: [...here.actions, ...next.actions],
        };
        return [...pieces.slice(0, at), merged, ...pieces.slice(at + 2)];
      });
  }
}

/** A change made by hand. Typing in a written version opens ONE hand-made version (going back returns to it as it was), then keeps
 * writing in it; a removal or a moved boundary keeps the sequence as it was one step back. The same object when nothing changes. */
export function editSequence(v: SequenceVersions, edit: SequenceEdit, source: string): SequenceVersions {
  const before = v.current ?? { ...EMPTY, source };
  const scenes = applyToScenes(before.scenes, edit, before.source || source);
  if (scenes === before.scenes) return v;
  const keep = before.scenes.length > 0 && (!before.byHand || STRUCTURAL.includes(edit.kind));
  return { current: { ...before, scenes: withSceneCuts(scenes), byHand: true, report: null }, previous: keep ? before : v.previous };
}

export const canRevertSequence = (v: SequenceVersions): boolean => v.previous != null && v.previous.scenes.length > 0;

/** A swap: going back twice returns to where one was. */
export const revertSequence = (v: SequenceVersions): SequenceVersions => (canRevertSequence(v) ? { current: v.previous, previous: v.current } : v);

// --- the model's writing -----------------------------------------------------

type OutputAction = { id: string; text: string; lines: SequenceLine[] };
type OutputScene = { title: string; set: string; ambiance: string; actions: OutputAction[] };
type OutputPiece = { title: string; number: number; scene: number; fromAction: string; toAction: string; seconds: number; link: Link; start: string; cast: string[] };
export type SequenceOutput = { scenes: OutputScene[]; pieces: OutputPiece[]; changes: string[] };

const unquoted = (text: string): string => text.replace(/^[\s«"“]+|[\s»"”]+$/g, "");

/** The model's answer (agents/skills/form-sequence), read tolerantly. */
export function readOutput(result: unknown): SequenceOutput {
  const o = obj(result);
  const scenes = list(o.scenes)
    .map(obj)
    .map((s) => ({
      title: oneLine(s.title, TITLE_MAX_LENGTH),
      set: oneLine(s.set, SET_MAX),
      ambiance: oneLine(s.ambiance, AMBIANCE_MAX),
      actions: list(s.actions)
        .map(obj)
        .map((a) => ({
          id: oneLine(a.id, 20),
          text: oneLine(a.text, ACTION_MAX),
          lines: list(a.lines)
            .map(obj)
            .map((l) => ({ name: oneLine(l.name, LINE_NAME_MAX), text: unquoted(oneLine(l.text, LINE_TEXT_MAX)) }))
            .filter((l) => l.name && l.text)
            .slice(0, LINES_MAX),
        }))
        .filter((a) => a.text || a.lines.length),
    }))
    .slice(0, SCENES_MAX);
  const pieces = list(o.pieces)
    .map(obj)
    .map((p) => ({
      title: oneLine(p.title, TITLE_MAX_LENGTH),
      number: Number(p.number) || 0,
      scene: Number(p.scene) || 0,
      fromAction: oneLine(p.fromAction, 20),
      toAction: oneLine(p.toAction, 20),
      seconds: Math.round(Number(p.seconds) || 0),
      link: p.link === "suite" ? ("suite" as const) : ("coupe" as const),
      start: oneLine(p.start, START_MAX),
      cast: strings(p.cast, LINE_NAME_MAX).map((n) => n.trim()).filter(Boolean),
    }))
    .slice(0, PIECES_MAX);
  return { scenes, pieces, changes: strings(o.changes, NOTE_MAX).map((n) => n.trim()).filter(Boolean).slice(0, NOTES_MAX) };
}

type AssembledPiece = { proposed: OutputPiece; actions: OutputAction[] };
type AssembledScene = { scene: OutputScene; pieces: AssembledPiece[] };

/** Puts each scene's actions into its pieces. Whatever the boundaries proposed, every action ends in exactly one piece, in order: an
 * action no piece covers joins the one before it; `repaired` says the proposal did not fit (the checks send it back first). */
function assemble(output: SequenceOutput): { scenes: AssembledScene[]; repaired: boolean } {
  let repaired = output.pieces.some((p) => p.scene < 1 || p.scene > output.scenes.length);
  const scenes = output.scenes.map((scene, i) => {
    const at = new Map(scene.actions.map((a, k) => [a.id, k]));
    const own = output.pieces.filter((p) => p.scene === i + 1);
    const starts: { proposed: OutputPiece; from: number }[] = [];
    let next = 0;
    for (const proposed of own) {
      const from = at.get(proposed.fromAction);
      const to = at.get(proposed.toAction);
      if (from !== next || to === undefined || to < from) repaired = true;
      const start = Math.max(next, from ?? next);
      if (start >= scene.actions.length) {
        repaired = true;
        continue;
      }
      starts.push({ proposed, from: starts.length ? start : 0 });
      next = Math.max(start, to ?? start) + 1;
    }
    if (next !== scene.actions.length) repaired = true;
    if (!starts.length && scene.actions.length) {
      repaired = true;
      starts.push({ proposed: { title: scene.title, number: 0, scene: i + 1, fromAction: "", toAction: "", seconds: PIECE_MAX_SECONDS, link: "coupe", start: "", cast: [] }, from: 0 });
    }
    const pieces = starts.map((s, k) => ({ proposed: s.proposed, actions: scene.actions.slice(s.from, starts[k + 1]?.from) }));
    return { scene, pieces };
  });
  return { scenes: scenes.filter((s) => s.pieces.length), repaired };
}

export type SequenceWriting = {
  /** The pieces asked to be rewritten; otherwise the whole sequence. */
  targets?: string[];
  /** Fingerprint of the sources the writing was asked with. */
  source: string;
  /** Prefix of the new ids (unique per writing). */
  idPrefix: string;
};

const REPAIRED_NOTE = "Les limites des morceaux proposées ne tombaient pas juste : le code a rattaché chaque action à un morceau. Relis le découpage.";

const content = (p: SequencePiece): string => JSON.stringify([p.title, p.seconds, p.link, p.start, p.actions.map((a) => [a.text, a.lines.map(({ name, text }) => [name, text])])]);

/** Builds the stored pieces of a writing, giving their ids. */
function builder(writing: SequenceWriting, taken: { titles: string[] }) {
  let pieces = 0;
  let actions = 0;
  return (assembled: AssembledPiece, kept: SequencePiece | undefined): SequencePiece => {
    const { proposed } = assembled;
    const title = uniqueTitle(proposed.title || kept?.title || "Morceau", taken.titles);
    taken.titles.push(title);
    return {
      id: kept?.id ?? `${writing.idPrefix}-p${++pieces}`,
      title,
      seconds: clampSeconds(proposed.seconds),
      link: proposed.link,
      start: proposed.link === "coupe" ? proposed.start : "",
      directive: kept?.directive ?? "",
      cast: proposed.cast,
      source: writing.source,
      actions: assembled.actions.map((a) => ({ id: `${writing.idPrefix}-a${++actions}`, text: a.text, lines: a.lines })),
    };
  };
}

const lostDirective = (p: SequencePiece): string => `Consigne perdue avec le morceau « ${p.title} » : « ${p.directive.trim()} ».`.slice(0, NOTE_MAX);

/** A new version of the whole sequence. A piece is recognised by its number in the request, else by its title: it keeps its id and the
 * author's directive. */
function applyWhole(v: SequenceVersions, output: SequenceOutput, writing: SequenceWriting): SequenceVersions {
  const { scenes: assembled, repaired } = assemble(output);
  if (!assembled.length) return v;
  const old = placedPieces(v.current);
  const taken = new Set<string>();
  const proposed = assembled.flatMap((s) => s.pieces);
  const matches = new Map<AssembledPiece, SequencePiece>();
  const claim = (p: AssembledPiece, found: SequencePiece | undefined) => {
    if (!found || taken.has(found.id) || matches.has(p)) return;
    taken.add(found.id);
    matches.set(p, found);
  };
  for (const p of proposed) claim(p, old.find((o) => !taken.has(o.piece.id) && o.piece.title.trim().toLowerCase() === p.proposed.title.toLowerCase())?.piece);
  for (const p of proposed) claim(p, old[p.proposed.number - 1]?.piece);

  const build = builder(writing, { titles: [] });
  const added: string[] = [];
  const changed: string[] = [];
  const sceneTitles: string[] = [];
  const scenes = assembled.map((s, i): SequenceScene => {
    const title = uniqueTitle(s.scene.title || `Scène ${i + 1}`, sceneTitles);
    sceneTitles.push(title);
    const pieces = s.pieces.map((p) => {
      const kept = matches.get(p);
      const piece = build(p, kept);
      if (!kept) added.push(piece.id);
      else if (content(kept) !== content(piece)) changed.push(piece.id);
      return piece;
    });
    return { id: `${writing.idPrefix}-s${i + 1}`, title, set: s.scene.set, ambiance: s.scene.ambiance, pieces };
  });

  const gone = old.map((o) => o.piece).filter((p) => !taken.has(p.id));
  const replaces = old.length > 0;
  const notes = [...(repaired ? [REPAIRED_NOTE] : []), ...output.changes, ...gone.filter((p) => p.directive.trim()).map(lostDirective)];
  const report: SequenceReport = replaces ? { notes, added, changed, removed: gone.map((p) => p.title) } : { notes, added: [], changed: [], removed: [] };
  return {
    current: { scenes: withSceneCuts(scenes), source: writing.source, byHand: false, report: report.notes.length || replaces ? report : null },
    previous: replaces ? v.current : v.previous,
  };
}

/** The rewriting of chosen pieces: each returned piece takes the place of the target whose number it carries (several of them when a
 * target was split). A target nothing comes back for stays as it was; the scenes keep their title, place and ambiance. */
function rewrittenTargets(value: SequenceValue, output: SequenceOutput, targets: readonly string[]): Map<string, AssembledPiece[]> {
  const placed = placedPieces(value);
  const wanted = placed.filter((p) => targets.includes(p.piece.id));
  const { scenes, repaired } = assemble(output);
  const replacements = new Map<string, AssembledPiece[]>();
  if (repaired) return replacements;
  for (const p of scenes.flatMap((s) => s.pieces)) {
    const target = wanted.find((w) => w.number === p.proposed.number)?.piece.id;
    if (target) replacements.set(target, [...(replacements.get(target) ?? []), p]);
  }
  return replacements;
}

function applySelected(v: SequenceVersions, output: SequenceOutput, writing: SequenceWriting): SequenceVersions {
  const value = v.current;
  if (!value) return v;
  const replacements = rewrittenTargets(value, output, writing.targets!);
  if (!replacements.size) return v;
  const untouched = placedPieces(value).filter((p) => !replacements.has(p.piece.id));
  const build = builder(writing, { titles: untouched.map((p) => p.piece.title) });
  const added: string[] = [];
  const changed: string[] = [];
  const scenes = value.scenes.map((scene) => ({
    ...scene,
    pieces: scene.pieces.flatMap((old) => {
      const next = replacements.get(old.id);
      if (!next) return [old];
      return next.map((p, i) => {
        const piece = build(p, i === 0 ? old : undefined);
        (i === 0 ? changed : added).push(piece.id);
        return piece;
      });
    }),
  }));
  const missed = placedPieces(value).filter((p) => writing.targets!.includes(p.piece.id) && !replacements.has(p.piece.id));
  const notes = [...output.changes, ...missed.map((p) => `Le morceau « ${p.piece.title} » n'a pas été réécrit.`)];
  return { current: { ...value, scenes: withSceneCuts(scenes), byHand: false, report: { notes, added, changed, removed: [] } }, previous: value };
}

/** What a finished writing brings. An unusable result changes nothing. */
export function applySequence(v: SequenceVersions, result: unknown, writing: SequenceWriting): SequenceVersions {
  const output = readOutput(result);
  if (!output.scenes.some((s) => s.actions.length)) return v;
  return writing.targets ? applySelected(v, output, writing) : applyWhole(v, output, writing);
}

export function rewriteLine(v: SequenceVersions, actionId: string, index: number, text: string | null): SequenceVersions {
  const before = v.current;
  const parent = placedPieces(before).find(({ piece }) => piece.actions.some(({ id, lines }) => id === actionId && lines[index]));
  if (!before || !parent) return v;
  const scenes = before.scenes.map((scene) => scene !== parent.scene ? scene : {
    ...scene,
    pieces: scene.pieces.map((piece) => piece !== parent.piece ? piece : {
      ...piece,
      actions: piece.actions.map((action) => action.id !== actionId ? action : {
        ...action,
        lines: action.lines.flatMap((line, i) => i !== index ? [line] : text === null ? [] : [{ name: line.name, text }]),
      }),
    }),
  });
  return { current: { ...before, scenes, report: null }, previous: before };
}

// --- validation --------------------------------------------------------------

/** Why the sequence cannot be validated yet, or null: only what would make a plan impossible. The rest (duration, stillness, unknown
 * names…) is said as warnings (sequence-checks.ts) and left to the author. */
export function sequenceProblem(value: SequenceValue | null): string | null {
  const placed = placedPieces(value);
  if (!placed.length) return "Fais écrire la séquence, ou ajoute une scène.";
  for (const scene of value!.scenes) {
    if (!scene.title.trim()) return "Chaque scène a besoin d'un titre.";
    if (!scene.set.trim()) return `Scène « ${scene.title.trim()} » : dis où elle se passe.`;
  }
  for (const { piece, number } of placed) {
    const where = `Morceau ${number}`;
    if (!piece.actions.length || piece.actions.some((a) => !a.text.trim())) return `${where} : une action est vide (écris-la ou retire-la).`;
    if (piece.actions.some((a) => a.lines.some((l) => !l.name.trim() || !l.text.trim()))) return `${where} : une réplique est incomplète.`;
  }
  return null;
}
