import assert from "node:assert/strict";
import test from "node:test";
import { chargerSkill } from "../llm/skills";
import { valider } from "../llm/validation";
import { traiterSortieDiscussion } from "./discussion-output";

const entree = {
  plan: { intention: "Avril ouvre les yeux et regarde la porte tandis que le néon clignote.", dureeVoulueSecondes: 6 },
  references: [{ type: "picture", slot: 1, asset: "CHAR_avril" }],
  registre: [{ code: "CHAR_avril", type: "personnage" }, { code: "LOC_clinique", type: "lieu" }],
  reglages: { creativite: { actuelle: "balanced" } },
};
const reponse = "Laisse le regard chercher un repère avant de s’arrêter à la porte.";

test("une carte valide garde ses valeurs et leurs raisons", () => {
  const intention = "Avril ouvre les yeux sous le néon clignotant et cherche un repère du regard avant de fixer la porte.";
  assert.deepEqual(traiterSortieDiscussion({ reponse, carte: {
    intention: { valeur: intention, raison: "Rendre son hésitation visible." },
    dureeSecondes: { valeur: 8, raison: "Laisser le temps au regard." },
    references: { valeur: { ajouter: ["LOC_clinique"], retirer: [] }, raison: "Montrer le décor." },
    tempsFort: { valeur: true, raison: "Accentuer la découverte." },
  } }, entree), {
    reponse,
    carte: {
      decisions: { description: intention, dureeSecondes: 8, references: { ajouter: ["LOC_clinique"], retirer: [] }, reglages: { creativite: "extreme" } },
      raisons: { intention: "Rendre son hésitation visible.", dureeSecondes: "Laisser le temps au regard.", references: "Montrer le décor.", tempsFort: "Accentuer la découverte." },
    },
  });
});

test("une carte invalide ou partielle laisse la réponse intacte", () => {
  for (const carte of [
    [{ intention: "Regard." }],
    { dureeSecondes: { valeur: 3, raison: "Couper vite." } },
    { dureeSecondes: { valeur: 8, raison: "Ralentir." }, references: { valeur: { ajouter: ["LOC_inconnu"], retirer: [] }, raison: "Changer le décor." } },
    { intention: { valeur: "Regard.", raison: "Clarifier." } },
    { tempsFort: { valeur: true, raison: " " } },
  ]) {
    assert.deepEqual(valider(chargerSkill("discussion-plan").schema, { reponse, carte }), { ok: true });
    assert.deepEqual(traiterSortieDiscussion({ reponse, carte }, entree), { reponse });
  }
});

test("une réponse seule ou une carte sans changement ne crée pas de décision", () => {
  assert.deepEqual(traiterSortieDiscussion({ reponse }, entree), { reponse });
  assert.deepEqual(traiterSortieDiscussion({ reponse, carte: { dureeSecondes: { valeur: 6, raison: "Garder le rythme." } } }, entree), { reponse });
});
