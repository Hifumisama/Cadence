import { isVoiceOver } from "../agents/voice-over";
import type { PersonnageBrief } from "../agents/types";
import type { CardSpec } from "./cards";

/** The cast of the film form: what a character card holds, and what it becomes in the brief. Pure. */

const VOICE_OVER_WARNING = "Avec « pensée », « intérieur », « monologue » ou « voix off », les répliques de ce personnage seront dites en voix off.";

export const CAST_SPEC: CardSpec = {
  assetType: "personnage",
  maxCards: 4,
  fields: [
    { key: "name", label: "Nom", max: 60 },
    { key: "role", label: "Rôle et trait marquant", max: 200 },
    { key: "age", label: "Âge (facultatif)", max: 60 },
    { key: "size", label: "Taille", max: 120, placeholder: "Ex. 1 m 80, ou haut comme une maison" },
    { key: "appearance", label: "Apparence : corps et tenue, matières et couleurs", max: 800, multiline: true },
    { key: "recognisable", label: "Signe reconnaissable de loin", max: 200 },
    { key: "movement", label: "Façon de bouger", max: 300, multiline: true },
    { key: "weapons", label: "Armes", max: 300 },
    { key: "powers", label: "Pouvoirs", max: 300 },
    { key: "voice", label: "Voix", max: 300, multiline: true, warning: (v) => (isVoiceOver(v) ? VOICE_OVER_WARNING : null) },
  ],
  required: ["name", "appearance", "voice"],
  text: {
    card: "Personnage",
    first: "Héros",
    makeFirst: "En faire le héros",
    add: "Ajouter un personnage",
    propose: "Proposer la distribution",
    proposeAgain: "Une autre distribution",
    changeOne: "Qu’est-ce qu’on change sur ce personnage ?",
    changeAll: "Qu’est-ce qu’on change dans la distribution ?",
    changeOnePlaceholder: "Ex. Plus âgé, avec une cicatrice à la joue.",
    changeAllPlaceholder: "Ex. Ajoute un animal qui suit le héros, et retire le plus jeune.",
    writing: "Le scénariste écrit les personnages…",
    none: "Il faut au moins un personnage.",
  },
};

/** « Aucune », « — »… written in an optional field says nothing. */
const said = (v: string | undefined): string => {
  const text = (v ?? "").trim();
  return /^(aucune?s?|néant|rien|-+|—)\.?$/i.test(text) ? "" : text;
};

/** A cast card as the brief's character (lot 3 builds the registry from it). Empty optional fields are left out. */
export function cardToCharacterBrief(fields: Record<string, string>): PersonnageBrief {
  const optional = {
    age: said(fields.age),
    taille: said(fields.size),
    gestuelle: said(fields.movement),
    armes: said(fields.weapons),
    pouvoirs: said(fields.powers),
    voix: said(fields.voice),
  };
  return {
    nom: (fields.name ?? "").trim(),
    role: (fields.role ?? "").trim(),
    apparence: (fields.appearance ?? "").trim(),
    reconnaissable: (fields.recognisable ?? "").trim(),
    ...Object.fromEntries(Object.entries(optional).filter(([, v]) => v)),
  };
}
