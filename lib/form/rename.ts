import { cardSources, type CardsValue } from "./cards";
import { CARD_DOCUMENTS, DOCUMENT_KEYS, cardSource, sequenceSource, type FormDraft, type Versioned } from "./draft";
import { imageKey } from "./images";
import { findSet, sequenceSources, type SequenceValue } from "./sequence";
import { musicSource } from "./music";
import { followRenamedImpact, seedImpact } from "./impact";

/** A card renamed: the code replaces the old name, as a whole word, in the texts of the draft (design notes, §5). Nothing becomes
 * stale for it: validations and the fingerprints of what was written from those texts follow. Pure. */

/** `set`: a set card's name, which scenes may write loosely (« toit gelé » for « Le Toit gelé »). */
export type Rename = { from: string; to: string; set?: boolean };

/** Keys of a loose document that hold identifiers and choices, never prose. A lot adding one lists it here. */
const NOT_PROSE = new Set(["id", "key", "kind", "type", "source", "sources", "impact", "liaison", "link", "setId", "cardId", "intention", "handles", "clappedAt"]);

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Replaces every old name at once (two cards may swap theirs). Case matters: a name is not the common word spelled like it. */
export function renamer(renames: readonly Rename[]): (text: string) => string {
  const wanted = new Map(
    renames.map((r) => [r.from.trim(), r.to.trim()] as const).filter(([from, to]) => from.length > 1 && to && from !== to),
  );
  if (!wanted.size) return (text) => text;
  // The longest first: « Maya la Rouge » before « Maya ».
  const names = [...wanted.keys()].sort((a, b) => b.length - a.length).map(escape);
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(?:([Qq]ue|[Dd]e)([ \\t]+)|([Qq]u|[Dd])(['’]))?(${names.join("|")})(?![\\p{L}\\p{N}_])`, "gu");
  return (text) => text.replace(pattern, (match, full, space, short, apostrophe, name) => {
    const renamed = wanted.get(name);
    if (!renamed) return match;
    if (!full && !short) return renamed;
    if (/^[aeiouyàâäéèêëîïôöùûüÿæœ]/iu.test(renamed)) return `${short ?? full.slice(0, -1)}${apostrophe ?? "’"}${renamed}`;
    return `${full ?? `${short}e`}${space ?? " "}${renamed}`;
  });
}

function deep(value: unknown, replace: (text: string) => string): unknown {
  if (typeof value === "string") return replace(value);
  if (Array.isArray(value)) {
    const next = value.map((v) => deep(v, replace));
    return next.some((v, i) => v !== value[i]) ? next : value;
  }
  if (!value || typeof value !== "object") return value;
  const entries = Object.entries(value);
  const next = entries.map(([k, v]) => [k, NOT_PROSE.has(k) ? v : deep(v, replace)] as const);
  return next.some(([, v], i) => v !== entries[i]![1]) ? Object.fromEntries(next) : value;
}

/** The scenes placed in a renamed set stay in it, however they wrote its name. `before`: the sequence as it was. */
function placeScenes(draft: FormDraft, before: SequenceValue, replaced: SequenceValue, renames: readonly Rename[]): SequenceValue {
  const setRenames = renames.filter((rename) => rename.set && rename.to.trim());
  if (!setRenames.length) return replaced;
  const sets = (draft.documents.sets.current?.cards ?? []).map((card) => ({
    name: draft.images[imageKey("sets", card.id)]?.name ?? setRenames.find((rename) => rename.to === card.fields.name)?.from ?? card.fields.name ?? "",
  }));
  const scenes = replaced.scenes.map((scene, i) => {
    const old = before.scenes[i]!.set;
    const matched = findSet(old, sets);
    const moved = setRenames.find((rename) => matched?.name === rename.from);
    const set = moved?.to.trim() ?? old;
    return scene.set === set ? scene : { ...scene, set };
  });
  return scenes.some((s, i) => s !== replaced.scenes[i]) ? { ...replaced, scenes } : replaced;
}

/** A new version of a document's current value, validated if the one before was. */
function rewrite<T>(doc: Versioned<T>, current: T): Versioned<T> {
  if (current === doc.current) return doc;
  const revision = doc.revision + 1;
  return { ...doc, current, revision, validatedRevision: doc.validatedRevision === doc.revision ? revision : doc.validatedRevision };
}

export function renameInDraft(draft: FormDraft, renames: readonly Rename[]): FormDraft {
  draft = seedImpact(draft);
  const replace = renamer(renames);
  const documents: Record<string, Versioned<unknown>> = {};
  for (const key of DOCUMENT_KEYS) {
    const doc = draft.documents[key] as Versioned<unknown>;
    if (key === "style" || !doc.current) {
      documents[key] = doc;
      continue;
    }
    const cards = CARD_DOCUMENTS.find((d) => d === key);
    if (!cards) {
      const replaced = deep(doc.current, replace);
      documents[key] = rewrite(doc, key === "sequence" ? placeScenes(draft, doc.current as SequenceValue, replaced as SequenceValue, renames) : replaced);
      continue;
    }
    // The name field is left alone: it already says what its card is called. Except for a set named after a renamed character.
    const names = cards === "sets" && !renames.some((r) => r.set);
    const value = doc.current as CardsValue;
    const next = value.cards.map((card) => {
      const fields = Object.fromEntries(Object.entries(card.fields).map(([f, v]) => [f, (f === "name" && !names) || f === "kind" || f === "pieces" ? v : replace(v)]));
      return Object.entries(fields).some(([f, v]) => v !== card.fields[f]) ? { ...card, fields } : card;
    });
    documents[key] = next.some((c, i) => c !== value.cards[i]) ? rewrite(doc, { ...value, cards: next }) : doc;
  }
  const idea = replace(draft.inputs.idea);
  let renamed = { ...draft, inputs: idea === draft.inputs.idea ? draft.inputs : { ...draft.inputs, idea }, documents: documents as FormDraft["documents"] };
  // Cards that were up to date with their sources stay so.
  for (const document of CARD_DOCUMENTS) {
    const before = cardSource(draft, document);
    const after = cardSource(renamed, document);
    const doc = renamed.documents[document];
    if (before === after || !doc.current) continue;
    const follow = (source: string) => (source === before ? after : source);
    const current = { ...doc.current, source: follow(doc.current.source), cards: doc.current.cards.map((c) => ({ ...c, source: follow(c.source) })) };
    renamed = { ...renamed, documents: { ...renamed.documents, [document]: { ...doc, current, sources: cardSources(current) } } };
  }
  renamed = followSequence(draft, renamed);
  renamed = followRenamedImpact(draft, renamed);
  const music = renamed.documents.music;
  if (!music.current || music.current.source !== musicSource(draft)) return renamed;
  const source = musicSource(renamed);
  if (source === music.current.source) return renamed;
  return { ...renamed, documents: { ...renamed.documents, music: { ...music, current: { ...music.current, source }, sources: { _: source } } } };
}

/** The same for the sequence: what was up to date with the pitch before the rename stays so, piece by piece. */
function followSequence(draft: FormDraft, renamed: FormDraft): FormDraft {
  const before = sequenceSource(draft);
  const after = sequenceSource(renamed);
  const doc = renamed.documents.sequence;
  if (before === after || !doc.current) return renamed;
  const follow = (source: string) => (source === before ? after : source);
  const current: SequenceValue = {
    ...doc.current,
    source: follow(doc.current.source),
    scenes: doc.current.scenes.map((scene) => ({ ...scene, pieces: scene.pieces.map((p) => ({ ...p, source: follow(p.source) })) })),
  };
  return { ...renamed, documents: { ...renamed.documents, sequence: { ...doc, current, sources: sequenceSources(current) } } };
}
