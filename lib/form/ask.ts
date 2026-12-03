import type { CastAsk } from "./cast-request";
import type { ElementsAsk } from "./elements-request";
import type { PitchAsk } from "./pitch-request";
import type { MusicAsk } from "./music";
import type { ReviewAsk } from "./review";
import type { SequenceAsk } from "./sequence-request";
import type { SetsAsk } from "./sets-request";
import type { ImpactAsk } from "./impact-request";
import { EXTRAS_ID } from "./elements";

/** What the screen asks the model to write, and the task key it is followed under. Pure. */

/** `auto`: asked by arriving on an empty step. */
export type FormAsk = PitchAsk | ((CastAsk | SetsAsk | ElementsAsk) & { auto?: boolean }) | SequenceAsk | MusicAsk | ReviewAsk | ImpactAsk;

/** `pitch` for the pitch screen; a document (`cast`, `sets`, `sequence`), or one of its cards (`cast:<card>`). */
export function taskKeyOf(ask: FormAsk): string {
  if (!("document" in ask)) return "pitch";
  if (ask.kind === "cardRevision") return `${ask.document}:${ask.card}`;
  if (ask.kind === "impactUpdate" && ask.key.startsWith(`${ask.document}:`) && ask.key !== `elements:${EXTRAS_ID}`) return ask.key;
  return ask.document;
}
