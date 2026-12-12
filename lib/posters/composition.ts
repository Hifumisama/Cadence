import { avecTitreDansImage, ligneAccroche, ligneTitre } from "./posters";

/** The poster prompt: the model writes the whole image as one free prose (`scene`, skill `concept-artist`, `affiche` variant), references and
 * composition included; the code keeps only what must be exact, the tagline and the title (validated on images, 2026-12-09), and adds them at
 * the end. The style line is added at generation, as for any image. Pure. */

export type CompositionAffiche = {
  /** The whole image, in prose: composition, characters (cited `<Picture N>` when they have a reference image), place, light. Without title. */
  scene: string;
  lettrage: string;
  motFort?: string;
  accroche: string;
};

const net = (s: unknown): string => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");

export function assemblerAffiche(c: CompositionAffiche, p: { titre: string; titreDansImage: boolean }): string {
  const corps = net(c.scene);
  if (!p.titreDansImage || !net(p.titre)) return avecTitreDansImage(corps, "", false);
  return [corps, ligneAccroche(c.accroche), ligneTitre(p.titre, c.lettrage, c.motFort)].filter(Boolean).join("\n");
}
