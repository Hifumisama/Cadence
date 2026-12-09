import assert from "node:assert/strict";
import { test } from "node:test";
import { chargerSkill, listerSkills, variantesDuGuide } from "./skills";
import { VARIANTE_AFFICHE, variantePromptAsset } from "./variants";
import { valider } from "./validation";

// The prompt-asset skill serves asset images and posters: one guide per method (MiniMax H3 Image: generation, edition), loaded according to the variant.

const image = { reflexion: "Brouillon.", methode: "generation", raisonMethode: "Pas de parent.", promptGeneration: "A weathered stone lighthouse at dusk.", remarques: [] };
const guidesDe = (s: ReturnType<typeof chargerSkill>) => s.fichiers.filter((f) => f.includes("/guide-")).map((f) => f.split("/").pop());

test("prompt-asset : sans variante, tous les guides s'assemblent, dans l'ordre alphabétique", () => {
  const s = chargerSkill("prompt-asset");
  assert.deepEqual(guidesDe(s), ["guide-h3-image-edition.md", "guide-h3-image-generation.md"]);
  assert.deepEqual(s.guidesIgnores, []);
  assert.ok(!s.systeme.includes("Stable Audio"), "plus de son");
  assert.ok(!s.systeme.includes("<!-- variantes"), "la déclaration de variantes est retirée du prompt");
});

test("prompt-asset : chaque variante ne charge que ses guides", () => {
  const gen = chargerSkill("prompt-asset", undefined, { variante: "generation" });
  assert.deepEqual(guidesDe(gen), ["guide-h3-image-generation.md"]);
  const edi = chargerSkill("prompt-asset", undefined, { variante: "edition" });
  assert.deepEqual(guidesDe(edi), ["guide-h3-image-edition.md"]);
  const img = chargerSkill("prompt-asset", undefined, { variante: "image" });
  assert.deepEqual(guidesDe(img), ["guide-h3-image-edition.md", "guide-h3-image-generation.md"]);
  assert.ok(gen.jetonsEstimes < img.jetonsEstimes, "une méthode fixée charge un seul guide : prompt plus léger");
  assert.equal(img.guidesIgnores.length, 0);
  const affiche = chargerSkill("prompt-asset", undefined, { variante: VARIANTE_AFFICHE });
  assert.deepEqual(guidesDe(affiche), ["guide-h3-image-edition.md", "guide-h3-image-generation.md"], "l'affiche charge les deux guides d'image");
  assert.ok(affiche.systeme.includes("A poster (variant `affiche`)"));
});

test("prompt-asset : l'ancien skill prompt-affiche n'existe plus (fusionné en variante)", () => {
  assert.ok(!listerSkills().includes("prompt-affiche"));
  assert.throws(() => chargerSkill("prompt-affiche"), /introuvable/);
});

test("variantePromptAsset : la méthode choisit la variante", () => {
  assert.equal(variantePromptAsset({ methodeGeneration: "generation" }), "generation");
  assert.equal(variantePromptAsset({ methodeGeneration: "edition" }), "edition");
  assert.equal(variantePromptAsset({ methodeGeneration: null }), "image");
});

test("variantesDuGuide : lit la première ligne, tolère les espaces, ignore l'absence", () => {
  assert.deepEqual(variantesDuGuide("<!-- variantes: a, B ,c -->\n# Titre"), ["a", "b", "c"]);
  assert.equal(variantesDuGuide("# Titre sans déclaration"), null);
  assert.equal(variantesDuGuide("# Titre\n<!-- variantes: a -->"), null, "seule la première ligne compte");
});

test("prompt-asset : une sortie d'image sans durée reste valide", () => {
  assert.deepEqual(valider(chargerSkill("prompt-asset").schema, image), { ok: true });
});

test("prompt-asset : le schéma exige ses champs, borne les sources à six et n'a plus de durée", () => {
  const { schema } = chargerSkill("prompt-asset");
  const s = schema as { required: string[]; properties: Record<string, unknown> };
  assert.deepEqual([...s.required].sort(), ["promptGeneration", "raisonMethode", "reflexion", "methode", "remarques"].sort());
  assert.ok(!("dureeSecondes" in s.properties));
  assert.equal(valider(schema, { ...image, methode: "edition", sources: ["CHAR_maya"] }).ok, true);
  assert.equal(valider(schema, { ...image, methode: "edition", sources: ["A", "B", "C", "D", "E", "F", "G"] }).ok, false);
  assert.equal(valider(schema, { ...image, remarques: [{ type: "description-vague", message: "Résumé court." }] }).ok, true);
  assert.equal(valider(schema, { ...image, dureeSecondes: 4 }).ok, false, "une durée n'existe plus");
});

test("prompt-asset : l'affiche a son propre contrat de sortie, des champs que le code assemble", () => {
  const s = chargerSkill("prompt-asset", undefined, { variante: VARIANTE_AFFICHE });
  assert.ok((s.schema as { required: string[] }).required.includes("affiche"));
  const affiche = { famille: "ensemble", genreFilm: "noir", personnages: [], fond: "a roof", lumiere: "dusk", lettrage: "red capitals", accroche: "Trop tard." };
  assert.deepEqual(valider(s.schema, { reflexion: "B.", methode: "generation", raisonMethode: "Sans image.", affiche, remarques: [] }), { ok: true });
});
