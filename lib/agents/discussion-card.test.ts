import assert from "node:assert/strict";
import test from "node:test";
import { ajouterCarteDiscussion, carteAvecDemande, type CarteDiscussion } from "./discussion-card";
import { avancerEtapes, etapesIterationCarte } from "../tasks/requests";

test("une nouvelle carte remplace la proposition précédente et conserve les décisions acceptées", () => {
  const neuve: CarteDiscussion = {
    id: "nouvelle", etat: "proposee", essaiNumero: null, decisions: { dureeSecondes: 7 }, raisons: {},
    observe: { intention: "Un silence.", duree: 6, references: [], creativite: "balanced" },
  };
  const accepte = { ...neuve, id: "acceptée", etat: "acceptee" } as const;
  const propose = { ...neuve, id: "proposée" };
  assert.deepEqual(ajouterCarteDiscussion([accepte, propose], neuve), [accepte, { ...propose, etat: "remplacee" }, neuve]);
});

test("la carte reflète l’attente, la réécriture, la mise en file, la fin et l’échec du rendu", () => {
  const carte = { etat: "acceptee" } as CarteDiscussion;
  const lancer = { etapes: etapesIterationCarte(false), contexte: {}, erreur: null, statut: "en_attente" };
  assert.equal(carteAvecDemande(carte, lancer).etat, "acceptee");
  assert.equal(carteAvecDemande(carte, { ...lancer, statut: "en_cours" }).etat, "en_reecriture");
  const rendu = { ...lancer, statut: "en_cours", etapes: avancerEtapes(lancer.etapes, "reecriture", "fait"), contexte: { jobId: 17 } };
  assert.equal(carteAvecDemande(carte, rendu).etat, "rendu_en_file");
  assert.equal(carteAvecDemande(carte, { ...rendu, statut: "termine" }).etat, "appliquee");
  assert.deepEqual(carteAvecDemande(carte, { ...rendu, statut: "echoue", erreur: "Rendu indisponible." }), { etat: "echec", erreur: "Rendu indisponible." });
  assert.deepEqual(etapesIterationCarte(false, true).map((e) => e.statut), ["fait", "passe", "en_cours"]);
});
