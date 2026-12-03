import type { LieuBrief } from "../agents/types";
import type { Card, CardSpec } from "./cards";

/** The sets of the film form: what a set card holds, what it becomes in the brief, and what it reads of the cast. Pure. */

export const SETS_SPEC: CardSpec = {
  assetType: "decor",
  maxCards: 4,
  fields: [
    { key: "name", label: "Nom", max: 60 },
    { key: "appearance", label: "Apparence : forme, matières et couleurs", max: 800, multiline: true },
    { key: "light", label: "Lumière et moment", max: 300, multiline: true, placeholder: "Ex. Fin de journée, soleil rasant orangé par la verrière" },
    { key: "landmarks", label: "Repères fixes, séparés par des points-virgules (le premier a son gros plan)", max: 400, multiline: true, placeholder: "Ex. la grande porte de chêne ; le four en briques ; le comptoir de zinc" },
  ],
  required: ["name", "appearance"],
  text: {
    card: "Décor",
    add: "Ajouter un décor",
    propose: "Proposer les décors",
    proposeAgain: "D’autres décors",
    changeOne: "Qu’est-ce qu’on change sur ce décor ?",
    changeAll: "Qu’est-ce qu’on change dans les décors ?",
    changeOnePlaceholder: "Ex. De nuit, éclairé par les seules braises.",
    changeAllPlaceholder: "Ex. Ajoute la cour derrière la forge, et retire le marché.",
    writing: "Le scénariste écrit les décors…",
    none: "Il faut au moins un décor.",
  },
};

/** The first landmark of a card's list: the subject of the close-up view of its image; "" without one. */
export const firstLandmark = (landmarks: string | undefined): string => (landmarks ?? "").split(/;|\r?\n|,(?!\d)|\.(?!\d)/).map((s) => s.trim()).find(Boolean) ?? "";

/** A set card as the brief's place (lot 3's pipeline builds the registry from it). Empty optional fields are left out. */
export function cardToPlaceBrief(fields: Record<string, string>): LieuBrief {
  const light = (fields.light ?? "").trim();
  const landmarks = (fields.landmarks ?? "").trim();
  return {
    nom: (fields.name ?? "").trim(),
    description: (fields.appearance ?? "").trim(),
    ...(light ? { aspect: { lumiere: light } } : {}),
    ...(landmarks ? { reperes: landmarks } : {}),
  };
}

/** What the writing of the sets reads of the cast: who lives in these places, and how big they are. */
export const castReadBySets = (cards: readonly Card[]): { name: string; role: string; size: string }[] =>
  cards.map(({ fields }) => ({ name: (fields.name ?? "").trim(), role: (fields.role ?? "").trim(), size: (fields.size ?? "").trim() })).filter((c) => c.name);
