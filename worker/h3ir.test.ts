import assert from "node:assert/strict";
import { test } from "node:test";
import type { BriefH3ir, ResultatBrief } from "../lib/h3ir/brief";
import type { executerSkill } from "../lib/llm/execute";
import type { ResultatChefOperateur } from "../lib/h3ir/chef-operateur";
import { SKILL_RETOUCHE, type ResultatRetouche, type SortieRetouche } from "../lib/h3ir/retouch";
import { executerH3ir, lireEntreeH3ir, type DepsH3ir } from "./h3ir";

const BRIEF: BriefH3ir = {
  intent: "Mai entre dans la salle.\n\nAmbiance : nuit\n\nScène : L'arrivée",
  assets: [{ path: "/m/mai.png", kind: "image", role: "subject" }],
  seconds: 8,
  megapixels: 0.4,
  dialogue: [],
  effort: "standard",
  seed: 50,
};
const BRIEF_OK: ResultatBrief = { brief: BRIEF, refus: null, avertissements: ["un avertissement"], liens: [{ path: "/m/mai.png", code: "CHAR_mai", type: "picture" }] };

const SECTIONS_CHEF = {
  subject_definitions: "<Subject 1> is the girl in <Picture 1>.",
  summary: "[reference generation] The target video shows <Subject 1>.",
  retention_analysis: "<Subject 1> (appears in [Shot 1]): fully_preserved - kept.",
  detailed_description: "Look.\n[Shot 1] <Subject 1> walks in.",
  overall_soundscape: "Room tone.",
  non_diegetic_music: "N/A",
};
const CONTEXTE = async () => ({ liaison: "coupe", precedent: null, suivant: null, directionArtistique: "", musique: null });

function deps(surcharge: Partial<DepsH3ir> = {}) {
  const appels = { skills: [] as { skill: string; entree: unknown }[], briefs: [] as unknown[] };
  const executer = (async (skill: string, entree: unknown) => {
    appels.skills.push({ skill, entree });
    return { json: { sections: SECTIONS_CHEF, notes: [] }, modele: "qwen", usage: { entree: 100, sortie: 50 } };
  }) as unknown as typeof executerSkill;
  const d: DepsH3ir = {
    executer,
    contexteChef: CONTEXTE,
    charger: async (_p, uuid, options) => {
      appels.briefs.push({ uuid, options });
      return BRIEF_OK;
    },
    ...surcharge,
  };
  return { d, appels };
}

const OPTIONS = () => ({ modele: "qwen", signal: new AbortController().signal });

test("lireEntreeH3ir : le plan est obligatoire, shots et créativité facultatifs", () => {
  assert.deepEqual(lireEntreeH3ir({ planUuid: "u", shots: 3, creativity: "extreme" }), { planUuid: "u", shots: 3, creativity: "extreme" });
  assert.deepEqual(lireEntreeH3ir({ planUuid: "u" }), { planUuid: "u", shots: null, creativity: null });
  assert.throws(() => lireEntreeH3ir({}), /sans plan/);
  // Rewrite of « Itérer »: the new description (and its duration) replace those of the clip.
  assert.deepEqual(lireEntreeH3ir({ planUuid: "u", description: "Mai court.", dureeSecondes: 6 }), { planUuid: "u", shots: null, creativity: null, description: "Mai court.", dureeSecondes: 6 });
  assert.deepEqual(lireEntreeH3ir({ planUuid: "u", description: "  ", dureeSecondes: 6.5 }), { planUuid: "u", shots: null, creativity: null });
  // « Itérer » decisions (2026-11-09): references added / removed and clip settings, kept only when they carry something.
  assert.deepEqual(
    lireEntreeH3ir({ planUuid: "u", references: { ajouter: ["PROP_lampe", 3], retirer: [] }, reglagesPlan: { creativite: "extreme" } }),
    { planUuid: "u", shots: null, creativity: null, references: { ajouter: ["PROP_lampe"], retirer: [] }, reglagesPlan: { creativite: "extreme" } },
  );
  assert.deepEqual(lireEntreeH3ir({ planUuid: "u", references: { ajouter: [], retirer: [] }, reglagesPlan: {} }), { planUuid: "u", shots: null, creativity: null });
  // An old task's `moteur` (Open H3 IR, removed) is ignored.
  assert.deepEqual(lireEntreeH3ir({ planUuid: "u", moteur: "h3ir" }), { planUuid: "u", shots: null, creativity: null });
});

test("executerH3ir : la description de remplacement va au chargement du brief ; sans elle, rien n'est surchargé", async () => {
  const vus: unknown[] = [];
  const charger: DepsH3ir["charger"] = async (_p, _u, _o, s) => (vus.push(s), BRIEF_OK);
  await executerH3ir({ projectId: 7, entree: { planUuid: "u1", description: "Mai court.", dureeSecondes: 6 } }, OPTIONS(), deps({ charger }).d);
  await executerH3ir({ projectId: 7, entree: { planUuid: "u1" } }, OPTIONS(), deps({ charger }).d);
  await executerH3ir({ projectId: 7, entree: { planUuid: "u1", references: { ajouter: ["PROP_lampe"], retirer: ["DEC_x"] }, reglagesPlan: { creativite: "balanced" } } }, OPTIONS(), deps({ charger }).d);
  assert.deepEqual(vus, [
    { description: "Mai court.", dureeSecondes: 6 },
    undefined,
    { description: null, dureeSecondes: null, references: { ajouter: ["PROP_lampe"], retirer: ["DEC_x"] }, reglages: { creativite: "balanced" } },
  ]);
});

test("executerH3ir : un brief refusé échoue avec la raison, sans appeler le chef opérateur ; sans projet, la tâche est refusée", async () => {
  const { d, appels } = deps({ charger: async () => ({ brief: null, refus: "Le plan n'a aucune image de référence.", avertissements: [], liens: [] }) });
  await assert.rejects(() => executerH3ir({ projectId: 7, entree: { planUuid: "u1" } }, OPTIONS(), d), /aucune image de référence/);
  assert.equal(appels.skills.length, 0);
  await assert.rejects(() => executerH3ir({ projectId: 7, entree: { planUuid: "u1" } }, OPTIONS(), { ...d, charger: async () => null }), /Plan introuvable/);
  await assert.rejects(() => executerH3ir({ projectId: null, entree: { planUuid: "u1" } }, OPTIONS(), d), /sans projet/);
});

// --- « Partir de cet essai »: prompt retouch ---

const SECTIONS_ESSAI = {
  subject_definitions: "<Subject 1> is the young woman in <Picture 1>.",
  summary: "<Subject 1> moves.",
  retention_analysis: "<Subject 1> fully_preserved.",
  detailed_description: "[Shot 1] A wide shot of <Subject 1>. [Shot 2] The shot cuts to a close-up of <Subject 1>.",
  overall_soundscape: "Wind.",
  non_diegetic_music: "Orchestra.",
};
const RETOUCHE = { numeroRendu: 7, consigne: "Ajoute la réplique.", sections: SECTIONS_ESSAI, repliques: [{ nom: "Katara", texte: "l'Air" }], descriptionApres: "Elle bouge.\nKatara : « l'Air »" };
const BONNE_RETOUCHE: SortieRetouche = {
  refonte: false,
  raison: "",
  modifications: ["Réplique ajoutée."],
  sections: { ...SECTIONS_ESSAI, detailed_description: `${SECTIONS_ESSAI.detailed_description} Katara's voice is heard, <d>[French] l'Air</d>` },
};

function depsRetouche(sorties: SortieRetouche[]) {
  const appels: { skill: string; entree: string; messages: { role: string; content: string }[] }[] = [];
  const executer = (async (skill: string, entree: string | { role: string; content: string }[]) => {
    const messages = typeof entree === "string" ? [{ role: "user", content: entree }] : entree;
    appels.push({ skill, entree: messages.map((m) => m.content).join("\n\n"), messages });
    if (skill === SKILL_RETOUCHE) return { json: sorties.shift()!, modele: "qwen", usage: { entree: 100, sortie: 50 } };
    return { json: { sections: SECTIONS_CHEF, notes: [] }, modele: "qwen", usage: { entree: 10, sortie: 5 } };
  }) as unknown as typeof executerSkill;
  return { executer, appels };
}

test("executerH3ir : partir d'un essai retouche son prompt, sans appeler le chef opérateur", async () => {
  const { executer, appels } = depsRetouche([BONNE_RETOUCHE]);
  const r = await executerH3ir({ projectId: 7, entree: { planUuid: "u1", retouche: RETOUCHE } }, OPTIONS(), deps({ executer }).d);
  const json = r.json as ResultatRetouche;
  assert.equal(json.moteur, "retouche");
  assert.equal(json.depuisNumero, 7);
  assert.deepEqual(json.passages.map((p) => p.section), ["detailed_description"]);
  assert.deepEqual(appels.map((a) => a.skill), [SKILL_RETOUCHE]);
  assert.ok(appels[0]!.entree.includes("Katara | l'Air"));
});

test("executerH3ir : les guillemets droits d'une retouche deviennent des chevrons, hors répliques <d>", async () => {
  const avecGuillemets: SortieRetouche = {
    ...BONNE_RETOUCHE,
    sections: { ...SECTIONS_ESSAI, detailed_description: `${SECTIONS_ESSAI.detailed_description} The bright red becoming "wet". Katara's voice is heard, <d>[French] l'Air</d>` },
  };
  const { executer } = depsRetouche([avecGuillemets]);
  const r = await executerH3ir({ projectId: 7, entree: { planUuid: "u1", retouche: RETOUCHE } }, OPTIONS(), deps({ executer }).d);
  const json = r.json as ResultatRetouche;
  assert.ok(json.sections.detailed_description.includes("becoming «wet»"));
  assert.ok(!json.sections.detailed_description.includes('"'));
  assert.ok(json.sections.detailed_description.includes("<d>[French] l'Air</d>"));
});

test("executerH3ir : une retouche invalide est rejouée une fois avec ses défauts, puis échoue sans réécrire le plan", async () => {
  const mauvaise: SortieRetouche = { ...BONNE_RETOUCHE, sections: SECTIONS_ESSAI };
  const un = depsRetouche([mauvaise, BONNE_RETOUCHE]);
  const r = await executerH3ir({ projectId: 7, entree: { planUuid: "u1", retouche: RETOUCHE } }, OPTIONS(), deps({ executer: un.executer }).d);
  assert.equal((r.json as ResultatRetouche).moteur, "retouche");
  assert.equal(un.appels.length, 2);
  assert.deepEqual(un.appels[1]!.messages.map((m) => m.role), ["user", "assistant", "user"]);
  assert.match(un.appels[1]!.messages[2]!.content, /Fix ONLY[\s\S]*nothing was changed/);
  const deux = depsRetouche([mauvaise, mauvaise]);
  await assert.rejects(
    () => executerH3ir({ projectId: 7, entree: { planUuid: "u1", retouche: RETOUCHE } }, OPTIONS(), deps({ executer: deux.executer }).d),
    /n'est pas valable.*Rien n'a été écrit/,
  );
  assert.ok(deux.appels.every((a) => a.skill === SKILL_RETOUCHE));
});

test("executerH3ir : si le skill répond « refonte », le chef opérateur prend le relais", async () => {
  const { executer, appels } = depsRetouche([{ ...BONNE_RETOUCHE, refonte: true, raison: "nouveau lieu", sections: SECTIONS_ESSAI }]);
  const etapes: string[] = [];
  const r = await executerH3ir({ projectId: 7, entree: { planUuid: "u1", retouche: RETOUCHE } }, { ...OPTIONS(), surEtape: (t) => etapes.push(t) }, deps({ executer }).d);
  assert.equal((r.json as ResultatChefOperateur).moteur, "chef-operateur");
  assert.ok(etapes.some((e) => e.includes("nouveau lieu")));
  assert.deepEqual(appels.map((a) => a.skill), [SKILL_RETOUCHE, "chef-operateur"]);
  assert.equal(r.usage.entree, 110, "l'usage de la retouche est compté avec celui du chef opérateur");
});

test("lireEntreeH3ir : la retouche est gardée si elle est complète, ignorée sinon", () => {
  const e = lireEntreeH3ir({ planUuid: "u", retouche: RETOUCHE });
  assert.equal(e.retouche?.numeroRendu, 7);
  assert.equal(e.retouche?.repliques.length, 1);
  assert.equal(lireEntreeH3ir({ planUuid: "u", retouche: { numeroRendu: 7 } }).retouche, undefined);
});

// --- The director of photography ---

test("executerH3ir : le chef opérateur écrit le prompt ; seconde chance = sa réponse puis ses défauts en anglais, sans réflexion", async () => {
  const appels: { skill: string; entree: { role: string; content: string }[]; corps?: unknown }[] = [];
  const reponses = [{ sections: { ...SECTIONS_CHEF, summary: "No prefix." }, notes: [] }, { sections: SECTIONS_CHEF, notes: ["Plan dense."] }];
  const executer = (async (skill: string, entree: { role: string; content: string }[], o: { corps?: unknown }) => {
    appels.push({ skill, entree, corps: o.corps });
    return { json: reponses.shift(), modele: "qwen", usage: { entree: 100, sortie: 50 } };
  }) as unknown as typeof executerSkill;
  const { d, appels: vus } = deps({ executer });
  const r = await executerH3ir({ projectId: 7, entree: { planUuid: "u1", shots: 2, creativity: "extreme" } }, OPTIONS(), d);
  assert.deepEqual(vus.briefs, [{ uuid: "u1", options: { shots: 2, creativity: "extreme" } }]);
  assert.deepEqual(appels.map((a) => a.skill), ["chef-operateur", "chef-operateur"]);
  assert.equal(appels[0]!.entree.length, 1);
  assert.equal(appels[0]!.corps, undefined, "le premier essai raisonne (réglage du skill)");
  const [consigne, precedente, correction] = appels[1]!.entree;
  assert.equal(consigne!.content, appels[0]!.entree[0]!.content);
  assert.equal(precedente!.role, "assistant");
  assert.match(precedente!.content, /No prefix/);
  assert.match(correction!.content, /Fix ONLY[\s\S]*does not start with "\[reference generation\]"/);
  assert.deepEqual(appels[1]!.corps, { chat_template_kwargs: { enable_thinking: false } });
  const json = r.json as ResultatChefOperateur;
  assert.equal(json.moteur, "chef-operateur");
  assert.equal(json.essais, 2);
  assert.deepEqual(json.notes, ["Plan dense."]);
  assert.deepEqual(json.images, [{ slot: 1, code: "CHAR_mai", role: "subject" }]);
  assert.deepEqual(json.avertissements, ["un avertissement"]);
  assert.deepEqual(r.usage, { entree: 200, sortie: 100 });
});

test("executerH3ir : deux sorties invalides du chef opérateur font échouer la tâche, rien n'est écrit", async () => {
  const executer = (async () => ({ json: { sections: { ...SECTIONS_CHEF, subject_definitions: "" }, notes: [] }, modele: "qwen", usage: { entree: 1, sortie: 1 } })) as unknown as typeof executerSkill;
  const { d } = deps({ executer });
  await assert.rejects(() => executerH3ir({ projectId: 7, entree: { planUuid: "u1" } }, OPTIONS(), d), /chef opérateur n'est pas valable.*subject_definitions/);
});
