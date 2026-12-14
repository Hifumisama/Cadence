import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { db } from "../../db";
import { chargerSkill } from "../llm/skills";
import { valider } from "../llm/validation";
import { enregistrerRelectureScene, lancerRelectureScene } from "./scene-review-db";
import { remarquesValides, type EntreeRelectureScene } from "./scene-review";

const uuidA = "2c9836f9-c012-4800-a87f-8db1edfecc38";
const uuidB = "d1f657b1-24cb-487e-89ab-ab657927bde9";
const remarque = { sorte: "redondant", plans: [uuidB, uuidA], cite: "Elle ouvre les yeux.", consequence: "Le réveil est montré deux fois." };
const deroulement = [{ type: "action" as const, texte: "Elle ouvre les yeux." }, { type: "replique" as const, perso: "Avril", texte: "Qui êtes-vous ?" }];
const plansRelus: EntreeRelectureScene["plans"] = [
  { uuid: uuidA, titre: "Le réveil", dureeSecondes: 6, liaison: "coupe", deroulement },
  { uuid: uuidB, titre: "Le néon", dureeSecondes: 8, liaison: "suite", deroulement: [{ type: "action", texte: "Elle ouvre les yeux. Le néon clignote." }] },
];

test("les remarques exigent des plans cités toujours dans la scène et une citation d’un de leurs passages", () => {
  const correcte = { sorte: "trou", plans: [uuidA, uuidA], cite: "Qui êtes-vous ?", consequence: "Avril parle avant que le visiteur soit apparu." };
  const sortie = { remarques: [
    { ...remarque, plans: [] },
    { ...remarque, plans: [uuidA, "autre-scène"] },
    { ...remarque, plans: [uuidB] },
    { ...remarque, plans: [uuidA], cite: "Le néon clignote." },
    { ...remarque, plans: [uuidA], cite: "Elle regarde la porte." },
    correcte,
  ] };
  assert.deepEqual(remarquesValides(sortie, plansRelus, [uuidA]), [{ ...correcte, plans: [uuidA] }]);
  assert.deepEqual(remarquesValides({ remarques: [{ ...remarque, plans: [uuidA], cite: "Le néon clignote." }] }, plansRelus, [uuidA, uuidB]), []);
});

test("une relecture peut être vide et conserve au plus cinq remarques valides", () => {
  assert.deepEqual(valider(chargerSkill("relecture-scene").schema, { remarques: [] }), { ok: true });
  assert.deepEqual(remarquesValides({ remarques: [] }, plansRelus, [uuidA, uuidB]), []);
  const valides = Array.from({ length: 6 }, (_, i) => ({ ...remarque, consequence: `Effet ${i + 1}` }));
  const sortie = { remarques: [null, { ...remarque, cite: "inventé" }, ...valides] };
  assert.deepEqual(remarquesValides(sortie, plansRelus, [uuidA, uuidB]), valides.slice(0, 5));
});

type Requete = [sql: RegExp, lignes: unknown[][], verifier?: (params: unknown[]) => void];

function simulerRequetes(t: TestContext, requetes: Requete[]) {
  const client = db.$client;
  t.mock.method(client, "begin", (agir: (c: unknown) => unknown) => agir(client));
  t.mock.method(client, "unsafe", (sql: string, params: unknown[]) => {
    const r = requetes.shift();
    assert.ok(r, sql);
    assert.match(sql, r[0]);
    r[2]?.(params);
    return Object.assign(Promise.resolve(r[1]), { values: async () => r[1] });
  });
  t.after(() => assert.equal(requetes.length, 0));
}

test("le lancement relit les plans dans leur ordre, conserve le dernier résultat et refuse le double clic", async (t) => {
  const repere = [4, "La clinique", null, { intention: "Avril revient à elle.", etatEntree: "Elle dort.", etatSortie: "Elle est réveillée.", dureeCibleSecondes: 14, moments: ["Avril se réveille."] }];
  const file = /from "scenes".*for update of "scenes"$/;
  simulerRequetes(t, [
    [file, [[...repere, { runId: 7, remarques: [remarque] }, 15, 86]]],
    [/from "agent_runs"/, [["termine"]]],
    [/from "plans".*order by "plans"."ordre" asc, "plans"."id" asc/, [[uuidA, "Le réveil", "Elle ouvre les yeux.\nAvril : « Qui êtes-vous ? »", 6, "coupe"], [uuidB, "Le néon", "Elle ouvre les yeux. Le néon clignote.", 8, "suite"]]],
    [/from "scenes".*order by/, [[3, "L’accident", "Un choc.", null], repere, [5, "L’explication", "Un visiteur entre.", null]]],
    [/from "plans".*order by "plans"."ordre" desc/, [["La voiture s’immobilise."]]],
    [/from "plans".*order by "plans"."ordre" asc/, [["Ralph entre."]]],
    [/insert into "agent_runs"/, [[8, uuidB]], (p) => {
      assert.equal(p[0], "relecture-scene");
      const e = JSON.parse(String(p.find((v) => typeof v === "string" && v.includes('"scenePrecedente"'))));
      assert.deepEqual(e.plans, plansRelus);
      assert.equal(e.scene.fonction, "Avril revient à elle.");
      assert.equal(e.scenePrecedente.dernierPlan, "La voiture s’immobilise.");
      assert.equal(e.sceneSuivante.premierPlan, "Ralph entre.");
    }],
    [/update "scenes"/, [], (p) => assert.deepEqual(JSON.parse(String(p[0])), { runId: 8, remarques: [remarque] })],
    [file, [[...repere, { runId: 8, remarques: [remarque] }, 15, 86]]],
    [/from "agent_runs"/, [["en_attente"]]],
  ]);
  assert.deepEqual(await lancerRelectureScene(4), { ok: true, runUuid: uuidB });
  const second = await lancerRelectureScene(4);
  assert.ok(!second.ok && second.erreur.includes("déjà"));
});

test("le dernier résultat remplace les remarques, y compris par une liste vide, et une ancienne tâche ne peut pas l’écraser", async (t) => {
  let stockee = { runId: 9, remarques: [remarque] };
  const publication: Requete = [/update "scenes".*"relecture"->>'runId' = /, [], (p) => {
    if (p.at(-1) === String(stockee.runId)) stockee = JSON.parse(String(p[0]));
  }];
  const lirePlans: Requete = [/select "uuid" from "plans"/, [[uuidA], [uuidB]]];
  simulerRequetes(t, [lirePlans, publication, lirePlans, publication]);
  const run = { id: 9, options: { sceneId: 4, episodeId: 15 }, projectId: 86, entree: { plans: plansRelus } };
  await db.transaction((tx) => enregistrerRelectureScene(tx, run, { remarques: [] }));
  assert.deepEqual(stockee, { runId: 9, remarques: [] });
  await db.transaction((tx) => enregistrerRelectureScene(tx, { ...run, id: 8 }, { remarques: [remarque] }));
  assert.deepEqual(stockee, { runId: 9, remarques: [] });
});
