import { findCard, fingerprint, type Card } from "./cards";
import { EXTRAS_DESCRIPTION, EXTRAS_ID, elementKind } from "./elements";
import { CARD_DOCUMENTS, type CardDocument, type FormDraft } from "./draft";

/** What a card's image is drawn from. Pure, and used by the screen: nothing of the server comes with it. A lot adding a card document
 * with images (elements) adds its case here. */

export function cardImageSource(draft: FormDraft, document: CardDocument, card: Card): string {
  const style = JSON.stringify(draft.documents.style.current);
  switch (document) {
    // Appearance (outfit included), size and style: the other fields are touched up without redrawing anything by themselves (P9).
    case "cast":
      return fingerprint(card.fields.appearance ?? "", card.fields.size ?? "", style);
    // Everything but the name is drawn.
    case "sets":
      return fingerprint(card.fields.appearance ?? "", card.fields.light ?? "", card.fields.landmarks ?? "", style);
    case "elements": {
      if (card.id === EXTRAS_ID) return fingerprint(EXTRAS_DESCRIPTION, style);
      const kind = elementKind(card.fields);
      const shape = kind === "vfx" ? [card.fields.extent, card.fields.behaviour] : [card.fields.size];
      return fingerprint(kind, card.fields.appearance ?? "", ...shape.map((text) => text ?? ""), style);
    }
  }
}

/** The same, for an item key (`<document>:<card>`); null when the card is gone. */
export function imageSource(draft: FormDraft, key: string): string | null {
  const document = CARD_DOCUMENTS.find((d) => key.startsWith(`${d}:`));
  if (!document) return null;
  const card = findCard(draft.documents[document].current, key.slice(document.length + 1));
  return card ? cardImageSource(draft, document, card) : null;
}
