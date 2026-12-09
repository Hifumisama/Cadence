import { test } from "node:test";
import assert from "node:assert/strict";
import { afficheAttendLesPersonnages, entreeAfficheClap, personnagesAttendus, signatureAffiche, type DonneesAffiche } from "./poster-clap";

const base: DonneesAffiche = {
  titre: "",
  arc: "Une voleuse infiltre un riad à Tanger pour reprendre ce qu'on lui a pris. Tout bascule : on l'attendait.",
  personnages: [
    { nom: "Yasmine", reconnaissable: "manteau sombre", age: "30 ans", apparence: "cheveux courts, manteau sombre", gestuelle: "gestes précis" },
    { nom: "Idrissi", reconnaissable: "costume clair", age: "55 ans", apparence: "costume clair" },
  ],
  lieux: "la médina, le riad",
  genre: "Aventure + Thriller",
  styleImage: "A moody noir look.",
  clauseStyle: "Noir.",
};
const { clauseStyle: _c, ...nourrit } = base;

test("signature de l'affiche : stable, et seul ce qui nourrit l'image la change", () => {
  const s = signatureAffiche(nourrit);
  assert.equal(signatureAffiche({ ...nourrit }), s, "stable");
  assert.equal(signatureAffiche({ ...nourrit, arc: `  ${nourrit.arc}  ` }), s, "les espaces ne comptent pas");
  assert.notEqual(signatureAffiche({ ...nourrit, arc: `${nourrit.arc} Elle garde la boîte.` }), s, "l'histoire");
  assert.notEqual(signatureAffiche({ ...nourrit, personnages: [{ ...nourrit.personnages[0]!, age: "45 ans" }, nourrit.personnages[1]!] }), s, "le héros");
  assert.notEqual(signatureAffiche({ ...nourrit, lieux: "le désert" }), s, "les lieux");
  assert.notEqual(signatureAffiche({ ...nourrit, genre: "Comédie" }), s, "le genre");
  assert.notEqual(signatureAffiche({ ...nourrit, styleImage: "A watercolour look." }), s, "le style");
  assert.notEqual(signatureAffiche({ ...nourrit, titre: "La Nuit des Brumes" }), s, "le titre (il est écrit dans l'image)");
  assert.equal(signatureAffiche({ ...nourrit, titre: "  La Nuit des Brumes " }), signatureAffiche({ ...nourrit, titre: "La Nuit des Brumes" }), "les espaces du titre ne comptent pas");
});

const herosAvecImage = { id: 12, code: "CHAR_yasmine", nom: "Yasmine", description: "femme de 30 ans, cheveux courts, manteau sombre", fichier: "7/CHAR_yasmine.png", aImage: true };

const sansImage = { ...herosAvecImage, id: 13, code: "CHAR_idrissi", nom: "Idrissi", description: "", fichier: null, aImage: false };

test("affiche : elle attend les images des personnages retenus ; un second rôle en échec n'est plus attendu", () => {
  assert.equal(afficheAttendLesPersonnages(base), true, "pas encore d'asset");
  assert.equal(afficheAttendLesPersonnages({ ...base, retenus: [{ ...sansImage, enEchec: true }] }), true, "le héros reste attendu");
  assert.equal(afficheAttendLesPersonnages({ ...base, retenus: [herosAvecImage, sansImage] }), true);
  assert.deepEqual(personnagesAttendus({ retenus: [herosAvecImage, sansImage] }).map((p) => p.nom), ["Idrissi"]);
  assert.equal(afficheAttendLesPersonnages({ ...base, retenus: [herosAvecImage, { ...sansImage, enEchec: true }] }), false);
  assert.equal(afficheAttendLesPersonnages({ ...base, personnages: [] }), false, "affiche sans personnage");
});

test("affiche : l'arrivée (ou le remplacement) d'une image change l'empreinte", () => {
  const sans = signatureAffiche({ ...base, retenus: [] });
  const avec = signatureAffiche({ ...base, retenus: [herosAvecImage] });
  assert.notEqual(sans, avec);
  assert.notEqual(avec, signatureAffiche({ ...base, retenus: [{ ...herosAvecImage, fichier: "7/CHAR_yasmine_v2.png" }] }));
  assert.notEqual(avec, signatureAffiche({ ...base, retenus: [herosAvecImage, { ...sansImage, fichier: "7/CHAR_idrissi.png", aImage: true }] }));
});

test("entrée de l'affiche du clap : les images sont numérotées, les autres personnages restent dans le résumé", () => {
  const e = entreeAfficheClap({ ...base, retenus: [herosAvecImage] }) as { titreDansImage: boolean; personnages: unknown[]; consigne: string; resume: string };
  assert.equal(e.titreDansImage, false, "pas encore de titre : pas de lettrage");
  assert.deepEqual(e.personnages, [{ image: 1, nom: "Yasmine", description: herosAvecImage.description }]);
  assert.match(e.consigne, /never a later state/);
  assert.match(e.resume, /Autres personnages : Idrissi/);
  assert.match(e.resume, /Lieux : la médina/);
});

test("entrée de l'affiche du clap : sans personnage, aucune référence", () => {
  const e = entreeAfficheClap({ ...base, personnages: [] });
  assert.deepEqual(e.personnages, []);
  assert.match(String(e.consigne), /no person or silhouette/);
});

import { titreDeLAffiche } from "./poster-clap";

test("titre de l'affiche : le nom fixé gagne, puis le titre du brief (même non validé), puis celui de la fiche", () => {
  assert.equal(titreDeLAffiche({ nom: "Les Yeux de Rubis", titreBrief: "Autre", titreFiche: "Encore" }), "Les Yeux de Rubis");
  assert.equal(titreDeLAffiche({ nom: "Sans titre", titreBrief: "  Le Feu   d'Iris ", titreFiche: "" }), "Le Feu d'Iris");
  assert.equal(titreDeLAffiche({ nom: "Sans titre", titreBrief: "", titreFiche: "Titre de la fiche" }), "Titre de la fiche");
});

test("titre de l'affiche : un titre provisoire ne compte pas, et rien ne s'invente", () => {
  assert.equal(titreDeLAffiche({ nom: "Sans titre", titreBrief: "untitled", titreFiche: "Projet" }), "");
  assert.equal(titreDeLAffiche({ nom: undefined, titreBrief: null, titreFiche: 3 }), "");
});
