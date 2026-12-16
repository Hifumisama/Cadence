import assert from "node:assert/strict";
import { test } from "node:test";
import { depuisRegistreAsset } from "./conversion";
import { candidatsRegistre, cleSousTacheAsset, powerCoveredBy, shortSuffix, codeDeCleAsset, couleursValidees, descriptionPersonnage, detailsDuBrief, libelleDetailsDuBrief, type AssetExistant } from "./registry";

const brief = {
  personnages: [
    { nom: "Maya", role: "danseuse-espionne", reconnaissable: "cheveux rouges, regard calme", statut: "fourni" },
    { nom: "Le Capitaine", role: "antagoniste", reconnaissable: "silhouette massive", statut: "deduit" },
    { nom: "maya", role: "doublon", reconnaissable: "même nom" },
    { nom: "  ", role: "sans nom", reconnaissable: "ignoré" },
  ],
  lieux: [{ nom: "Le phare de sel", description: "Tour blanche rongée par le sel", statut: "deduit" }],
};

const existant = (o: Partial<AssetExistant> & { code: string }): AssetExistant => ({
  id: 7,
  type: "personnage",
  description: "Déjà décrite",
  promptGeneration: null,
  ...o,
});

test("candidatsRegistre : personnages puis lieux, codes construits, doublons et noms vides ignorés", () => {
  const c = candidatsRegistre(brief, []);
  assert.deepEqual(c.map((x) => x.code), ["CHAR_maya", "CHAR_le_capitaine", "DEC_le_phare_de_sel"]);
  assert.deepEqual(c.map((x) => x.type), ["personnage", "personnage", "decor"]);
  assert.equal(c[0]!.description, "danseuse-espionne : cheveux rouges, regard calme");
  assert.equal(c[2]!.description, "Tour blanche rongée par le sel");
  assert.equal(c[0]!.suffixe, "maya");
  assert.equal(c[0]!.libelle, "Personnage · Maya");
  assert.equal(c[2]!.libelle, "Décor · Le phare de sel");
  assert.ok(c.every((x) => x.existantId === null && x.aTraiter));
});

test("candidatsRegistre : un asset existant avec un prompt n'est pas coché d'office ; sans prompt, il l'est", () => {
  const c = candidatsRegistre(brief, [
    existant({ code: "CHAR_maya", id: 1, promptGeneration: "A woman with red hair." }),
    existant({ code: "CHAR_le_capitaine", id: 2, promptGeneration: "  ", description: "" }),
  ]);
  assert.equal(c[0]!.existantId, 1);
  assert.equal(c[0]!.aPrompt, true);
  assert.equal(c[0]!.aTraiter, false);
  assert.equal(c[1]!.existantId, 2);
  assert.equal(c[1]!.aPrompt, false);
  assert.equal(c[1]!.aDescription, false);
  assert.equal(c[1]!.aTraiter, true);
});

test("clé de sous-tâche : aller-retour, et refus des autres clés", () => {
  assert.equal(codeDeCleAsset(cleSousTacheAsset("CHAR_maya")), "CHAR_maya");
  assert.equal(codeDeCleAsset("ep12"), null);
  assert.equal(codeDeCleAsset("asset:"), null);
  assert.equal(codeDeCleAsset(null), null);
});

const sortie = { methode: "generation" as const, raisonMethode: "Pas de parent.", promptGeneration: "A woman with red hair, calm gaze.", remarques: [{ type: "description-vague", message: "Peu de détails." }] };

test("depuisRegistreAsset : un asset absent donne UNE création portant description du brief et prompt", () => {
  const [c, ...reste] = depuisRegistreAsset(sortie, { code: "CHAR_maya", type: "personnage", suffixe: "maya", description: "  danseuse  ", existant: null });
  assert.equal(reste.length, 0);
  assert.equal(c!.operation, "creer");
  assert.equal(c!.cibleType, "asset");
  assert.equal(c!.cibleRef, null);
  assert.equal(c!.groupe, "assets");
  assert.deepEqual(c!.apres, { type: "personnage", suffixe: "maya", description: "danseuse", promptGeneration: sortie.promptGeneration, methodeGeneration: "generation" });
  assert.equal(c!.avertissements?.length, 1);
});

test("depuisRegistreAsset : un asset existant ne reçoit que son prompt ; la description du brief seulement s'il n'en a pas", () => {
  const courant = { id: 1, code: "CHAR_maya", type: "personnage", methodeGeneration: "generation" };
  const [a] = depuisRegistreAsset(sortie, { code: "CHAR_maya", type: "personnage", suffixe: "maya", description: "du brief", existant: courant });
  assert.equal(a!.operation, "modifier");
  assert.equal(a!.cibleRef, "1");
  // The prompt is the one the model wrote: the code adds nothing to a sheet.
  assert.deepEqual(a!.apres, { promptGeneration: sortie.promptGeneration });
  const [b] = depuisRegistreAsset(sortie, { code: "CHAR_maya", type: "personnage", suffixe: "maya", description: "du brief", existant: courant, descriptionVide: true });
  assert.deepEqual(b!.apres, { promptGeneration: sortie.promptGeneration, description: "du brief" });
});

test("descriptionPersonnage : ce qu'on voit (âge, apparence, trait), jamais le rôle ni la voix", () => {
  const d = descriptionPersonnage({
    nom: "Iris",
    role: "narratrice",
    age: "adolescente, 15 ans",
    apparence: "silhouette fine, cheveux longs tressés, tunique bleue",
    reconnaissable: "un collier de coquillages",
    voix: "calme et posée",
  });
  assert.equal(d, "adolescente, 15 ans. silhouette fine, cheveux longs tressés, tunique bleue. un collier de coquillages");
  assert.ok(!/narratrice|calme/.test(d));
});

test("descriptionPersonnage : un brief écrit avant les nouveaux champs garde « rôle : trait »", () => {
  assert.equal(descriptionPersonnage({ nom: "Maya", role: "danseuse-espionne", reconnaissable: "cheveux rouges" }), "danseuse-espionne : cheveux rouges");
  assert.equal(descriptionPersonnage({ nom: "Maya", role: "danseuse", reconnaissable: "cheveux rouges", age: "30 ans" }), "30 ans. danseuse : cheveux rouges");
});

test("candidatsRegistre : la description d'un personnage vient de son apparence", () => {
  const c = candidatsRegistre({ personnages: [{ nom: "Iris", role: "narratrice", age: "15 ans", apparence: "cheveux tressés", reconnaissable: "un collier" }], lieux: [] }, []);
  assert.equal(c[0]!.description, "15 ans. cheveux tressés. un collier");
});

test("candidatsRegistre : la tenue et l'aspect des lieux notés à l'entretien rejoignent la description canonique (sans le raccord)", () => {
  const c = candidatsRegistre(
    {
      personnages: [{ nom: "Iris", role: "narratrice", age: "15 ans", apparence: "cheveux tressés", reconnaissable: "un collier", tenue: { coupe: "tunique longue", couleurs: "safran et ocre", matieres: "coton épais.", accessoires: "un bâton", evolution: "déchirée à la fin", statut: "fourni" } }],
      lieux: [{ nom: "Le temple", description: "Un temple perché.", aspect: { lumiere: "aube rose", matieres: "pierre claire", statut: "deduit" } }],
    },
    [],
  );
  assert.equal(c[0]!.description, "15 ans. cheveux tressés. un collier. Tenue : tunique longue, safran et ocre, coton épais ; accessoires : un bâton");
  assert.equal(c[1]!.description, "Un temple perché. aube rose, pierre claire");
});

// --- brief details passed to concept-artist (2026-11-08) ---

const ID_IRIS = "a0000000-0000-4000-8000-000000000001";
const ID_TEMPLE = "a0000000-0000-4000-8000-000000000002";
const ID_SOUFFLE = "a0000000-0000-4000-8000-000000000003";
const ID_LANTERNE = "a0000000-0000-4000-8000-000000000004";
const briefDetaille = {
  personnages: [{ id: ID_IRIS, nom: "Iris", role: "narratrice", reconnaissable: "un collier", tenue: { coupe: "tunique longue", statut: "incertain" as const } }],
  lieux: [{ id: ID_TEMPLE, nom: "Le temple", description: "Un temple perché.", aspect: { lumiere: "aube rose", statut: "deduit" as const } }],
  elements: [
    { id: ID_SOUFFLE, nom: "Le souffle de vent d'Iris", nature: "vfx" as const, description: "Un tourbillon d'air", couleur: "bleu pâle", statut: "fourni" as const },
    { id: ID_LANTERNE, nom: "La lanterne de cuivre", nature: "prop" as const, description: "Une lanterne", ampleur: "tient dans la main" },
  ],
};

test("detailsDuBrief : l'entrée dont l'asset garde l'id, avec sa tenue / son aspect et leur statut, sans son id", () => {
  const p = detailsDuBrief(briefDetaille, { type: "personnage", briefEntreeId: ID_IRIS });
  assert.equal(p?.section, "personnages");
  assert.equal(p?.section === "personnages" ? p.entree.tenue?.statut : null, "incertain");
  assert.equal((p?.entree as { id?: string }).id, undefined, "l'id ne va pas au modèle");
  assert.equal(libelleDetailsDuBrief(p!), "Brief · Iris : tenue (incertain)");
  const l = detailsDuBrief(briefDetaille, { type: "decor", briefEntreeId: ID_TEMPLE });
  assert.equal(l?.section, "lieux");
  assert.equal(libelleDetailsDuBrief(l!), "Brief · Le temple : aspect (déduit)");
});

test("detailsDuBrief : renommée, l'entrée suit son asset ; sans lien (état, asset fait à la main), rien ; jamais par le nom", () => {
  const renomme = { ...briefDetaille, personnages: [{ ...briefDetaille.personnages[0]!, nom: "Iris — la conteuse" }] };
  assert.equal(detailsDuBrief(renomme, { type: "personnage", briefEntreeId: ID_IRIS })?.entree.nom, "Iris — la conteuse");
  assert.equal(detailsDuBrief(briefDetaille, { type: "personnage", briefEntreeId: null }), null, "un état (CHAR_iris_agee) n'a pas d'entrée");
  assert.equal(detailsDuBrief(briefDetaille, { type: "decor", briefEntreeId: ID_IRIS }), null, "l'id d'un personnage n'est pas un décor");
  assert.equal(detailsDuBrief(null, { type: "personnage", briefEntreeId: ID_IRIS }), null);
  assert.equal(detailsDuBrief(briefDetaille, { code: "CHAR_iris", type: "personnage" } as never), null, "le code ne suffit plus");
});

test("detailsDuBrief : un prop ou un VFX retrouve son élément par son id", () => {
  const v = detailsDuBrief(briefDetaille, { type: "vfx", briefEntreeId: ID_SOUFFLE });
  assert.equal(v?.section === "elements" ? v.entree.nom : null, "Le souffle de vent d'Iris");
  assert.equal(libelleDetailsDuBrief(v!), "Brief · Le souffle de vent d'Iris : élément");
  const p = detailsDuBrief(briefDetaille, { type: "prop", briefEntreeId: ID_LANTERNE });
  assert.equal(p?.section === "elements" ? p.entree.nom : null, "La lanterne de cuivre");
  assert.equal(detailsDuBrief(briefDetaille, { type: "prop", briefEntreeId: "a0000000-0000-4000-8000-000000000099" }), null);
});

test("couleurs validées : la palette de la mini fiche de l'entrée liée, codes compris ; rien sans lien ni pour un accessoire", () => {
  const ID = "a0000000-0000-4000-8000-000000000010";
  const brief = { personnages: [{ id: ID, nom: "Maya", visuel: { palette: [{ role: "peau", nom: "cuivre", hex: "#B5745A" }] } }], lieux: [] } as unknown as Parameters<typeof couleursValidees>[0];
  assert.deepEqual(couleursValidees(brief, { type: "personnage", briefEntreeId: ID }), [{ role: "peau", nom: "cuivre", hex: "#b5745a" }]);
  assert.equal(couleursValidees(brief, { type: "personnage", briefEntreeId: null }), null);
  assert.equal(couleursValidees(brief, { type: "prop", briefEntreeId: ID }), null);
});

test("candidatsRegistre : l'entrée renommée garde son asset et son code (projet 88, Naya)", () => {
  const ID_NAYA = "a0000000-0000-4000-8000-000000000020";
  const b = { personnages: [{ id: ID_NAYA, nom: "Naya", role: "pilote", reconnaissable: "braise au front" }], lieux: [] };
  const [naya] = candidatsRegistre(b, [existant({ code: "CHAR_naya_braise_noire", id: 338, briefEntreeId: ID_NAYA, promptGeneration: "A pilot." })]);
  assert.equal(naya!.code, "CHAR_naya_braise_noire");
  assert.equal(naya!.existantId, 338);
  assert.equal(naya!.briefEntreeId, ID_NAYA);
  assert.equal(naya!.aTraiter, false);
  assert.equal(naya!.libelle, "Personnage · Naya");
  const [neuf] = candidatsRegistre(b, []);
  assert.equal(neuf!.code, "CHAR_naya");
  assert.equal(neuf!.briefEntreeId, ID_NAYA, "la création gardera l'id de l'entrée");
});

test("shortSuffix : un code issu d'une phrase est coupé entre deux mots, à 40 caractères au plus (projet 88)", () => {
  const s = shortSuffix("tire_des_boulets_spheriques_d_energie_concentree_bleue");
  assert.ok(s.length <= 40);
  assert.equal(s, "tire_des_boulets_spheriques_d_energie");
  assert.equal(shortSuffix("naya_braise_noire"), "naya_braise_noire");
});

test("powerCoveredBy : un pouvoir écrit en phrase retrouve l'effet du brief qui le nomme déjà (projet 88)", () => {
  const effets = ["Flammes de l'enfer", "Canon à boulets d'énergie", "Tentacules géants"];
  assert.equal(powerCoveredBy("peut enflammer tout ce que les chaînes effleurent", effets), "Flammes de l'enfer");
  assert.equal(powerCoveredBy("tire des boulets sphériques d'énergie concentrée bleue", effets), "Canon à boulets d'énergie");
  assert.equal(powerCoveredBy("se rend invisible dans l'ombre", effets), null);
});
