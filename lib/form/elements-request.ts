import type { CardsAsk } from "./cards";
import type { CastRequest } from "./cast-request";
import { isReachable, type FormDraft } from "./draft";
import { elementCards, elementKind, elementPlacements, extrasCard } from "./elements";
import { placedPieces } from "./sequence";

export const SKILL_FORM_ELEMENTS = "form-elements";
export type ElementsAsk = CardsAsk<"elements">;

export function buildElementsRequest(draft: FormDraft, ask: ElementsAsk, visualStyle?: string): CastRequest {
  if (!isReachable(draft, "elements")) return { ok: false, erreur: "Valide d’abord la séquence." };
  const { pitch, cast, sequence, elements } = draft.documents;
  const cards = elementCards(elements.current);
  const crowd = extrasCard(elements.current);
  const pieceNumbers = (fields: Record<string, string>) => elementPlacements(sequence.current, fields).map((part) => part.number);
  const input = {
    pitch: pitch.current?.text ?? "",
    ton: pitch.current?.tone ?? "",
    genre: draft.inputs.genre,
    styleVisuel: visualStyle ?? "",
    personnages: (cast.current?.cards ?? []).map(({ fields }) => ({
      nom: fields.name, rôle: fields.role, apparence: fields.appearance, signeDistinctif: fields.recognisable,
      armes: fields.weapons, pouvoirs: fields.powers,
    })),
    morceaux: placedPieces(sequence.current).map(({ number, scene, piece }) => ({
      number, scène: scene.title, décor: scene.set, titre: piece.title,
      auDépart: piece.link === "coupe" ? piece.start : "",
      actions: piece.actions.map((action) => ({ texte: action.text, répliques: action.lines.map(({ name, text }) => ({ name, text })) })),
      présents: piece.cast, consigne: piece.directive,
    })),
    cartesExistantes: cards.map(({ fields }, i) => ({ ...fields, kind: elementKind(fields), number: i + 1, pieces: pieceNumbers(fields) })),
    figurantsExistants: crowd ? pieceNumbers(crowd.fields) : [],
  };
  if (ask.kind === "cards") {
    return { ok: true, skill: SKILL_FORM_ELEMENTS, input: JSON.stringify({ ...input, mode: "repérage" }), thinking: false, kind: ask.kind };
  }
  const change = ask.change.trim();
  if (!change) return { ok: false, erreur: "Dis ce qu’on change." };
  const target = ask.kind === "cardRevision" ? cards.findIndex((card) => card.id === ask.card) + 1 : undefined;
  if (target === 0) return { ok: false, erreur: "Cette carte n’existe plus." };
  return {
    ok: true, skill: SKILL_FORM_ELEMENTS, thinking: false, kind: ask.kind,
    input: JSON.stringify({ ...input, mode: target ? "retouche d’une carte" : "retouche de la liste", carteÀRetoucher: target, retoucheDemandée: change }),
  };
}
