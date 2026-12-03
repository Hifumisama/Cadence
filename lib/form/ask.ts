import type { CastAsk } from "./cast-request";
import type { ElementsAsk } from "./elements-request";
import type { PitchAsk } from "./pitch-request";
import type { SequenceAsk } from "./sequence-request";
import type { SetsAsk } from "./sets-request";

/** What the screen asks the model to write, and the task key it is followed under. Pure. */

/** `auto`: asked by arriving on an empty step. */
export type FormAsk = PitchAsk | ((CastAsk | SetsAsk | ElementsAsk) & { auto?: boolean }) | SequenceAsk;

/** `pitch` for the pitch screen; a document (`cast`, `sets`, `sequence`), or one of its cards (`cast:<card>`). */
export const taskKeyOf = (ask: FormAsk): string => (!("document" in ask) ? "pitch" : ask.kind === "cardRevision" ? `${ask.document}:${ask.card}` : ask.document);
