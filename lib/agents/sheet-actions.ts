import type { Fiche } from "./sheet";
import { checkSheetValues } from "./sheet-values";
import { writeSheet } from "./sheet-write";
import type { MessageConversation } from "./types";
import { namedQueue } from "./sheet-flow";
import { isOpenProposal, resumeWithTitle, sheetNames, sheetOthersMessage, sheetSkipAllMessage, sheetSkipMessage, sheetValidationMessage, sheetKey, splitVariantLabel, type SheetSkip, type SheetTarget, type SheetValidation, type SheetVariant } from "./visual-sheet";

/** What the three mini sheet buttons decide, from the history and the film sheet as read at the time of writing (the service reads
 * both inside the transaction that writes). Pure. */

type Refusal = { ok: false; error: string };
export type SheetDecided = { ok: true; message: MessageConversation } | Refusal;
export type SheetValidated = { ok: true; message: MessageConversation; fiche: Fiche } | Refusal;

const GONE: Refusal = { ok: false, error: "Cette fiche n'est plus proposée : réponds dans la zone de saisie." };

/** Whether a proposal of that character or set is still open (`isOpenProposal`), whatever followed it. Without `cible`: by name only. */
function hasOpenProposal(history: readonly MessageConversation[], nom: string, cible?: SheetTarget): boolean {
  return history.some((m, i) => {
    const card = m.carteFiche;
    if (!card || (cible && card.cible !== cible) || !isOpenProposal(history, i)) return false;
    return sheetNames(history, card.cible, card.nom).has(sheetKey(card.cible, nom));
  });
}

const alreadyValidated = (history: readonly MessageConversation[], cible: SheetTarget, nom: string): boolean => {
  const names = sheetNames(history, cible, nom);
  return history.some((m) => m.role === "user" && m.validationFiche?.cible === cible && names.has(sheetKey(cible, m.validationFiche.nom)));
};

/** A card proposed before the names were read apart still carries « Naya — Braise Noire »: the title of the variant goes back to its
 * summary, the name is the sheet's. A name the author wrote themselves (not the sheet's name before a dash) is left as typed. */
function withoutVariantTitle(values: SheetVariant, nom: string): SheetVariant {
  const { nom: name, titre } = splitVariantLabel(values.nom, nom);
  if (!titre || sheetKey("personnage", values.nom.split(/\s+[—–-]\s+/)[0]!) !== sheetKey("personnage", nom)) return values;
  return { ...values, nom: name, resume: resumeWithTitle(titre, values.resume) };
}

/** « Valider »: accepted on an open proposal, or on a sheet validated before (« Modifier » then « Revalider »). The values are checked
 * in full, then written into the film sheet. */
export function decideValidation(history: readonly MessageConversation[], fiche: Fiche, validation: SheetValidation, at: string): SheetValidated {
  const { cible, nom } = validation;
  if (!hasOpenProposal(history, nom, cible) && !alreadyValidated(history, cible, nom)) return GONE;
  const checked = checkSheetValues(cible, validation.valeurs);
  if (!checked.ok) return checked;
  const accepted: SheetValidation = { cible, nom, valeurs: withoutVariantTitle(checked.values, nom) };
  const written = writeSheet(fiche, accepted, history);
  if (!written.ok) return written;
  return { ok: true, fiche: written.fiche, message: { role: "user", content: sheetValidationMessage(accepted.valeurs.nom), at, via: "fiche", validationFiche: accepted } };
}

/** « Plus tard », and « Garder l'ancienne » on a change asked in the chat: on an open proposal; nothing is written into the film sheet. */
export function decideSkip(history: readonly MessageConversation[], { cible, nom }: SheetSkip, at: string): SheetDecided {
  if (!hasOpenProposal(history, nom, cible)) return GONE;
  return { ok: true, message: { role: "user", content: sheetSkipMessage(nom), at, via: "fiche-plus-tard", ficheEcartee: { cible, nom } } };
}

/** « Plus tard pour tous » on an open proposal: puts off this sheet and every other element the author named that still waits its turn,
 * the queue emptied in one gesture. The card of an element that is not in the queue (a main sheet) puts off only itself. */
export function decideSkipAll(history: readonly MessageConversation[], fiche: Fiche, { cible, nom }: SheetSkip, at: string): SheetDecided {
  if (!hasOpenProposal(history, nom, cible)) return GONE;
  const names = sheetNames(history, cible, nom);
  const queue = namedQueue(fiche, history);
  const others = queue.some((q) => q.cible === cible && names.has(sheetKey(cible, q.nom))) ? queue.filter((q) => !(q.cible === cible && names.has(sheetKey(cible, q.nom)))) : [];
  const aussi = others.map(({ cible: c, nom: n }) => ({ cible: c, nom: n }));
  return { ok: true, message: { role: "user", content: sheetSkipAllMessage([nom, ...aussi.map((x) => x.nom)]), at, via: "fiche-plus-tard", ficheEcartee: { cible, nom, ...(aussi.length ? { aussi } : {}) } } };
}

/** « D'autres variantes »: on an open proposal of that name. */
export function decideOthers(history: readonly MessageConversation[], nom: string, at: string): SheetDecided {
  if (!hasOpenProposal(history, nom)) return GONE;
  return { ok: true, message: { role: "user", content: sheetOthersMessage(nom), at, via: "fiche-autres" } };
}
