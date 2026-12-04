/** The mini sheet of a main character or of the main set, shown as a card right after the synopsis (mock-up v7, 2026-12-05).
 * The screenwriter proposes three variants; the author picks one, edits it and validates: the CODE writes it into the film
 * sheet. This module is the contract shared by the data, the screen and the screenwriter. Pure.
 * Keys stay in French: they are stored JSON, next to the brief's own keys. */

export const SHEET_TARGETS = ["personnage", "lieu"] as const;
export type SheetTarget = (typeof SHEET_TARGETS)[number];

export const PALETTE_ROLES = {
  humanoide: ["principale", "secondaire", "accent", "cheveux", "peau"],
  creature: ["corps", "secondaire", "yeux", "accent", "tenue"],
  lieu: ["ciel", "formes", "sol", "lumiere", "accent"],
} as const;
export type SheetNature = keyof typeof PALETTE_ROLES;
export type PaletteRole = (typeof PALETTE_ROLES)[SheetNature][number];

/** `nom` is the colour's French name (image models read names, never hex values); `hex` is for the screen. */
export type SheetColor = { role: PaletteRole; nom: string; hex: string };

/** Schematic placeholders drawn by the code. Never an image, never a reference. Absent = chosen from the sheet. */
export const CHARACTER_SHAPES = ["femme", "homme", "neutre", "quadrupede", "oiseau", "dragon", "bandes"] as const;
export const PLACE_SHAPES = ["interieur", "ville", "foret", "paysage", "eau", "celeste", "bandes"] as const;
export type CharacterShape = (typeof CHARACTER_SHAPES)[number];
export type PlaceShape = (typeof PLACE_SHAPES)[number];

export const DAY_MOMENTS = ["aube", "jour", "crepuscule", "nuit"] as const;
export type DayMoment = (typeof DAY_MOMENTS)[number];
export const WEATHERS = ["pluie", "brume"] as const;
export type Weather = (typeof WEATHERS)[number];

export const GENDERS = ["Femme", "Homme", "Autre"] as const;
export const MAX_VARIANTS = 3;
export const MAX_PALETTE = 5;
export const MAX_POWERS = 3;
/** Sheets proposed unasked: this many main characters, then the main set. */
export const MAX_CHARACTER_SHEETS = 3;

/** `role` says which palette colour the piece takes (a dressed creature: `principale` = `tenue`, `secondaire` = `accent`). */
export type SheetPiece = { piece: string; role: "principale" | "secondaire" };

type CharacterBase = {
  /** One line telling this variant apart from the others. */
  resume: string;
  nom: string;
  tenue: { pieces: SheetPiece[]; matieres: string };
  accessoires: string[];
  signe: string;
  /** Never drawn on the reference sheet. */
  pouvoirs: string[];
  palette: SheetColor[];
  repere?: CharacterShape;
};

export type HumanoidVariant = CharacterBase & { nature: "humanoide"; age: string; genre: string; silhouette: string; visage: string; cheveux: string };

/** `taille` is said by comparison ("tient dans une main", "haut comme une maison"). An undressed creature has no pieces. */
export type CreatureVariant = CharacterBase & { nature: "creature"; espece: string; taille: string; corps: string; revetement: string; tete: string };

export type PlaceVariant = {
  nature: "lieu";
  resume: string;
  nom: string;
  description: string;
  lumiere: string;
  matieres: string;
  moment: DayMoment;
  meteo?: Weather;
  palette: SheetColor[];
  repere?: PlaceShape;
};

export type CharacterVariant = HumanoidVariant | CreatureVariant;
export type SheetVariant = CharacterVariant | PlaceVariant;

/** The card under a screenwriter's message. Three variants for a proposal; a single one for a change the author asked
 * for in the chat on an already validated sheet. `conseillee` (index in `variantes`, from 0) and `raison` answer « Je te laisse
 * décider » on the screen. */
export type SheetCard = { cible: SheetTarget; nom: string; variantes: SheetVariant[]; conseillee?: number; raison?: string };

/** Carried by the user message the « Valider » button sends. */
export type SheetValidation = { cible: SheetTarget; nom: string; valeurs: SheetVariant };
/** Carried by the user message the « Plus tard » button sends. */
export type SheetSkip = { cible: SheetTarget; nom: string };

export const sheetValidationMessage = (nom: string): string => `Je valide la fiche de ${nom}.`;
export const sheetSkipMessage = (nom: string): string => `La fiche de ${nom} : plus tard.`;
export const sheetOthersMessage = (nom: string): string => `Propose d'autres variantes pour la fiche de ${nom}.`;

const bare = (nom: string): string =>
  nom
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/^\s*(le |la |les |un |une |l['’])/, "")
    .replace(/\s+/g, " ")
    .trim();

/** One sheet per target and name; the article, the case and the accents do not tell two sheets apart. */
export const sheetKey = (cible: SheetTarget, nom: string): string => `${cible}:${bare(nom)}`;

export type SheetDecision = { etat: "validee"; cible: SheetTarget; nom: string; valeurs: SheetVariant } | { etat: "passee"; cible: SheetTarget; nom: string };

type HistoryMessage = { role: string; validationFiche?: SheetValidation; ficheEcartee?: SheetSkip };

/** What the author decided for each sheet, from the conversation; the latest decision wins, but « Plus tard » never undoes a validation. */
export function sheetDecisions(history: readonly HistoryMessage[]): Map<string, SheetDecision> {
  const res = new Map<string, SheetDecision>();
  for (const m of history) {
    if (m.role !== "user") continue;
    if (m.validationFiche) {
      const { cible, nom, valeurs } = m.validationFiche;
      res.set(sheetKey(cible, nom), { etat: "validee", cible, nom, valeurs });
    } else if (m.ficheEcartee) {
      const { cible, nom } = m.ficheEcartee;
      const key = sheetKey(cible, nom);
      if (res.get(key)?.etat !== "validee") res.set(key, { etat: "passee", cible, nom });
    }
  }
  return res;
}
