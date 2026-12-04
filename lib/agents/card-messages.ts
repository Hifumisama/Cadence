/** The user messages a card button sends to VALIDATE (synopsis, sequence) or to DECIDE (change of direction). The code wrote their text:
 * they are decisions, not the user's own words. The one place that recognizes them. A stored message says it itself (`decision`, `via`);
 * without that (older conversations, bare texts) only the exact generated forms count: « Je garde l'ancienne version, mais… » typed by
 * the user is an ordinary message. The other cards (questions, choices) carry a selection of the user's: they are not listed here. Pure,
 * no import: `sheet.ts` is imported by the modules that build these messages. */

export type SentMessage = string | { content: string; decision?: unknown; via?: unknown };

const SYNOPSIS_VALIDATION = /^je valide le synopsis tel quel\.$/i;
export const SEQUENCE_VALIDATION = /^je valide la s[ée]quence telle quelle(?:\s*\(temps fort\s*:\s*moment\s*(\d+)\))?\.$/i;
/** The parentheses hold the points' labels (older conversations: labels and values). */
const KEEP = /^je garde l['’]ancienne version(?: \([\s\S]*\))?\.$/i;
const TAKE = /^je prends la nouvelle direction(?: \([\s\S]*\))?\.(?: revois ce qui en dépend : [\s\S]*\.)?$/i;

const text = (m: SentMessage): string => (typeof m === "string" ? m : m.content).trim();
const meta = (m: SentMessage): { decision?: unknown; via?: unknown } => (typeof m === "string" ? {} : m);

export const isSynopsisValidation = (m: SentMessage): boolean => meta(m).via === "synopsis" || SYNOPSIS_VALIDATION.test(text(m));
export const isSequenceValidation = (m: SentMessage): boolean => meta(m).via === "sequence" || SEQUENCE_VALIDATION.test(text(m));
export const isChangeDecision = (m: SentMessage): boolean => !!meta(m).decision || KEEP.test(text(m)) || TAKE.test(text(m));
export const isCardMessage = (m: SentMessage): boolean => isSynopsisValidation(m) || isSequenceValidation(m) || isChangeDecision(m);
