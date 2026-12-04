import { sansHex } from "./palette";
import type { CharacterVariant, CreatureVariant, DayMoment, HumanoidVariant, PaletteRole, PlaceVariant, SheetColor } from "./visual-sheet";

/** A validated mini sheet as French text, for the brief's fields and the image prompts: colours are said by part and by NAME. Never a
 * hex value, never the powers, never the schematic placeholder. Pure. */

const clean = (t: string): string => sansHex(t).replace(/[.\s;,]+$/, "").trim();
const lower = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
const upper = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const labelled = (label: string, value: string): string => (value ? `${label} : ${value}` : "");
const joined = (parts: string[], separator: string): string => parts.filter(Boolean).join(separator);
const sentences = (parts: string[]): string => joined(parts.map((p) => upper(clean(p))), ". ");

export const colorOf = (palette: readonly SheetColor[], role: PaletteRole): string => lower(clean(palette.find((c) => c.role === role)?.nom ?? ""));

const byPart = (palette: readonly SheetColor[], parts: readonly [PaletteRole, string][]): string =>
  joined(parts.map(([role, label]) => (colorOf(palette, role) ? `${label} ${colorOf(palette, role)}` : "")), ", ");

export const isDressed = (v: CharacterVariant): boolean => v.nature === "humanoide" || v.tenue.pieces.length > 0;

/** The colour a piece takes: a dressed creature's main pieces are in `tenue`, the others in `accent`. */
export function pieceColor(v: CharacterVariant, role: "principale" | "secondaire"): string {
  if (v.nature === "humanoide") return colorOf(v.palette, role);
  return colorOf(v.palette, role === "principale" ? "tenue" : "accent");
}

export const piecesList = (v: CharacterVariant): string => joined(v.tenue.pieces.map((p) => clean(p.piece)), ", ");
const piecesWithColors = (v: CharacterVariant): string => joined(v.tenue.pieces.map((p) => joined([clean(p.piece), pieceColor(v, p.role)], " ")), ", ");

/** The colours of what is worn: « tenue principale bleu nuit, accents or ». "" for an undressed creature without an accent. */
export function outfitColors(v: CharacterVariant): string {
  if (v.nature === "humanoide") return byPart(v.palette, [["principale", "tenue principale"], ["secondaire", "tenue secondaire"], ["accent", "accents"]]);
  return byPart(v.palette, isDressed(v) ? [["tenue", "tenue"], ["accent", "accents"]] : [["accent", "accents"]]);
}

const humanoidLook = (v: HumanoidVariant): string[] => {
  const hair = colorOf(v.palette, "cheveux");
  const gender = clean(v.genre);
  return [
    gender.toLowerCase() === "autre" ? "" : gender,
    labelled("silhouette", lower(clean(v.silhouette))),
    labelled("visage", lower(clean(v.visage))),
    v.cheveux || hair ? labelled("cheveux", joined([lower(clean(v.cheveux)), hair ? `couleur ${hair}` : ""], ", ")) : "",
    labelled("peau", colorOf(v.palette, "peau")),
  ];
};

const creatureLook = (v: CreatureVariant): string[] => [
  joined([clean(v.espece), labelled("taille", lower(clean(v.taille)))], ", "),
  labelled("corps", joined([lower(clean(v.corps)), colorOf(v.palette, "corps") ? `couleur ${colorOf(v.palette, "corps")}` : ""], ", ")),
  labelled("revêtement", lower(clean(v.revetement))),
  labelled("tête", lower(clean(v.tete))),
  byPart(v.palette, [["secondaire", "couleur secondaire"], ["yeux", "yeux"]]),
];

/** The body, face and hair (the brief's `apparence`): what is SEEN, without the outfit. */
export const lookText = (v: CharacterVariant): string => sentences(v.nature === "humanoide" ? humanoidLook(v) : creatureLook(v));

/** A character's full image description, from the validated sheet. */
export function characterText(v: CharacterVariant): string {
  const outfit = joined(
    [isDressed(v) ? labelled("tenue", lower(piecesWithColors(v))) : "", isDressed(v) ? labelled("matières", lower(clean(v.tenue.matieres))) : "", labelled("couleurs", outfitColors(v))],
    " ; ",
  );
  return sentences([
    v.nature === "humanoide" ? v.age : "",
    lookText(v),
    outfit,
    labelled("accessoires", lower(joined(v.accessoires.map(clean), ", "))),
    labelled("signe distinctif", lower(clean(v.signe))),
  ]);
}

const MOMENT_TEXT: Record<DayMoment, string> = { aube: "à l'aube", jour: "en plein jour", crepuscule: "au crépuscule", nuit: "la nuit" };

/** The light of a place, with its time of day and weather (the brief's `aspect.lumiere`). */
export const lightText = (v: PlaceVariant): string => upper(joined([MOMENT_TEXT[v.moment], lower(clean(v.lumiere)), v.meteo ?? ""], ", "));

export const placeColors = (v: PlaceVariant): string =>
  byPart(v.palette, [["ciel", "ciel"], ["formes", "grandes formes"], ["sol", "sol"], ["lumiere", "lumière"], ["accent", "détails"]]);

/** A place's full image description, from the validated sheet. */
export const placeText = (v: PlaceVariant): string =>
  sentences([v.description, labelled("lumière", lower(lightText(v))), labelled("matières", lower(clean(v.matieres))), labelled("couleurs", placeColors(v))]);
