import assert from "node:assert/strict";
import test from "node:test";
import { AMP } from "./identity-sheet-fixture";
import { champsModifies, composerApparence, decouperApparence, effetsDesChamps, lireFiche, listeDepuisTexte, situerPersonnage } from "./identity-sheet";

test("la fiche d'Amp se lit depuis l'entrée du brief : identité, apparence découpée, tenue, palette, jeu", () => {
  const f = lireFiche(AMP);
  assert.equal(f.sexe, "Femme");
  assert.equal(f.nature, "humanoide");
  assert.equal(f.age, "Jeune adulte de dix-neuf ans");
  assert.equal(f.role, "Héroïne et narratrice");
  assert.equal(f.silhouette, "Petite et nerveuse, toujours en mouvement saccadé");
  assert.equal(f.cheveux, "Longs mais désordonnés, mèches bleu électrique");
  assert.equal(f.peau, "Ambre clair");
  assert.deepEqual(f.vetements, [{ piece: "Gilet court ajusté", couleur: "rouge vif" }, { piece: "Débardeur noir", couleur: "noir" }]);
  assert.deepEqual(f.matieres, ["Tissu renforcé", "coton", "toile épaisse"]);
  assert.deepEqual(f.accessoires, ["Deux blasters compacts (argent chromé, canon court)", "Bracelets orange vif aux avant-bras"]);
  assert.equal(f.palette.length, 5);
  assert.deepEqual(f.palette[3], { nom: "bleu électrique", hex: "#00b4ff", role: "cheveux" });
  assert.equal(f.gestuelle, "Mouvements saccadés et imprévisibles.");
});

test("une entrée presque vide se lit sans erreur, champs vides", () => {
  for (const entree of [{}, { nom: "Naya" }, null, undefined, "x", { tenue: "robe", visuel: 3, apparence: 4 }]) {
    const f = lireFiche(entree);
    assert.equal(f.nature, "humanoide");
    assert.deepEqual([f.age, f.visage, f.voix], ["", "", ""]);
    assert.deepEqual([f.vetements, f.matieres, f.accessoires, f.palette], [[], [], [], []]);
  }
});

test("sans les champs de l'entrée, la mini fiche validée donne la fiche (apparence en prose libre comprise)", () => {
  const { age: _a, apparence: _p, tenue: _t, reconnaissable: _r, ...reste } = AMP;
  void _a; void _p; void _t; void _r;
  const f = lireFiche({ ...reste, apparence: "Une jeune femme maigre aux cheveux bleus." });
  assert.equal(f.age, "15-16 ans");
  assert.equal(f.sexe, "Femme");
  assert.equal(f.visage, "Yeux exorbités par l'adrénaline, sourire carnassier permanent");
  assert.equal(f.cheveux, "Courts, coupés en bataille");
  assert.equal(f.peau, "Ambre clair");
  assert.deepEqual(f.vetements, [{ piece: "Gilet court ajusté", couleur: "rouge vif" }, { piece: "Débardeur noir", couleur: "noir" }]);
  assert.equal(f.accessoires.length, 2);
  assert.equal(f.reconnaissable, "Son sourire dément et ses deux blasters");
});

test("une liste écrite sur une ligne se coupe aux virgules hors parenthèses", () => {
  assert.deepEqual(listeDepuisTexte("Deux blasters (argent, chromé), Patchs ; Bracelets\nBottes"), ["Deux blasters (argent, chromé)", "Patchs", "Bracelets", "Bottes"]);
  assert.deepEqual(listeDepuisTexte(""), []);
});

test("l'apparence se découpe et se recompose au format de l'entretien", () => {
  const d = decouperApparence(AMP.apparence);
  assert.equal(d.sexe, "Femme");
  assert.equal(d.segments.visage, "Joues fines et creusées, mâchoire dessinée, regard vif et insolent");
  assert.deepEqual(decouperApparence("Texte libre sans étiquette."), { sexe: "", segments: {} });
  const f = lireFiche(AMP);
  assert.deepEqual(decouperApparence(composerApparence(f)).segments, decouperApparence(composerApparence({ ...f })).segments);
  assert.equal(decouperApparence(composerApparence(f)).segments.cheveux, f.cheveux);
});

test("l'entrée d'un asset se retrouve par l'id qu'il garde, renommée ou non ; jamais par son nom", () => {
  const NAYA = "88000000-0000-4000-8000-000000000338";
  const contenu = { personnages: [{ id: NAYA, nom: "Naya" }, AMP] };
  assert.equal(situerPersonnage(contenu, { type: "personnage", briefEntreeId: AMP.id })?.index, 1);
  // Project 88: the asset was CHAR_naya_braise_noire when the entry was « Naya — Braise Noire »; renamed, it is still found.
  assert.equal(situerPersonnage(contenu, { type: "personnage", briefEntreeId: NAYA })?.entree.nom, "Naya");
  assert.equal(situerPersonnage(contenu, { type: "personnage", briefEntreeId: null }), null, "un asset sans entrée (fait à la main) n'a pas de fiche");
  assert.equal(situerPersonnage(contenu, { type: "decor", briefEntreeId: AMP.id }), null);
  assert.equal(situerPersonnage({}, { type: "personnage", briefEntreeId: AMP.id }), null);
});

test("les champs modifiés se comptent, et le bandeau dit ce que ça entraîne", () => {
  const avant = lireFiche(AMP);
  const apres = { ...avant, cheveux: "Courts", gestuelle: "Immobile." };
  const cles = champsModifies(avant, apres);
  assert.deepEqual(cles, ["cheveux", "gestuelle"]);
  const e = effetsDesChamps(cles, true);
  assert.equal(e.titre, "2 champs modifiés : cheveux, gestuelle");
  assert.match(e.visible!, /^Cheveux change ce qu'on voit : l'image passera « à refaire »/);
  assert.equal(e.jeu, "Gestuelle ne touche que les plans.");
  assert.equal(effetsDesChamps(["gestuelle", "voix"], true).visible, null);
  assert.match(effetsDesChamps(["age"], false).visible!, /prochain essai/);
  assert.deepEqual(champsModifies(avant, { ...avant, age: "  Jeune adulte de dix-neuf ans " }), []);
});
