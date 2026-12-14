import assert from "node:assert/strict";
import test from "node:test";
import { ajouterCarteDiscussion, type CarteDiscussion } from "./discussion-card";

test("une nouvelle carte remplace la proposition précédente et conserve les décisions acceptées", () => {
  const neuve: CarteDiscussion = {
    id: "nouvelle", etat: "proposee", essaiNumero: null, decisions: { dureeSecondes: 7 }, raisons: {},
    observe: { intention: "Un silence.", duree: 6, references: [], creativite: "balanced" },
  };
  const accepte = { ...neuve, id: "acceptée", etat: "acceptee" } as const;
  const propose = { ...neuve, id: "proposée" };
  assert.deepEqual(ajouterCarteDiscussion([accepte, propose], neuve), [accepte, { ...propose, etat: "remplacee" }, neuve]);
});
