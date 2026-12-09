import assert from "node:assert/strict";
import { test } from "node:test";
import { assemblerAffiche, type CompositionAffiche } from "./composition";
import { avecTitreDansImage, titreDansPrompt } from "./posters";

const c: CompositionAffiche = {
  scene: "A theatrical poster in portrait 2:3. The ice goddess of <Picture 1> rises immense over a coastal village built into white cliffs, while the young warrior of <Picture 2> stands large in the foreground, seen from the waist up, looking upward. Warm amber sunset against glacial cyan.",
  lettrage: "silver lettering with ice textures",
  motFort: "shiva",
  accroche: "Quand la mer dévore l’horizon, la glace répond.",
};
const options = { titre: "Le Souffle de Shiva", titreDansImage: true };

test("affiche assemblée : la scène du modèle telle quelle, puis accroche et titre écrits par le code", () => {
  const p = assemblerAffiche(c, options);
  const ordre = [
    c.scene,
    '\nAt the very top, an elegant tagline in refined white italic serif: "Quand la mer dévore l’horizon, la glace répond."',
    '\nIn the lower third, a large cinematic title in two lines, "Le Souffle de" above a monumental "Shiva", silver lettering with ice textures. A discreet traditional theatrical movie credit block completes the bottom of the poster.',
  ];
  let avant = -1;
  for (const morceau of ordre) {
    const i = p.indexOf(morceau);
    assert.ok(i > avant, `${morceau}\n---\n${p}`);
    avant = i;
  }
  assert.doesNotMatch(p, /partially preserved|appears exactly once|The target image is/, "le code n'ajoute aucune phrase de composition");
});

test("affiche assemblée sans titre : ni accroche, ni titre, ni crédits", () => {
  const p = assemblerAffiche(c, { ...options, titreDansImage: false });
  assert.doesNotMatch(p, /tagline|cinematic title|credit block|Shiva/);
  assert.match(p, /\nNo text, no lettering/);
});

test("case « titre dans l'image » : décocher puis recocher retrouve l'accroche et le lettrage d'un essai passé", () => {
  const avec = assemblerAffiche(c, options);
  const sans = avecTitreDansImage(avec, options.titre, false);
  assert.equal(titreDansPrompt(sans), false);
  assert.doesNotMatch(sans, /tagline|credit block/);
  assert.equal(avecTitreDansImage(sans, options.titre, true, avec), avec);
  assert.equal(avecTitreDansImage(avec, options.titre, true), avec, "idempotent");
  assert.match(avecTitreDansImage(avec, "Shiva", true), /title, a monumental "Shiva", silver lettering/, "le titre est celui du code");
});
