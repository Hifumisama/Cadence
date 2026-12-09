import { test } from "node:test";
import assert from "node:assert/strict";
import { descriptionAEcrire, descriptionALancer, descriptionEcrivable, empreinteImage, type AssetADecrire } from "./sheet-description";

const quand = new Date("2026-12-09T10:00:00Z");
const asset = (p: Partial<AssetADecrire> = {}): AssetADecrire => ({
  id: 1,
  code: "CHAR_velyra",
  type: "personnage",
  description: "Une guerrière Viera.",
  fichier: "1/CHAR_velyra.png",
  fichierAt: quand,
  valide: true,
  ...p,
});

test("descriptionALancer : une planche validée de personnage ou de décor, avec une description", () => {
  assert.equal(descriptionALancer(asset(), null), true);
  assert.equal(descriptionALancer(asset({ type: "decor" }), null), true);
});

test("descriptionALancer : rien pour un asset non validé, sans fichier, sans description ou d'un autre type", () => {
  assert.equal(descriptionALancer(asset({ valide: false }), null), false);
  assert.equal(descriptionALancer(asset({ fichier: null }), null), false);
  assert.equal(descriptionALancer(asset({ description: "  " }), null), false);
  assert.equal(descriptionALancer(asset({ description: null }), null), false);
  for (const type of ["prop", "vfx", "voix", "affiche"]) assert.equal(descriptionALancer(asset({ type }), null), false, type);
});

test("descriptionALancer : une image déjà décrite n'est pas redécrite, même validée de nouveau ; une nouvelle image, si", () => {
  const a = asset();
  const run = (statut: string) => ({ statut, options: { assetId: 1, empreinte: empreinteImage(a), description: "x" } });
  for (const statut of ["en_attente", "en_cours", "termine"]) assert.equal(descriptionALancer(a, run(statut)), false, statut);
  assert.equal(descriptionALancer(a, run("echoue")), true);
  assert.equal(descriptionALancer(a, run("annulee")), true);
  assert.equal(descriptionALancer(asset({ fichierAt: new Date("2026-12-10T10:00:00Z") }), run("termine")), true);
});

test("descriptionEcrivable : seulement si l'image, la validation et la description n'ont pas bougé", () => {
  const a = asset();
  const o = { empreinte: empreinteImage(a), description: a.description! };
  assert.equal(descriptionEcrivable(a, o), true);
  assert.equal(descriptionEcrivable(null, o), false);
  assert.equal(descriptionEcrivable(asset({ valide: false }), o), false);
  assert.equal(descriptionEcrivable(asset({ description: "Corrigée à la main." }), o), false);
  assert.equal(descriptionEcrivable(asset({ fichierAt: new Date("2026-12-10T10:00:00Z") }), o), false);
});

test("descriptionAEcrire : le texte nettoyé, rien s'il est vide ou identique", () => {
  assert.equal(descriptionAEcrire({ description: "  Une guerrière Viera aux oreilles noires.  " }, "Une guerrière Viera."), "Une guerrière Viera aux oreilles noires.");
  assert.equal(descriptionAEcrire({ description: "Une guerrière Viera." }, " Une guerrière Viera. "), null);
  assert.equal(descriptionAEcrire({ description: "   " }, "x"), null);
  assert.equal(descriptionAEcrire({}, "x"), null);
});
