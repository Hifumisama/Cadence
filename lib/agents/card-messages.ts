/** The user messages a card button sends to VALIDATE (synopsis, sequence) or to DECIDE (change of direction). The code wrote their text:
 * they are decisions, not the user's own words. The one place that recognizes them. A stored message says it itself (`decision`, `via`);
 * without that (older conversations, bare texts) only the exact generated forms count: « Je garde l'ancienne version, mais… » typed by
 * the user is an ordinary message. The other cards (questions, choices) carry a selection of the user's: they are not listed here. Pure,
 * no import: `sheet.ts` is imported by the modules that build these messages. */

export type SentMessage = string | { content: string; decision?: unknown; via?: unknown; choisis?: unknown };

const SYNOPSIS_VALIDATION = /^je valide le synopsis tel quel\.$/i;
export const SEQUENCE_VALIDATION = /^je valide la s[ée]quence telle quelle(?:\s*\(temps fort\s*:\s*moment\s*(\d+)\))?\.$/i;
/** The parentheses hold the points' labels (older conversations: labels and values). */
const KEEP = /^je garde l['’]ancienne version(?: \([\s\S]*\))?\.$/i;
const TAKE = /^je prends la nouvelle direction(?: \([\s\S]*\))?\.(?: revois ce qui en dépend : [\s\S]*\.)?$/i;

/** Lines chosen one by one: « Je prends : a, b ; je garde : c. » (all taken or all kept use the two short forms). */
const MIX = /^je prends : [\s\S]+ ; je garde : [\s\S]+\.(?: revois ce qui en dépend : [\s\S]*\.)?$/i;

export const sentText = (m: SentMessage): string => (typeof m === "string" ? m : m.content);
const text = (m: SentMessage): string => sentText(m).trim();
const meta = (m: SentMessage): { decision?: unknown; via?: unknown; choisis?: unknown } => (typeof m === "string" ? {} : m);

/** A click on a choice card: its text holds the options' words, so the business rules never read it as something the user wrote. */
export const isChoiceClick = (m: SentMessage): boolean => meta(m).via === "choix" || (Array.isArray(meta(m).choisis) && (meta(m).choisis as unknown[]).length > 0);

export const isSynopsisValidation = (m: SentMessage): boolean => meta(m).via === "synopsis" || SYNOPSIS_VALIDATION.test(text(m));
export const isSequenceValidation = (m: SentMessage): boolean => meta(m).via === "sequence" || SEQUENCE_VALIDATION.test(text(m));
export const isChangeDecision = (m: SentMessage): boolean => !!meta(m).decision || KEEP.test(text(m)) || TAKE.test(text(m)) || MIX.test(text(m));
/** The three buttons of a mini sheet card. Only the metadata counts: the author may well write « je valide la fiche ». */
export const isSheetAction = (m: SentMessage): boolean => ["fiche", "fiche-autres", "fiche-plus-tard"].includes(meta(m).via as string);
export const isCardMessage = (m: SentMessage): boolean => isSynopsisValidation(m) || isSequenceValidation(m) || isChangeDecision(m) || isSheetAction(m);
