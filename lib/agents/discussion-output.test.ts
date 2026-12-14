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

test("les références opposées et la durée déjà à 10 s laissent seulement la réponse", () => {
  const actuelle = {
    ...entree,
    plan: { ...entree.plan, dureeVoulueSecondes: 10 },
    references: [{ type: "picture", slot: 1, asset: "CHAR_avril_patiente" }],
    registre: [{ code: "CHAR_avril_patiente", type: "personnage" }],
  };
  assert.deepEqual(traiterSortieDiscussion({ reponse, carte: {
    intention: { valeur: actuelle.plan.intention.replace("regarde la porte", "regarde\nla porte"), raison: "Garder l’intention." },
    dureeSecondes: { valeur: 10, raison: "Garder le temps de jeu." },
    references: { valeur: { ajouter: ["CHAR_avril_patiente"], retirer: ["CHAR_avril_patiente"] }, raison: "Garder Avril." },
    tempsFort: { valeur: false, raison: "Garder la mise en scène." },
  } }, actuelle), { reponse });
});

test("la carte ne garde que les changements de référence réels et leur raison", () => {
  const actuelle = {
    ...entree,
    references: [...entree.references, { type: "picture", slot: 2, asset: "PROP_moniteur" }],
    registre: [...entree.registre, { code: "PROP_moniteur", type: "prop" }, { code: "PROP_ancien", type: "prop" }],
  };
  assert.deepEqual(traiterSortieDiscussion({ reponse, carte: {
    dureeSecondes: { valeur: 6, raison: "Garder le rythme." },
    references: {
      valeur: { ajouter: ["CHAR_avril", "PROP_moniteur", "LOC_clinique"], retirer: ["PROP_moniteur", "PROP_ancien"] },
      raison: "Donner un repère de lieu.",
    },
  } }, actuelle), {
    reponse,
    carte: {
      decisions: { references: { ajouter: ["LOC_clinique"], retirer: [] } },
      raisons: { references: "Donner un repère de lieu." },
    },
  });
});

test("une opération neutre sur les références n’écarte plus une modification réelle de la durée", () => {
  assert.deepEqual(traiterSortieDiscussion({ reponse, carte: {
    dureeSecondes: { valeur: 8, raison: "Laisser le temps au regard." },
    references: { valeur: { ajouter: ["CHAR_avril"], retirer: ["CHAR_avril"] }, raison: "Garder Avril." },
  } }, entree), {
    reponse,
    carte: {
      decisions: { dureeSecondes: 8 },
      raisons: { dureeSecondes: "Laisser le temps au regard." },
    },
  });
});

test("une carte doit garder un seul visage par personnage, y compris les références conservées", () => {
  const actuelle = {
    ...entree,
    registre: [...entree.registre, { code: "CHAR_avril_patiente", type: "personnage", parent: "CHAR_avril" }],
  };
  const refs = { ajouter: ["CHAR_avril_patiente"], retirer: [] as string[] };
  const raison = "Choisir l’état d’Avril à la clinique.";
  assert.deepEqual(traiterSortieDiscussion({ reponse, carte: { references: { valeur: refs, raison } } }, actuelle), { reponse });
  const remplacement = { ...refs, retirer: ["CHAR_avril"] };
  assert.deepEqual(traiterSortieDiscussion({ reponse, carte: { references: { valeur: remplacement, raison } } }, actuelle), {
    reponse, carte: { decisions: { references: remplacement }, raisons: { references: raison } },
  });
});

test("une septième image ou un code hors du registre reste refusé", () => {
  const props = Array.from({ length: 6 }, (_, index) => ({ code: `PROP_${index}`, type: "prop" }));
  const actuelle = { ...entree, registre: [...entree.registre, ...props] };
  for (const ajouter of [props.map((p) => p.code), ["PROP_absent"]]) {
    assert.deepEqual(traiterSortieDiscussion({
      reponse, carte: { references: { valeur: { ajouter, retirer: [] }, raison: "Ajouter des accessoires." } },
    }, actuelle), { reponse });
  }
});
