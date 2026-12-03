import { findAssetByName, normalizeName, type NamedAsset } from "../assets/asset-name";
import { descriptionLieu, descriptionPersonnage } from "../agents/registry";
import type { DetailsDuBrief } from "../agents/registry";
import { cardToCharacterBrief } from "./cast";
import { findCard, type Card } from "./cards";
import { CARD_DOCUMENTS, type CardDocument, type FormDraft } from "./draft";
import { cardToElementBrief, elementCards, elementPlacements, EXTRAS_DESCRIPTION, EXTRAS_ID, EXTRAS_NAME } from "./elements";
import { cardImageSource } from "./image-source";
import { imageKey } from "./images";
import { cardToPlaceBrief, firstLandmark } from "./sets";

/** What a card of the form becomes in the registry (server side: what its image is drawn from is in image-source.ts, which the screen
 * reads too). Pure. */

/** A card may link an unlabelled legacy asset by code, or a labelled one by name. */
export function registryAssetForCard<A extends NamedAsset>(item: RegistryItem, assets: readonly A[]): A | null {
  const name = normalizeName(item.name);
  return findAssetByName(item.assetType, item.name, assets.filter((asset) =>
    (asset.type === undefined || asset.type === item.assetType) && (!asset.label?.trim() || normalizeName(asset.label) === name),
  ), item.rank);
}

export type RegistryItem = {
  key: string;
  assetType: string;
  name: string;
  /** Its rank among the cards, from 1: the fallback code of a name without latin letters. */
  rank: number;
  /** The asset's canonical description (French): what is SEEN. */
  description: string;
  /** Fingerprint of what the image is drawn from: when it changes, the image is « à refaire » (P9). */
  source: string;
  /** The brief entry the prompt writer reads about this asset. */
  details?: DetailsDuBrief;
  /** A set: its first landmark, shown close up if the written prompt names none. */
  landmark?: string;
};

/** A character as the image reads it: powers (an action drawn on a reference stays in every clip) and voice are left out. */
function visibleCharacter(fields: Record<string, string>) {
  const { pouvoirs: _powers, voix: _voice, ...seen } = cardToCharacterBrief(fields);
  return seen;
}

function item(draft: FormDraft, document: CardDocument, card: Card, rank: number): RegistryItem {
  const source = cardImageSource(draft, document, card);
  switch (document) {
    case "cast": {
      const entry = visibleCharacter(card.fields);
      return {
        key: imageKey(document, card.id),
        assetType: "personnage",
        name: entry.nom,
        rank,
        description: descriptionPersonnage(entry),
        source,
        details: { section: "personnages", entree: entry },
      };
    }
    case "elements": {
      const key = imageKey(document, card.id);
      if (card.id === EXTRAS_ID) return { key, assetType: "oth", name: EXTRAS_NAME, rank, description: EXTRAS_DESCRIPTION, source };
      const entry = cardToElementBrief(card.fields);
      const description = [entry.description, entry.ampleur && `Ampleur : ${entry.ampleur}`, entry.comportement && `Comportement : ${entry.comportement}`].filter(Boolean).join(" · ");
      return { key, assetType: entry.nature, name: entry.nom, rank, description, source, details: { section: "elements", entree: entry } };
    }
    case "sets": {
      const entry = cardToPlaceBrief(card.fields);
      const landmark = firstLandmark(card.fields.landmarks);
      return {
        key: imageKey(document, card.id),
        assetType: "decor",
        name: entry.nom,
        rank,
        description: descriptionLieu(entry),
        source,
        details: { section: "lieux", entree: entry },
        ...(landmark ? { landmark } : {}),
      };
    }
  }
}

export const registryItems = (draft: FormDraft, document: CardDocument): RegistryItem[] =>
  (draft.documents[document].current?.cards ?? []).flatMap((card, i) =>
    isRegistryCard(draft, document, card) ? [item(draft, document, card, i + 1)] : []);

const isRegistryCard = (draft: FormDraft, document: CardDocument, card: Card): boolean =>
  document !== "elements" || card.id !== EXTRAS_ID || elementPlacements(draft.documents.sequence.current, card.fields).length > 0;

export function registryItem(draft: FormDraft, key: string): RegistryItem | null {
  const document = CARD_DOCUMENTS.find((d) => key.startsWith(`${d}:`));
  if (!document) return null;
  const value = draft.documents[document].current;
  const card = findCard(value, key.slice(document.length + 1));
  return card && isRegistryCard(draft, document, card) ? item(draft, document, card, value!.cards.indexOf(card) + 1) : null;
}

/** What the prompt writer reads of the film, the form's project having no written brief yet. */
export function briefExtract(draft: FormDraft): Record<string, unknown> {
  const pitch = draft.documents.pitch.current;
  const genreTon = [draft.inputs.genre.trim(), pitch?.tone.trim()].filter(Boolean).join(" · ");
  return {
    arc: pitch?.text.trim() ?? "",
    ...(genreTon ? { genreTon } : {}),
    personnages: (draft.documents.cast.current?.cards ?? []).map((c) => visibleCharacter(c.fields)),
    lieux: (draft.documents.sets.current?.cards ?? []).map((c) => cardToPlaceBrief(c.fields)),
    elements: elementCards(draft.documents.elements.current).map((c) => cardToElementBrief(c.fields)),
  };
}
