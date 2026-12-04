import assert from "node:assert/strict";
import { test } from "node:test";
import { compilerSchema } from "../llm/validation";
import { SCHEMA_BRIEF } from "./brief";
import { carteChangement } from "./chat-change";
import { processInterviewNotes } from "../../worker/agents/postProcessing";
import { depuisInventaire, inventoryElements } from "./inventory";
import { candidatsRegistre, detailsDuBrief } from "./registry";
import { FICHE_VIDE, appliquerNotes, delegatedLooksLeftBlank, detailsAPreciser, entreeNotes, essentielsManquants, ficheVersBrief, type Fiche } from "./sheet";
import { checkSheetValues, dropStaleVisuals } from "./sheet-values";
import { renameToValidated, writeSheet } from "./sheet-write";
import type { BriefContenu, MessageConversation } from "./types";
import { sheetValidationMessage, type CreatureVariant, type HumanoidVariant, type PlaceVariant, type SheetValidation } from "./visual-sheet";

const kaori: HumanoidVariant = {
  nature: "humanoide",
  resume: "La danseuse au ruban",
  nom: "Kaori",
  age: "19 ans",
  genre: "Femme",
  silhouette: "élancée, musclée",
  visage: "ovale, yeux en amande",
  cheveux: "très longs, queue haute",
  tenue: { pieces: [{ piece: "brassière croisée", role: "principale" }, { piece: "bandes aux avant-bras", role: "secondaire" }], matieres: "soie, lin" },
  accessoires: ["bracelets"],
  signe: "un ruban rouge",
  pouvoirs: ["Danse des lames"],
  palette: [
    { role: "principale", nom: "Bleu nuit", hex: "#1F2A4A" },
    { role: "secondaire", nom: "Crème", hex: "#ece0c6" },
    { role: "accent", nom: "Or", hex: "#c9a24b" },
    { role: "cheveux", nom: "Brun", hex: "#4a2e20" },
    { role: "peau", nom: "Hâlé", hex: "#b47c52" },
  ],
  repere: "femme",
};

const poule: CreatureVariant = {
  nature: "creature",
  resume: "Une poule rousse",
  nom: "Cocotte",
  espece: "poule rousse",
  taille: "tient dans les bras",
  corps: "deux pattes, ailes",
  revetement: "plumes ébouriffées",
  tete: "crête et bec",
  tenue: { pieces: [], matieres: "" },
  accessoires: [],
  signe: "",
  pouvoirs: [],
  palette: [
    { role: "corps", nom: "Roux", hex: "#a3471f" },
    { role: "yeux", nom: "Ambre", hex: "#f0b35a" },
    { role: "tenue", nom: "Vert", hex: "#2f6b3a" },
  ],
};

const arene: PlaceVariant = {
  nature: "lieu",
  resume: "Au crépuscule",
  nom: "Arène céleste",
  description: "Plateforme de pierre blanche au-dessus d'une mer de nuages",
  lumiere: "contre-jour",
  matieres: "marbre veiné d'or",
  moment: "crepuscule",
  meteo: "brume",
  palette: [
    { role: "ciel", nom: "Bleu pâle", hex: "#a9c6dc" },
    { role: "accent", nom: "Prune", hex: "#6e2f4f" },
  ],
};

const base: Fiche = {
  contenu: { arc: "Un duel.", personnages: [{ nom: "L'Élève", role: "héros", age: "jeune", apparence: "à préciser", reconnaissable: "", gestuelle: "vive", tenue: { evolution: "identique" } }] },
  statuts: { arc: "fourni", personnages: "deduit" },
  details: { "tenue:eleve": "deduit" },
};

function written(fiche: Fiche, validation: SheetValidation, history: MessageConversation[] = []): Fiche {
  const checked = checkSheetValues(validation.cible, validation.valeurs);
  assert.ok(checked.ok, checked.ok ? "" : checked.error);
  const r = writeSheet(fiche, { ...validation, valeurs: checked.values }, history);
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.fiche;
}

const eleve: SheetValidation = { cible: "personnage", nom: "L'Élève", valeurs: kaori };
const said = (v: SheetValidation): MessageConversation => ({ role: "user", content: sheetValidationMessage(v.valeurs.nom), at: "", via: "fiche", validationFiche: v });
const people = (f: Fiche) => f.contenu.personnages as BriefContenu["personnages"];

test("valeurs d'une fiche : bornes, rôles de la nature, hex", () => {
  assert.ok(checkSheetValues("personnage", kaori).ok);
  assert.ok(checkSheetValues("personnage", poule).ok);
  assert.ok(checkSheetValues("lieu", arene).ok);
  const bad = (target: "personnage" | "lieu", v: unknown) => assert.equal(checkSheetValues(target, v).ok, false);
  bad("lieu", kaori);
  bad("personnage", arene);
  bad("personnage", { ...kaori, nom: "  " });
  bad("personnage", { ...kaori, age: "" });
  bad("personnage", { ...kaori, pouvoirs: ["a", "b", "c", "d"] });
  bad("personnage", { ...kaori, palette: [] });
  bad("personnage", { ...kaori, palette: [...kaori.palette, { role: "accent", nom: "x", hex: "#000000" }] });
  bad("personnage", { ...kaori, palette: [{ role: "ciel", nom: "x", hex: "#000000" }] });
  bad("personnage", { ...kaori, palette: [{ role: "peau", nom: "x", hex: "red" }] });
  bad("personnage", { ...kaori, repere: "ville" });
  bad("lieu", { ...arene, moment: "midi" });
});

test("écriture : visuel, champs texte, statuts fourni, héros couvert, brief valide", () => {
  const f = written(base, eleve);
  const [p] = people(f);
  assert.equal(people(f).length, 1, "l'entrée « L'Élève » prend le nom choisi");
  assert.equal(p!.nom, "Kaori");
  assert.equal(p!.role, "héros");
  assert.equal(p!.gestuelle, "vive");
  assert.equal(p!.age, "19 ans");
  assert.equal(p!.tenue!.evolution, "identique");
  assert.equal(p!.tenue!.statut, "fourni");
  assert.equal(p!.tenue!.couleurs, "tenue principale bleu nuit, tenue secondaire crème, accents or");
  assert.equal(p!.tenue!.nuancier![0]!.role, "principale");
  assert.equal(p!.tenue!.nuancier![0]!.hex, "#1f2a4a");
  assert.equal("nom" in p!.visuel!, false);
  assert.equal("resume" in p!.visuel!, false);
  assert.doesNotMatch(JSON.stringify([p!.apparence, p!.tenue]), /Danse des lames/);
  assert.deepEqual(f.details, { "tenue:kaori": "fourni" });
  assert.equal(f.statuts.personnages, "fourni");
  assert.ok(!essentielsManquants(f).some((m) => m.cle === "personnages"));
  assert.ok(!detailsAPreciser(f).some((d) => d.cle.startsWith("tenue:")));
  const valid = compilerSchema(SCHEMA_BRIEF);
  const full = written(written(f, { cible: "personnage", nom: "Cocotte", valeurs: poule }), { cible: "lieu", nom: "Arène céleste", valeurs: arene });
  const brief = { ...ficheVersBrief(full, "T").contenu, dureeEpisodeSecondes: 60, rythme: "rapide", genreTon: "épique" };
  assert.ok(valid({ ...brief, style: { nom: "2D", clause: "Hand-drawn 2D." } }), JSON.stringify(valid.errors));
  assert.ok(!detailsAPreciser(full).some((d) => d.cle.startsWith("tenue:") || d.cle.startsWith("lieu:")), "une créature sans habit est réglée aussi");
});

test("revalider : la même entrée, sous l'ancien ou le nouveau nom ; un homonyme est refusé", () => {
  const f = written(base, eleve);
  const history = [said(eleve)];
  for (const nom of ["L'Élève", "Kaori"]) {
    const again = written(f, { cible: "personnage", nom, valeurs: { ...kaori, cheveux: "courts" } }, history);
    assert.equal(people(again).length, 1, nom);
    assert.match(people(again)[0]!.apparence!, /courts/);
  }
  const two = written(f, { cible: "personnage", nom: "Cocotte", valeurs: poule }, history);
  assert.equal(writeSheet(two, { cible: "personnage", nom: "Cocotte", valeurs: { ...poule, nom: "Kaori" } }, history).ok, false);
});

test("aval : texte depuis visuel, couleurs par partie, jamais de hex, de pouvoirs ni de repère", () => {
  const f = written(written(written(base, eleve), { cible: "personnage", nom: "Cocotte", valeurs: poule }), { cible: "lieu", nom: "Arène céleste", valeurs: arene });
  const brief = f.contenu as unknown as BriefContenu;
  const [h, c, l] = candidatsRegistre(brief, []).map((x) => x.description);
  assert.match(h!, /19 ans/);
  assert.match(h!, /brassière croisée bleu nuit, bandes aux avant-bras crème/);
  assert.match(h!, /tenue principale bleu nuit, tenue secondaire crème, accents or/);
  assert.match(h!, /peau : hâlé/i);
  assert.match(c!, /Poule rousse, taille : tient dans les bras/);
  assert.match(c!, /couleur roux/);
  assert.doesNotMatch(c!, /tenue|vert/i, "une créature sans habit n'a pas de tenue");
  assert.match(l!, /lumière : au crépuscule, contre-jour, brume/i);
  assert.match(l!, /ciel bleu pâle, détails prune/);
  for (const t of [h!, c!, l!]) assert.doesNotMatch(t, /#[0-9a-f]{6}|Danse des lames/i);
  const read = detailsDuBrief(brief, { code: "CHAR_kaori", type: "personnage" })!;
  assert.doesNotMatch(JSON.stringify((read.entree as { visuel?: unknown }).visuel), /#|Danse des lames|repere/);
});

test("notes : ni les champs de la fiche validée ni son nom ne changent, aucune carte ; le reste suit", () => {
  const f = written(base, eleve);
  const typed = "Finalement Kaori a les cheveux courts et une robe verte, et des gestes lents.";
  const patch = {
    modifications: { personnages: [{ nom: "Kaori", role: "héros", age: "30 ans", apparence: "cheveux courts", reconnaissable: "x", gestuelle: "lente", tenue: { couleurs: "vert", pieces: [{ piece: "robe" }] }, visuel: { nature: "creature" } }] },
    sources: [{ section: "personnages", origine: "dit", citation: typed }],
    details: [{ detail: "tenue:Kaori", origine: "dit", citation: "une robe verte" }],
    fin: { origine: "aucune", citation: "" },
  };
  const history: MessageConversation[] = [said(eleve), { role: "user", content: typed, at: "" }];
  const r = processInterviewNotes(f, patch, history, []);
  const [p] = people(r.fiche);
  assert.deepEqual({ ...p, gestuelle: "vive" }, people(f)[0]);
  assert.equal(p!.gestuelle, "lente");
  // Only the field the sheet does not hold opens a card; the sheet's own fields open none.
  assert.deepEqual(carteChangement(f, r.changements, [])!.points.map((x) => x.libelle), ["Kaori (personnage) · gestuelle"]);
  const covered = { ...patch, modifications: { personnages: [{ ...patch.modifications.personnages[0]!, gestuelle: "vive" }] } };
  assert.deepEqual(processInterviewNotes(f, covered, history, []).changements, []);
});

test("notes : l'ancien nom ne revient pas en double, un décor validé n'est pas remplacé par le chat", () => {
  const f = written(written(base, eleve), { cible: "lieu", nom: "Arène céleste", valeurs: arene });
  const patch = { modifications: { personnages: [{ nom: "L'Élève", gestuelle: "bondit" }] }, details: [{ detail: "tenue:L'Élève", origine: "invente", citation: "" }] };
  const renamed = renameToValidated(patch, [said(eleve)], f);
  const after = appliquerNotes(f, renamed, ["x"]);
  assert.equal(people(after).length, 1);
  assert.equal(people(after)[0]!.gestuelle, "bondit");
  const swap = "Finalement plutôt la jungle.";
  const swapped = appliquerNotes(f, { modifications: { lieux: [{ nom: "La jungle", description: "Lianes" }] } }, [swap]);
  assert.deepEqual((swapped.contenu.lieux as { nom: string }[]).map((l) => l.nom), ["Arène céleste", "La jungle"]);
  const rename = appliquerNotes(f, { modifications: { personnages: [{ nom: "Mei" }] } }, ["Renomme Kaori en Mei."]);
  assert.deepEqual(people(rename).map((p) => p.nom), ["Kaori"]);
  const gone = appliquerNotes(f, { modifications: { personnages: [{ nom: "Kaori" }] } }, ["Enlève Kaori."]);
  assert.deepEqual(people(gone), [], "un retrait demandé reste un retrait");
});

test("notes : un message de carte de fiche n'apporte rien et ne prouve rien", () => {
  const f = written(base, eleve);
  const output = { modifications: { genreTon: "épique" }, sources: [{ section: "genreTon", origine: "dit", citation: "Je valide la fiche de Kaori" }] };
  assert.equal(processInterviewNotes(f, output, [said(eleve)], []).fiche, f);
  const click = said(eleve);
  const later = appliquerNotes(f, output, [click.content, "ok"], [click, { role: "user", content: "ok" }]);
  assert.equal(later.statuts.genreTon, "deduit");
});

test("entrée des notes : sans visuel, avec la liste des fiches validées, sans relance sur leur délégation", () => {
  const f = written(FICHE_VIDE, { cible: "personnage", nom: "Cocotte", valeurs: poule });
  const input = entreeNotes([], f);
  assert.doesNotMatch(JSON.stringify(input.fiche), /visuel/);
  assert.deepEqual(input.fichesValidees, ["tenue:cocotte"]);
  assert.deepEqual(delegatedLooksLeftBlank({ details: [{ detail: "tenue:Cocotte", origine: "delegue", citation: "x" }] }, input), []);
});

test("brief corrigé à la main : un champ de la fiche modifié retire le visuel", () => {
  const list = people(written(base, eleve));
  assert.deepEqual(dropStaleVisuals("personnages", list, list), list);
  assert.deepEqual(dropStaleVisuals("personnages", list, [{ ...list[0]!, gestuelle: "autre" }]), [{ ...list[0]!, gestuelle: "autre" }]);
  const [edited] = dropStaleVisuals("personnages", list, [{ ...list[0]!, apparence: "chauve" }]) as { visuel?: unknown }[];
  assert.equal(edited!.visuel, undefined);
});

test("inventaire : un pouvoir de fiche validée autorise son VFX", () => {
  const brief = written(base, eleve).contenu;
  const output = {
    assets: [
      { code: "VFX_danse_des_lames", type: "vfx", parent: null, element: "Danse des lames", description: "Des lames de lumière", plans: [], raison: "" },
      { code: "VFX_brume", type: "vfx", parent: null, element: "Brume", description: "Brume", plans: [], raison: "" },
    ],
    references: [],
    notes: "",
  } as Parameters<typeof depuisInventaire>[0];
  assert.deepEqual(depuisInventaire(output, [], { elements: inventoryElements(brief) }).map((c) => c.cle?.endsWith("VFX_danse_des_lames")), [true]);
});
