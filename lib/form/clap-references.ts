import { RANG_GARDE } from "../agents/inventory";
import { findAssetByName } from "../assets/asset-name";
import { MAX_REFS } from "../clips/clip-checks";
import type { CardsValue } from "./cards";
import type { DocumentKey } from "./draft";
import { elementKind, elementPieceIds, EXTRAS_ID, EXTRAS_NAME } from "./elements";
import type { Images } from "./images";
import { nameKey } from "./sequence";
import type { PlanSubjects } from "./sequence-plans";

/** The reference images of each plan, chosen at the clap without a model (P12). Pure, server side: the inventory's ranking brings
 * server modules with it, so the screen does not import this file. */

/** Something seen in a plan that may have a reference image. */
type Subject = { type: "personnage" | "decor" | "prop" | "vfx" | "oth"; document: DocumentKey; name: string; cardId?: string };

export function pieceElementSubjects(pieceId: string, value: CardsValue | null): Subject[] {
  return (value?.cards ?? []).flatMap((card): Subject[] => {
    if (!elementPieceIds(card.fields).includes(pieceId)) return [];
    const extras = card.id === EXTRAS_ID;
    const name = extras ? EXTRAS_NAME : card.fields.name?.trim();
    return name ? [{ type: extras ? "oth" : elementKind(card.fields), document: "elements", name, cardId: card.id }] : [];
  });
}

export function planSubjects(plan: PlanSubjects, elements: CardsValue | null = null): Subject[] {
  return [
    ...plan.characters.map((name): Subject => ({ type: "personnage", document: "cast", name })),
    ...(plan.setName ? [{ type: "decor", document: "sets", name: plan.setName } satisfies Subject] : []),
    ...pieceElementSubjects(plan.pieceId, elements),
  ];
}

type RegistryAsset = { id: number; code: string; type: string; label: string | null };

/** The registry assets of a plan's subjects, whether or not their image has arrived: what is kept first when there are too many
 * (P12). `images`: the card's own asset; failing that, the asset of that name. */
export function chooseReferences(subjects: readonly Subject[], images: Images, assets: readonly RegistryAsset[]): { codes: string[]; missing: string[]; dropped?: string[] } {
  const found: { code: string; type: string; name: string }[] = [];
  const missing: string[] = [];
  for (const subject of subjects) {
    const entry = subject.cardId ? images[`${subject.document}:${subject.cardId}`]
      : Object.entries(images).find(([key, e]) => key.startsWith(`${subject.document}:`) && nameKey(e.name) === nameKey(subject.name))?.[1];
    const asset = assets.find((a) => a.id === entry?.assetId && a.type === subject.type) ?? findAssetByName(subject.type, subject.name, [...assets]);
    if (!asset) missing.push(subject.name);
    else if (!found.some((f) => f.code === asset.code)) found.push({ code: asset.code, type: asset.type, name: subject.name });
  }
  const ranked = [...found].sort((a, b) => (RANG_GARDE[a.type] ?? 9) - (RANG_GARDE[b.type] ?? 9));
  const dropped = ranked.slice(MAX_REFS.picture).map((a) => a.name);
  return { codes: ranked.slice(0, MAX_REFS.picture).map((a) => a.code), missing, ...(dropped.length ? { dropped } : {}) };
}
