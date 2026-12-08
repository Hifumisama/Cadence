import test from "node:test";
import assert from "node:assert/strict";
import {
  ETAPES_CREATION,
  decider,
  estOccupe,
  estRienAFaire,
  etapeCourante,
  etapesNeuves,
  fourchettePreparation, memesEtapes,
  normaliserEtapes,
  plansAEcrire,
  progression,
  statutDepuisEtapes,
  scenarioPret,
  statutEffectif,
  type EtapeCreation,
  type ObservationEtape,
} from "./creation";

const etape = (cle: EtapeCreation["cle"], statut: EtapeCreation["statut"], over: Partial<EtapeCreation> = {}): EtapeCreation => ({ cle, statut, propositionUuid: null, essais: 0, detail: null, erreur: null, ...over });
const obs = (over: Partial<ObservationEtape> = {}): ObservationEtape => ({ occupe: false, brief: "valide", proposition: null, ...over });
const prop = (over: Partial<NonNullable<ObservationEtape["proposition"]>> = {}) => ({ statut: "prete", lot: false, echecs: 0, bloques: 0, nbChangements: 3, erreur: null, ...over });

const ORDRE = ["brief", "squelette", "traitement", "scenarios", "registre"];
/** A step as an OLD record stores it (keys and statuses removed since). */
const ancienne = (cle: string, statut: string) => ({ cle, statut, propositionUuid: null as string | null, essais: 0, detail: null, erreur: null as string | null });

test("étapes : une seule phase, de brief au registre ; plus d'étape de fiches", () => {
  assert.deepEqual(ETAPES_CREATION.map((e) => e.cle), ORDRE);
  assert.ok(etapesNeuves().every((x) => x.statut === "a_venir"));
  assert.deepEqual(etapesNeuves().map((x) => x.cle), ORDRE);
});

test("étape courante : la première qui n'est ni faite ni passée ; tout fini, la création est terminée", () => {
  const e = etapesNeuves();
  assert.equal(etapeCourante(e)?.cle, "brief");
  e[0]!.statut = "fait";
  e[1]!.statut = "passe";
  assert.equal(etapeCourante(e)?.cle, "traitement");
  for (const x of e) x.statut = "fait";
  assert.equal(etapeCourante(e), null, "tout fait : plus rien à faire");
  assert.deepEqual(progression(e), { faites: 5, total: 5 });
  assert.equal(statutDepuisEtapes(e, "en_cours"), "termine", "fin de la création = « terminé » (les fiches se demandent ensuite, hors création)");
});

test("anciens enregistrements : les étapes de fiches (et voix) sont ignorées ; une création terminée reste terminée", () => {
  // Project 237: phase 1 finished, phase 2 "à demander".
  const p237 = [...ORDRE.map((c) => ancienne(c, c === "brief" ? "passe" : "fait")), ancienne("fiches", "a_demander"), ancienne("prompts-fiches", "a_demander"), ancienne("compilation", "a_demander")];
  const n237 = normaliserEtapes(p237);
  assert.deepEqual(n237.map((x) => x.cle), ORDRE);
  assert.deepEqual(progression(n237), { faites: 5, total: 5 });
  assert.equal(etapeCourante(n237), null);
  assert.equal(statutEffectif(n237, "termine"), "termine");
  // A creation from before the two phases (sheets written by the installer), before the treatment and the review, with a "voix" step.
  const vieille = ["brief", "squelette", "scenarios", "registre", "inventaire", "prompts-inventaire", "voix", "fiches", "prompts-fiches"].map((c) => ancienne(c, "fait"));
  const nv = normaliserEtapes(vieille);
  assert.deepEqual(nv.map((x) => x.cle), ["brief", "squelette", "scenarios", "registre"], "ordre gardé, rien d'ajouté");
  assert.equal(statutEffectif(nv, "termine"), "termine");
  // Unreadable inputs: ignored, without crashing.
  assert.deepEqual(normaliserEtapes(null), []);
  assert.deepEqual(normaliserEtapes([null, 3, { statut: "fait" }, ancienne("brief", "fait")]).map((x) => x.cle), ["brief"]);
});

test("anciens enregistrements : une création EN COURS sur une étape de fiches se termine, sans planter", () => {
  const enFiches = [...ORDRE.map((c) => ancienne(c, "fait")), { ...ancienne("fiches", "en_cours"), propositionUuid: "p" }, ancienne("prompts-fiches", "a_venir"), ancienne("compilation", "a_venir")];
  const n = normaliserEtapes(enFiches);
  assert.equal(etapeCourante(n), null, "plus d'étape courante : le pilote écrit l'état et la création se termine");
  assert.equal(statutDepuisEtapes(n, "en_cours"), "termine");
  assert.equal(statutEffectif(n, "en_cours"), "termine", "l'écran la lit déjà terminée");
  // Failed ON a sheets step: the failure no longer counts.
  const echec = [...ORDRE.map((c) => ancienne(c, "fait")), { ...ancienne("fiches", "echoue"), erreur: "LLM en panne" }];
  assert.equal(statutEffectif(normaliserEtapes(echec), "echoue"), "termine");
  // An old creation ongoing BEFORE the sheets carries on normally: its phase 2 "à demander" is ignored.
  const debut = [...ORDRE.map((c, i) => ancienne(c, i < 3 ? "fait" : "a_venir")), ancienne("fiches", "a_demander"), ancienne("compilation", "a_demander")];
  const nd = normaliserEtapes(debut);
  assert.equal(etapeCourante(nd)?.cle, "scenarios");
  assert.equal(statutEffectif(nd, "en_cours"), "en_cours");
  assert.deepEqual(progression(nd), { faites: 3, total: 5 });
  // A KNOWN step with the removed status `a_demander` (never written, but tolerated) becomes "à venir" again.
  assert.equal(normaliserEtapes([ancienne("registre", "a_demander")])[0]!.statut, "a_venir");
  // Stopped: stays stopped.
  assert.equal(statutEffectif(nd, "arretee"), "arretee");
});

test("garde-fou images (worker/images.ts retient les images d'un projet dont la création est « en_cours ») : jamais en cours une fois la dernière étape finie", () => {
  // The sheets post their images AFTER the creation: so it must leave "en_cours" as soon as its last step is done, whatever its history.
  const neuve = etapesNeuves().map((x) => ({ ...x, statut: "fait" as const }));
  assert.equal(statutDepuisEtapes(neuve, "en_cours"), "termine");
  const registrePasse = etapesNeuves().map((x) => ({ ...x, statut: x.cle === "registre" ? ("passe" as const) : ("fait" as const) }));
  assert.equal(statutDepuisEtapes(registrePasse, "en_cours"), "termine");
  for (const statut of ["a_demander", "a_venir", "en_cours", "echoue"]) {
    const ancienneCreation = normaliserEtapes([...ORDRE.map((c) => ancienne(c, "fait")), ancienne("fiches", statut), ancienne("compilation", "a_venir")]);
    assert.equal(statutDepuisEtapes(ancienneCreation, "en_cours"), "termine", `ancienne étape « fiches » ${statut} : ne retient pas les images`);
  }
});

test("après la création : les plans à écrire, sans fiche par défaut, jamais un plan dont une demande tourne", () => {
  const plans = [
    { uuid: "a", aUneFiche: false, demandeEnCours: false },
    { uuid: "b", aUneFiche: true, demandeEnCours: false },
    { uuid: "c", aUneFiche: false, demandeEnCours: true },
    { uuid: "d", aUneFiche: true, demandeEnCours: true },
  ];
  assert.deepEqual(plansAEcrire(plans), ["a"]);
  assert.deepEqual(plansAEcrire(plans, true), ["a", "b"]);
  assert.deepEqual(plansAEcrire([]), []);
});

test("décision : une étape à venir se lance, sauf si la conversation est occupée", () => {
  assert.deepEqual(decider(etape("scenarios", "a_venir"), obs()), { type: "lancer" });
  assert.deepEqual(decider(etape("scenarios", "a_venir"), obs({ occupe: true })), { type: "attendre" });
});

test("décision : le brief est fait quand il est écrit et que plus rien ne tourne", () => {
  assert.deepEqual(decider(etape("brief", "en_cours"), obs({ occupe: true, brief: "aucun" })), { type: "attendre" });
  assert.equal(decider(etape("brief", "en_cours"), obs({ brief: "brouillon" })).type, "fait");
  assert.equal(decider(etape("brief", "en_cours"), obs({ brief: "partiel" })).type, "echouer");
});

test("décision : une proposition prête est appliquée, une proposition vide est faite sans rien écrire", () => {
  assert.deepEqual(decider(etape("squelette", "en_cours"), obs({ proposition: prop({ statut: "en_generation" }) })), { type: "attendre" });
  assert.deepEqual(decider(etape("squelette", "en_cours"), obs({ proposition: prop() })), { type: "appliquer" });
  assert.deepEqual(decider(etape("registre", "en_cours"), obs({ proposition: prop({ nbChangements: 0 }) })), { type: "fait", detail: "Rien à ajouter." });
  assert.equal(decider(etape("squelette", "en_cours"), obs({ proposition: prop({ statut: "appliquee" }) })).type, "fait");
});

test("décision : un lot avec des échecs est relancé UNE fois, puis l'étape échoue", () => {
  const avecEchecs = obs({ proposition: prop({ lot: true, echecs: 2 }) });
  assert.deepEqual(decider(etape("scenarios", "en_cours", { essais: 0 }), avecEchecs), { type: "relancer-echecs" });
  const d = decider(etape("scenarios", "en_cours", { essais: 1 }), avecEchecs);
  assert.equal(d.type, "echouer");
  assert.match((d as { erreur: string }).erreur, /2 sous-tâches en échec/);
  // a batch that failed entirely follows the same rule
  assert.deepEqual(decider(etape("scenarios", "en_cours"), obs({ proposition: prop({ statut: "echouee", lot: true }) })), { type: "relancer-echecs" });
  assert.equal(decider(etape("scenarios", "en_cours", { essais: 1 }), obs({ proposition: prop({ statut: "echouee", lot: true, erreur: "LLM en panne" }) })).type, "echouer");
});

test("décision : des changements bloqués par un contrôle sont relancés UNE fois, puis le reste s'applique", () => {
  const bloque = obs({ proposition: prop({ lot: true, bloques: 2 }) });
  assert.deepEqual(decider(etape("registre", "en_cours", { essais: 0 }), bloque), { type: "relancer-echecs" });
  assert.deepEqual(decider(etape("registre", "en_cours", { essais: 1 }), bloque), { type: "appliquer" });
});

test("décision : proposition annulée ou disparue = échec ; étape en échec = on attend la reprise", () => {
  assert.equal(decider(etape("registre", "en_cours"), obs({ proposition: prop({ statut: "annulee" }) })).type, "echouer");
  assert.equal(decider(etape("registre", "en_cours"), obs()).type, "echouer");
  assert.deepEqual(decider(etape("registre", "echoue"), obs()), { type: "attendre" });
});

test("refus du service : « rien à faire » passe l'étape, « déjà en cours » attend", () => {
  for (const m of ["Aucun asset créé par cette proposition n'attend son prompt.", "Tous les assets du brief ont déjà un prompt : choisis ceux à réécrire.", "Aucune voix à créer : chaque personnage qui parle a déjà la sienne.", "Plus rien à écrire"]) {
    assert.equal(estRienAFaire(m), true, m);
  }
  assert.equal(estRienAFaire("Une tâche de l'agent est déjà en cours sur cette conversation."), false);
  assert.equal(estOccupe("Une tâche de l'agent est déjà en cours sur cette conversation. Tâche en cause : x."), true);
  assert.equal(estOccupe("Écris d'abord le brief du projet."), false);
});

test("statut de la création : échoue dès qu'une étape échoue, termine quand tout est fini, une création arrêtée le reste", () => {
  const e = etapesNeuves();
  assert.equal(statutDepuisEtapes(e, "en_cours"), "en_cours");
  e[2]!.statut = "echoue";
  assert.equal(statutDepuisEtapes(e, "en_cours"), "echoue");
  for (const x of e) x.statut = "passe";
  assert.equal(statutDepuisEtapes(e, "en_cours"), "termine");
  assert.equal(statutDepuisEtapes(e, "arretee"), "arretee");
});

test("durée d'une préparation : une fourchette (quartiles) et la médiane, rien sous 3 mesures", () => {
  assert.equal(fourchettePreparation([]), null);
  assert.equal(fourchettePreparation([3, 5]), null);
  assert.deepEqual(fourchettePreparation([3, 3, 5, 6, 9, 11, 15, 16]), { nb: 8, bas: 3, median: 6, haut: 11 });
  assert.deepEqual(fourchettePreparation([0, -1, 4, 4, 4]), { nb: 3, bas: 4, median: 4, haut: 4 }, "les durées nulles sont écartées");
});

test("scénario prêt : les scénarios sont écrits, le registre peut encore tourner", () => {
  const e = etapesNeuves();
  const jusqua = (n: number) => e.map((x, i) => ({ ...x, statut: i < n ? ("fait" as const) : ("a_venir" as const) }));
  assert.equal(scenarioPret(jusqua(3)), false);
  assert.equal(scenarioPret(jusqua(4)), true);
  assert.equal(scenarioPret(jusqua(4).map((x) => (x.cle === "registre" ? { ...x, statut: "echoue" as const } : x))), true);
  assert.equal(scenarioPret([]), false);
});

test("anciennes créations avec relecture et inventaire : lisibles, ces étapes ignorées ; elles ne comptent pas dans l'estimation", () => {
  const ancien = ["brief", "scenarios", "relecture", "registre", "inventaire", "prompts-inventaire"].map((c) => ancienne(c, c === "inventaire" ? "en_cours" : "fait"));
  assert.deepEqual(normaliserEtapes(ancien).map((x) => x.cle), ["brief", "scenarios", "registre"]);
  assert.equal(statutEffectif(normaliserEtapes(ancien), "en_cours"), "termine");
  assert.equal(memesEtapes(ancien), false);
  assert.equal(memesEtapes(etapesNeuves()), true);
  assert.equal(memesEtapes(null), false);
});
