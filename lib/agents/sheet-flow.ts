/** Where the mini sheets stand in an interview: right after the validated synopsis and before the essentials, the main characters one at a
 * time (`MAX_CHARACTER_SHEETS` at most), then the main set. Decided by the CODE from the film sheet and the conversation. Pure. */

import { isCardMessage, isSequenceValidation, type SentMessage } from "./card-messages";
import { synopsisDejaValide } from "./chat-synopsis";
import { normaliseSheetCard } from "./sheet-card";
import { PLAFOND_MESSAGES_FERME, arretDemande, demandeAuScenariste, momentsTranches, type Fiche } from "./sheet";
import { MAX_CHARACTER_SHEETS, sheetDecisions, sheetKey, type SheetCard, type SheetDecision, type SheetSkip, type SheetTarget, type SheetValidation, type SheetVariant } from "./visual-sheet";

/** A stored message, as far as the sheets read it. */
export type SheetMessage = Exclude<SentMessage, string> & { role: string; carteFiche?: SheetCard; validationFiche?: SheetValidation; ficheEcartee?: SheetSkip };

/** `nom` null: the sheet of the film does not name it yet, the screenwriter takes it from the synopsis. */
export type SheetRef = { cible: SheetTarget; nom: string | null };

/** What this turn expects as a card: the next sheet of the order (`due`), or new variants the author asked for (`others`). */
export type ExpectedSheet = SheetRef & { why: "due" | "others" };

const names = (value: unknown): string[] =>
  (Array.isArray(value) ? value : []).map((x) => (x && typeof x === "object" ? (x as { nom?: unknown }).nom : "")).filter((n): n is string => typeof n === "string" && !!n.trim()).map((n) => n.trim());

/** Every name the conversation knows a character or a set by. */
function knownNames(sheet: Fiche, history: readonly SheetMessage[]): string[] {
  const decided = [...sheetDecisions(history).values()].flatMap((d) => (d.etat === "validee" ? [d.nom, d.valeurs.nom] : [d.nom]));
  return [...names(sheet.contenu.personnages), ...names(sheet.contenu.lieux), ...decided];
}

/** The decision on a character or a set, under the name it was proposed with or the one the author gave it. */
function findDecision(decisions: ReadonlyMap<string, SheetDecision>, cible: SheetTarget, nom: string): SheetDecision | undefined {
  const key = sheetKey(cible, nom);
  return decisions.get(key) ?? [...decisions.values()].find((d) => d.etat === "validee" && d.cible === cible && sheetKey(cible, d.valeurs.nom) === key);
}

const authorMessages = (history: readonly SheetMessage[]): SheetMessage[] => history.filter((m) => m.role === "user");

/** A conversation that went past the moments before any sheet appeared (started before the sheets) is left as it is. */
function alreadyPast(sheet: Fiche, history: readonly SheetMessage[]): boolean {
  const firstSheet = history.findIndex((m) => m.carteFiche || m.validationFiche || m.ficheEcartee);
  const before = firstSheet < 0 ? history : history.slice(0, firstSheet);
  if (authorMessages(before).some(isSequenceValidation)) return true;
  if (firstSheet >= 0 || !momentsTranches(sheet)) return false;
  const synopsis = history.map((m) => m.role === "user" && synopsisDejaValide([m.content])).lastIndexOf(true);
  return history.slice(synopsis + 1).some((m) => m.role === "assistant");
}

/** The next main sheet neither validated nor put off; null when there is none to ask. It holds the interview open, so the same bounds
 * release it: a stop asked by the author, and the cap on their messages. */
export function pendingSheet(sheet: Fiche, history: readonly SheetMessage[]): SheetRef | null {
  const author = authorMessages(history);
  if (!synopsisDejaValide(author.map((m) => m.content))) return null;
  if (author.some(arretDemande) || author.filter((m) => !isCardMessage(m)).length >= PLAFOND_MESSAGES_FERME) return null;
  if (alreadyPast(sheet, history)) return null;
  const decisions = sheetDecisions(history);
  const characterSheets = [...decisions.values()].filter((d) => d.cible === "personnage").length;
  if (characterSheets < MAX_CHARACTER_SHEETS) {
    const main = names(sheet.contenu.personnages).slice(0, MAX_CHARACTER_SHEETS);
    if (!main.length && !characterSheets) return { cible: "personnage", nom: null };
    const next = main.find((n) => !findDecision(decisions, "personnage", n));
    if (next) return { cible: "personnage", nom: next };
  }
  // One main set: any set sheet already decided settles it.
  if ([...decisions.values()].some((d) => d.cible === "lieu")) return null;
  return { cible: "lieu", nom: names(sheet.contenu.lieux)[0] ?? null };
}

/** What the screenwriter's turn answering the last message is expected to show. An explicit request of the author comes first: the next
 * sheet then waits for the following turn. */
export function expectedSheet(sheet: Fiche, history: readonly SheetMessage[]): ExpectedSheet | null {
  const last = history.at(-1);
  if (!last || last.role !== "user") return null;
  if (last.via === "fiche-autres") {
    const asked = /fiche de (.+?)\.?$/i.exec(last.content.trim())?.[1];
    const cards = history.flatMap((m) => (m.carteFiche ? [m.carteFiche] : []));
    const card = (asked ? cards.filter((c) => sheetKey(c.cible, c.nom) === sheetKey(c.cible, asked)).at(-1) : undefined) ?? cards.at(-1);
    return card ? { cible: card.cible, nom: card.nom, why: "others" } : null;
  }
  if (demandeAuScenariste(last)) return null;
  const next = pendingSheet(sheet, history);
  return next ? { ...next, why: "due" } : null;
}

/** The expected name is the card's name: a model that rewrites it (« La petite souris » for « La souris ») would be asked the same sheet
 * again. A card naming another known character or set, or one the author just named, keeps its own. */
export function adoptExpectedName(card: SheetCard, expected: ExpectedSheet | null, known: readonly string[], lastText: string): SheetCard {
  if (!expected?.nom || expected.cible !== card.cible) return card;
  const key = sheetKey(card.cible, card.nom);
  if (key === sheetKey(card.cible, expected.nom)) return { ...card, nom: expected.nom };
  const named = sheetKey(card.cible, lastText).includes(key.slice(card.cible.length + 1));
  return named || known.some((n) => sheetKey(card.cible, n) === key) ? card : { ...card, nom: expected.nom };
}

/** The card to show under the screenwriter's answer to `history` (the conversation before it), or null. Never before the synopsis, and never
 * the very sheet the author has just validated or put off. */
export function turnSheetCard(raw: unknown, sheet: Fiche, history: readonly SheetMessage[]): SheetCard | null {
  if (!synopsisDejaValide(authorMessages(history).map((m) => m.content))) return null;
  const decisions = sheetDecisions(history);
  const read = normaliseSheetCard(raw, [...decisions.values()]);
  if (!read) return null;
  const last = history.at(-1);
  const card = adoptExpectedName(read, expectedSheet(sheet, history), knownNames(sheet, history), last?.content ?? "");
  const justDecided = last?.validationFiche ?? last?.ficheEcartee;
  return justDecided && sheetKey(justDecided.cible, justDecided.nom) === sheetKey(card.cible, card.nom) ? null : card;
}

/** A detail's name as `sheet.ts` keys it (normalised), comparable with a sheet's name. */
const plain = (t: string): string =>
  t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/^(le|la|les|l|un|une|des|du|de|d) /, "");

/** Whether a detail still to specify (`tenue:…`, `lieu:…`) is already said by a validated sheet: it is never asked again. */
export function coveredBySheet(detailKey: string, history: readonly SheetMessage[]): boolean {
  const [family, name = ""] = detailKey.split(":");
  const cible: SheetTarget | null = family === "tenue" ? "personnage" : family === "lieu" ? "lieu" : null;
  if (!cible) return false;
  return [...sheetDecisions(history).values()].some(
    (d) => d.etat === "validee" && d.cible === cible && (detailKey === "lieu:principal" || [d.nom, d.valeurs.nom].some((n) => plain(n) === plain(name))),
  );
}

/** A validated sheet as the screenwriter reads it: the filled fields, colours by role and name only (it needs no hex value). */
export function compactValues(values: SheetVariant): string {
  const { resume: _resume, repere: _repere, palette, ...rest } = values;
  const filled = Object.entries(rest).filter(([k, v]) => (k === "tenue" ? !!(values.nature !== "lieu" && (values.tenue.pieces.length || values.tenue.matieres)) : Array.isArray(v) ? v.length > 0 : !!v));
  return JSON.stringify({ ...Object.fromEntries(filled), palette: palette.map(({ role, nom }) => ({ role, nom })) });
}
