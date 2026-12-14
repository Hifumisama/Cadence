import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { getTableColumns } from "drizzle-orm";
import { join, relative, resolve } from "node:path";
import { db } from "../../db";
import { agentConversations, demandes, plans } from "../../db/schema";
import { accepterCarteDiscussion, envoyerTourDiscussion, lireDiscussionPlan, lireSourcePlancheDiscussion, lireSuiviCarteDiscussion, nouvelleDiscussionPlan, ouvrirDiscussionPlan } from "./discussion-plan";
import type { CarteDiscussion } from "./discussion-card";
import { genererReecriturePlan } from "./service-clips";
import { MEDIA_ROOT } from "../media";

const uuid = "eaf14651-d5c7-49bd-8840-53362d13c72e";
const fil = {
  id: 8, uuid, projectId: 2, portee: "plan", cibleId: 42, profondeur: "discussion",
  messages: [{ role: "user", content: "Comment jouer ce silence ?", at: "2026-12-14T14:00:00Z" }], cartesDiscussion: [],
};
const versLigneFil = (cartesDiscussion: CarteDiscussion[], messages: unknown[] = fil.messages) => Object.keys(getTableColumns(agentConversations))
  .map((cle) => ({ ...fil, cartesDiscussion, messages })[cle as keyof typeof fil] ?? null);
const ligneFil = versLigneFil([]);
const ligneDemande = (donnees: Partial<typeof demandes.$inferSelect>) => Object.keys(getTableColumns(demandes)).map((cle) => donnees[cle as keyof typeof donnees] ?? null);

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
const plan = { id: 42, uuid, projectId: 2, episodeId: 3, ordre: 4, titre: "Le réveil", description: "Elle ouvre les yeux.", dureeGenerationSecondes: 6 };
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
    [/from "propositions"/, []], [/from "plan_refs"/, [
      ["picture", 1, 21, "Au premier plan", null, "CHAR_avril", "personnage"],
      ["audio", 1, 22, null, null, "VOIX_avril", "voix"],
    ]], [/from "jobs"/, []],
    [/from "assets"/, [
      [21, "CHAR_avril", "Avril à la clinique", "personnage", "Amnésique après le choc.", null, null],
      [22, "VOIX_avril", "Voix d’Avril", "voix", "Elle parle bas.", null, null],
      [23, "DEC_clinique", "Clinique", "decor", "Un couloir blanc.", null, null],
      ...Array.from({ length: 60 }, (_, i) => [100 + i, `PROP_${i}`, null, "prop", null, null, null]),
    ]],
    [/from "plan_refs".*join "plans".*"episode_id"/, [
      ...Array.from({ length: 5 }, (_, i) => [21, `voisin-${i}`, `Plan ${i + 1}`, i + 5]),
      [23, "debut", "Arrivée à la clinique", 0],
    ], (p) => assert.deepEqual(p, [3, 2, 42])],
    [/"plan_id".*from "montage_entrees".*"episode_id"/, [[0, 5]], (p) => assert.deepEqual(p, [42, 3])],
    [/insert into "agent_runs"/, [[19, uuid]], (p) => {
      assert.ok(p.includes("discussion-plan"));
      assert.match(String(p.find((v) => typeof v === "string" && v.includes("historiqueDiscussion"))), /"essai":\{"numero":2,.*"prompt":"Un ancien prompt"/);
      assert.ok(p.some((v) => typeof v === "string" && v.includes('"jobId":9')));
      assert.ok(p.some((v) => typeof v === "string" && v.includes('"montage":{"initialise":true,"nbEntreesPlan":0}')));
      assert.ok(p.some((v) => typeof v === "string" && v.includes("Montage · 0 entrée")));
      const e = JSON.parse(String(p.find((v) => typeof v === "string" && v.includes('"historiqueDiscussion"'))));
      assert.equal(e.references[0].type, "picture");
      assert.equal(e.references[0].nom, "Avril à la clinique");
      assert.equal(e.references[0].nbAutresUsages, 5);
      assert.deepEqual(e.references[0].autresUsages.map((u: { uuid: string }) => u.uuid), ["voisin-0", "voisin-1", "voisin-2", "voisin-3"]);
      assert.equal(e.references[1].nom, "Voix d’Avril");
      assert.equal(e.registre.length, 60);
      assert.deepEqual(e.registre[1].autresUsages, [{ uuid: "debut", titre: "Arrivée à la clinique" }]);
      assert.ok(p.some((v) => typeof v === "string" && v.includes("Usages limités à 4")));
      assert.ok(p.some((v) => typeof v === "string" && v.includes("Registre limité à 60")));
    }],
    [/update "agent_conversations"/, [], (p) => {
      assert.match(String(p[0]), /Comment jouer ce silence.*Avec un geste/s);
      assert.deepEqual(JSON.parse(String(p[0])).at(-1).essaiMontre, { renduId: 9, numero: 2, maxVignettes: 15 });
      assert.doesNotMatch(String(p[0]), /test\.webm|imageBase64/);
    }],
    [verrouFil, [ligneFil]], [/from "agent_runs"/, [[uuid, "discussion-plan", "en_attente", "tour", "Discussion du plan"]]],
  ]);
  assert.deepEqual(await envoyerTourDiscussion(uuid, " Avec un geste ? ", { essaiNumero: 2, montrerEssai: true }), { ok: true, runUuid: uuid });
  const refuse = await envoyerTourDiscussion(uuid, "Un autre message");
  assert.equal(refuse.ok, false);
  if (!refuse.ok) assert.match(refuse.erreur, /tour est déjà en cours/);
});

test("nouvelle discussion reprend l'identité du fil et efface les messages", async (t) => {
  const acceptee: CarteDiscussion = { ...carte, etat: "acceptee", demandeId: 7 };
  const avecCarte = versLigneFil([acceptee]);
  simulerRequetes(t, [
    lecturePlan, resolutionCible, [rechercheFil, [avecCarte]],
    [verrouFil, [avecCarte]], [/from "agent_runs"/, []],
    [/update "agent_conversations"/, [], (p) => {
      assert.equal(p[0], "[]");
      assert.deepEqual(JSON.parse(String(p[1])), [acceptee]);
    }],
  ]);
  assert.deepEqual(await nouvelleDiscussionPlan(42), { ok: true, conversationUuid: uuid });
});

const isolationLecture: Requete = [/set transaction .*repeatable read.*read only/i, []];

test("la réouverture relie les vignettes des anciens tours à leurs essais et signale un essai retiré", async (t) => {
  const actuel = { renduId: 8, numero: 3, maxVignettes: 15 };
  const messages = [
    { role: "user", content: "Comment jouer ce silence ?", at: "2026-12-14T14:00:00Z" },
    { role: "assistant", content: "Fais durer le regard.", at: "2026-12-14T14:00:05Z" },
    { role: "user", content: "Regarde cet essai aussi.", at: "2026-12-14T14:00:10Z", essaiMontre: actuel },
    { role: "user", content: "Et sans les images ?", at: "2026-12-14T14:00:50Z", essaiMontre: null },
  ];
  simulerRequetes(t, [
    isolationLecture,
    [/from "agent_conversations".*"uuid" = /, [versLigneFil([], messages)]],
    [/from "agent_runs".*order by.*limit/, [
      ["termine", null, null, null, null], ["termine", null, 8, 3, 15], ["termine", null, 7, 2, 15],
    ], (p) => assert.equal(p.at(-1), 3)],
    [/from "jobs".*"plan_id".*"id" in /, [[8]]],
  ]);
  const vue = await lireDiscussionPlan(uuid);
  assert.deepEqual(vue?.messages[0]?.essaiMontre, { renduId: 7, numero: 2, maxVignettes: 15 });
  assert.equal(vue?.messages[0]?.essaiRetire, true);
  assert.equal(vue?.messages[1]?.essaiMontre, undefined);
  assert.deepEqual(vue?.messages[2]?.essaiMontre, actuel);
  assert.equal(vue?.messages[2]?.essaiRetire, undefined);
  assert.equal(vue?.messages[3]?.essaiMontre, null);
});

test("la source de la planche doit appartenir à un message du fil courant et au plan", async (t) => {
  const message = { ...fil.messages[0], essaiMontre: { renduId: 9, numero: 2, maxVignettes: 15 } };
  simulerRequetes(t, [
    isolationLecture, [/from "agent_conversations"/, [versLigneFil([], [message])]],
    [/from "agent_runs"/, [["termine", null, 9, 2, 15]]],
    [/from "jobs".*"plan_id"/, [["plans/42/essai-2.mp4"]], (p) => assert.deepEqual(p, [9, 42, "termine"])],
    isolationLecture, [/from "agent_conversations"/, [versLigneFil([], [])]],
  ]);
  assert.deepEqual(await lireSourcePlancheDiscussion(uuid, 9), { cheminSortie: "plans/42/essai-2.mp4", maxVignettes: 15 });
  assert.equal(await lireSourcePlancheDiscussion(uuid, 9), null);
});

const carte: CarteDiscussion = {
  id: uuid, etat: "proposee", essaiNumero: 2, decisions: { dureeSecondes: 8 }, raisons: { dureeSecondes: "Laisser un silence." },
  observe: { intention: plan.description, duree: 6, references: [], creativite: "balanced" },
};

test("l’acceptation verrouille le plan, marque la carte périmée et refuse le clic suivant", async (t) => {
  simulerRequetes(t, [
    [verrouFil, [versLigneFil([carte])]], [/from "agent_runs"/, []], [/from "plans".*for update$/, [[plan.description, 7, null]]],
    [/from "plan_refs".*for update of "plan_refs"$/, []],
    [/update "agent_conversations"/, [], (p) => assert.match(String(p[0]), /"etat":"perimee"/)],
    [verrouFil, [versLigneFil([{ ...carte, etat: "perimee", erreur: "Le plan a changé." }])]],
  ]);
  for (let i = 0; i < 2; i++) {
    const r = await accepterCarteDiscussion(uuid, carte.id);
    assert.ok(!r.ok && r.erreur.includes("Le plan a changé"));
  }
});

test("l’acceptation vide le fil et ne garde que la carte suivie, un double clic ne vide pas la discussion suivante", async (t) => {
  const acceptee: CarteDiscussion = { ...carte, etat: "acceptee", erreur: undefined, demandeId: 7 };
  simulerRequetes(t, [
    [verrouFil, [versLigneFil([{ ...carte, id: "ancienne", etat: "remplacee" }, carte])]], [/from "agent_runs"/, []],
    [/from "plans".*for update$/, [[plan.description, 6, null]]],
    [/from "plan_refs".*for update/, []],
    [/from "agent_conversations".*"uuid" = /, [ligneFil]], [/pg_advisory_xact_lock/, []], [/from "demandes"/, []],
    [/insert into "demandes"/, [[7, uuid]], (p) => {
      const etapes = p.map(String).find((v) => v.includes('"cle":"agent"'));
      assert.deepEqual(JSON.parse(etapes!).map((e: { statut: string }) => e.statut), ["fait", "a_venir", "a_venir"]);
      const contexte = p.map(String).find((v) => v.includes('"decisionsARecompiler"'));
      assert.deepEqual(JSON.parse(contexte!).decisionsARecompiler, carte.decisions);
      assert.match(contexte!, /Laisser un silence/);
    }],
    [/update "agent_conversations"/, [], (p) => {
      assert.equal(p[0], "[]");
      assert.deepEqual(JSON.parse(String(p[1])), [JSON.parse(JSON.stringify(acceptee))]);
    }],
    [verrouFil, [versLigneFil([acceptee])]], [/from "demandes"/, []],
  ]);
  assert.deepEqual(await accepterCarteDiscussion(uuid, carte.id), { ok: true, carte: acceptee });
  assert.deepEqual(await accepterCarteDiscussion(uuid, carte.id), { ok: true, carte: acceptee });
});

test("un échec reste visible sur le plan, et sa reprise garde la nouvelle discussion", async (t) => {
  const acceptee: CarteDiscussion = { ...carte, etat: "acceptee", demandeId: 7 };
  const demande = ligneDemande({ id: 7, statut: "echoue", erreur: "Réécriture échouée", contexte: {} });
  simulerRequetes(t, [
    [/from "agent_conversations".*"cible_id" = /, [[uuid, [acceptee]]]], [/from "demandes"/, [demande]],
    [verrouFil, [versLigneFil([acceptee])]], [/from "demandes"/, [demande]],
    [/from "plans".*for update$/, [[plan.description, 6, null]]], [/from "plan_refs".*for update/, []],
    [/from "agent_conversations".*"uuid" = /, [ligneFil]], [/pg_advisory_xact_lock/, []], [/from "demandes"/, []],
    [/insert into "demandes"/, [[11, uuid]]],
    [/update "agent_conversations" set "cartes_discussion"/, [], (p) => assert.equal(JSON.parse(String(p[0]))[0].demandeId, 11)],
  ]);
  const suivi = await lireSuiviCarteDiscussion(42);
  assert.equal(suivi?.etat, "echec");
  assert.equal(suivi?.erreur, "Réécriture échouée");
  assert.deepEqual(await accepterCarteDiscussion(uuid, carte.id), { ok: true, carte: { ...acceptee, demandeId: 11, erreur: undefined } });
});

test("un tour en cours bloque l’acceptation avant tout changement du fil", async (t) => {
  simulerRequetes(t, [
    [verrouFil, [versLigneFil([carte])]], [/from "agent_runs"/, [[uuid, "discussion-plan", "en_cours", "tour", "Discussion du plan"]]],
  ]);
  const r = await accepterCarteDiscussion(uuid, carte.id);
  assert.ok(!r.ok && r.erreur.includes("tour est déjà en cours"));
});

test("le chef opérateur reçoit les décisions de la carte, même si la discussion concernait un ancien essai", async (t) => {
  const courte = [...ligneFil];
  courte[5] = "courte";
  const fichier = relative(join(MEDIA_ROOT, "assets"), resolve("package.json"));
  const decisions = {
    description: "Avril ouvre les yeux et laisse son regard errer avant de fixer la porte.",
    dureeSecondes: 8, references: { ajouter: ["LOC_clinique"], retirer: ["LOC_chambre"] }, reglages: { creativite: "extreme" },
  };
  simulerRequetes(t, [
    [/from "agent_conversations"/, [courte]], [/from "agent_runs"/, []],
    [/from "plans"/, [[uuid]]], [/from "plans"/, [[42]]], [/from "plan_refs"/, [["picture", "LOC_chambre", fichier]]],
    [/from "assets"/, [["LOC_clinique", "decor", fichier]]],
    [/from "propositions"/, []], [/update "propositions"/, []], [/insert into "propositions"/, [[71]]], [/update "agent_conversations"/, []],
    [/insert into "agent_runs"/, [[19, uuid]], (p) => {
      assert.equal(p[0], "plan-h3ir");
      const e = JSON.parse(String(p.find((v) => typeof v === "string" && v.includes('"planUuid"'))));
      assert.deepEqual(e, { planUuid: uuid, shots: null, creativity: null, description: decisions.description, dureeSecondes: 8, references: decisions.references, reglagesPlan: decisions.reglages });
    }],
    [/update "propositions"/, []], [/from "propositions"/, [[uuid]]],
  ]);
  const r = await db.transaction((tx) => genererReecriturePlan(uuid, { consigne: "Carte d’intention", decisions, depuisCarte: true, depuisNumero: 2, demandeId: 7 }, tx));
  assert.deepEqual(r, { ok: true, propositionUuid: uuid, runUuid: uuid });
});
