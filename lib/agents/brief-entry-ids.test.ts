import assert from "node:assert/strict";
import { test } from "node:test";
import { situerPersonnage } from "../assets/identity-sheet";
import { findBriefEntry, isEntryId, llmJson, sectionWithEntryIds, withEntryIds, withoutEntryIds } from "./brief-entry-ids";
import { couleursValidees, detailsDuBrief, libelleDuBrief } from "./registry";
import type { BriefContenu } from "./types";

const ids = (l: unknown) => (l as { id?: string }[]).map((e) => e.id);

test("withEntryIds : chaque entrée de personnages, lieux et éléments reçoit un id ; le reste ne bouge pas", () => {
  const c = withEntryIds({ titre: "T", personnages: [{ nom: "Amp" }, { nom: "Naya" }], lieux: [{ nom: "Taverne" }], elements: [{ nom: "Flammes", nature: "vfx" }], inventions: ["x"] });
  for (const s of [c.personnages, c.lieux, c.elements]) assert.ok(ids(s).every(isEntryId));
  assert.equal(new Set(ids(c.personnages)).size, 2);
  assert.deepEqual(c.inventions, ["x"]);
  assert.equal(withEntryIds(c), c, "déjà complet : même objet, rien à écrire");
});

test("withEntryIds : une entrée garde son id quand une réécriture sans ids la renomme, la déplace ou la laisse", () => {
  const avant = withEntryIds({ personnages: [{ nom: "Amp" }, { nom: "Naya — Braise Noire" }, { nom: "Roccam — Salvageur" }] });
  const [amp, naya, roccam] = ids(avant.personnages);
  // Project 88: the section rewritten (a proposal, a draft rebuilt from the notes) without the ids, the names shortened.
  const apres = withEntryIds({ personnages: [{ nom: "Amp" }, { nom: "Naya" }, { nom: "Roccam" }] }, avant);
  assert.deepEqual(ids(apres.personnages), [amp, naya, roccam]);
  // Moved: found by its name.
  const deplace = withEntryIds({ personnages: [{ nom: "Roccam — Salvageur" }, { nom: "Amp" }] }, avant);
  assert.deepEqual(ids(deplace.personnages), [roccam, amp]);
  // Another character in the place of one: a new id (its asset does not go to the newcomer).
  const remplace = withEntryIds({ personnages: [{ nom: "Amp" }, { nom: "Tête de ver" }, { nom: "Roccam" }] }, avant);
  const [a, t, r] = ids(remplace.personnages);
  assert.deepEqual([a, r], [amp, roccam]);
  assert.ok(isEntryId(t) && t !== naya);
});

test("withEntryIds : l'id porté par l'entrée prime (formulaire de la page du brief), un doublon en reçoit un autre", () => {
  const avant = withEntryIds({ lieux: [{ nom: "Taverne" }] });
  const [id] = ids(avant.lieux);
  const renomme = withEntryIds({ lieux: [{ id, nom: "Salon doré" }, { id, nom: "Copie" }] }, avant);
  assert.equal(ids(renomme.lieux)[0], id);
  assert.notEqual(ids(renomme.lieux)[1], id);
});

test("sectionWithEntryIds : une section modifiée à la main ou par une proposition garde les ids ; une autre section passe telle quelle", () => {
  const avant = withEntryIds({ elements: [{ nom: "La lanterne", nature: "prop" }] }).elements;
  const v = sectionWithEntryIds("elements", [{ nom: "La lanterne", nature: "prop", couleur: "cuivre" }], avant) as { id: string }[];
  assert.equal(v[0]!.id, ids(avant)[0]);
  assert.equal(sectionWithEntryIds("arc", "Un arc.", null), "Un arc.");
});

test("findBriefEntry : par l'id que l'asset garde, dans la section de son type ; jamais par le nom", () => {
  const c = withEntryIds({ personnages: [{ nom: "Naya" }], lieux: [{ nom: "Naya" }], elements: [{ nom: "Flammes", nature: "vfx" }] });
  const [naya] = ids(c.personnages);
  assert.equal(findBriefEntry(c, { type: "personnage", briefEntreeId: naya })?.index, 0);
  assert.equal(findBriefEntry(c, { type: "decor", briefEntreeId: naya }), null);
  assert.equal(findBriefEntry(c, { type: "vfx", briefEntreeId: ids(c.elements)[0] })?.section, "elements");
  assert.equal(findBriefEntry(c, { type: "personnage", briefEntreeId: null }), null);
  assert.equal(findBriefEntry(c, { type: "keyframe", briefEntreeId: naya }), null);
});

test("ids hors des prompts : withoutEntryIds et llmJson n'ôtent que l'id d'une entrée (uuid à côté d'un nom)", () => {
  const c = withEntryIds({ personnages: [{ nom: "Amp", tenue: { pieces: [] } }] });
  const entree = { brief: c, plan: { id: 12, nom: "P1" }, autre: { id: "pas-un-uuid", nom: "x" } };
  const texte = llmJson(entree);
  assert.doesNotMatch(texte, /[0-9a-f]{8}-[0-9a-f]{4}-/);
  assert.match(texte, /"id":12/);
  assert.match(texte, /"id":"pas-un-uuid"/);
  assert.deepEqual(withoutEntryIds(c).personnages, [{ nom: "Amp", tenue: { pieces: [] } }]);
});

test("renommer une entrée (page du brief, proposition) garde le lien : fiche d'identité, détails, couleurs et libellé suivent", () => {
  const palette = [{ role: "peau", nom: "cuivre", hex: "#B5745A" }];
  const avant = withEntryIds({ personnages: [{ nom: "Naya — Braise Noire", role: "pilote", visuel: { palette } }], lieux: [] }) as unknown as BriefContenu;
  const asset = { code: "CHAR_naya_braise_noire", type: "personnage", briefEntreeId: avant.personnages[0]!.id! };
  const parPage = { ...avant, personnages: [{ ...avant.personnages[0]!, nom: "Naya" }] };
  const parProposition = { ...avant, personnages: sectionWithEntryIds("personnages", [{ nom: "Naya", role: "pilote", visuel: { palette } }], avant.personnages) } as BriefContenu;
  for (const apres of [withEntryIds(parPage, avant), withEntryIds(parProposition, avant)]) {
    assert.equal(situerPersonnage(apres, asset)?.entree.nom, "Naya");
    assert.equal(detailsDuBrief(apres, asset)?.entree.nom, "Naya");
    assert.deepEqual(couleursValidees(apres, asset), [{ role: "peau", nom: "cuivre", hex: "#b5745a" }]);
    assert.equal(libelleDuBrief(apres, asset), "Naya");
  }
  const sansEntree = { code: "CHAR_tete_de_ver", type: "personnage", briefEntreeId: null };
  assert.equal(situerPersonnage(avant, sansEntree), null, "un asset sans entrée reste sans fiche");
  assert.equal(libelleDuBrief(avant, sansEntree), "Tete de ver");
});
