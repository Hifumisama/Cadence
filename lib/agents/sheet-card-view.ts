/** What the screen shows for the mini sheet cards (lib/agents/visual-sheet.ts): the state of each card derived from the history, the
 * fields of a variant and their French wording, the edits made on screen and the choice of the placeholder drawing. Pure, usable in the
 * browser. */

import { colorName } from "./color-names";
import {
  CHARACTER_SHAPES,
  MAX_POWERS,
  PALETTE_ROLES,
  sheetNames,
  PLACE_SHAPES,
  sheetKey,
  sheetOthersMessage,
  type CharacterShape,
  type CharacterVariant,
  type CreatureVariant,
  type DayMoment,
  type HumanoidVariant,
  type PaletteRole,
  type PlaceShape,
  type PlaceVariant,
  type SheetCard,
  type SheetColor,
  type SheetNature,
  type SheetPiece,
  type SheetSkip,
  type SheetTarget,
  type SheetValidation,
  type SheetVariant,
  type Weather,
} from "./visual-sheet";

// --- Cards derived from the history -------------------------------------------

export type SheetHistoryMessage = { role: string; content: string; at: string; via?: string; carteFiche?: SheetCard; validationFiche?: SheetValidation; ficheEcartee?: SheetSkip };

/** `at` identifies the message the series came with. */
export type SheetSeries = { at: string; card: SheetCard };

/** `proposee`: variants to choose from; `modification`: a change asked in the chat on a validated sheet, to accept or refuse; `validee`:
 * written into the film sheet; `passee`: « Plus tard ». The first two are the OPEN proposals: they stay decidable (validate, « Plus
 * tard », other variants) as long as no task runs, even once the conversation went on. */
type SheetState = "proposee" | "modification" | "validee" | "passee";

export type SheetCardView = {
  key: string;
  /** Index of the message the card is shown under: the last one proposing this sheet. */
  index: number;
  at: string;
  cible: SheetTarget;
  nom: string;
  /** The proposals since the last validation, oldest first: the card's tabs. */
  series: SheetSeries[];
  etat: SheetState;
  /** The values currently written in the film sheet, or null before the first validation. */
  validated: SheetVariant | null;
  /** Changes with the proposal and with every decision on the sheet: what was being edited under another stamp is dropped. */
  stamp: string;
};

/** `trace`: the sheet was validated here, then reopened further down. A message whose card became a tab of a later one has no entry. */
export type SheetPlacement = { kind: "card"; view: SheetCardView } | { kind: "trace"; nom: string };

type Entry = {
  cards: { index: number; at: string; card: SheetCard }[];
  validations: { index: number; at: string; valeurs: SheetVariant }[];
  skips: { index: number; at: string }[];
};

/** Where each sheet card of the conversation is shown, and in which state, by message index. */
export function sheetPlacements(messages: readonly SheetHistoryMessage[]): Map<number, SheetPlacement> {
  const sheets = new Map<string, Entry>();
  const entry = (key: string): Entry => {
    let e = sheets.get(key);
    if (!e) sheets.set(key, (e = { cards: [], validations: [], skips: [] }));
    return e;
  };
  // One sheet, whatever it is called: a validation may have renamed it (`sheetNames`, the service's rule).
  const keyOf = (s: { cible: SheetTarget; nom: string }) => [...sheetNames(messages, s.cible, s.nom)].sort()[0]!;
  messages.forEach((m, index) => {
    if (m.role === "assistant" && m.carteFiche?.variantes.length) entry(keyOf(m.carteFiche)).cards.push({ index, at: m.at, card: m.carteFiche });
    else if (m.role === "user" && m.validationFiche) entry(keyOf(m.validationFiche)).validations.push({ index, at: m.at, valeurs: m.validationFiche.valeurs });
    else if (m.role === "user" && m.ficheEcartee) entry(keyOf(m.ficheEcartee)).skips.push({ index, at: m.at });
  });

  const res = new Map<number, SheetPlacement>();
  for (const [key, { cards, validations, skips }] of sheets) {
    const live = cards.at(-1);
    if (!live) continue;
    cards.slice(0, -1).forEach((c, i) => {
      const between = validations.filter((v) => v.index > c.index && v.index < cards[i + 1]!.index).at(-1);
      if (between) res.set(c.index, { kind: "trace", nom: between.valeurs.nom });
    });
    const before = validations.filter((v) => v.index < live.index).at(-1);
    const after = validations.filter((v) => v.index > live.index).at(-1);
    const skipped = skips.filter((s) => s.index > live.index).at(-1);
    // The latest card of a sheet is open until a validation or a « Plus tard » of that sheet follows it: the service's rule.
    let etat: SheetState;
    if (after) etat = "validee";
    else if (skipped) etat = before ? "validee" : "passee";
    else etat = before && live.card.variantes.length === 1 ? "modification" : "proposee";
    res.set(live.index, {
      kind: "card",
      view: {
        key,
        index: live.index,
        at: live.at,
        cible: live.card.cible,
        nom: live.card.nom,
        series: cards.filter((c) => c.index > (before?.index ?? -1)).map((c) => ({ at: c.at, card: c.card })),
        etat,
        validated: (after ?? before)?.valeurs ?? null,
        stamp: [etat, live.at, (after ?? skipped ?? before)?.at ?? ""].join("|"),
      },
    });
  }
  return res;
}

/** The « Plus tard » message at `index` refused a change to an already validated sheet: the old version is kept. */
export function keptOldVersion(messages: readonly SheetHistoryMessage[], index: number): boolean {
  const skip = messages[index]?.ficheEcartee;
  if (!skip) return false;
  const names = sheetNames(messages, skip.cible, skip.nom);
  return messages.slice(0, index).some((m) => m.validationFiche && m.validationFiche.cible === skip.cible && names.has(sheetKey(m.validationFiche.cible, m.validationFiche.nom)));
}

/** The author has just asked for other variants of this sheet and the answer is not there yet. */
export function awaitingVariants(messages: readonly SheetHistoryMessage[], view: SheetCardView): boolean {
  const last = messages.at(-1);
  return !!last && last.role === "user" && last.via === "fiche-autres" && last.content === sheetOthersMessage(view.nom);
}

// --- What the author did on screen, not sent yet --------------------------------

/** Kept by the thread, not by the card: a card moves down when a new series arrives, and the edits stay attached to their variant.
 * `seriesCount` dates a choice or a tab: a newer series brings the choice of variants back. */
export type SheetDraft = {
  edits: Record<string, SheetVariant>;
  tab?: { series: number; seriesCount: number };
  /** `advised`: picked by « Je te laisse décider ». */
  chosen?: { id: string; seriesCount: number; advised: boolean };
  /** Values being edited on a validated sheet or on a proposed change; `stamp` = the state of the card they were started on. */
  modifying?: { stamp: string; value: SheetVariant };
};

export const emptyDraft = (): SheetDraft => ({ edits: {} });

/** The values being edited, or null: an edit started on another proposal or before a decision never comes back. */
export const editedValues = (view: SheetCardView, draft: SheetDraft): SheetVariant | null => (draft.modifying?.stamp === view.stamp ? draft.modifying.value : null);

export const variantId = (at: string, index: number): string => `${at}#${index}`;

export type PickedVariant = { id: string; series: SheetSeries; index: number; original: SheetVariant; value: SheetVariant; advised: boolean };

function variantById(view: SheetCardView, draft: SheetDraft, id: string): Omit<PickedVariant, "advised"> | null {
  for (const series of view.series) {
    const index = series.card.variantes.findIndex((_, i) => variantId(series.at, i) === id);
    if (index >= 0) {
      const original = series.card.variantes[index]!;
      return { id, series, index, original, value: draft.edits[id] ?? original };
    }
  }
  return null;
}

/** The variant being retouched, or null while the author is still choosing. */
export function pickedVariant(view: SheetCardView, draft: SheetDraft): PickedVariant | null {
  if (!draft.chosen || draft.chosen.seriesCount !== view.series.length) return null;
  const v = variantById(view, draft, draft.chosen.id);
  return v ? { ...v, advised: draft.chosen.advised } : null;
}

/** The tab shown: the latest series unless the author went back to an older one since it arrived. */
export function shownSeries(view: SheetCardView, draft: SheetDraft): number {
  const t = draft.tab;
  return t && t.seriesCount === view.series.length && t.series < view.series.length ? t.series : view.series.length - 1;
}

/** The index the screenwriter advises on a card (0-based), the first variant when it says nothing usable. */
export function advisedIndex(card: SheetCard): number {
  const i = card.conseillee;
  return typeof i === "number" && Number.isInteger(i) && i >= 0 && i < card.variantes.length ? i : 0;
}

// --- Fields -----------------------------------------------------------------

export type FieldKey =
  | "nom" | "age" | "genre" | "silhouette" | "peau" | "visage" | "cheveux"
  | "espece" | "taille" | "corps" | "revetement" | "tete"
  | "tenue" | "accessoires" | "signe" | "pouvoirs"
  | "lumiere" | "description" | "matieres";

/** `width`: out of a row (short: a third, half, full). `color`: the palette role shown beside the value. `detail`: under « Détails ». */
export type SheetField = { key: FieldKey; label: string; width: "short" | "half" | "full"; color?: PaletteRole; detail?: boolean };

const DETAILS: SheetField[] = [
  { key: "accessoires", label: "Accessoires", width: "half", detail: true },
  { key: "signe", label: "Signe distinctif", width: "half", detail: true },
  { key: "pouvoirs", label: "Pouvoirs", width: "full", detail: true },
];

const FIELDS: Record<SheetNature, SheetField[]> = {
  humanoide: [
    { key: "nom", label: "Nom", width: "short" },
    { key: "age", label: "Âge", width: "short" },
    { key: "genre", label: "Genre", width: "short" },
    { key: "silhouette", label: "Silhouette", width: "half" },
    { key: "peau", label: "Peau", width: "half", color: "peau" },
    { key: "visage", label: "Visage", width: "half" },
    { key: "cheveux", label: "Cheveux", width: "half", color: "cheveux" },
    { key: "tenue", label: "Tenue", width: "full" },
    ...DETAILS,
  ],
  creature: [
    { key: "nom", label: "Nom", width: "short" },
    { key: "espece", label: "Espèce", width: "short" },
    { key: "taille", label: "Taille", width: "short" },
    { key: "corps", label: "Corps", width: "half" },
    { key: "revetement", label: "Pelage, plumes, écailles", width: "half", color: "corps" },
    { key: "tete", label: "Tête", width: "half", color: "yeux" },
    { key: "tenue", label: "Tenue", width: "half" },
    ...DETAILS,
  ],
  lieu: [
    { key: "nom", label: "Nom", width: "half" },
    { key: "lumiere", label: "Lumière", width: "half", color: "lumiere" },
    { key: "description", label: "Description", width: "full" },
    { key: "matieres", label: "Matières", width: "full" },
  ],
};

export const sheetFields = (nature: SheetNature): readonly SheetField[] => FIELDS[nature];

export const MOMENT_LABELS: Record<DayMoment, string> = { aube: "Aube", jour: "Jour", crepuscule: "Crépuscule", nuit: "Nuit" };
export const WEATHER_LABELS: Record<Weather, string> = { pluie: "Pluie", brume: "Brume" };

const capital = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const join = (parts: (string | undefined)[]): string => parts.map((p) => p?.trim()).filter(Boolean).join(" · ");

export const colorOf = (v: SheetVariant, role: PaletteRole): SheetColor | undefined => v.palette.find((c) => c.role === role);

/** The value of a field as the card writes it. Empty when the variant's nature has no such field. */
export function fieldText(v: SheetVariant, key: FieldKey): string {
  if (key === "nom") return v.nom.trim() || "—";
  if (v.nature === "lieu") {
    if (key === "lumiere") return join([[MOMENT_LABELS[v.moment], v.meteo ? WEATHER_LABELS[v.meteo].toLowerCase() : ""].filter(Boolean).join(", "), v.lumiere]);
    if (key === "description") return v.description.trim() || "—";
    if (key === "matieres") return capital(v.matieres.trim()) || "—";
    return "";
  }
  if (key === "tenue") {
    if (!v.tenue.pieces.length && v.nature === "creature") return "Aucune : pas habillé";
    return join([capital(v.tenue.pieces.map((p) => p.piece).join(", ")), v.tenue.matieres]) || "—";
  }
  if (key === "accessoires") return capital(v.accessoires.join(", ")) || "Aucun";
  if (key === "pouvoirs") return v.pouvoirs.join(" · ") || "Aucun";
  if (key === "signe") return v.signe.trim() || "—";
  if (v.nature === "humanoide") {
    if (key === "peau") return capital(colorOf(v, "peau")?.nom ?? "") || "—";
    if (key === "cheveux") return join([capital(v.cheveux.trim()), colorOf(v, "cheveux") ? `couleur : ${colorOf(v, "cheveux")!.nom.toLowerCase()}` : ""]) || "—";
    if (key === "age" || key === "genre" || key === "silhouette" || key === "visage") return capital(v[key].trim()) || "—";
    return "";
  }
  if (key === "revetement") return join([capital(v.revetement.trim()), colorOf(v, "corps")?.nom.toLowerCase()]) || "—";
  if (key === "tete") return join([capital(v.tete.trim()), colorOf(v, "yeux") ? `yeux : ${colorOf(v, "yeux")!.nom.toLowerCase()}` : ""]) || "—";
  if (key === "espece" || key === "taille" || key === "corps") return capital(v[key].trim()) || "—";
  return "";
}

/** The second line of a variant's thumbnail. */
export function variantMeta(v: SheetVariant): string {
  if (v.nature === "lieu") return fieldText(v, "lumiere");
  return join(v.nature === "humanoide" ? [v.age, v.genre] : [capital(v.espece), v.taille.toLowerCase()]);
}

/** The folded line of a validated sheet: « L'Élève · Kaori, 19 ans ». */
export function sheetTitle(cardName: string, v: SheetVariant): string {
  const name = sheetKey("lieu", cardName) === sheetKey("lieu", v.nom) ? v.nom : `${cardName} · ${v.nom}`;
  const more = v.nature === "humanoide" ? v.age : v.nature === "creature" ? v.espece.toLowerCase() : "";
  return more.trim() ? `${name}, ${more.trim()}` : name;
}

function fieldValue(v: SheetVariant, key: FieldKey): unknown {
  if (key === "lumiere" && v.nature === "lieu") return [v.moment, v.meteo ?? "", v.lumiere];
  if (key === "peau") return colorOf(v, "peau")?.hex ?? "";
  const own = (v as unknown as Record<string, unknown>)[key];
  if (key === "cheveux" || key === "revetement") return [own, colorOf(v, key === "cheveux" ? "cheveux" : "corps")?.hex ?? ""];
  if (key === "tete") return [own, colorOf(v, "yeux")?.hex ?? ""];
  return own ?? "";
}

/** The fields of `after` whose value differs from `before` (a field `before` does not have counts as changed). */
export function changedFields(before: SheetVariant, after: SheetVariant): Set<FieldKey> {
  return new Set(sheetFields(after.nature).map((f) => f.key).filter((k) => JSON.stringify(fieldValue(before, k)) !== JSON.stringify(fieldValue(after, k))));
}

export function changedRoles(before: SheetVariant, after: SheetVariant): Set<PaletteRole> {
  return new Set(paletteRoles(after).filter((r) => (colorOf(before, r)?.hex ?? "").toLowerCase() !== (colorOf(after, r)?.hex ?? "").toLowerCase()));
}

export const sameVariant = (a: SheetVariant, b: SheetVariant): boolean => JSON.stringify(a) === JSON.stringify(b);

// --- Required values ----------------------------------------------------------

export type RequiredField = Extract<FieldKey, "nom" | "age" | "espece" | "description"> | "palette";

const REQUIRED_LABELS: Record<RequiredField, string> = { nom: "Nom", age: "Âge", espece: "Espèce", description: "Description", palette: "au moins une couleur" };

/** What is still empty and would have « Valider » refused (`checkSheetValues`, lib/agents/sheet-values.ts). */
export function missingRequired(v: SheetVariant): RequiredField[] {
  const target: SheetTarget = v.nature === "lieu" ? "lieu" : "personnage";
  const res: RequiredField[] = [];
  if (!sheetKey(target, v.nom).slice(target.length + 1)) res.push("nom");
  if (v.nature === "humanoide" && !v.age.trim()) res.push("age");
  if (v.nature === "creature" && !v.espece.trim()) res.push("espece");
  if (v.nature === "lieu" && !v.description.trim()) res.push("description");
  if (!v.palette.length) res.push("palette");
  return res;
}

export const requiredLabels = (missing: readonly RequiredField[]): string => missing.map((m) => REQUIRED_LABELS[m]).join(", ");

// --- Quick choices on free text -----------------------------------------------

export const AGES = ["Enfant", "Ado", "18–25 ans", "26–45 ans", "46–60 ans", "Plus de 60 ans"];
export const BUILDS = ["Mince", "Élancée", "Athlétique", "Musclée", "Trapue", "Ronde"];
export const HEIGHTS = ["Petite", "Moyenne", "Grande"];
export const HAIR_LENGTHS = ["Rasés", "Courts", "Mi-longs", "Longs", "Très longs"];
export const HAIRCUTS = ["Lâchés", "Queue haute", "Natte", "Chignon", "Tresses", "Dégradés"];
export const MATERIALS = ["Soie", "Lin", "Coton", "Cuir", "Laine", "Chanvre", "Satin", "Toile", "Métal"];
export const ACCESSORY_IDEAS = ["bracelets", "ceinture nouée", "collier", "gantelets", "foulard"];
export const MARK_IDEAS = ["Cicatrice", "Tatouage", "Grain de beauté", "Mèche colorée", "Yeux vairons"];
export const SIZES = ["Tient dans une main", "Tient dans les bras", "Taille d’un chien", "Taille d’un cheval", "Haut comme une maison", "Grand comme une montagne"];
export const LIMBS = ["Quatre pattes", "Deux pattes", "Ailes", "Queue", "Longue queue", "Nageoires"];
export const COATS = ["Pelage", "Plumes", "Écailles", "Peau nue", "Carapace"];
export const HEAD_TRAITS = ["Cornes", "Crête", "Bec", "Crocs", "Oreilles pointues", "Grands yeux"];
export const PLACE_MATERIALS = ["marbre", "basalte", "bois laqué", "bronze", "cristal", "pierre moussue", "nuages"];
export const SKIN_SWATCHES = ["#f1d9c6", "#e3bf9f", "#c99a76", "#b47c52", "#c8925c", "#8a5a3b", "#5e3a26", "#3b2619"];
export const HAIR_SWATCHES = ["#1d1b20", "#4a2e20", "#6e4a2e", "#a3471f", "#d8b26a", "#8d8d92", "#e8e6e1"];

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
const segments = (text: string): string[] => text.split(",").map((s) => s.trim()).filter(Boolean);
const sentence = (parts: string[]): string => capital(parts.map((p, i) => (i && /^\p{Lu}\p{Ll}/u.test(p) ? p[0]!.toLowerCase() + p.slice(1) : p)).join(", "));

export const hasChoice = (text: string, choice: string): boolean => segments(text).some((s) => same(s, choice));

/** Adds or removes a quick choice among the comma-separated parts of a free text. In an exclusive `group`, it replaces the others. */
export function toggleChoice(text: string, choice: string, group?: readonly string[]): string {
  const parts = segments(text);
  if (parts.some((s) => same(s, choice))) return sentence(parts.filter((s) => !same(s, choice)));
  return sentence([...(group ? parts.filter((s) => !group.some((g) => same(g, s))) : parts), choice]);
}

/** Adds a tag (accessory, power): trimmed, never twice, `max` at most. */
export function addTag(list: readonly string[], tag: string, max = Number.POSITIVE_INFINITY): string[] {
  const t = tag.trim();
  return !t || list.length >= max || list.some((x) => same(x, t)) ? [...list] : [...list, t];
}

export const powersFull = (v: CharacterVariant): boolean => v.pouvoirs.length >= MAX_POWERS;

// --- Palette ------------------------------------------------------------------

const ROLE_LABELS: Record<SheetNature, Partial<Record<PaletteRole, string>>> = {
  humanoide: { principale: "Tenue principale", secondaire: "Tenue secondaire", accent: "Accent · accessoires", cheveux: "Cheveux", peau: "Peau" },
  creature: { corps: "Corps", secondaire: "Ventre, ailes, motifs", yeux: "Yeux", accent: "Accent · accessoires", tenue: "Tenue" },
  lieu: { ciel: "Ciel ou fond", formes: "Grandes formes", sol: "Sol", lumiere: "Lumière · halo, astre", accent: "Détails" },
};

export const roleLabel = (nature: SheetNature, role: PaletteRole): string => ROLE_LABELS[nature][role] ?? role;

/** The roles the variant's palette shows: an undressed creature has no outfit colour. */
export function paletteRoles(v: SheetVariant): PaletteRole[] {
  return PALETTE_ROLES[v.nature].filter((r) => r !== "tenue" || (v.nature === "creature" && (v.tenue.pieces.length > 0 || !!colorOf(v, "tenue"))));
}

const orderedPalette = (nature: SheetNature, colors: readonly SheetColor[]): SheetColor[] =>
  PALETTE_ROLES[nature].flatMap((r) => colors.filter((c) => c.role === r).slice(0, 1));

/** A hue picked on screen; its name comes from the code. */
export function setColor<V extends SheetVariant>(v: V, role: PaletteRole, hex: string): V {
  return { ...v, palette: orderedPalette(v.nature, [{ role, hex, nom: colorName(hex) }, ...v.palette.filter((c) => c.role !== role)]) };
}

const OUTFIT_HEX = "#1f2a4a";
const withColor = <V extends SheetVariant>(v: V, role: PaletteRole): V => (colorOf(v, role) ? v : setColor(v, role, OUTFIT_HEX));

export function dressCreature(v: CreatureVariant): CreatureVariant {
  return withColor(v, "tenue");
}

export function undressCreature(v: CreatureVariant): CreatureVariant {
  return { ...v, tenue: { pieces: [], matieres: "" }, palette: v.palette.filter((c) => c.role !== "tenue") };
}

/** The palette role a piece of clothing takes (lib/agents/visual-sheet.ts, `SheetPiece`). */
export function pieceColorRole(nature: "humanoide" | "creature", role: SheetPiece["role"]): PaletteRole {
  if (nature === "humanoide") return role;
  return role === "principale" ? "tenue" : "accent";
}

export function addPiece<V extends CharacterVariant>(v: V, piece: string): V {
  const t = piece.trim();
  if (!t || v.tenue.pieces.some((p) => same(p.piece, t))) return v;
  const next: V = { ...v, tenue: { ...v.tenue, pieces: [...v.tenue.pieces, { piece: t, role: "principale" }] } };
  return next.nature === "creature" ? withColor(next, "tenue") : next;
}

// --- Nature -------------------------------------------------------------------

/** Humanoid ↔ animal-creature. What both share follows; `remembered` is what the variant said the last time it had that nature. Colours
 * are carried to the closest role, never invented beyond the outfit of a dressed creature. */
export function switchNature(v: CharacterVariant, nature: "humanoide" | "creature", remembered?: CharacterVariant): CharacterVariant {
  if (v.nature === nature) return v;
  const shared = { resume: v.resume, nom: v.nom, accessoires: v.accessoires, signe: v.signe, pouvoirs: v.pouvoirs };
  if (remembered && remembered.nature === nature) return { ...remembered, ...shared };
  const carry = (pairs: [PaletteRole, PaletteRole][]): SheetColor[] =>
    orderedPalette(nature, pairs.flatMap(([to, from]) => (colorOf(v, from) ? [{ ...colorOf(v, from)!, role: to }] : [])));
  const base = { ...shared, tenue: v.tenue };
  if (v.nature === "humanoide") {
    const creature: CreatureVariant = { ...base, nature: "creature", espece: "", taille: "", corps: "", revetement: "", tete: "", palette: carry([["corps", "cheveux"], ["secondaire", "secondaire"], ["accent", "accent"], ["tenue", "principale"]]) };
    return v.tenue.pieces.length ? creature : undressCreature(creature);
  }
  const human: HumanoidVariant = { ...base, nature: "humanoide", age: "", genre: "Autre", silhouette: "", visage: "", cheveux: "", palette: carry([["principale", "tenue"], ["secondaire", "secondaire"], ["accent", "accent"], ["cheveux", "corps"]]) };
  return human;
}

/** What is sent on « Valider »: texts trimmed, empty entries dropped. */
export function cleanVariant<V extends SheetVariant>(v: V): V {
  const trim = (x: unknown): unknown => {
    if (typeof x === "string") return x.trim();
    if (Array.isArray(x)) return x.map(trim).filter((y) => y !== "");
    if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).filter(([, y]) => y !== undefined).map(([k, y]) => [k, trim(y)]));
    return x;
  };
  return trim(v) as V;
}

// --- Placeholder drawing -------------------------------------------------------

export type MarkerShape = CharacterShape | PlaceShape;

export const SHAPE_LABELS: Record<MarkerShape, string> = {
  femme: "Femme", homme: "Homme", neutre: "Neutre", quadrupede: "Quadrupède", oiseau: "Oiseau", dragon: "Grande créature ailée",
  interieur: "Intérieur", ville: "Ville", foret: "Forêt", paysage: "Grand paysage", eau: "Eau", celeste: "Céleste",
  bandes: "Aucune (bandes de couleurs)",
};

export const shapesFor = (nature: SheetNature): readonly MarkerShape[] => (nature === "lieu" ? PLACE_SHAPES : CHARACTER_SHAPES);

const bare = (s: string): string => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const word = (words: string): RegExp => new RegExp(`\\b(${words})s?\\b`);

const PLACE_WORDS: [PlaceShape, RegExp][] = [
  ["interieur", word("salle|interieur|chambre|pavillon|taverne|atelier|bureau|cuisine|couloir|temple|grotte")],
  ["celeste", word("celeste|flottante?|suspendue?|nuees?|nuages?|espace")],
  ["foret", word("foret|bambou|bambouseraie|jungle|bois|clairiere")],
  ["ville", word("ville|cite|toit|rue|village|quartier|marche")],
  ["eau", word("lac|mer|ocean|riviere|plage|port|marais")],
];

function placeShape(v: PlaceVariant): PlaceShape {
  // The name says the place better than a description that also mentions its surroundings.
  for (const text of [bare(v.nom), bare(v.description)]) {
    const found = PLACE_WORDS.find(([, re]) => re.test(text));
    if (found) return found[0];
  }
  return "paysage";
}

/** The drawing chosen from the sheet when the variant does not name one. */
export function autoShape(v: SheetVariant): MarkerShape {
  if (v.nature === "lieu") return placeShape(v);
  if (v.nature === "humanoide") return v.genre === "Femme" ? "femme" : v.genre === "Homme" ? "homme" : "neutre";
  const text = bare(`${v.espece} ${v.corps}`);
  if (word("dragon|wyverne|vouivre").test(text)) return "dragon";
  if (word("poule|coq|oiseau|corbeau|aigle|hibou|chouette|pigeon|moineau|canard|deux pattes").test(text)) return "oiseau";
  return "quadrupede";
}

export const markerShape = (v: SheetVariant): MarkerShape => v.repere ?? autoShape(v);

export function hasLongHair(v: SheetVariant): boolean {
  if (v.nature !== "humanoide") return false;
  const text = bare(v.cheveux);
  return !/\b(courts?|rases?|chauve)\b/.test(text) && /\b(mi-longs?|longs?|longues?|natte|tresses?|queue)\b/.test(text);
}

const DEFAULT_HEX: Record<PaletteRole, string> = {
  principale: "#6f6b7a", secondaire: "#8f8b99", accent: "#b9b5c2", cheveux: "#4a4652", peau: "#a7a2ae",
  corps: "#6f6b7a", yeux: "#d8d5de", tenue: "#55515f",
  ciel: "#5b6272", formes: "#8d8f9a", sol: "#6e6c74", lumiere: "#cfcbd6",
};

/** Every role a drawing may ask for: a silhouette of the other nature borrows the closest colour, a missing one stays grey. */
export function markerColors(v: SheetVariant): Record<PaletteRole, string> {
  const own = (role: PaletteRole): string | undefined => colorOf(v, role)?.hex;
  const borrow: Partial<Record<PaletteRole, PaletteRole[]>> =
    v.nature === "creature" ? { principale: ["tenue", "corps"], cheveux: ["corps"], peau: ["corps"] } : v.nature === "humanoide" ? { corps: ["principale"], yeux: ["cheveux"], tenue: ["principale"] } : {};
  const res = { ...DEFAULT_HEX };
  for (const role of Object.keys(res) as PaletteRole[]) res[role] = own(role) ?? borrow[role]?.map(own).find(Boolean) ?? res[role];
  return res;
}
