import assert from "node:assert/strict";
import { test } from "node:test";
import { assemblerAffiche, type CompositionAffiche } from "./composition";
import { avecTitreDansImage, titreDansPrompt } from "./posters";

const c: CompositionAffiche = {
  genreFilm: "epic Japanese high-fantasy",
  personnages: [
    { image: 2, description: "The young warrior with a slate-blue forelock", garde: "his face, hair and outfit", change: "his pose changes and he now holds a spear." },
    { image: 1, description: "ice goddess with very long black hair", garde: "her face and gown", change: "her pose and scale change" },
  ],
  scene: "<Subject 1>, immense, dominates the upper half above a coastal village built into white cliffs, while <Subject 2> stands large in the foreground, seen from the waist up, looking upward. Warm amber sunset against glacial cyan.",
  lettrage: "silver lettering with ice textures",
  motFort: "shiva",
  accroche: "Quand la mer dévore l’horizon, la glace répond.",
};
const options = { titre: "Le Souffle de Shiva", titreDansImage: true, nbImages: 2 };

test("affiche assemblée : sujets, annonce, relations, scène libre, accroche puis titre", () => {
  const p = assemblerAffiche(c, options);
  const ordre = [
    "The ice goddess with very long black hair in <Picture 1> is <Subject 1>.",
    "The young warrior with a slate-blue forelock in <Picture 2> is <Subject 2>.",
    "The target image is a spectacular theatrical movie poster for an epic Japanese high-fantasy film, a single cohesive cinematic composition in portrait 2:3",
    "<Subject 1> is partially preserved; her face and gown remain, while her pose and scale change.",
    "<Subject 2> is partially preserved; his face, hair and outfit remain, while his pose changes and he now holds a spear.",
    "Each of them appears exactly once",
    "<Subject 1>, immense, dominates the upper half above a coastal village",
    "Warm amber sunset against glacial cyan.",
    '\nAt the very top, an elegant tagline in refined white italic serif: "Quand la mer dévore l’horizon, la glace répond."',
    '\nIn the lower third, a large cinematic title in two lines, "Le Souffle de" above a monumental "Shiva", silver lettering with ice textures. A discreet traditional theatrical movie credit block completes the bottom of the poster.',
  ];
  let avant = -1;
  for (const morceau of ordre) {
    const i = p.indexOf(morceau);
    assert.ok(i > avant, `${morceau}\n---\n${p}`);
    avant = i;
  }
  assert.doesNotMatch(p, /Foreground:|Middle ground|Upper composition|Lighting:/);
});

test("affiche assemblée sans titre : ni accroche, ni titre, ni crédits", () => {
  const p = assemblerAffiche(c, { ...options, titreDansImage: false });
  assert.doesNotMatch(p, /tagline|cinematic title|credit block|Shiva/);
  assert.match(p, /\nNo text, no lettering/);
});

test("affiche assemblée sans référence : la scène suit l'annonce, personne n'est cité par image", () => {
  const p = assemblerAffiche({ ...c, personnages: [], scene: "a broken oar in the foam under a bruised sky" }, { ...options, nbImages: 0 });
  assert.match(p, /^The target image .* A broken oar in the foam under a bruised sky\./);
  assert.doesNotMatch(p, /<Picture|<Subject|partially/);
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
