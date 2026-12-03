import { cardSources, fingerprint } from "./cards";
import { cardSource, isWriting, sequenceSource, type CardDocument, type DocumentKey, type FormDraft } from "./draft";
import { elementPieceIds, EXTRAS_ID } from "./elements";
import { imageKey } from "./images";
import type { ImpactStamp } from "./impact-stamp";
import { musicSource } from "./music";
import { reviewSource } from "./review";
import { findSet, pieceCharacters, placedPieces, sequenceSources, totalSeconds, type SequencePiece } from "./sequence";

type WholeDocument = "style" | "sequence" | "elements" | "music" | "review";
type Target =
  | { [K in WholeDocument]: { kind: K; document: K } }[WholeDocument]
  | { kind: "card"; document: CardDocument; id: string }
  | { kind: "piece"; document: "sequence"; id: string }
  | { kind: "line"; document: "sequence"; action: string; index: number };

export type ImpactFlag = Target & { key: string; label: string; reasons: string[]; token: string };
type Item = Target & { key: string; label: string };
type Stamp = (item: Item, previous: ImpactStamp | undefined, current: ImpactStamp) => ImpactStamp | undefined;

const cardDocuments = ["cast", "sets", "elements"] as const;
const markedTraits = ["movement", "weapons", "powers"];
const cardKey = (document: CardDocument, id: string) => `${document}:${id}`;
export const pieceImpactKey = (id: string) => `piece:${id}`;
export const lineImpactKey = (id: string, index: number) => `line:${id}:${index}`;

/** The cast dependency is keyed by card ID. The registered name still resolves
 * narration while the author is typing a pending rename. */
function castForPiece(draft: FormDraft, piece: SequencePiece): ImpactStamp {
  const marks: ImpactStamp = {};
  for (const card of draft.documents.cast.current?.cards ?? []) {
    const names = [card.fields.name, draft.images[imageKey("cast", card.id)]?.name].filter((name): name is string => Boolean(name?.trim()));
    if (pieceCharacters(piece, names).some(({ present }) => present)) {
      marks[`cast:${card.id}`] = fingerprint(...markedTraits.map((field) => card.fields[field] ?? ""));
    }
  }
  return marks;
}

function sequenceParts(pieces: SequencePiece[]): string {
  return fingerprint(JSON.stringify(pieces.map(({ id, title, start, cast, actions }) =>
    [id, title, start, cast, actions.map(({ text }) => text)])));
}

/** Traverse the authored items and the exact dependencies each one can mark. */
function mapImpact(draft: FormDraft, stamp: Stamp): FormDraft {
  const { documents, inputs } = draft;
  const pitch = fingerprint(documents.pitch.current?.text ?? "");
  const tone = fingerprint(documents.pitch.current?.tone ?? "");
  const replace = <T extends { impact?: ImpactStamp }>(value: T, item: Item, source: ImpactStamp): T => {
    const impact = stamp(item, value.impact, source);
    return impact === value.impact ? value : { ...value, impact };
  };
  const style = documents.style.current ? replace(documents.style, { key: "style", kind: "style", document: "style", label: "Style" }, { pitch }) : documents.style;
  const sequence = documents.sequence;
  const placed = placedPieces(sequence.current);
  const castByPiece = new Map(placed.map(({ piece }) => [piece.id, castForPiece(draft, piece)]));
  const castForPieces = (pieces: SequencePiece[]): ImpactStamp => Object.assign({}, ...pieces.map(({ id }) => castByPiece.get(id)));
  const scenes = sequence.current?.scenes ?? [];
  const sets = (documents.sets.current?.cards ?? []).map((card) => ({ id: card.id, name: card.fields.name ?? "" }));
  const cards = Object.fromEntries(cardDocuments.map((document) => {
    const doc = documents[document];
    if (!doc.current?.cards.length) return [document, doc];
    const next = doc.current.cards.map((card) => {
      const name = card.fields.name?.trim() || (card.id === EXTRAS_ID ? "Figurants" : "Sans nom");
      const item: Item = { document, kind: "card", id: card.id, key: cardKey(document, card.id), label: name };
      if (document === "cast") return replace(card, item, { pitch });
      if (document === "sets") {
        const located = scenes.filter((scene) => {
          const current = findSet(scene.set, sets);
          const oldName = draft.images[imageKey("sets", card.id)]?.name;
          return current?.name === card.fields.name || (!current && oldName === scene.set);
        });
        const pieces = located.flatMap((scene) => scene.pieces);
        return replace(card, item, { pitch, sequence: fingerprint(sequenceParts(pieces), ...located.map(({ id, ambiance }) => `${id} ${ambiance}`)), ...castForPieces(pieces) });
      }
      const ids = new Set(elementPieceIds(card.fields));
      const pieces = placed.filter(({ piece }) => ids.has(piece.id) || (card.id !== EXTRAS_ID && pieceCharacters(piece, [name])[0]?.present)).map(({ piece }) => piece);
      return replace(card, item, { pitch, sequence: sequenceParts(pieces), ...castForPieces(pieces) });
    });
    return [document, next.some((card, i) => card !== doc.current!.cards[i]) ? { ...doc, current: { ...doc.current, cards: next } } : doc];
  })) as Pick<FormDraft["documents"], CardDocument>;
  // The list of objects and effects as a whole: a changed sequence may show things no card covers yet.
  const elements = cards.elements.current
    ? replace(cards.elements, { key: "elements", kind: "elements", document: "elements", label: "Objets et effets" }, { sequence: sequenceParts(placed.map(({ piece }) => piece)) })
    : cards.elements;
  const music = documents.music;
  const musicValue = music.current && replace(music.current, { kind: "music", document: "music", key: "music", label: "Musique" }, { pitch, tone });
  const review = documents.review;
  const reviewed = review.current?.model ? replace(review, { kind: "review", document: "review", key: "review", label: "Relecture" }, { pitch }) : review;
  const sequenceValue = sequence.current && replace(sequence.current, { kind: "sequence", document: "sequence", key: "sequence", label: "Séquence" }, { tone, seconds: String(inputs.durationSeconds) });
  let number = 0;
  const nextScenes = scenes.map((scene) => {
    const pieces = scene.pieces.map((piece) => {
      const label = `Morceau ${++number} « ${piece.title.trim() || "sans titre"} »`;
      const next = replace(piece, { kind: "piece", document: "sequence", key: pieceImpactKey(piece.id), id: piece.id, label }, { pitch, ...castByPiece.get(piece.id) });
      const actions = piece.actions.map((action) => {
        const lines = action.lines.map((line, index) => replace(line, {
          kind: "line", document: "sequence", key: lineImpactKey(action.id, index), action: action.id, index,
          label: `${label} · réplique de ${line.name || "locuteur inconnu"} « ${line.text} »`,
        }, { language: fingerprint(inputs.language) }));
        return lines.some((line, i) => line !== action.lines[i]) ? { ...action, lines } : action;
      });
      return actions.some((action, i) => action !== piece.actions[i]) ? { ...next, actions } : next;
    });
    return pieces.some((piece, i) => piece !== scene.pieces[i]) ? { ...scene, pieces } : scene;
  });
  const nextSequence = sequenceValue && nextScenes.some((scene, i) => scene !== scenes[i]) ? { ...sequenceValue, scenes: nextScenes } : sequenceValue;
  if (style === documents.style && reviewed === review && musicValue === music.current && nextSequence === sequence.current && elements === documents.elements &&
    documents.cast === cards.cast && documents.sets === cards.sets) return draft;
  return { ...draft, documents: {
    ...documents, ...cards, elements, style, review: reviewed,
    music: musicValue === music.current ? music : { ...music, current: musicValue },
    sequence: nextSequence === sequence.current ? sequence : { ...sequence, current: nextSequence },
  } };
}

const sources = (draft: FormDraft): Map<string, ImpactStamp> => {
  const seen = new Map<string, ImpactStamp>();
  mapImpact(draft, (item, previous, current) => {
    seen.set(item.key, current);
    return previous;
  });
  return seen;
};

/** Older cards already carry the pitch fingerprint. The opaque source of an
 * older sequence cannot reliably tell which individual input changed. */
function legacyStamp(draft: FormDraft, item: Item, current: ImpactStamp): ImpactStamp {
  if (item.kind !== "card" || item.document === "elements") return current;
  const source = draft.documents[item.document].current?.cards.find(({ id }) => id === item.id)?.source;
  return source && /^[0-9a-f]{8}$/.test(source) ? { ...current, pitch: source } : current;
}

export function seedImpact(draft: FormDraft, match: (item: Item) => boolean = () => true): FormDraft {
  const activeCast = new Set((draft.documents.cast.current?.cards ?? []).map(({ id }) => `cast:${id}`));
  return mapImpact(draft, (item, previous, current) => {
    if (!match(item)) return previous;
    if (!previous) return legacyStamp(draft, item, current);
    // A character newly involved in the item starts with their current traits.
    // Keep an old dependency on a removed character until the author resolves it.
    const retained = Object.entries(previous).filter(([key]) => !activeCast.has(key) || key in current);
    const added = Object.entries(current).filter(([key]) => activeCast.has(key) && !(key in previous));
    return retained.length === Object.keys(previous).length && !added.length ? previous : Object.fromEntries([...retained, ...added]);
  });
}

/** A rename, or pieces associated by hand, changes hashes without changing what the
 * author needs to review. Carry forward each dependency that was still current. */
export function followRenamedImpact(before: FormDraft, after: FormDraft): FormDraft {
  const old = sources(before);
  return mapImpact(after, ({ key }, previous, current) => {
    const prior = old.get(key);
    if (!previous || !prior) return previous;
    return Object.fromEntries(Object.entries(previous).map(([field, hash]) => [field, prior[field] === hash && current[field] !== undefined ? current[field] : hash]));
  });
}

export function openImpact(draft: FormDraft): ImpactFlag[] {
  const flags: ImpactFlag[] = [];
  const castNames = new Map((draft.documents.cast.current?.cards ?? []).map(({ id, fields }) => [id, fields.name]));
  mapImpact(draft, (item, previous, current) => {
    const old = previous ?? legacyStamp(draft, item, current);
    const reasons: string[] = [];
    if (old.pitch !== current.pitch) reasons.push("Le pitch a changé.");
    if (old.tone !== current.tone) reasons.push("Le ton a changé.");
    if (old.language !== current.language) reasons.push(`Langue des dialogues : ${draft.inputs.language}.`);
    if (old.seconds !== undefined && old.seconds !== current.seconds) {
      const gap = totalSeconds(draft.documents.sequence.current) - draft.inputs.durationSeconds;
      reasons.push(`Durée visée : ${old.seconds} → ${current.seconds} s. ${gap === 0 ? "La séquence atteint la durée visée." : `La séquence est ${Math.abs(gap)} s trop ${gap < 0 ? "courte" : "longue"}.`}`);
    }
    if (old.sequence !== current.sequence) reasons.push(item.kind === "elements"
      ? "La séquence a changé : de nouveaux objets ou effets ont pu apparaître."
      : "Les passages associés ont changé. Vérifie le repérage.");
    const changedCast = Object.keys(old).filter((key) => key.startsWith("cast:") && (
      !castNames.has(key.slice(5)) || (current[key] !== undefined && old[key] !== current[key])
    ));
    for (const key of changedCast) {
      const name = castNames.get(key.slice(5));
      reasons.push(name ? `Les armes, pouvoirs ou mouvements de « ${name} » ont changé.` : "Un personnage concerné a été retiré.");
    }
    if (reasons.length) {
      const entries = (stamp: ImpactStamp) => Object.entries(stamp).sort(([a], [b]) => a.localeCompare(b));
      flags.push({ ...item, reasons, token: fingerprint(JSON.stringify([entries(old), entries(current), reasons])) });
    }
    return previous;
  });
  return flags;
}

/** Accepting a source only changes the stamp and its legacy mirror. The
 * document's validation, current text and undo history are untouched. */
export function keepImpact(draft: FormDraft, document: DocumentKey, key: string, token: string): FormDraft {
  const flag = openImpact(draft).find((item) => item.document === document && item.key === key && item.token === token);
  if (!flag || isWriting(draft, flag.document)) return draft;
  const next = refreshImpact(draft, (item) => item.key === key);
  if (flag.kind === "card") {
    const doc = next.documents[flag.document];
    const current = { ...doc.current!, cards: doc.current!.cards.map((card) => card.id === flag.id ? { ...card, source: cardSource(next, flag.document) } : card) };
    return { ...next, documents: { ...next.documents, [flag.document]: { ...doc, current, sources: cardSources(current) } } };
  }
  if (flag.kind === "piece" || flag.kind === "sequence") {
    const doc = next.documents.sequence;
    const current = doc.current!;
    const source = sequenceSource(next);
    const value = flag.kind === "sequence" ? { ...current, source } : { ...current, scenes: current.scenes.map((scene) => ({
      ...scene, pieces: scene.pieces.map((piece) => piece.id === flag.id ? { ...piece, source } : piece),
    })) };
    return { ...next, documents: { ...next.documents, sequence: { ...doc, current: value, sources: sequenceSources(value) } } };
  }
  if (flag.kind === "music" && next.documents.music.current) {
    const doc = next.documents.music;
    const source = musicSource(next);
    return { ...next, documents: { ...next.documents, music: { ...doc, current: { ...doc.current!, source }, sources: { _: source } } } };
  }
  if (flag.kind === "review" && next.documents.review.current?.model) {
    const doc = next.documents.review;
    const source = reviewSource(next);
    return { ...next, documents: { ...next.documents, review: { ...doc, current: { ...doc.current, model: { ...doc.current!.model!, source } }, sources: { _: source } } } };
  }
  return next;
}

export function refreshImpact(draft: FormDraft, match: (item: Item) => boolean): FormDraft {
  return mapImpact(draft, (item, previous, current) => match(item) ? current : previous);
}

