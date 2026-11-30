import assert from "node:assert/strict";
import { test } from "node:test";
import { consolidate, type Kind } from "./world";

const kinds = new Map<string, Kind>([
  ["la jeune femme", "personnage"],
  ["antoine", "personnage"],
  ["madeleine", "personnage"],
  ["le sac", "objet"],
  ["la montre", "objet"],
  ["la plage", "lieu"],
  ["la forêt", "lieu"],
  ["l'atelier", "lieu"],
]);

test("le sac posé sur la plage puis vu dans la forêt : contradiction nommée", () => {
  const { contradictions } = consolidate(
    [{ entite: "Le sac", attribut: "tenu_par", valeur: "La jeune femme" }],
    [
      { lieu: "La plage", participants: ["La jeune femme", "Le sac"], changementsEtat: [{ entite: "Le sac", attribut: "tenu_par", valeur: "personne" }] },
      { lieu: "La forêt", participants: ["La jeune femme", "Le sac"], changementsEtat: [] },
    ],
    kinds,
  );
  assert.deepEqual(contradictions, ["temps 2 : « Le sac » est vu à « La forêt », mais il a été laissé à « La plage »"]);
});

test("le sac posé puis repris avant de partir : aucune contradiction, il suit celle qui le tient", () => {
  const { contradictions, state } = consolidate(
    [{ entite: "Le sac", attribut: "tenu_par", valeur: "La jeune femme" }],
    [
      { lieu: "La plage", participants: ["La jeune femme", "Le sac"], changementsEtat: [{ entite: "Le sac", attribut: "tenu_par", valeur: "personne" }] },
      { lieu: "La plage", participants: ["La jeune femme", "Le sac"], changementsEtat: [{ entite: "Le sac", attribut: "tenu_par", valeur: "La jeune femme" }] },
      { lieu: "La forêt", participants: ["La jeune femme", "Le sac"], changementsEtat: [] },
    ],
    kinds,
  );
  assert.deepEqual(contradictions, []);
  assert.ok(state.some((c) => c.entite === "La jeune femme" && c.attribut === "lieu" && c.valeur === "La forêt"));
});

test("un objet tenu par un absent, un objet donné à un absent : contradictions", () => {
  const { contradictions } = consolidate(
    [{ entite: "La montre", attribut: "tenu_par", valeur: "Madeleine" }],
    [{ lieu: "L'atelier", participants: ["Antoine", "La montre"], changementsEtat: [{ entite: "La montre", attribut: "tenu_par", valeur: "Madeleine" }] }],
    kinds,
  );
  assert.equal(contradictions.length, 2);
  assert.ok(contradictions[0]!.includes("tenu par « Madeleine », absent"));
  assert.ok(contradictions[1]!.includes("passe à « Madeleine », absent"));
});

test("un objet jamais posé ni déplacé n'a pas de place : vu dans un lieu puis dans un autre, aucune contradiction", () => {
  const { contradictions } = consolidate(
    [],
    [
      { lieu: "La plage", participants: ["La jeune femme", "Le sac"], changementsEtat: [] },
      { lieu: "La forêt", participants: ["La jeune femme", "Le sac"], changementsEtat: [] },
    ],
    kinds,
  );
  assert.deepEqual(contradictions, []);
});

test("les noms se comparent sans casse ni apostrophe typographique", () => {
  const { contradictions, state } = consolidate(
    [],
    [
      { lieu: "L’atelier", participants: ["Madeleine", "la montre"], changementsEtat: [{ entite: "La Montre", attribut: "etat", valeur: "ouverte" }] },
      { lieu: "l'atelier", participants: ["Antoine", "La montre"], changementsEtat: [] },
    ],
    kinds,
  );
  assert.deepEqual(contradictions, []);
  assert.ok(state.some((c) => c.attribut === "etat" && c.valeur === "ouverte"));
});
