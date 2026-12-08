import assert from "node:assert/strict";
import { test } from "node:test";
import { avecGabarit } from "../assets/sheet-templates";
import { decider, estOccupe, estRienAFaire } from "./creation";
import { candidatsRegistre } from "./registry";
import { ordreFileLlm } from "./runs";
import {
  ATTENTE_PROMPTS_FICHE,
  assetsDeFichePerimes,
  candidatDeFiche,
  promptFicheALancer,
  signaturePromptFiche,
  type AssetDeFiche,
  type RunPromptFiche,
} from "./sheet-prompt";

const brief = {
  personnages: [{ nom: "Maya", role: "danseuse", age: "30 ans", apparence: "cheveux rouges", reconnaissable: "un ruban", statut: "fourni" as const }],
  lieux: [{ nom: "Le phare", description: "Tour blanche", statut: "fourni" as const }],
};
const maya = candidatDeFiche(brief, "personnage", "Maya")!;
const signature = signaturePromptFiche(brief, maya, "ink");
const run = (statut: string, over: Partial<RunPromptFiche> = {}): RunPromptFiche => ({
  statut,
  options: { code: maya.code, signature, description: maya.description },
  resultat: { promptGeneration: "A dancer." },
  ...over,
});

test("candidat d'une fiche : même code et description que le registre ; rien pour un nom absent du brief", () => {
  assert.deepEqual(maya, candidatsRegistre(brief, [])[0]);
  assert.equal(candidatDeFiche(brief, "lieu", "Le phare")?.code, "DEC_le_phare");
  assert.equal(candidatDeFiche(brief, "personnage", "Nadia"), null);
});

test("signature : la même fiche (clés dans un autre ordre) ne relance rien ; une fiche ou un style changé relance", () => {
  const relu = { personnages: [Object.fromEntries(Object.entries(brief.personnages[0]!).reverse()) as (typeof brief.personnages)[number]], lieux: brief.lieux };
  assert.equal(signaturePromptFiche(relu, maya, "ink"), signature);
  const change = { ...brief, personnages: [{ ...brief.personnages[0]!, apparence: "cheveux noirs" }] };
  assert.notEqual(signaturePromptFiche(change, candidatDeFiche(change, "personnage", "Maya")!, "ink"), signature);
  assert.notEqual(signaturePromptFiche(brief, maya, "watercolor"), signature);

  assert.equal(promptFicheALancer(null, signature, false), true);
  assert.equal(promptFicheALancer(run("en_attente"), signature, false), false);
  assert.equal(promptFicheALancer(run("termine"), signature, true), false);
  assert.equal(promptFicheALancer(run("termine"), signature, false), true, "asset supprimé depuis");
  assert.equal(promptFicheALancer(run("echoue"), signature, false), true);
  assert.equal(promptFicheALancer(run("termine"), "autre", true), true);
});

test("registre : un asset de l'entretien dont la description ou le personnage a changé est refait ; un asset touché est gardé", () => {
  const asset: AssetDeFiche & { id: number } = {
    id: 1,
    code: maya.code,
    type: "personnage",
    description: maya.description,
    promptGeneration: avecGabarit({ promptGeneration: "A dancer." }, "personnage", "generation"),
    valide: false,
    fichier: null,
  };
  const change = candidatsRegistre({ ...brief, personnages: [{ ...brief.personnages[0]!, apparence: "cheveux noirs" }] }, []);
  const runs = [run("termine")];
  const perimes = (a: typeof asset, candidats = change, lies = new Set<number>()) => assetsDeFichePerimes([a], candidats, runs, lies).length;

  assert.equal(perimes(asset, candidatsRegistre(brief, [])), 0, "même description");
  assert.equal(perimes(asset), 1, "description changée");
  assert.equal(perimes(asset, []), 1, "disparu du brief");
  assert.equal(perimes({ ...asset, fichier: "maya.png" }), 0, "a une image");
  assert.equal(perimes({ ...asset, valide: true }), 0);
  assert.equal(perimes({ ...asset, description: "retouchée à la main" }), 0);
  assert.equal(perimes({ ...asset, promptGeneration: "retouché" }), 0);
  assert.equal(perimes(asset, change, new Set([1])), 0, "cité par un plan ou parent d'un dérivé");
  assert.equal(assetsDeFichePerimes([asset], change, [], new Set()).length, 0, "pas écrit par une fiche");

  // Once removed, the registry treats it again from the brief; kept, it is not ticked.
  assert.equal(candidatsRegistre(brief, [])[0]!.aTraiter, true);
});

test("file LLM : les étapes de demande, puis le reste, puis les prompts de fiche, chacun du plus ancien au plus récent", () => {
  const r = (id: number, minute: number, but: string, demandeId: number | null = null) => ({ id, createdAt: new Date(2026, 0, 1, 0, minute), but, demandeId });
  const file = [r(1, 0, "prompt-fiche"), r(2, 1, "prompt-fiche"), r(3, 5, "tour"), r(4, 6, "proposition", 9), r(5, 4, "affiche")];
  assert.deepEqual(file.sort(ordreFileLlm).map((x) => x.id), [4, 5, 3, 1, 2]);
});

test("le registre qui attend les prompts de fiche : l'étape patiente, elle ne passe ni n'échoue", () => {
  assert.equal(estOccupe(ATTENTE_PROMPTS_FICHE), true);
  assert.equal(estRienAFaire(ATTENTE_PROMPTS_FICHE), false);
  // The step stays "à venir", so the pilot launches it again at each turn until the service accepts.
  const etape = { cle: "registre" as const, statut: "a_venir" as const, propositionUuid: null, essais: 0, detail: null, erreur: null };
  assert.deepEqual(decider(etape, { occupe: false, brief: "valide", proposition: null }), { type: "lancer" });
});
