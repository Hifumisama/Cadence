import assert from "node:assert/strict";
import { test } from "node:test";
import { choisirReferences, type CandidatReference } from "../h3ir/references-clip";
import { keepTypedTexts } from "./appliers/asset";
import { construireEntreeReferencesPlan, problemesReferencesPlan } from "./references-clip";
import { candidatsRegistre, detailsDuBrief, isCarriedObject } from "./registry";
import { withEntryIds } from "./brief-entry-ids";
import type { BriefContenu } from "./types";

const sheet = { resume: "r", nom: "Maya", nature: "humanoide", age: "20 ans", genre: "femme", silhouette: "fine", visage: "rond", cheveux: "roux", tenue: { pieces: [{ piece: "veste", role: "principale" }], matieres: "lin" }, accessoires: ["bâton de marche en frêne"], signe: "cicatrice", pouvoirs: ["Danse des lames", "Souffle de vent"], palette: [{ role: "principale", nom: "rouge", hex: "#aa0000" }] };
const brief = withEntryIds({
  personnages: [{ nom: "Maya", role: "r", reconnaissable: "x", tenue: { accessoires: "lunettes rondes, gants" }, visuel: sheet }],
  lieux: [],
  elements: [
    { nom: "La lanterne de cuivre", nature: "prop", description: "Une lanterne", couleur: "cuivre" },
    { nom: "Le souffle de vent de Maya", nature: "vfx", description: "Un vent pâle" },
    { nom: "Les lunettes de Maya", nature: "prop", description: "x" },
  ],
}) as unknown as BriefContenu;

test("registre : objets et effets du brief, un VFX par pouvoir, sans doublon ni objet porté en permanence", () => {
  const c = candidatsRegistre(brief, []);
  assert.deepEqual(c.map((x) => x.code), ["CHAR_maya", "PROP_lanterne_de_cuivre", "VFX_souffle_de_vent_de_maya", "VFX_danse_des_lames"]);
  assert.equal(c[1]!.description, "Une lanterne. cuivre");
  assert.equal(detailsDuBrief(brief, c[1]!)?.section, "elements");
});

test("registre : un objet que le registre porte sous un nom proche n'est pas recréé ; le sien est reconnu", () => {
  const existing = (code: string) => ({ id: 1, code, type: "prop", description: "d", promptGeneration: "p" });
  assert.ok(!candidatsRegistre(brief, [existing("PROP_lanterne")]).some((x) => x.type === "prop"));
  assert.equal(candidatsRegistre(brief, [existing("PROP_lanterne_de_cuivre")]).find((x) => x.type === "prop")?.aTraiter, false);
});

test("objet porté : seulement sur une correspondance nette, dans le doute on crée", () => {
  const carried = (nom: string, nature = "prop") => isCarriedObject({ nom, nature }, brief.personnages);
  assert.equal(carried("Les lunettes de Maya"), true);
  assert.equal(carried("Le bâton de marche"), true);
  assert.equal(carried("La lanterne de cuivre"), false);
  assert.equal(carried("Le bâton sacré"), false);
  assert.equal(carried("Les lunettes de soudeur"), false);
  assert.equal(carried("Les lunettes", "vfx"), false);
});

test("objet porté : un nombre en tête de l'accessoire n'empêche pas la correspondance (projet 82)", () => {
  const liora = [{ nom: "Liora", tenue: { accessoires: "Deux anneaux-lames dorés à motifs gravés", statut: "fourni" } }] as NonNullable<typeof brief.personnages>;
  assert.equal(isCarriedObject({ nom: "Anneaux-lames de Liora", nature: "prop" }, liora), true);
  assert.equal(isCarriedObject({ nom: "Les anneaux du temple", nature: "prop" }, liora), false);
});

const candidates: CandidatReference[] = [
  { code: "CHAR_maya", type: "personnage" },
  { code: "PROP_lanterne_de_cuivre", type: "prop" },
  { code: "VFX_souffle_de_vent_de_maya", type: "vfx" },
  { code: "DEC_port", type: "decor" },
];
const choose = (description: string) => choisirReferences({ description, liaison: "coupe", precedent: null, candidats: candidates, elements: brief.elements!.slice(0, 2) });

test("choix par plan : un objet et un effet du brief évoqués sont retenus par le code", () => {
  const r = choose("Sur le port, la lanterne de cuivre vacille dans un souffle de vent.");
  assert.deepEqual(r.references.map((x) => x.code), ["PROP_lanterne_de_cuivre", "VFX_souffle_de_vent_de_maya", "DEC_port"]);
  assert.equal(r.suffit, true);
});

test("choix par plan : évoqués à moitié, le skill est appelé et peut citer l'objet comme l'effet", () => {
  const r = choose("Sur le port, la lanterne tremble sous le souffle.");
  assert.equal(r.doutes.filter((d) => d.type === "element_sans_asset").length, 2);
  const entree = construireEntreeReferencesPlan({ narration: r.narration, locuteurs: [], dureeSecondes: 5, scene: null, references: r.references, doutes: r.doutes, decorPrecedent: null, candidats: candidates });
  const output = { references: ["PROP_lanterne_de_cuivre", "VFX_souffle_de_vent_de_maya", "DEC_port"].map((code) => ({ code, pourquoi: "p" })), manquants: [], notes: "" };
  assert.deepEqual(problemesReferencesPlan(output, entree), []);
});

test("registre : un texte saisi depuis le lancement n'est pas écrasé", () => {
  const next = () => ({ description: "du brief", promptGeneration: "new", methodeGeneration: "generation" });
  const kept = next();
  keepTypedTexts(kept, { description: "à moi", promptGeneration: "mon prompt" }, { description: "du brief", promptGeneration: "" });
  assert.deepEqual(kept, {});
  const written = next();
  keepTypedTexts(written, { description: "", promptGeneration: "ancien" }, { description: "du brief", promptGeneration: "ancien" });
  assert.deepEqual(written, next());
});
