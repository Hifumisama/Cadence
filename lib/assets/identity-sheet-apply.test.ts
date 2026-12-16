import assert from "node:assert/strict";
import test from "node:test";
import type { BriefContenu } from "../agents/types";
import { appliquerFiche } from "./identity-sheet-apply";
import { lireFiche } from "./identity-sheet";
import { AMP } from "./identity-sheet-fixture";

const contenu = { titre: "Flammes", personnages: [AMP], lieux: [], style: { nom: "CGI", clause: "x" } } as unknown as BriefContenu;
const asset = { type: "personnage", briefEntreeId: AMP.id as string | null, description: "Ancienne description : 15-16 ans.", fichier: "88/CHAR_amp.png", valide: true };
const base = lireFiche(AMP);
const entreeApres = (r: ReturnType<typeof appliquerFiche>) => {
  assert.ok(r.ok, r.ok ? "" : r.erreur);
  return (r.contenu.personnages[0] as unknown as Record<string, any>);
};

test("enregistrer l'âge et les cheveux met la mini fiche d'accord, réécrit la description et retire la validation", () => {
  const r = appliquerFiche(contenu, asset, base, { ...base, cheveux: "Courts, coupés en bataille, mèches bleu électrique" });
  const e = entreeApres(r);
  assert.ok(r.ok);
  assert.deepEqual(r.champs, ["cheveux"]);
  // The brief entry, the mini sheet and the description say the same thing: no 15-16 years left next to nineteen.
  assert.match(e.apparence, /Cheveux : Courts, coupés en bataille, mèches bleu électrique\./);
  assert.equal(e.visuel.cheveux, "Courts, coupés en bataille, mèches bleu électrique");
  assert.equal(e.visuel.age, "Jeune adulte de dix-neuf ans");
  assert.equal(e.visuel.visage, "Joues fines et creusées, mâchoire dessinée, regard vif et insolent");
  assert.equal(e.visuel.silhouette, "Petite et nerveuse, toujours en mouvement saccadé");
  assert.deepEqual(e.visuel.pouvoirs, []);
  assert.match(r.description!, /dix-neuf ans/);
  assert.doesNotMatch(r.description!, /15-16/);
  assert.match(r.description!, /courts, coupés en bataille/);
  assert.equal(r.invaliderImage, true);
  // What was not touched stays as the interview wrote it.
  assert.equal(e.tenue.couleurs, AMP.tenue.couleurs);
  assert.equal(e.gestuelle, AMP.gestuelle);
});

test("la tenue et la palette modifiées se réécrivent partout : pièces, couleurs en texte, mini fiche", () => {
  const palette = base.palette.map((c) => (c.role === "principale" ? { ...c, nom: "rouge sang", hex: "#aa0000" } : c));
  const vetements = [{ piece: "Gilet court ajusté", couleur: "rouge sang" }, { piece: "Cape", couleur: "noir" }];
  const r = appliquerFiche(contenu, asset, base, { ...base, palette, vetements, accessoires: ["Un blaster"] });
  const e = entreeApres(r);
  assert.deepEqual(e.tenue.pieces, [{ piece: "Gilet court ajusté", couleur: "rouge sang" }, { piece: "Cape", couleur: "noir" }]);
  assert.equal(e.tenue.coupe, "Gilet court ajusté, Cape");
  assert.equal(e.tenue.couleurs, "tenue principale rouge sang, tenue secondaire noir, accents orange vif");
  assert.equal(e.tenue.nuancier[0].hex, "#aa0000");
  assert.equal(e.tenue.accessoires, "Un blaster");
  assert.deepEqual(e.visuel.accessoires, ["Un blaster"]);
  assert.deepEqual(e.visuel.palette[0], { role: "principale", nom: "rouge sang", hex: "#aa0000" });
  assert.deepEqual(e.visuel.tenue.pieces, [{ piece: "Gilet court ajusté", role: "principale" }, { piece: "Cape", role: "secondaire" }]);
});

test("un champ de jeu ne touche ni la mini fiche, ni la description, ni la validation de l'image", () => {
  const r = appliquerFiche(contenu, asset, base, { ...base, gestuelle: "Immobile, mains ouvertes.", voix: "Grave." });
  const e = entreeApres(r);
  assert.ok(r.ok);
  assert.deepEqual(r.champs, ["gestuelle", "voix"]);
  assert.equal(e.gestuelle, "Immobile, mains ouvertes.");
  assert.equal(e.voix, "Grave.");
  assert.deepEqual(e.visuel, AMP.visuel);
  assert.equal(e.apparence, AMP.apparence);
  assert.equal(r.description, null);
  assert.equal(r.invaliderImage, false);
});

test("rien n'a changé : rien à écrire", () => {
  const r = appliquerFiche(contenu, asset, base, { ...base });
  assert.deepEqual(r.ok && [r.champs, r.description, r.invaliderImage], [[], null, false]);
});

test("sans image validée, un champ visible ne retire rien ; la description suit quand même", () => {
  const r = appliquerFiche(contenu, { ...asset, fichier: null, valide: false }, base, { ...base, age: "Une vingtaine d'années" });
  assert.ok(r.ok);
  assert.equal(r.invaliderImage, false);
  assert.match(r.description!, /vingtaine/);
});

test("une fiche affichée avant un changement du brief est refusée, rien n'est écrit", () => {
  const bougee = { ...contenu, personnages: [{ ...AMP, age: "Quarante ans" }] } as unknown as BriefContenu;
  const r = appliquerFiche(bougee, asset, base, { ...base, cheveux: "Courts" });
  assert.deepEqual(r.ok, false);
  assert.match(!r.ok ? r.erreur : "", /a changé depuis son affichage/);
});

test("une palette sans nom ou aux noms doubles est refusée ; un asset sans entrée n'a pas de fiche", () => {
  const sansNom = appliquerFiche(contenu, asset, base, { ...base, palette: base.palette.map((c, i) => (i === 0 ? { ...c, nom: " " } : c)) });
  assert.match(!sansNom.ok ? sansNom.erreur : "", /besoin d'un nom/);
  const doubles = appliquerFiche(contenu, asset, base, { ...base, palette: base.palette.map((c, i) => (i === 1 ? { ...c, nom: "Rouge vif" } : c)) });
  assert.match(!doubles.ok ? doubles.erreur : "", /même nom/);
  const aucune = appliquerFiche(contenu, { ...asset, briefEntreeId: null }, base, base);
  assert.match(!aucune.ok ? aucune.erreur : "", /pas d'entrée dans le brief/);
});

test("une mini fiche que la fiche rendrait invalide est refusée avec sa raison (couleurs sans rôle libre, âge vide)", () => {
  const r = appliquerFiche(contenu, asset, base, { ...base, age: "" });
  assert.match(!r.ok ? r.erreur : "", /Âge : à remplir/);
  const nature = appliquerFiche(contenu, asset, base, { ...base, nature: "creature" });
  assert.equal(nature.ok, false);
});

test("une entrée sans mini fiche s'enregistre sans en créer une", () => {
  const { visuel: _v, ...sans } = AMP;
  void _v;
  const c = { ...contenu, personnages: [sans] } as unknown as BriefContenu;
  const b = lireFiche(sans);
  const r = appliquerFiche(c, asset, b, { ...b, age: "Trente ans" });
  const e = entreeApres(r);
  assert.equal(e.age, "Trente ans");
  assert.equal("visuel" in e, false);
});
