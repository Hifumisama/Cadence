import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { getTableColumns } from "drizzle-orm";
import { db } from "../../db";
import { agentConversations, plans } from "../../db/schema";
import { envoyerTourDiscussion, nouvelleDiscussionPlan, ouvrirDiscussionPlan } from "./discussion-plan";

const uuid = "eaf14651-d5c7-49bd-8840-53362d13c72e";
const fil = {
  id: 8, uuid, projectId: 2, portee: "plan", cibleId: 42, profondeur: "discussion",
  messages: [{ role: "user", content: "Comment jouer ce silence ?", at: "2026-12-14T14:00:00Z" }],
};
const ligneFil = Object.keys(getTableColumns(agentConversations)).map((cle) => fil[cle as keyof typeof fil] ?? null);

type Requete = [sql: RegExp, lignes: unknown[][], verifier?: (params: unknown[]) => void];

function simulerRequetes(t: TestContext, requetes: Requete[]) {
  const client = db.$client;
  t.mock.method(client, "begin", (agir: (c: unknown) => unknown) => agir(client));
  t.mock.method(client, "unsafe", (sql: string, params: unknown[]) => {
    const requete = requetes.shift();
    assert.ok(requete, sql);
    const [attendue, lignes, verifier] = requete;
    assert.match(sql, attendue);
    verifier?.(params);
    return Object.assign(Promise.resolve(lignes), { values: async () => lignes });
  });
  t.after(() => assert.equal(requetes.length, 0));
}

const rechercheFil = /from "agent_conversations".*"profondeur" = \$\d/;
const verrouFil = /from "agent_conversations".*for update$/;
const lecturePlan: Requete = [/from "plans"/, [[2]]];
const resolutionCible: Requete = [/from "plans"/, [[42, "Le réveil"]]];
const plan = { id: 42, uuid, projectId: 2, episodeId: 3, titre: "Le réveil", description: "Elle ouvre les yeux.", dureeGenerationSecondes: 6 };
const lignePlan = Object.keys(getTableColumns(plans)).map((cle) => plan[cle as keyof typeof plan] ?? null);

test("la contrainte du fil réunit deux ouvertures concurrentes, puis la réouverture reprend le même fil", async (t) => {
  simulerRequetes(t, [
    lecturePlan, resolutionCible, [rechercheFil, []],
    [/insert into "agent_conversations".*on conflict do nothing/, [], (p) => assert.ok(p.includes("discussion"))],
    [rechercheFil, [ligneFil]],
    lecturePlan, resolutionCible, [rechercheFil, [ligneFil], (p) => assert.deepEqual(p, [2, "plan", "discussion", 42])],
  ]);
  const attendu = { ok: true, conversationUuid: uuid, reprise: true };
  assert.deepEqual(await ouvrirDiscussionPlan(42), attendu);
  assert.deepEqual(await ouvrirDiscussionPlan(42), attendu);
});

test("le tour réserve le fil dans la même transaction que le run et bloque un second envoi", async (t) => {
  simulerRequetes(t, [
    [verrouFil, [ligneFil]], [/from "agent_runs"/, []], [/from "plans"/, [[uuid]]],
    [/from "plans"/, [lignePlan]],
    [/from "jobs".*"numero_rendu" = /, [[9, "test.webm", null, "2026-12-14 14:00:00", "gen", 2, "Un ancien prompt", "Ancienne intention", 7]]],
    [/from "plan_prompt_sections"/, []], [/from "plans"/, []],
    [/from "propositions"/, []], [/from "plan_refs"/, []], [/from "jobs"/, []],
    [/from "assets"/, []], [/from "assets"/, []],
    [/insert into "agent_runs"/, [[19, uuid]], (p) => {
      assert.ok(p.includes("discussion-plan"));
      assert.match(String(p.find((v) => typeof v === "string" && v.includes("historiqueDiscussion"))), /"essai":\{"numero":2,.*"prompt":"Un ancien prompt"/);
      assert.ok(p.some((v) => typeof v === "string" && v.includes('"jobId":9')));
    }],
    [/update "agent_conversations"/, [], (p) => assert.match(String(p[0]), /Comment jouer ce silence.*Avec un geste/s)],
    [verrouFil, [ligneFil]], [/from "agent_runs"/, [[uuid, "discussion-plan", "en_attente", "tour", "Discussion du plan"]]],
  ]);
  assert.deepEqual(await envoyerTourDiscussion(uuid, " Avec un geste ? ", { essaiNumero: 2, montrerEssai: true }), { ok: true, runUuid: uuid });
  const refuse = await envoyerTourDiscussion(uuid, "Un autre message");
  assert.equal(refuse.ok, false);
  if (!refuse.ok) assert.match(refuse.erreur, /tour est déjà en cours/);
});

test("nouvelle discussion reprend l'identité du fil et efface les messages", async (t) => {
  simulerRequetes(t, [
    lecturePlan, resolutionCible, [rechercheFil, [ligneFil]],
    [verrouFil, [ligneFil]], [/from "agent_runs"/, []],
    [/update "agent_conversations"/, [], (p) => assert.equal(p[0], "[]")],
  ]);
  assert.deepEqual(await nouvelleDiscussionPlan(42), { ok: true, conversationUuid: uuid });
});
