import assert from "node:assert/strict";
import { test } from "node:test";
import { TYPE_AFFICHE, avecTitreDansImage, cibleDeCodeAffiche, codeAffiche, formatAfficheParDefaut, personnagesAffiche, promptAffiche, titreDansPrompt } from "./posters";
import { posterPorteLeTitre } from "./poster";

test("code d'affiche : un par projet, par épisode, et on retrouve la cible", () => {
  assert.equal(codeAffiche("projects", 12), "AFFICHE_P12");
  assert.equal(codeAffiche("episodes", 7), "AFFICHE_E7");
  assert.deepEqual(cibleDeCodeAffiche("AFFICHE_P12"), { cible: "projects", id: 12 });
  assert.deepEqual(cibleDeCodeAffiche("AFFICHE_E7"), { cible: "episodes", id: 7 });
  assert.equal(cibleDeCodeAffiche("AFFICHE_S3"), null);
});

test("un code de registre ordinaire n'est jamais pris pour une affiche", () => {
  for (const code of ["CHAR_maya", "DEC_auberge", "AFFICHE_X1", "AFFICHE_P", "AFFICHE_P12x", "affiche_p1", "XAFFICHE_P1"]) {
    assert.equal(cibleDeCodeAffiche(code), null, code);
  }
});

test("le type d'asset d'affiche ne collisionne avec aucun type du registre", () => {
  assert.equal(TYPE_AFFICHE, "affiche");
  assert.ok(!["personnage", "decor", "voix", "prop", "vfx", "keyframe", "oth"].includes(TYPE_AFFICHE));
});

test("format par défaut : 2:3 pour toutes les affiches", () => {
  assert.equal(formatAfficheParDefaut().aspect, "2:3");
});

test("prompt d'affiche : de la prose, sans étiquette ni titre cité, et il interdit tout texte", () => {
  const p = promptAffiche({ cible: "projects", titre: "La Nuit de Tanger", resume: "Une voleuse infiltre un riyad.", genreTon: "aventure légère" });
  assert.match(p, /aventure légère mood/);
  assert.match(p, /Une voleuse infiltre un riyad\./);
  assert.match(p, /Vertical poster composition/);
  assert.doesNotMatch(p, /Story:|Mood:|Nuit de Tanger/);
  assert.match(p, /No text, no lettering/);
  assert.equal(titreDansPrompt(p), false);
});

test("prompt d'affiche : sans résumé ni ton, rien d'inventé ; toutes les affiches sont verticales", () => {
  const p = promptAffiche({ cible: "episodes", titre: "Le sel", resume: "  ", genreTon: null });
  assert.doesNotMatch(p, /The scene:/);
  assert.doesNotMatch(p, /mood/);
  assert.match(p, /Vertical poster composition/);
});

test("titre dans l'image : la ligne de titre remplace la ligne « sans texte », et inversement", () => {
  const base = promptAffiche({ cible: "projects", titre: "Le Voile Écarlate", resume: "Une garde." });
  const avec = avecTitreDansImage(base, "Le Voile Écarlate", true);
  assert.equal(titreDansPrompt(avec), true);
  assert.match(avec, /cinematic title, "Le Voile Écarlate"/);
  assert.doesNotMatch(avec, /No text, no lettering/);
  // idempotent, and reversible without touching the rest
  assert.equal(avecTitreDansImage(avec, "Le Voile Écarlate", true), avec);
  assert.equal(avecTitreDansImage(avec, "Le Voile Écarlate", false), base);
  // a hand-written prompt keeps its content
  assert.match(avecTitreDansImage("A knight at dawn.", "X", true), /^A knight at dawn\.\nIn the lower third, a large cinematic title, "X"/);
  // quotes in the title do not break the line
  assert.match(avecTitreDansImage("A.", 'Le "Rubis"', true), /title, "Le 'Rubis'"/);
});

test("un titre demandé dans l'image dès le gabarit donne la même chose qu'une bascule", () => {
  const direct = promptAffiche({ cible: "projects", titre: "Rubis", resume: "Une garde.", titreDansImage: true });
  assert.equal(direct, avecTitreDansImage(promptAffiche({ cible: "projects", titre: "Rubis", resume: "Une garde." }), "Rubis", true));
});

test("personnage principal : le premier du brief retrouvé dans le registre, sinon le premier avec image", () => {
  const registre = [
    { code: "CHAR_iris", description: "Iris, gardienne aux cheveux gris", aImage: false },
    { code: "CHAR_maya", description: "Maya, voleuse agile", aImage: true },
  ];
  assert.equal(personnagesAffiche([{ nom: "Maya" }, { nom: "Iris" }], registre)[0]?.asset.code, "CHAR_maya");
  assert.equal(personnagesAffiche([{ nom: "Gardienne Iris" }], registre)[0]?.asset.code, "CHAR_iris");
  // accents and case ignored
  assert.equal(personnagesAffiche([{ nom: "MÁYA" }], registre)[0]?.asset.code, "CHAR_maya");
  // no name recognized: falls back to the first character that has an image
  const [repli] = personnagesAffiche([{ nom: "Inconnu" }], registre);
  assert.equal(repli?.asset.code, "CHAR_maya");
  assert.equal(repli?.nom, null);
  assert.deepEqual(personnagesAffiche([], []), []);
  // several characters, in the brief's order, each asset once, three at most
  const noms = [{ nom: "Maya" }, { nom: "Iris" }, { nom: "Maya" }];
  assert.deepEqual(personnagesAffiche(noms, registre).map((p) => p.asset.code), ["CHAR_maya", "CHAR_iris"]);
});

test("une affiche dont le modèle a écrit le titre est reconnue à son nom de fichier", () => {
  assert.equal(posterPorteLeTitre("/api/media/projects/1/poster-abc-titre.png"), true);
  assert.equal(posterPorteLeTitre("/api/media/projects/1/poster-abc.png"), false);
  assert.equal(posterPorteLeTitre(null), false);
});

test("la ligne du titre ne demande pas d'éviter le texte (AF-03 : elle contredisait la demande du titre)", () => {
  const ligne = avecTitreDansImage("A.", "Rubis", true).split("\n").pop() ?? "";
  assert.match(ligne, /^In the lower third, a large cinematic title, "Rubis"/);
  assert.doesNotMatch(ligne, /no other text/i);
  assert.match(ligne, /credit block completes the bottom of the poster\.$/);
  assert.doesNotMatch(ligne, /no logo/i, "le titre est un logo");
});

test("la phrase du titre collée à la fin d'un paragraphe n'est pas demandée deux fois (AF-03, affiche du projet 237)", () => {
  const colle = 'A rooftop at dusk, calm sky. Title lettering: "Le tir", written once in large elegant lettering integrated into the composition. No logo, no watermark.';
  const sortie = avecTitreDansImage(colle, "Le tir", true);
  assert.equal(sortie.split("cinematic title").length - 1, 1);
  assert.match(sortie, /^A rooftop at dusk, calm sky\.\nIn the lower third, a large cinematic title, "Le tir"/);
  // Already doubled (prompt already saved): only one remains.
  const doublee = `${colle}\nTitle lettering: "Le tir", written once. No logo, no watermark.`;
  assert.equal(avecTitreDansImage(doublee, "Le tir", true).split("cinematic title").length - 1, 1);
  // Title removed: the attached sentence disappears too.
  const sans = avecTitreDansImage(colle, "Le tir", false);
  assert.doesNotMatch(sans, /Title lettering/);
  assert.match(sans, /No text, no lettering/);
  assert.equal(titreDansPrompt(colle), true);
});

test("titre en logo : la description du lettrage écrite par le modèle est gardée, le titre reste celui du code", () => {
  const modele = 'A nave seen from above.\nTitle lettering: "Nave of Blood", once in tall ivory capitals with pointed serifs, a crimson drop in the B. No logo, no watermark.';
  const sortie = avecTitreDansImage(modele, "Nef de Sang", true);
  assert.equal(sortie, 'A nave seen from above.\nIn the lower third, a large cinematic title, "Nef de Sang", in tall ivory capitals with pointed serifs, a crimson drop in the B. A discreet traditional theatrical movie credit block completes the bottom of the poster.');
  assert.equal(avecTitreDansImage(sortie, "Nef de Sang", true), sortie, "idempotent");
});

test("titre en logo : sans description (ancienne phrase générique), une formule de repli", () => {
  const ancien = 'A.\nTitle lettering: "X", written once in large elegant lettering integrated into the composition. No logo, no watermark.';
  assert.equal(avecTitreDansImage(ancien, "X", true), 'A.\nIn the lower third, a large cinematic title, "X", in large lettering integrated into the composition. A discreet traditional theatrical movie credit block completes the bottom of the poster.');
});

test("titre dans l'image : des guillemets dans la description du logo ne la coupent pas", () => {
  const p = avecTitreDansImage('A poster.\nTitle lettering: "Shiva", carved ice capitals with a snowflake in the "H". No watermark.', "Shiva", true);
  assert.ok(p.endsWith('"Shiva", carved ice capitals with a snowflake in the "H". A discreet traditional theatrical movie credit block completes the bottom of the poster.'), p);
});
