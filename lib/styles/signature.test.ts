import { test } from "node:test";
import assert from "node:assert/strict";
import { avecSignature } from "../h3ir/conversion";
import { directionArtistique, styleDesEditions, styleDesImages } from "../projects/design";
import { bibliothequeStyles } from "./library";
import { directionDuStyle, nomDepuisPrompt, phraseSignature, signatureDuProjet } from "./signature";

const styles = bibliothequeStyles();
const ghibli = styles.find((s) => s.id === "ghibli-style")!;
const projet = { clauseStyle: ghibli.clause!, stylePromptImage: ghibli.descriptor };

test("chaque style de la bibliothèque a une signature : un nom et des traits", () => {
  for (const s of styles) {
    const signature = signatureDuProjet({ clauseStyle: s.clause ?? "", stylePromptImage: s.descriptor });
    assert.ok(signature?.nom && signature.traits, s.nom);
    assert.doesNotMatch(phraseSignature(signature), /["<>]/, s.nom);
  }
});

test("sans prompt long, la clause courte suffit à reconnaître le style", () => {
  assert.equal(signatureDuProjet({ clauseStyle: ghibli.clause!, stylePromptImage: "" })?.nom, "Studio Ghibli, Hayao Miyazaki");
});

test("style libre ou ancien : le nom vient de « Influenced by: », sans traits", () => {
  assert.equal(nomDepuisPrompt("Soft look. Influenced by: Hayao Miyazaki, Studio Ghibli production technique, poster-color technique."), "Hayao Miyazaki, Studio Ghibli");
  assert.equal(nomDepuisPrompt("x. Influenced by: Square Enix cinematic-rendering direction, JRPG pre-rendered cinematic tradition."), "Square Enix");
  assert.equal(nomDepuisPrompt("x. Influenced by: real-time 3D-rendering technique, CGI modeling practice."), "");
  assert.equal(nomDepuisPrompt("A plain look."), "");
  assert.deepEqual(signatureDuProjet({ clauseStyle: "c", stylePromptImage: "x. Influenced by: Moebius." }), { nom: "Moebius", traits: "" });
  assert.equal(signatureDuProjet({ clauseStyle: "A plain look.", stylePromptImage: "" }), null);
});

test("génération à partir de texte : les traits suivent le prompt long, sans redire le nom", () => {
  const style = styleDesImages(projet);
  assert.ok(style.startsWith(ghibli.descriptor));
  assert.ok(style.endsWith(signatureDuProjet(projet)!.traits));
  assert.doesNotMatch(style, /In the style of/);
});

test("retouche d'image : la clause courte puis la signature complète", () => {
  assert.equal(styleDesEditions(projet), `${ghibli.clause} ${phraseSignature(signatureDuProjet(projet))}`);
});

test("vidéo : la signature ouvre la description détaillée, une seule fois", () => {
  const une = avecSignature("[Shot 1] A wide shot.", "In the style of Pixar.");
  assert.equal(une, "In the style of Pixar.\n[Shot 1] A wide shot.");
  assert.equal(avecSignature(une, "In the style of Pixar."), une);
  assert.equal(avecSignature("[Shot 1] x", ""), "[Shot 1] x");
  assert.equal(avecSignature("", "In the style of Pixar."), "");
});

test("chaque style de la bibliothèque a une direction artistique écrite, de quelques phrases concrètes", () => {
  for (const s of styles) {
    const direction = directionDuStyle({ clauseStyle: s.clause ?? "", stylePromptImage: s.descriptor });
    assert.ok(direction.length > 200, s.nom);
    assert.equal(directionArtistique({ clauseStyle: s.clause ?? "", stylePromptImage: s.descriptor }), direction, s.nom);
  }
});

test("directionArtistique : la direction du style de la bibliothèque, sinon le prompt long, sinon la clause", () => {
  assert.equal(directionArtistique({ clauseStyle: "Courte", stylePromptImage: "Longue" }), "Longue");
  assert.equal(directionArtistique({ clauseStyle: "Courte", stylePromptImage: "" }), "Courte");
  assert.equal(directionArtistique(null), "");
});

test("styleDesImages : toute planche (personnage, décor, accessoire, effet) reçoit la même signature ; l'affiche garde le prompt long", () => {
  const signature = phraseSignature(signatureDuProjet(projet));
  for (const t of ["personnage", "decor", "prop", "vfx"]) assert.equal(styleDesImages(projet, t), signature);
  assert.notEqual(styleDesImages(projet, "affiche"), signature);
  assert.notEqual(styleDesImages(projet), signature);
  // A free style without traits keeps its long prompt, even for a sheet.
  assert.equal(styleDesImages({ clauseStyle: "c", stylePromptImage: "Look libre. Influenced by: Moebius." }, "personnage"), "Look libre. Influenced by: Moebius.");
});

test("référence du film : elle remplace le nom du style (sans les traits de la bibliothèque) sur toute planche et en tête de la direction", () => {
  const avecRef = { ...projet, styleReference: "  Final Fantasy XIV " };
  assert.deepEqual(signatureDuProjet(avecRef), { nom: "Final Fantasy XIV", traits: "" });
  for (const t of ["personnage", "decor", "prop", "vfx"]) assert.equal(styleDesImages(avecRef, t), "In the style of Final Fantasy XIV.");
  assert.match(styleDesEditions(avecRef), /In the style of Final Fantasy XIV\.$/);
  assert.match(directionDuStyle(avecRef), /^The whole film looks like Final Fantasy XIV: .+\S/);
  assert.match(directionArtistique({ clauseStyle: "Courte", stylePromptImage: "", styleReference: "Arcane" }), /^The whole film looks like Arcane: .* Courte$/);
  // Empty: nothing changes.
  assert.equal(styleDesImages({ ...projet, styleReference: " " }, "prop"), styleDesImages(projet, "prop"));
});
