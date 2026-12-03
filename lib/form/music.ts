import { cleanMusicDirection, estSansMusique } from "../h3ir/music";
import { INTENTIONS_MUSIQUE, MUSIQUE_AUCUNE, type IntentionMusique, type MusiqueConception } from "../projects/design";
import { fingerprint } from "./cards";
import type { FormDraft, Versioned } from "./draft";
import { placedPieces } from "./sequence";
import { readImpactStamp, type ImpactStamp } from "./impact-stamp";

export const SKILL_FORM_MUSIC = "form-music";
export const MUSIC_TEXT_MAX = 500;

type Direction = { fr: string; en: string };
export type MusicValue = Direction & { intention: IntentionMusique; byHand: boolean; source: string; impact?: ImpactStamp };
export type MusicAsk =
  | { kind: "music"; document: "music"; auto?: boolean }
  | { kind: "musicRevision"; document: "music"; change: string };
type MusicDocuments = Versioned<MusicValue>;

function text(value: unknown): string {
  return typeof value === "string" ? value.slice(0, MUSIC_TEXT_MAX) : "";
}

export function readMusic(raw: unknown): MusicValue | null {
  if (!raw || typeof raw !== "object") return null;
  const { intention, byHand, source, fr, en, impact: rawImpact } = raw as Partial<MusicValue>;
  if (!intention || !INTENTIONS_MUSIQUE.includes(intention)) return null;
  const impact = readImpactStamp(rawImpact);
  return { intention, byHand: byHand === true, source: typeof source === "string" ? source : "", fr: intention === "aucune" ? "" : text(fr), en: intention === "aucune" ? "" : text(en), ...(impact ? { impact } : {}) };
}

/** Short narrative cues in film order, without the dialogue or the production directives. */
function musicContext(draft: FormDraft) {
  const { pitch, sequence } = draft.documents;
  const pieces = placedPieces(sequence.current);
  return {
    pitch: pitch.current?.text.trim() ?? "",
    genre: draft.inputs.genre.trim(),
    ton: pitch.current?.tone.trim() ?? "",
    resumeSequence: pieces.map(({ piece }) => ({
      titre: piece.title.trim(),
      action: piece.actions.map((a) => a.text.trim()).join(" ").slice(0, 180).trim(),
    })),
  };
}

export const musicSource = (draft: FormDraft): string => fingerprint(JSON.stringify(musicContext(draft)));

export function musicRequestInput(draft: FormDraft, ask: MusicAsk): string {
  const current = draft.documents.music.current;
  return JSON.stringify({
    ...musicContext(draft),
    intention: current?.intention,
    ...(ask.kind === "musicRevision" && current ? { directionActuelle: { fr: current.fr, en: current.en }, retouche: ask.change.trim() } : {}),
  });
}

const hasText = (value: MusicValue | null): boolean => Boolean(value?.fr.trim() || value?.en.trim());
export const hasMusicDraft = (value: MusicValue | null): boolean => value?.intention === "aucune" || hasText(value);

function updateMusic(doc: MusicDocuments, current: MusicValue | null, previous: MusicValue | null): MusicDocuments {
  return { ...doc, current, previous, revision: doc.revision + 1, sources: current?.source ? { _: current.source } : {} };
}

export function chooseMusic(doc: MusicDocuments, intention: IntentionMusique, source: string): MusicDocuments {
  const value = doc.current;
  if (value?.intention === intention) return doc;
  const current = intention === "aucune" || !value || value.intention === "aucune"
    ? { intention, fr: "", en: "", byHand: false, source }
    : { ...value, intention };
  return updateMusic(doc, current, hasText(value) ? value : doc.previous);
}

export function editMusic(doc: MusicDocuments, patch: Partial<Direction>): MusicDocuments {
  const before = doc.current;
  if (!before || before.intention === "aucune") return doc;
  const { fr, en } = { ...before, ...patch };
  const current = { ...before, fr: text(fr), en: text(en), byHand: true };
  if (current.fr === before.fr && current.en === before.en) return doc;
  return updateMusic(doc, current, !before.byHand && hasText(before) ? before : doc.previous);
}

export function revertMusic(doc: MusicDocuments): MusicDocuments {
  return doc.previous ? updateMusic(doc, doc.previous, doc.current) : doc;
}

/** The French counterpart to the English cue filter used by Open H3 IR. */
const FRENCH_CUE = /\b(?:d[eé]marre(?:nt)?|commence(?:nt)?|d[eé]bute(?:nt)?|s['’]arr[êe]te(?:nt)?|s['’][eé]teint|se termine(?:nt)?|fondu(?:e|s)?|premi[eè]re image|derni[eè]re image)\b/i;

function frenchDirection(raw: string): string {
  return raw.split(/(?<=[.!?])\s+/).filter((line) => !FRENCH_CUE.test(line)).join(" ").replace(/\s+/g, " ").trim();
}

export function applyMusic(doc: MusicDocuments, result: unknown, source: string): MusicDocuments {
  const intention = doc.current?.intention;
  if (!result || typeof result !== "object" || !intention || intention === "aucune") return doc;
  const answer = result as Partial<Direction>;
  const fr = frenchDirection(text(answer.fr));
  const en = cleanMusicDirection(text(answer.en));
  if (!fr || !en || estSansMusique(en)) return doc;
  return updateMusic(doc, { intention, fr, en, byHand: false, source }, hasText(doc.current) ? doc.current : doc.previous);
}

/** Same fields and no-score marker as the existing production pipeline. The brief takes the English direction. */
export function musicForProduction(value: MusicValue | null): { brief: { musique?: string }; design: { musique?: MusiqueConception } } {
  if (!value) return { brief: {}, design: {} };
  const musique = value.intention === "aucune" ? MUSIQUE_AUCUNE : cleanMusicDirection(value.en);
  return { brief: musique ? { musique } : {}, design: { musique: { intention: value.intention } } };
}

export function musicProblem(value: MusicValue | null): string | null {
  if (!value) return "Choisis la place de la musique.";
  if (value.intention === "aucune") return null;
  if (!value.fr.trim() || !value.en.trim() || estSansMusique(value.en)) return "Renseigne la direction en français et en anglais.";
  if (FRENCH_CUE.test(value.fr) || cleanMusicDirection(value.en) !== value.en.replace(/\s+/g, " ").trim()) {
    return "Décris la musique sans indiquer quand elle commence ou s’arrête.";
  }
  return null;
}
