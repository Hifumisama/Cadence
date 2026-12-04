import { isSynopsisValidation, type SentMessage } from "./card-messages";
import type { Fiche } from "./sheet";

/** The synopsis the screenwriter proposes IN the chat (test feedback 2026-11-23): the FIRST milestone of the interview, before the tone, the
 * hero and the moments. 3 to 5 sentences: where we are, who the hero is, what they want, what stands in the way; never the ending (it comes
 * once the moments are laid). A card under the message with « Valider le synopsis »; the models read it as text (`contenuPourLlm`), and the
 * card's text is written into `arc` on validation. Pure. */

/** Bounds: under ~40 characters it is not a synopsis; past ~1200 it is no longer 3 to 5 sentences. */
const MIN = 40;
const MAX = 1200;

/** The `synopsis` field of a turn, checked; null when absent or malformed (the message then stays text only). */
export function normaliserSynopsis(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t.length >= MIN && t.length <= MAX ? t : null;
}

/** The message the « Valider le synopsis » button sends. */
export const MESSAGE_VALIDER_SYNOPSIS = "Je valide le synopsis tel quel.";

/** The user has validated a synopsis at some point of the interview (the order then moves on to the tone). */
export const synopsisDejaValide = (messagesUtilisateur: readonly string[]): boolean => messagesUtilisateur.some(isSynopsisValidation);

/** The synopsis just validated: when the user's last message is the card's validation, the text of the last card. Null otherwise. */
export function synopsisValide(messages: readonly (Exclude<SentMessage, string> & { role: string; synopsis?: string | null })[]): string | null {
  const dernier = messages[messages.length - 1];
  if (!dernier || dernier.role !== "user" || !isSynopsisValidation(dernier)) return null;
  return [...messages].reverse().find((x) => x.role === "assistant" && x.synopsis)?.synopsis ?? null;
}

const comparable = (t: string): string => t.replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

/** The card sets the synopsis. The notes can append the ending already given by the user: their `arc` is kept when it starts with the
 * synopsis. Otherwise a settled ending is added back from `ending` (the user's words); with none to recover, `fin` is no longer settled,
 * so that it is asked again (the synopsis never tells it). */
export function applyValidatedSynopsis(sheet: Fiche, synopsis: string, ending: string | null): Fiche {
  const notedArc = sheet.contenu.arc;
  const statuts: Fiche["statuts"] = { ...sheet.statuts, arc: "fourni" };
  let arc = synopsis;
  if (typeof notedArc === "string" && comparable(notedArc).startsWith(comparable(synopsis))) arc = notedArc;
  else if (statuts.fin === "fourni" || statuts.fin === "delegue") {
    if (ending) arc = `${synopsis} ${/[.!?…]$/.test(ending) ? ending : `${ending}.`}`;
    else delete statuts.fin;
  }
  return { ...sheet, contenu: { ...sheet.contenu, arc }, statuts };
}

/** The card's state: `validee` when a validation answered THIS card, `remplacee` when a later card replaced it, else `proposee`. */
export function etatSynopsis(index: number, messages: readonly { role: string; content: string; synopsis?: string | null }[]): "proposee" | "validee" | "remplacee" {
  const suivante = messages.findIndex((m, i) => i > index && m.role === "assistant" && m.synopsis);
  const fin = suivante === -1 ? messages.length : suivante;
  if (messages.slice(index + 1, fin).some((m) => m.role === "user" && isSynopsisValidation(m))) return "validee";
  return suivante === -1 ? "proposee" : "remplacee";
}
