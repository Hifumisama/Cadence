import assert from "node:assert/strict";
import { test } from "node:test";
import { avecGabarit, sansGabarit, type SujetImage } from "./sheet-templates";

const FIN = "The image contains no text, letters or numbers.";
const compte = (texte: string, motif: RegExp) => (texte.match(motif) ?? []).length;
/** The positions of the pieces, which must come in this order. */
const dansLOrdre = (texte: string, ...morceaux: string[]) => {
  const rangs = morceaux.map((m) => texte.indexOf(m));
  assert.ok(rangs.every((r) => r >= 0), `absent : ${morceaux[rangs.indexOf(-1)]}`);
  assert.deepEqual(rangs, [...rangs].sort((a, b) => a - b));
};

const HEROINE: SujetImage = {
  promptGeneration: "Thirty-five-year-old woman, tall and powerfully built, very short ash-white hair, a thin scar across her left cheekbone.",
  gabarit: "humain",
  couleurs: [
    { partie: "skin", hex: "#b5745a" },
    { partie: "hair", hex: "#E6E6E4" },
    { partie: "her vest", hex: "#232326" },
  ],
  objets: ["a pair of long-barrelled pistols with warm gold slides"],
};

test("humain : livrable, mise en page, sujet, couleurs, « sans texte », dans cet ordre", () => {
  const p = avecGabarit(HEROINE, "personnage", "generation");
  assert.ok(p.startsWith("A character reference sheet of one person"));
  dansLOrdre(p, "Layout :", "front full-body view, side view and back view", "headshot portrait", "mild surprise", "pistols", "three small flat color swatches : #B5745A, #E6E6E4, #232326", "The character : Thirty-five", "The character's colors are : the skin #B5745A, the hair #E6E6E4, the vest #232326.");
  assert.ok(p.endsWith(FIN));
});

test("humain : sans objets ni couleurs, les zones disparaissent", () => {
  const p = avecGabarit({ promptGeneration: "A dancer." }, "personnage", "generation");
  assert.doesNotMatch(p, /drawn alone|swatches|colors are/);
  assert.match(p, /in 2 rows and 2 columns\. The character : A dancer\./);
});

test("couleurs : codes invalides écartés, cinq au plus", () => {
  const couleurs = ["#111111", "red", "#222222", "#333333", "#444444", "#555555", "#666666"].map((hex, i) => ({ partie: `part ${i}`, hex }));
  const p = avecGabarit({ promptGeneration: "A dancer.", couleurs }, "personnage", "generation");
  assert.match(p, /five small flat color swatches : #111111, #222222, #333333, #444444, #555555\./);
  assert.doesNotMatch(p, /#666666|\bred\b/);
});

test("créature : face et dos, posture de l'espèce, ni portrait ni expressions", () => {
  const p = avecGabarit(
    { promptGeneration: "A colossal demon with a hunched torso.", gabarit: "creature", couleurs: [{ partie: "scales", hex: "#4B2A55" }], objets: ["a chain"] },
    "personnage",
    "generation",
  );
  assert.ok(p.startsWith("A creature reference sheet"));
  dansLOrdre(p, "front view and back view", "posture of its species", "one small flat color swatches : #4B2A55", "The creature : A colossal demon", "the scales #4B2A55");
  assert.doesNotMatch(p, /portrait|expressions|empty hands|a chain/);
  assert.ok(p.endsWith(FIN));
});

test("décor : vue large, contrechamp, plan vu de dessus ; pas de colonne de couleurs", () => {
  const p = avecGabarit({ promptGeneration: "A ruined gothic nave.", couleurs: [{ partie: "stone", hex: "#2A2C33" }] }, "decor", "generation");
  dansLOrdre(p, "top half", "on the left, a reverse view", "on the right, a floor plan", "seen straight from above", "The place : A ruined gothic nave.", "the stone #2A2C33");
  assert.doesNotMatch(p, /swatches|close-up detail/i);
  assert.ok(p.endsWith(FIN));
});

test("un ancien gabarit écrit par le modèle, ou un prompt déjà assemblé et repris, n'est jamais doublé", () => {
  const ancien = avecGabarit(
    { promptGeneration: "A young woman in a black gown. A character turnaround sheet on a plain light background, showing four views: front, side, back and a headshot. Close-up detail of the collar." },
    "personnage",
    "generation",
  );
  assert.doesNotMatch(ancien, /turnaround|four views|close-up detail/i);
  assert.match(ancien, /The character : A young woman in a black gown\./);
  for (const [sortie, type] of [[HEROINE, "personnage"], [{ ...HEROINE, gabarit: "creature" }, "personnage"], [HEROINE, "decor"]] as const) {
    const une = avecGabarit(sortie, type, "generation");
    const deux = avecGabarit({ ...sortie, promptGeneration: une }, type, "generation");
    assert.equal(deux, une);
    assert.equal(compte(deux, /Layout :/g), 1);
  }
});

test("édition : prompt inchangé (l'image 1 porte la disposition)", () => {
  const edit = "Preserve the exact architecture of image 1.\nChange the lighting to a green glow.";
  assert.equal(avecGabarit({ promptGeneration: edit }, "decor", "edition"), edit);
  assert.equal(avecGabarit({ promptGeneration: "Crop tighter." }, "personnage", "edition"), "Crop tighter.");
});

test("accessoire, effet, carte : prompt inchangé", () => {
  const vfx = "Pale translucent green flames rising from a small white-hot core.";
  assert.equal(avecGabarit({ promptGeneration: vfx }, "vfx", "generation"), vfx);
  assert.equal(avecGabarit({ promptGeneration: vfx }, "prop", "generation"), vfx);
  const carte = "An unlabelled illustrated fantasy map of the north, seen straight from above.";
  assert.equal(avecGabarit({ promptGeneration: carte }, "decor", "generation"), carte);
});

test("sansGabarit : ne retire que les phrases de gabarit", () => {
  assert.equal(sansGabarit("A hall. The space has 3 views: wide. Warm light."), "A hall. Warm light.");
});
