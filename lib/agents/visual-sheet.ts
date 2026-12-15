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
/** Carried by the user message the « Plus tard » button sends. `aussi`: « Plus tard pour tous » also puts off these other sheets the author
 * named, which were waiting their turn (lib/agents/sheet-flow.ts `namedQueue`). */
export type SheetSkip = { cible: SheetTarget; nom: string; aussi?: { cible: SheetTarget; nom: string }[] };

export const sheetValidationMessage = (nom: string): string => `Je valide la fiche de ${nom}.`;
export const sheetSkipMessage = (nom: string): string => `La fiche de ${nom} : plus tard.`;
export const sheetSkipAllMessage = (noms: readonly string[]): string => `La fiche de ${noms.join(", ")} : plus tard, pour tous.`;
export const sheetOthersMessage = (nom: string): string => `Propose d'autres variantes pour la fiche de ${nom}.`;

const bare = (nom: string): string =>
  nom
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/^\s*(le |la |les |un |une |l['’])/, "")
    .replace(/\s+/g, " ")
    .trim();

/** A variant labelled « Naya — Braise Noire » carries the subject's name (« Naya ») and a title of the variant (« Braise Noire »): the name
 * is the card's when it has one, else what comes before the dash. Without a dash the label is the name and there is no title. */
export function splitVariantLabel(label: string, cardName = ""): { nom: string; titre: string } {
  const m = /^(.+?)\s+[\u2014\u2013-]\s+(.+)$/.exec(label.trim());
  if (!m) return { nom: label.trim(), titre: "" };
  return { nom: cardName.trim() || m[1]!.trim(), titre: m[2]!.trim() };
}

/** The one-line summary of a variant that carries a title: « Braise Noire : … », unless the summary already says it. */
export const resumeWithTitle = (titre: string, resume: string): string =>
  !titre || bare(resume).includes(bare(titre)) ? resume : resume ? `${titre} : ${resume}` : titre;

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
      for (const { cible, nom } of [m.ficheEcartee, ...(m.ficheEcartee.aussi ?? [])]) {
        const key = sheetKey(cible, nom);
        if (res.get(key)?.etat !== "validee") res.set(key, { etat: "passee", cible, nom });
      }
    }
  }
  return res;
}

type ProposalMessage = HistoryMessage & { carteFiche?: SheetCard };

/** The keys one sheet goes by in this conversation: the name given, and those a validation tied to it (« L'Élève » validated as « Kaori »). */
export function sheetNames(history: readonly HistoryMessage[], cible: SheetTarget, nom: string): Set<string> {
  const names = new Set([sheetKey(cible, nom)]);
  let size = 0;
  while (names.size !== size) {
    size = names.size;
    for (const m of history) {
      const v = m.role === "user" ? m.validationFiche : undefined;
      if (!v || v.cible !== cible) continue;
      const pair = [sheetKey(cible, v.nom), sheetKey(cible, v.valeurs.nom)];
      if (pair.some((k) => names.has(k))) for (const k of pair) names.add(k);
    }
  }
  return names;
}

/** Whether the card of the message at `index` can still be decided (« Valider », « Plus tard », « D'autres variantes »): it is the latest
 * card of its sheet, and that sheet was neither validated nor put off since, whatever else followed. A change asked in the chat on a
 * validated sheet follows the same rule. A running task is the caller's to check. */
export function isOpenProposal(history: readonly ProposalMessage[], index: number): boolean {
  const message = history[index];
  const card = message?.role === "assistant" ? message.carteFiche : undefined;
  if (!card) return false;
  const names = sheetNames(history, card.cible, card.nom);
  const same = (other: { cible: SheetTarget; nom: string } | undefined) => !!other && other.cible === card.cible && names.has(sheetKey(other.cible, other.nom));
  return !history.slice(index + 1).some((m) => (m.role === "assistant" ? same(m.carteFiche) : same(m.validationFiche) || same(m.ficheEcartee)));
}
