import { avecTitreDansImage, ligneAccroche, ligneTitre } from "./posters";

/** The poster prompt: the model designs the composition (`CompositionAffiche`, skill `prompt-asset`, `affiche` variant) and writes it as one free
 * scene; the code keeps only what must be exact: which reference image is which character, that each appears as one figure and not as the views
 * of its sheet, and the tagline and title (validated on images, 2026-12-09; the fixed zones were dropped the same day). The style line is added
 * at generation, as for any image. Pure. */

type PersonnageComposition = {
  /** Rank of the reference image that shows this character; absent without a reference. */
  image?: number;
  description: string;
  /** What stays from the reference, and what changes. */
  garde?: string;
  change?: string;
};

export type CompositionAffiche = {
  genreFilm: string;
  personnages: PersonnageComposition[];
  /** The whole composition, in prose: what fills the frame, where each character stands and how large, the place, the light. */
  scene: string;
  lettrage: string;
  motFort?: string;
  accroche: string;
};

const net = (s: unknown): string => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");
const sansPoint = (s: unknown): string => net(s).replace(/[\s.;,]+$/, "");
const phrase = (s: string): string => (s ? `${s[0]!.toUpperCase()}${s.slice(1)}${/[.!?]["']?$/.test(s) ? "" : "."}` : "");

export function assemblerAffiche(c: CompositionAffiche, p: { titre: string; titreDansImage: boolean; nbImages: number }): string {
  const vus = new Set<number>();
  const personnages = c.personnages.map((x) => {
    const image = Number.isInteger(x.image) && x.image! >= 1 && x.image! <= p.nbImages && !vus.has(x.image!) ? x.image! : null;
    if (image != null) vus.add(image);
    const description = sansPoint(x.description).replace(/^(?:the|an?) /i, "");
    return { ...x, image, description };
  });
  const references = personnages.filter((x) => x.image != null).sort((a, b) => a.image! - b.image!);
  const sujets = references.map((x) => `The ${x.description} in <Picture ${x.image}> is <Subject ${x.image}>.`);
  const relations = references.map((x) => {
    const garde = sansPoint(x.garde) || "the face, hair and outfit";
    const change = sansPoint(x.change) || "the pose changes";
    return `<Subject ${x.image}> is partially preserved; ${garde} remain, while ${change}.`;
  });
  if (references.length === 1) relations.push(`<Subject ${references[0]!.image}> appears exactly once, as one single figure and not as the several views of the sheet.`);
  if (references.length > 1) relations.push("Each of them appears exactly once, as one single figure and not as the several views of their sheets.");

  const genre = sansPoint(c.genreFilm).replace(/^an? /i, "").replace(/ (?:film|movie)$/i, "");
  const article = /^[aeiou]/i.test(genre) ? "an" : "a";
  const annonce = `The target image is a spectacular theatrical movie poster for ${article} ${genre ? `${genre} ` : ""}film, a single cohesive cinematic composition in portrait 2:3 with a strong visual hierarchy.`;
  const corps = [
    ...sujets,
    annonce,
    ...relations,
    phrase(net(c.scene)),
  ]
    .filter(Boolean)
    .join(" ");
  if (!p.titreDansImage || !net(p.titre)) return avecTitreDansImage(corps, "", false);
  return [corps, ligneAccroche(c.accroche), ligneTitre(p.titre, c.lettrage, c.motFort)].filter(Boolean).join("\n");
}
