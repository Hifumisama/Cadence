/** Where the mini sheets stand in an interview: right after the validated synopsis and before the essentials, the main characters one at a
 * time (`MAX_CHARACTER_SHEETS` at most), then the main set. Decided by the CODE from the film sheet and the conversation. Pure. */

import { isCardMessage, isSequenceValidation, type SentMessage } from "./card-messages";
import { synopsisDejaValide } from "./chat-synopsis";
import { normaliseSheetCard, type FilmEntry } from "./sheet-card";
import { PLAFOND_MESSAGES_FERME, arretDemande, demandeAuScenariste, momentsTranches, type Fiche } from "./sheet";
import { MAX_CHARACTER_SHEETS, sheetDecisions, sheetKey, type SheetCard, type SheetDecision, type SheetSkip, type SheetTarget, type SheetValidation, type SheetVariant } from "./visual-sheet";

/** A stored message, as far as the sheets read it. */
export type SheetMessage = Exclude<SentMessage, string> & { role: string; carteFiche?: SheetCard; validationFiche?: SheetValidation; ficheEcartee?: SheetSkip };

/** `nom` null: the sheet of the film does not name it yet, the screenwriter takes it from the synopsis. `unlisted` (set step): the notes
 * may not list every main character of the synopsis yet, one of them may still come first. `added`: an element the author named, asked after the
 * main sheets (`namedQueue`). */
export type SheetRef = { cible: SheetTarget; nom: string | null; unlisted?: boolean; added?: boolean };

/** What this turn expects as a card: the next sheet of the order (`due`), or new variants the author asked for (`others`). */
export type ExpectedSheet = SheetRef & { why: "due" | "others" };

export const names = (value: unknown): string[] =>
  (Array.isArray(value) ? value : []).map((x) => (x && typeof x === "object" ? (x as { nom?: unknown }).nom : "")).filter((n): n is string => typeof n === "string" && !!n.trim()).map((n) => n.trim());

/** Every name the conversation knows a character or a set by. */
function knownNames(sheet: Fiche, history: readonly SheetMessage[]): string[] {
  const decided = [...sheetDecisions(history).values()].flatMap((d) => (d.etat === "validee" ? [d.nom, d.valeurs.nom] : [d.nom]));
  return [...names(sheet.contenu.personnages), ...names(sheet.contenu.lieux), ...decided];
}

/** The decision on a character or a set, under the name it was proposed with or the one the author gave it. */
export function findDecision(decisions: ReadonlyMap<string, SheetDecision>, cible: SheetTarget, nom: string): SheetDecision | undefined {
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

/** The next main sheet neither validated nor put off; null when there is none to ask. The main characters are the first ones the film
 * sheet lists, the main set its first place: a sheet the author asked for beyond them counts for neither. It holds the interview open, so
 * the same bounds release it: a stop asked by the author, and the cap on their messages (« D'autres variantes » included). */
export function pendingSheet(sheet: Fiche, history: readonly SheetMessage[]): SheetRef | null {
  const author = authorMessages(history);
  if (!synopsisDejaValide(author.map((m) => m.content))) return null;
  if (author.some(arretDemande) || author.filter((m) => !isCardMessage(m) || m.via === "fiche-autres").length >= PLAFOND_MESSAGES_FERME) return null;
  if (alreadyPast(sheet, history)) return null;
  const decisions = sheetDecisions(history);
  const characters = [...decisions.values()].filter((d) => d.cible === "personnage");
  const listed = names(sheet.contenu.personnages);
  const main = listed.slice(0, MAX_CHARACTER_SHEETS);
  if (!main.length && !characters.length) return { cible: "personnage", nom: null };
  const next = main.find((n) => !findDecision(decisions, "personnage", n));
  if (next) return { cible: "personnage", nom: next };
  const set = names(sheet.contenu.lieux)[0] ?? null;
  // With no place noted, the set sheet already decided is the only main set there is.
  if (set ? findDecision(decisions, "lieu", set) : [...decisions.values()].some((d) => d.cible === "lieu")) return namedQueue(sheet, history)[0] ?? null;
  // Room left among the three: those listed, and those put off without ever being listed.
  const putOff = characters.filter((d) => d.etat === "passee" && !listed.some((n) => sheetKey("personnage", n) === sheetKey("personnage", d.nom))).length;
  return { cible: "lieu", nom: set, ...(main.length + putOff < MAX_CHARACTER_SHEETS ? { unlisted: true } : {}) };
}

/** The characters and sets the author named themselves (`sheet.nommes`) that are still in the film sheet and have neither a validated sheet
 * nor a « plus tard », in the order of the film sheet (characters, then sets). They follow the main sheets, one card at a time. Elements the
 * notes only deduced are never in it: they get a card when the author asks. Pure. */
export function namedQueue(sheet: Fiche, history: readonly SheetMessage[]): (SheetRef & { nom: string })[] {
  const named = sheet.nommes ?? [];
  if (!named.length) return [];
  const decisions = sheetDecisions(history);
  const queue: (SheetRef & { nom: string })[] = [];
  for (const [cible, section] of [["personnage", "personnages"], ["lieu", "lieux"]] as const) {
    for (const nom of names(sheet.contenu[section])) {
      const asNamed = named.some((n) => n.cible === cible && sheetKey(cible, n.nom) === sheetKey(cible, nom));
      if (asNamed && !findDecision(decisions, cible, nom) && !queue.some((q) => q.cible === cible && sheetKey(cible, q.nom) === sheetKey(cible, nom))) queue.push({ cible, nom, added: true });
    }
  }
  return queue;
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

const words = (key: string): string[] => key.slice(key.indexOf(":") + 1).split(/[^a-z0-9]+/).filter((w) => w.length > 2);

/** The expected name is the card's name when the model only rewrote it (« La petite souris » for « La souris »: a word in common), else the
 * same sheet would be asked again. A card naming another known character or set, or one the author just named, keeps its own. */
export function adoptExpectedName(card: SheetCard, expected: ExpectedSheet | null, known: readonly string[], lastText: string): SheetCard {
  if (!expected?.nom || expected.cible !== card.cible) return card;
  const key = sheetKey(card.cible, card.nom);
  if (key === sheetKey(card.cible, expected.nom)) return { ...card, nom: expected.nom };
  const rewritten = words(sheetKey(card.cible, expected.nom)).some((w) => words(key).includes(w));
  const named = sheetKey(card.cible, lastText).includes(key.slice(card.cible.length + 1));
  return !rewritten || named || known.some((n) => sheetKey(card.cible, n) === key) ? card : { ...card, nom: expected.nom };
}

/** What the code knows of a screenwriter's turn to judge its card. Plain data: it travels with the task, so that the output is checked
 * (and sent back once) against the same facts it is filed with. */
export type SheetTurn = {
  expected: ExpectedSheet | null;
  decisions: SheetDecision[];
  film: FilmEntry[];
  known: string[];
  /** The author's last message when they wrote it; "" for a card's button. */
  typed: string;
  /** The sheet the last message validated or put off. */
  justDecided: string | null;
};

const filmEntries = (sheet: Fiche): FilmEntry[] =>
  (["personnage", "lieu"] as const).flatMap((cible) => {
    const list = sheet.contenu[cible === "personnage" ? "personnages" : "lieux"];
    return (Array.isArray(list) ? list : []).flatMap((x) => {
      const o = (x && typeof x === "object" ? x : {}) as { nom?: unknown; age?: unknown; description?: unknown };
      const said = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
      const nom = said(o.nom);
      return nom ? [{ cible, nom, age: said(o.age), description: said(o.description) }] : [];
    });
  });

/** The turn answering `history` (the conversation before it); null before the synopsis, when no card is shown. */
export function sheetTurn(sheet: Fiche, history: readonly SheetMessage[]): SheetTurn | null {
  if (!synopsisDejaValide(authorMessages(history).map((m) => m.content))) return null;
  const last = history.at(-1);
  const decided = last?.validationFiche ?? last?.ficheEcartee;
  return {
    expected: expectedSheet(sheet, history),
    decisions: [...sheetDecisions(history).values()],
    film: filmEntries(sheet),
    known: knownNames(sheet, history),
    typed: last?.role === "user" && !last.via && !decided ? last.content : "",
    justDecided: decided ? sheetKey(decided.cible, decided.nom) : null,
  };
}

/** Whether the sheet is validated, under the name it was proposed with or the one the author gave it (« Zelda » validated as « Amp »). */
function isValidated(decisions: readonly SheetDecision[], cible: SheetTarget, nom: string): boolean {
  const key = sheetKey(cible, nom);
  return decisions.some((d) => d.etat === "validee" && d.cible === cible && (sheetKey(cible, d.nom) === key || sheetKey(cible, d.valeurs.nom) === key));
}

const designates = (message: string, card: SheetCard): boolean => !!message && sheetKey(card.cible, message).includes(sheetKey(card.cible, card.nom).slice(card.cible.length + 1));

/** Whether the card answers the turn: the subject the author asked other variants of; in an automatic turn, the sheet that is due, a
 * change of a validated sheet or a subject the author just wrote about, or a main character the notes do not know yet. */
function onSubject(card: SheetCard, turn: SheetTurn): boolean {
  const { expected, known, typed } = turn;
  if (!expected) return true;
  const key = sheetKey(card.cible, card.nom);
  const validated = isValidated(turn.decisions, card.cible, card.nom);
  const matches = card.cible === expected.cible && (expected.nom === null ? !turn.decisions.some((d) => sheetKey(d.cible, d.nom) === key || (d.etat === "validee" && sheetKey(d.cible, d.valeurs.nom) === key)) : key === sheetKey(card.cible, expected.nom));
  if (matches) return true;
  if (expected.why === "others") return false;
  if ((validated && card.variantes.length === 1 && typed) || designates(typed, card)) return true;
  return !!expected.unlisted && card.cible === "personnage" && !known.some((n) => sheetKey("personnage", n) === key);
}

const UNREADABLE =
  "La carte « carteFiche » est inexploitable : chaque variante doit avoir un nom, une palette (rôle et nom français de chaque couleur) et ses champs (âge, silhouette, visage, cheveux, tenue ; ou espèce et corps ; ou description d'un lieu).";

const wanted = (e: ExpectedSheet): string => `« carteFiche » (cible « ${e.cible} »${e.nom ? `, nom exact « ${e.nom} »` : ""})`;

/** The card of a turn's output: the one to show, or null with what is wrong with the output (null: nothing is, there is just no card). */
export function readTurnCard(raw: unknown, turn: SheetTurn): { card: SheetCard | null; problem: string | null } {
  const { expected } = turn;
  const missing = expected ? `La carte attendue manque : remplis le champ ${wanted(expected)}, avec ses variantes.` : null;
  if (!raw) return { card: null, problem: missing };
  const read = normaliseSheetCard(raw, turn.decisions, turn.film);
  if (!read) return { card: null, problem: UNREADABLE };
  const card = adoptExpectedName(read, expected, turn.known, turn.typed);
  // Never the very sheet the author has just validated or put off.
  if (sheetKey(card.cible, card.nom) === turn.justDecided) return { card: null, problem: missing };
  // Three variants of a sheet already validated are never proposed again, unless the author asked for other ones (project 88: « Amp », validated
  // under the name « Zelda » it had first, came back with the old variants). A single variant is a retouch, judged by `onSubject`.
  if (card.variantes.length > 1 && expected?.why !== "others" && isValidated(turn.decisions, card.cible, card.nom)) return { card: null, problem: missing };
  if (!onSubject(card, turn)) return { card: null, problem: `La carte porte sur « ${card.nom} », ce n'est pas le sujet de ce tour : remplis le champ ${wanted(expected!)}.` };
  return { card, problem: null };
}

/** The card to show under the screenwriter's answer to `history`, or null. */
export function turnSheetCard(raw: unknown, sheet: Fiche, history: readonly SheetMessage[]): SheetCard | null {
  const turn = sheetTurn(sheet, history);
  return turn ? readTurnCard(raw, turn).card : null;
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
