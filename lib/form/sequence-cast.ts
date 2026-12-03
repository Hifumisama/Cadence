import { fingerprint } from "./cards";
import type { FormDraft } from "./draft";
import { nameKey, pieceCharacters, placedPieces, type SequenceCastMember, type SequenceValue } from "./sequence";

export function sequenceCast(draft: FormDraft): SequenceCastMember[] {
  return (draft.documents.cast.current?.cards ?? []).flatMap(({ fields }) => {
    const name = fields.name?.trim();
    const traits = [fields.role, fields.size, fields.movement, fields.weapons, fields.powers].map((value) => value?.replace(/\s+/g, " ").trim() ?? "");
    return name ? [{ name, traits: fingerprint(...traits) }] : [];
  });
}

/** Keep removed names while they still appear in the sequence, including in free narration. */
export function rememberSequenceCast(value: SequenceValue | null, cast: SequenceCastMember[], refresh = false): SequenceValue | null {
  if (!value || (value.castBasis && !refresh)) return value;
  const known = new Set(cast.map(({ name }) => nameKey(name)));
  const removed = (value.castBasis ?? []).filter(({ name }) => !known.has(nameKey(name)) && placedPieces(value)
    .some(({ piece }) => pieceCharacters(piece, [name])[0]?.present));
  return { ...value, castBasis: [...cast, ...removed].slice(0, 8) };
}
