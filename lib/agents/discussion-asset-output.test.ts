import assert from "node:assert/strict";
import test from "node:test";
import { chargerSkill } from "../llm/skills";
import { valider } from "../llm/validation";
import { champsBriefActuels, traiterSortieAsset } from "./discussion-asset-output";

const entree = {
  asset: { code: "CHAR_amp", promptActuel: "A cinematic sheet of a young pirate." },
  champsBrief: { section: "personnages", champs: { age: "adolescente, 15 ans", apparence: "yeux exorbités, sourire carnassier permanent", gestuelle: "", reconnaissable: "" } },
  baseEdition: { essai: "actuelle" },
};
const reponse = "Le visage est écrit comme une attitude : le modèle dessine une caricature.";
const prompt = { valeur: "A cinematic production reference plate of a young pirate, photoreal skin and leather.", raison: "Retire « animated » et nomme les matières." };

test("une réponse sans carte reste une réponse", () => {
  assert.deepEqual(traiterSortieAsset({ reponse }, entree), { reponse });
  assert.throws(() => traiterSortieAsset({ reponse: " " }, entree), /réponse vide/);
});

test("une carte avec le seul prompt garde le prompt complet, sa raison et sa méthode", () => {
  assert.deepEqual(traiterSortieAsset({ reponse, carte: { prompt, methode: "generation" } }, entree), {
    reponse,
    carte: { prompt: prompt.valeur, raisonPrompt: prompt.raison, methode: "generation", base: null, brief: [] },
  });
});

test("une retouche garde l'essai qu'elle retouche ; une carte avec brief garde chaque champ, sa valeur et sa raison", () => {
  const carte = {
    prompt, methode: "edition",
    brief: { age: { valeur: "Jeune adulte d'une vingtaine d'années", raison: "Un adolescent tire vers le dessin animé." }, gestuelle: { valeur: "Se tient droite, regard franc", raison: "Une attitude va dans la pose." } },
  };
  assert.deepEqual(traiterSortieAsset({ reponse, carte }, { ...entree, baseEdition: { essai: "2fa0c1f4-52ea-4b9c-a2b5-7a1c2d1b4a10" } }), {
    reponse,
    carte: {
      prompt: prompt.valeur, raisonPrompt: prompt.raison, methode: "edition", base: "2fa0c1f4-52ea-4b9c-a2b5-7a1c2d1b4a10",
      brief: [
        { champ: "age", valeur: "Jeune adulte d'une vingtaine d'années", raison: "Un adolescent tire vers le dessin animé." },
        { champ: "gestuelle", valeur: "Se tient droite, regard franc", raison: "Une attitude va dans la pose." },
      ],
    },
  });
});

test("une carte invalide est rejetée proprement, la réponse reste intacte", () => {
  const brief = (champ: string, valeur = "Un texte", raison = "Une raison") => ({ [champ]: { valeur, raison } });
  for (const carte of [
    { prompt: { valeur: "  ", raison: "Vide." }, methode: "generation" },
    { prompt: { valeur: "Un prompt.", raison: " " }, methode: "generation" },
    { prompt, methode: "invention" },
    { prompt, methode: "generation", brief: brief("visage") },
    { prompt, methode: "generation", brief: brief("age", " ") },
    { prompt, methode: "generation", brief: { ...brief("age"), ...brief("couleur") } },
    { prompt, methode: "generation", extra: true },
    { prompt: prompt.valeur, methode: "generation" },
    [prompt],
  ]) {
    assert.deepEqual(valider(chargerSkill("discussion-asset").schema, { reponse, carte }), { ok: true });
    assert.deepEqual(traiterSortieAsset({ reponse, carte }, entree), { reponse }, JSON.stringify(carte));
  }
});

test("pas de carte pour un prompt inchangé, ni pour une retouche sans image", () => {
  const meme = { valeur: "  A cinematic sheet of a young pirate.  ", raison: "Rien ne change." };
  assert.deepEqual(traiterSortieAsset({ reponse, carte: { prompt: meme, methode: "generation" } }, entree), { reponse });
  // Same prompt but a brief correction beside it: the card stays.
  const age = { age: { valeur: "Une vingtaine d'années", raison: "Moins enfantin." } };
  assert.ok(traiterSortieAsset({ reponse, carte: { prompt: meme, methode: "generation", brief: age } }, entree).carte);
  // A correction equal to the current text is not a correction.
  const identique = { age: { valeur: "adolescente, 15 ans", raison: "Rien." } };
  assert.deepEqual(traiterSortieAsset({ reponse, carte: { prompt: meme, methode: "generation", brief: identique } }, entree), { reponse });
  assert.deepEqual(traiterSortieAsset({ reponse, carte: { prompt, methode: "edition" } }, { ...entree, baseEdition: null }), { reponse });
});

test("les champs du brief qu'on peut corriger dépendent de la section", () => {
  assert.deepEqual(champsBriefActuels("personnages", { nom: "Amp", age: "15 ans", apparence: 3, tenue: { coupe: "x" } }), { age: "15 ans", apparence: "", gestuelle: "", reconnaissable: "" });
  assert.deepEqual(Object.keys(champsBriefActuels("lieux", {})), ["description"]);
  assert.deepEqual(Object.keys(champsBriefActuels("elements", null)), ["description", "couleur", "ampleur", "comportement"]);
});

test("le skill charge les deux guides d'image du concept artist, sans les dupliquer", () => {
  const { systeme } = chargerSkill("discussion-asset");
  assert.match(systeme, /=== shared: guide-h3-image-generation\.md ===/);
  assert.match(systeme, /=== shared: guide-h3-image-edition\.md ===/);
});
