import { assetCodeForName } from "../assets/asset-name";
import { readImpactStamp, type ImpactStamp } from "./impact-stamp";

/** The card block of the form: a document made of cards (the cast, later the sets and the elements). The model proposes them, the user
 * edits every field, asks for changes on one card or on all of them, adds, removes and goes back. Pure: the draft (draft.ts) gives
 * each document its revision. */

type CardFieldSpec = {
  key: string;
  label: string;
  max: number;
  multiline?: boolean;
  placeholder?: string;
  /** Said under the field when its value deserves it. */
  warning?: (value: string) => string | null;
};

export type CardSpec = {
  /** The asset type a card's name leads to. */
  assetType: string;
  /** The first field is the card's name (`name`). */
  fields: readonly CardFieldSpec[];
  maxCards: number;
  /** Fields a card needs before the document can be validated. */
  required: readonly string[];
  /** The screen's words (French). */
  text: {
    card: string;
    /** Shown on the first card, when its rank means something. */
    first?: string;
    makeFirst?: string;
    add: string;
    propose: string;
    proposeAgain: string;
    changeOne: string;
    changeAll: string;
    changeOnePlaceholder: string;
    changeAllPlaceholder: string;
    writing: string;
    none: string;
  };
};

/** One version of a card. */
export type CardState = {
  fields: Record<string, string>;
  /** Fingerprint of the sources it was written from (P14). */
  source: string;
  impact?: ImpactStamp;
  /** The user typed in this version: further typing stays in it. */
  byHand: boolean;
};

export type Card = CardState & { id: string; previous: CardState | null };

/** What the last writing did to the cards. */
type CardsReport = { notes: string[]; added: string[]; changed: string[]; removed: string[] };

export type CardsValue = {
  cards: Card[];
  /** Fingerprint of the sources the list as a whole was last written from. */
  source: string;
  report: CardsReport | null;
};

/** The current list and the one before the last writing of the whole list, or the last removal. */
export type CardsVersions = { current: CardsValue | null; previous: CardsValue | null };

const NOTE_MAX = 200;
const NOTES_MAX = 8;
const EMPTY: CardsValue = { cards: [], source: "", report: null };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
const strings = (v: unknown): string[] => list(v).filter((x): x is string => typeof x === "string").map((x) => x.slice(0, NOTE_MAX));

/** A short, stable fingerprint of what something was written from (FNV-1a; the browser and the server compute the same). */
export function fingerprint(...sources: string[]): string {
  const text = sources.map((s) => s.replace(/\s+/g, " ").trim()).join("\u0000");
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}

const readFields = (spec: CardSpec, v: unknown): Record<string, string> => Object.fromEntries(spec.fields.map((f) => [f.key, str(obj(v)[f.key], f.max)]));

const hasContent = (state: Pick<CardState, "fields">): boolean => Object.values(state.fields).some((v) => v.trim() !== "");

const sameFields = (a: Record<string, string>, b: Record<string, string>): boolean => Object.keys({ ...a, ...b }).every((k) => (a[k] ?? "").trim() === (b[k] ?? "").trim());

const stateOf = ({ fields, source, byHand, impact }: CardState): CardState => ({ fields, source, byHand, ...(impact ? { impact } : {}) });

function readState(spec: CardSpec, v: unknown): CardState {
  const o = obj(v);
  const impact = readImpactStamp(o.impact);
  return { fields: readFields(spec, o.fields), source: str(o.source, 40), byHand: o.byHand === true, ...(impact ? { impact } : {}) };
}

/** Tolerant reading of a stored list; null when there is none. */
export function readCards(spec: CardSpec, v: unknown): CardsValue | null {
  if (!Array.isArray(obj(v).cards)) return null;
  const o = obj(v);
  const seen = new Set<string>();
  const cards = list(o.cards)
    .flatMap((raw): Card[] => {
      const c = obj(raw);
      const id = str(c.id, 40);
      if (!id || seen.has(id)) return [];
      seen.add(id);
      return [{ id, ...readState(spec, c), previous: c.previous ? readState(spec, c.previous) : null }];
    })
    .slice(0, spec.maxCards);
  const r = o.report ? obj(o.report) : null;
  const report = r ? { notes: strings(r.notes), added: strings(r.added), changed: strings(r.changed), removed: strings(r.removed) } : null;
  return { cards, source: str(o.source, 40), report };
}

/** The sources of the current list, as the document keeps them (`_`: the whole list). */
export const cardSources = (value: CardsValue | null): Record<string, string> =>
  value ? { _: value.source, ...Object.fromEntries(value.cards.map((c) => [c.id, c.source])) } : {};

export const findCard = (value: CardsValue | null, id: string): Card | undefined => value?.cards.find((c) => c.id === id);

const withoutId = (report: CardsReport | null, id: string): CardsReport | null =>
  report ? { ...report, added: report.added.filter((x) => x !== id), changed: report.changed.filter((x) => x !== id) } : null;

/** Replaces one card; the same object when there is no such card or nothing changes. */
function onCard(v: CardsVersions, id: string, change: (card: Card) => Card, report: (r: CardsReport | null) => CardsReport | null = (r) => r): CardsVersions {
  const card = findCard(v.current, id);
  if (!card) return v;
  const next = change(card);
  if (next === card) return v;
  const current = v.current!;
  return { ...v, current: { ...current, cards: current.cards.map((c) => (c.id === id ? next : c)), report: report(current.report) } };
}

/** Typing opens ONE hand-made version of the card (going back returns to it as it was), then keeps writing in it. */
export function editCard(v: CardsVersions, spec: CardSpec, id: string, patch: Record<string, string>): CardsVersions {
  return onCard(v, id, (card) => {
    const fields = readFields(spec, { ...card.fields, ...patch });
    if (spec.fields.every((f) => fields[f.key] === card.fields[f.key])) return card;
    const previous = !card.byHand && hasContent(card) ? stateOf(card) : card.previous;
    return { ...card, fields, byHand: true, previous };
  });
}

/** An empty card, written by hand. The screen chooses the id, so that its next changes find the card on the server. */
export function addCard(v: CardsVersions, spec: CardSpec, id: string, source: string): CardsVersions {
  const current = v.current ?? { ...EMPTY, source };
  if (!id || current.cards.length >= spec.maxCards || findCard(current, id)) return v;
  const card: Card = { id, fields: readFields(spec, {}), source, byHand: true, previous: null };
  return { ...v, current: { ...current, cards: [...current.cards, card] } };
}

export function removeCard(v: CardsVersions, id: string): CardsVersions {
  const card = findCard(v.current, id);
  if (!card) return v;
  const current = v.current!;
  const next = { ...current, cards: current.cards.filter((c) => c.id !== id), report: withoutId(current.report, id) };
  // An empty card leaves nothing to go back to.
  return { current: next, previous: hasContent(card) ? current : v.previous };
}

export function moveCardFirst(v: CardsVersions, id: string): CardsVersions {
  const card = findCard(v.current, id);
  if (!card || v.current!.cards[0] === card) return v;
  return { ...v, current: { ...v.current!, cards: [card, ...v.current!.cards.filter((c) => c !== card)] } };
}

export const canRevertCard = (card: Card): boolean => card.previous != null && hasContent(card.previous);

/** Swaps a card with its previous version: going back twice returns to where one was. */
export function revertCard(v: CardsVersions, id: string): CardsVersions {
  return onCard(
    v,
    id,
    (card) => (canRevertCard(card) ? { id, ...card.previous!, previous: stateOf(card) } : card),
    (r) => withoutId(r, id),
  );
}

export const canRevertCards = (v: CardsVersions): boolean => v.previous != null && v.previous.cards.some(hasContent);

export const revertCards = (v: CardsVersions): CardsVersions => (canRevertCards(v) ? { current: v.previous, previous: v.current } : v);

/** What a card step asks the model to write: the whole list, a change of it, or of one card. */
export type CardsAsk<D extends string> =
  | { kind: "cards"; document: D }
  | { kind: "cardsRevision"; document: D; change: string }
  | { kind: "cardRevision"; document: D; card: string; change: string };

export type CardsWriting = {
  /** The one card asked for; otherwise the whole list. */
  cardId?: string;
  /** Fingerprint of the sources the writing was asked with. */
  source: string;
  /** Prefix of the ids of the new cards (unique per writing). */
  idPrefix: string;
  acceptSource?: boolean;
};

const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase() && a.trim() !== "";

/** A card as a writing leaves it: untouched when nothing differs, otherwise a new version that can be undone. */
const rewritten = (card: Card, fields: Record<string, string>, source: string): Card =>
  sameFields(card.fields, fields) ? card : { id: card.id, fields, source, byHand: false, previous: hasContent(card) ? stateOf(card) : card.previous };

/** What a finished writing brings: `{ cards: [{ number, …fields }], changes: [] }`. `number` is the card's rank in the request (0 for a
 * new one); cards are recognised by their name first, then by that number (a renamed card). An unusable result changes nothing. */
export function applyCards(v: CardsVersions, spec: CardSpec, result: unknown, writing: CardsWriting): CardsVersions {
  const proposed = list(obj(result).cards)
    .map((raw) => ({ number: Number(obj(raw).number) || 0, fields: Object.fromEntries(Object.entries(readFields(spec, raw)).map(([k, x]) => [k, x.trim()])) }))
    .filter((p) => p.fields.name)
    .slice(0, spec.maxCards);
  if (!proposed.length) return v;
  const notes = strings(obj(result).changes).map((n) => n.trim()).filter(Boolean).slice(0, NOTES_MAX);
  const old = v.current?.cards ?? [];

  if (writing.cardId) {
    const card = findCard(v.current, writing.cardId);
    if (!card) return v;
    const updated = rewritten(card, proposed[0]!.fields, writing.source);
    const next = updated === card && writing.acceptSource
      ? { ...card, source: writing.source, previous: stateOf(card) }
      : updated;
    const report: CardsReport = { notes, added: [], changed: updated === card ? [] : [card.id], removed: [] };
    return { ...v, current: { ...v.current!, cards: old.map((c) => (c === card ? next : c)), report } };
  }

  const taken = new Set<Card>();
  const matches: (Card | undefined)[] = proposed.map((p) => {
    const found = old.find((c) => !taken.has(c) && sameName(c.fields.name ?? "", p.fields.name!));
    if (found) taken.add(found);
    return found;
  });
  proposed.forEach((p, i) => {
    const numbered = matches[i] ? undefined : old[p.number - 1];
    if (numbered && !taken.has(numbered)) {
      taken.add(numbered);
      matches[i] = numbered;
    }
  });
  const added: string[] = [];
  const changed: string[] = [];
  const cards = proposed.map((p, i): Card => {
    const match = matches[i];
    if (!match) {
      const id = `${writing.idPrefix}-${i + 1}`;
      added.push(id);
      return { id, fields: p.fields, source: writing.source, byHand: false, previous: null };
    }
    const next = rewritten(match, p.fields, writing.source);
    if (next !== match) changed.push(match.id);
    return next;
  });
  const removed = old.filter((c) => !taken.has(c) && hasContent(c)).map((c) => c.fields.name?.trim() || "Sans nom");
  const replaces = old.some(hasContent);
  return {
    current: { cards, source: writing.source, report: replaces ? { notes, added, changed, removed } : null },
    previous: replaces ? v.current : v.previous,
  };
}

/** Why the list cannot be validated yet, or null. */
export function cardsProblem(spec: CardSpec, value: CardsValue | null): string | null {
  const cards = value?.cards ?? [];
  if (!cards.length) return spec.text.none;
  const names = new Map<string, string>();
  for (const [i, card] of cards.entries()) {
    const name = card.fields.name?.trim() ?? "";
    const missing = spec.fields.filter((f) => spec.required.includes(f.key) && !card.fields[f.key]?.trim());
    if (missing.length) return `${spec.text.card} ${i + 1}${name ? ` (${name})` : ""} : remplis « ${missing[0]!.label} ».`;
    // Two names giving the same asset code would make one asset.
    const code = assetCodeForName(spec.assetType, name, i + 1) || name.toLowerCase();
    const twin = names.get(code);
    if (twin) return `Deux cartes portent le même nom (« ${twin} » et « ${name} ») : change l’un des deux.`;
    names.set(code, name);
  }
  return null;
}
