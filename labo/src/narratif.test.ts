import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { LAB_ROOT } from "./files";
import { checkDramaturgie, checkEvaluation } from "./missions/narratif";
import { scenesOf, screenplayOf } from "./p8-datasets";

const scene = (titre: string, dureeSecondes: number) => ({ titre, lieu: "forêt", resume: "r", dureeSecondes, evenements: ["e"] });

test("dramaturgie : une révélation doit viser une scène qui existe, les titres sont uniques ; la durée n'est qu'un signal", () => {
  const input = { cadre: { dureeSecondes: 120, langue: "Sans dialogue" }, vision: { pitch: "p" } };
  const ok = { sequences: [{ titre: "S", fonction: "f", scenes: [scene("La rencontre", 60), scene("Le départ", 60)] }], faitsAReveler: [{ fait: "le dragon est le père", connuDe: ["la fille"], revelation: "Le départ" }] };
  assert.deepEqual(checkDramaturgie(ok, input), { blocking: [], signals: [] });
  const bad = { sequences: [{ titre: "S", fonction: "f", scenes: [scene("La rencontre", 30), scene("La rencontre", 30)] }], faitsAReveler: [{ fait: "x", connuDe: [], revelation: "L'adieu" }] };
  const r = checkDramaturgie(bad, input);
  assert.equal(r.blocking.length, 2);
  assert.match(r.signals[0]!, /60 s pour 120 s/);
});

test("dramaturgie : avec un scénario fourni, une structure très courte a perdu une partie du texte et bloque", () => {
  const structure = (seconds: number) => ({ sequences: [{ titre: "S", fonction: "f", scenes: [scene("La rencontre", seconds)] }], faitsAReveler: [] });
  const provided = { cadre: { dureeSecondes: 90, langue: "French" }, vision: { documentsAuteur: ["SCÈNE 1 …"] } };
  assert.match(checkDramaturgie(structure(35), provided).blocking[0]!, /scenario-couvert/);
  assert.deepEqual(checkDramaturgie(structure(70), provided).blocking, []);
  assert.deepEqual(checkDramaturgie(structure(35), { ...provided, vision: { pitch: "p" } }).blocking, [], "sans scénario, la durée reste un signal");
});

test("évaluation : une citation doit exister mot pour mot (aux espaces et guillemets près)", () => {
  const input = { scenario: [{ scene: "1", texte: "Léna martèle le bouton d'appel.\nMARC : « On attend. Assieds-toi. »" }] };
  assert.deepEqual(checkEvaluation({ constats: [{ citation: "MARC : \"On attend.  Assieds-toi.\"" }], pointsForts: [{ citation: "martèle le bouton d’appel" }] }, input).blocking, []);
  assert.equal(checkEvaluation({ constats: [{ citation: "Léna frappe la vitre" }], pointsForts: [] }, input).blocking.length, 1);
});

test("les scénarios du corpus se découpent en scènes, sans la demande adressée à l'entretien", () => {
  const text = screenplayOf(readFileSync(join(LAB_ROOT, "corpus", "cabine-7", "scenario.txt"), "utf8"));
  assert.ok(text.startsWith("CABINE 7"));
  const scenes = scenesOf(text);
  assert.equal(scenes.length, 2);
  assert.match(scenes[0]!.scene, /^SCÈNE 1/);
  assert.match(scenes[0]!.texte, /Personnages/, "la liste des personnages reste avec la première scène");
  assert.match(scenes[1]!.texte, /Cabine 7\. Deux personnes à bord/);
});
