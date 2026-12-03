import type { BriefContenu } from "../agents/types";
import { applyCards, cardsProblem, readCards, type Card, type CardSpec, type CardsValue, type CardsVersions, type CardsWriting } from "./cards";
import { nameKey, PIECES_MAX, placedPieces, type SequenceValue } from "./sequence";

export const EXTRAS_ID = "background-extras";
export const EXTRAS_NAME = "Figurants";
export const EXTRAS_DESCRIPTION = "Une seule image d'un groupe de figurants différents, visibles en pied : âges, morphologies, silhouettes, visages et tenues variés. Personnes anonymes adaptées à l'époque du film, sur fond uni, côte à côte et espacées. Aucun personnage principal, aucune répétition de la même personne, aucun texte.";

export const ELEMENTS_SPEC: CardSpec = {
  assetType: "prop",
  maxCards: 6,
  fields: [
    { key: "name", label: "Nom", max: 100 },
    { key: "kind", label: "Type", max: 4 },
    { key: "appearance", label: "Apparence", max: 600, multiline: true },
    { key: "size", label: "Taille", max: 120 },
    { key: "extent", label: "Ampleur", max: 120 },
    { key: "behaviour", label: "Comportement", max: 340, multiline: true },
    { key: "pieces", label: "Morceaux", max: 18000 },
  ],
  required: ["name", "appearance"],
  text: {
    card: "Carte", add: "Ajouter un objet ou un effet",
    propose: "Repérer les objets et effets", proposeAgain: "Rechercher dans la séquence",
    changeOne: "Qu’est-ce qu’on change sur cette carte ?", changeAll: "Qu’est-ce qu’on change dans la liste ?",
    changeOnePlaceholder: "Précise l’apparence ou les morceaux concernés…", changeAllPlaceholder: "Précise ce qu’il faut repérer dans la séquence…",
    writing: "Le scénariste repère les objets, les effets et les figurants…", none: "",
  },
};

export const elementKind = (fields: Record<string, string>): "prop" | "vfx" => fields.kind === "vfx" ? "vfx" : "prop";
export const elementCards = (value: CardsValue | null): Card[] => (value?.cards ?? []).filter((c) => c.id !== EXTRAS_ID);
export const extrasCard = (value: CardsValue | null): Card | undefined => value?.cards.find((c) => c.id === EXTRAS_ID);

export function elementPieceIds(fields: Record<string, string>): string[] {
  try {
    const pieces: unknown = JSON.parse(fields.pieces || "[]");
    return Array.isArray(pieces) ? pieces.filter((p): p is string => typeof p === "string").slice(0, PIECES_MAX) : [];
  } catch {
    return [];
  }
}

export function readElements(raw: unknown): CardsValue | null {
  const value = raw as { cards?: Card[] } | null;
  if (!Array.isArray(value?.cards)) return null;
  const cards = value.cards.filter((card) => card?.id !== EXTRAS_ID);
  const crowd = readCards({ ...ELEMENTS_SPEC, maxCards: 1 }, { cards: value.cards.filter((card) => card?.id === EXTRAS_ID) })?.cards[0];
  const read = readCards(ELEMENTS_SPEC, { ...value, cards })!;
  return crowd && elementPieceIds(crowd.fields).length ? { ...read, cards: [...read.cards, crowd] } : read;
}

export function elementPlacements(sequence: SequenceValue | null, fields: Record<string, string>) {
  const ids = new Set(elementPieceIds(fields));
  return placedPieces(sequence).filter(({ piece }) => ids.has(piece.id));
}

export function extrasWithPieces(value: CardsValue, ids: string[], source: string): CardsValue {
  const cards = elementCards(value);
  if (!ids.length) return { ...value, cards };
  const existing = extrasCard(value);
  const fields = { name: EXTRAS_NAME, pieces: JSON.stringify(ids) };
  const crowd = { id: EXTRAS_ID, fields, source, byHand: false, previous: null };
  return { ...value, cards: [...cards, existing?.fields.pieces === fields.pieces ? existing : crowd] };
}

export const emptyElements = (source: string): CardsValue => ({ cards: [], source, report: null });

export function elementsProblem(value: CardsValue | null): string | null {
  const cards = elementCards(value);
  if (!cards.length) return null;
  const problem = cardsProblem(ELEMENTS_SPEC, { ...value!, cards });
  if (problem) return problem;
  for (const { fields } of cards) {
    const needed = elementKind(fields) === "vfx" ? [["extent", "Ampleur"], ["behaviour", "Comportement"]] : [["size", "Taille"]];
    const missing = needed.find(([key]) => !fields[key!]?.trim());
    if (missing) return `« ${fields.name} » : remplis « ${missing[1]} ».`;
  }
  return null;
}

type BriefElement = NonNullable<BriefContenu["elements"]>[number];

export function cardToElementBrief(fields: Record<string, string>): BriefElement {
  const nature = elementKind(fields);
  const appearance = fields.appearance?.trim() ?? "";
  const size = fields.size?.trim();
  const extent = fields.extent?.trim();
  const behaviour = fields.behaviour?.trim();
  return {
    nom: fields.name?.trim() ?? "",
    nature,
    description: nature === "prop" && size ? `${appearance.replace(/[.\s]+$/, "")}. Taille : ${size}` : appearance,
    ...(nature === "vfx" && extent ? { ampleur: extent } : {}),
    ...(nature === "vfx" && behaviour ? { comportement: behaviour } : {}),
  };
}

type ResultCard = Record<string, unknown> & { name: string; number: number; pieces: string };
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" ? value as Record<string, unknown> : {};

export function applyElements(
  versions: CardsVersions,
  result: unknown,
  sequence: SequenceValue | null,
  writing: CardsWriting & { refresh: boolean; extrasOnly?: boolean },
): CardsVersions {
  const output = record(result);
  const placed = placedPieces(sequence);
  const idsFor = (numbers: unknown): string[] => Array.isArray(numbers)
    ? placed.filter(({ number }) => numbers.includes(number)).map(({ piece }) => piece.id)
    : [];
  if (writing.extrasOnly) {
    if (!versions.current || !Array.isArray(output.extras)) return versions;
    return { current: extrasWithPieces(versions.current, idsFor(output.extras), writing.source), previous: versions.current };
  }
  if (!Array.isArray(output.cards)) return versions;
  const candidates = output.cards.flatMap((raw): ResultCard[] => {
    const card = record(raw);
    const name = typeof card.name === "string" ? card.name.trim().slice(0, 100) : "";
    if (!name || (card.kind !== "prop" && card.kind !== "vfx")) return [];
    return [{ ...card, name, number: typeof card.number === "number" ? card.number : 0, pieces: JSON.stringify(idsFor(card.pieces)) }];
  });
  const old = elementCards(versions.current);
  const current = versions.current ? { ...versions.current, cards: old } : null;
  if (writing.cardId) {
    if (writing.cardId === EXTRAS_ID || !candidates.length) return versions;
    const revised = applyCards({ current, previous: versions.previous }, ELEMENTS_SPEC, { ...output, cards: candidates }, writing);
    if (!revised.current) return versions;
    const extras = extrasCard(versions.current);
    return { ...versions, current: { ...revised.current, cards: [...revised.current.cards, ...(extras ? [extras] : [])] } };
  }

  // Existing cards get first claim on the six places. Refresh their appearances only when an explicit change was requested.
  const taken = new Set<ResultCard>();
  const matches = old.map((card, i) => {
    const key = nameKey(card.fields.name ?? "");
    const match = candidates.find((option) => !taken.has(option) && (key ? nameKey(option.name) === key : option.number === i + 1));
    if (match) taken.add(match);
    return match;
  });
  for (const [i, match] of matches.entries()) {
    if (match || writing.refresh) continue;
    const renamed = candidates.find((option) => !taken.has(option) && option.number === i + 1);
    if (renamed) {
      taken.add(renamed);
      matches[i] = renamed;
    }
  }

  const linedUp = old.map((card, i) => {
    const match = matches[i];
    const fields = match && !writing.refresh ? match : { ...card.fields, pieces: match?.pieces ?? (writing.refresh ? "[]" : card.fields.pieces) };
    const name = match && !writing.refresh ? match.name : (card.fields.name ?? "");
    return { ...fields, name, number: i + 1 };
  });
  const names = new Set(linedUp.map((c) => nameKey(c.name)));
  const newCards = candidates.filter((candidate) => {
    const key = nameKey(candidate.name);
    if (taken.has(candidate) || names.has(key)) return false;
    names.add(key);
    return true;
  });
  const available = ELEMENTS_SPEC.maxCards - old.length;
  const overflow = newCards.slice(available).map((c) => c.name);
  const notes = Array.isArray(output.changes) ? [...output.changes] : [];
  if (overflow.length) notes.push(`Limite de six cartes atteinte. Autres éléments repérés : ${overflow.join(", ")}.`);
  const proposal = [...linedUp, ...newCards.slice(0, available).map((card) => ({ ...card, number: 0 }))];
  // The generic writer ignores nameless cards. Preserve a new blank card too if the author hasn't filled it in yet.
  const written = applyCards({ current, previous: versions.previous }, ELEMENTS_SPEC, { cards: proposal, changes: notes }, writing).current
    ?? emptyElements(writing.source);
  const restored = old.filter((card) => !written.cards.some((c) => c.id === card.id));
  const next = { ...written, source: writing.source, cards: [...written.cards, ...restored] };
  const report = next.report ? { ...next.report, removed: [] } : overflow.length ? { notes: notes.filter((note): note is string => typeof note === "string"), added: [], changed: [], removed: [] } : null;
  const crowd = Array.isArray(output.extras) ? idsFor(output.extras) : elementPieceIds(extrasCard(versions.current)?.fields ?? {});
  return { current: extrasWithPieces({ ...next, report }, crowd, writing.source), previous: versions.current ?? versions.previous };
}
