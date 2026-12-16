import assert from "node:assert/strict";
import { test } from "node:test";
import { linksToStore, type AssetToAttach } from "./brief-asset-links";
import { withEntryIds } from "./brief-entry-ids";

/** Project 88 as it stood on 2026-12-16: Naya and Roccam renamed in the brief after their assets were created, Tête de ver made by hand. */
const brief88 = withEntryIds({
  personnages: [{ nom: "Amp" }, { nom: "Naya" }, { nom: "Roccam" }],
  lieux: [{ nom: "Vaisseau — Épave Vivante" }, { nom: "Taverne — Salon Doré" }, { nom: "Planète-poumon" }],
  elements: [
    { nom: "Flammes de l'enfer", nature: "vfx" },
    { nom: "Canon à boulets d'énergie", nature: "vfx" },
    { nom: "Tentacules géants", nature: "vfx" },
  ],
});
const id = (section: "personnages" | "lieux" | "elements", i: number) => (brief88[section][i] as unknown as { id: string }).id;

let n = 0;
const asset = (code: string, type: string, label: string | null, o: Partial<AssetToAttach> = {}): AssetToAttach => ({ id: ++n, code, type, label, deriveDeId: null, briefEntreeId: null, ...o });

test("migration, projet 88 : le code d'abord, puis le libellé (Naya, Roccam renommés) ; Tête de ver et un pouvoir restent sans entrée", () => {
  const assets = [
    asset("CHAR_amp", "personnage", "Amp"),
    asset("CHAR_naya_braise_noire", "personnage", "Naya"),
    asset("CHAR_roccam_salvageur", "personnage", "Roccam"),
    asset("DEC_vaisseau_epave_vivante", "decor", "Vaisseau — Épave Vivante"),
    asset("DEC_taverne_salon_dore", "decor", "Taverne — Salon Doré"),
    asset("DEC_planete_poumon", "decor", "Planète-poumon"),
    asset("VFX_flammes_de_l_enfer", "vfx", "Flammes de l'enfer"),
    asset("VFX_canon_a_boulets_d_energie", "vfx", "Canon à boulets d'énergie"),
    asset("VFX_tentacules_geants", "vfx", "Tentacules géants"),
    asset("VFX_peut_frayer_des_surfaces_metalliques", "vfx", "Peut frayer des surfaces metalliques"),
    asset("KEY_freeze_frame_amp", "keyframe", "Freeze frame Amp"),
    asset("CHAR_tete_de_ver", "personnage", "Tete de ver"),
  ];
  const links = linksToStore(brief88, assets);
  const de = (code: string) => links.get(assets.find((a) => a.code === code)!.id) ?? null;
  assert.equal(de("CHAR_amp"), id("personnages", 0));
  assert.equal(de("CHAR_naya_braise_noire"), id("personnages", 1));
  assert.equal(de("CHAR_roccam_salvageur"), id("personnages", 2));
  assert.equal(de("DEC_vaisseau_epave_vivante"), id("lieux", 0));
  assert.equal(de("DEC_planete_poumon"), id("lieux", 2));
  assert.equal(de("VFX_canon_a_boulets_d_energie"), id("elements", 1));
  assert.equal(de("CHAR_tete_de_ver"), null);
  assert.equal(de("VFX_peut_frayer_des_surfaces_metalliques"), null);
  assert.equal(de("KEY_freeze_frame_amp"), null);
  assert.equal(links.size, 9);
});

test("migration : un élément retrouvé par les mots de son code (« La lanterne de cuivre » ↔ PROP_lanterne), de même nature seulement", () => {
  const b = withEntryIds({ personnages: [], lieux: [], elements: [{ nom: "La lanterne de cuivre", nature: "prop" }] });
  const prop = asset("PROP_lanterne", "prop", null);
  const vfx = asset("VFX_lanterne", "vfx", null);
  const links = linksToStore(b, [prop, vfx]);
  assert.equal(links.get(prop.id), (b.elements[0] as unknown as { id: string }).id);
  assert.equal(links.has(vfx.id), false);
});

test("migration : ambigu ou déjà pris → rien ; un état n'est rattaché que par son code exact", () => {
  const b = withEntryIds({ personnages: [{ nom: "Naya" }, { nom: "Roccam" }], lieux: [] });
  // Two assets labelled « Naya »: which one is the entry's? Neither is guessed.
  const deux = linksToStore(b, [asset("CHAR_naya_a", "personnage", "Naya"), asset("CHAR_naya_b", "personnage", "Naya")]);
  assert.equal(deux.size, 0);
  // The entry already held by an asset is not given to another one.
  const tenu = asset("CHAR_naya_x", "personnage", "Naya", { briefEntreeId: (b.personnages[0] as unknown as { id: string }).id });
  const autre = asset("CHAR_naya", "personnage", "Naya");
  assert.equal(linksToStore(b, [tenu, autre]).size, 0);
  // A state: same label as its master, never attached by it.
  const etat = asset("CHAR_roccam_age", "personnage", "Roccam", { deriveDeId: 1 });
  assert.equal(linksToStore(b, [etat]).size, 0);
});

test("après le brouillon : l'asset qu'une mini fiche a créé pendant l'entretien est rattaché par son code", () => {
  const b = withEntryIds({ personnages: [{ nom: "Lion Argent" }], lieux: [{ nom: "La grotte" }] });
  const lion = asset("CHAR_lion_argent", "personnage", "Lion Argent");
  const grotte = asset("DEC_la_grotte", "decor", "La grotte");
  const links = linksToStore(b, [lion, grotte]);
  assert.equal(links.get(lion.id), (b.personnages[0] as unknown as { id: string }).id);
  assert.equal(links.get(grotte.id), (b.lieux[0] as unknown as { id: string }).id);
});
