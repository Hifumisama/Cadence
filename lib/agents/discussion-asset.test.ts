import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { getTableColumns } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { db } from "../../db";
import { agentConversations, assets, briefs } from "../../db/schema";
import { accepterCarteAsset, envoyerTourAsset, enregistrerTourAsset, refuserCarteAsset, type CarteAsset } from "./discussion-asset";
import type { DemandeGeneration } from "../assets/asset-generation";

const uuid = "eaf14651-d5c7-49bd-8840-53362d13c72e";
const carteId = "0d3f7e5e-6ec4-4e0b-a4f0-0cf2a8e0a111";
const essaiUuid = "7c2d3a9e-2a5e-4d5b-9c1e-1b6a7a8f9e10";
const ligne = (table: PgTable, donnees: Record<string, unknown>) => Object.keys(getTableColumns(table)).map((cle) => donnees[cle] ?? null);

const ID_AMP = "88000000-0000-4000-8000-000000000337";
const contenuBrief = {
  titre: "Pirates", personnages: [{ id: ID_AMP, nom: "Amp", role: "Mécano", reconnaissable: "écusson", age: "adolescente, 15 ans", apparence: "yeux exorbités, sourire carnassier permanent" }],
  lieux: [], style: { nom: "CGI", clause: "Final Fantasy CGI film still" },
};
const ligneAsset = (promptGeneration = "A cinematic sheet of a young pirate.") => ligne(assets, {
  id: 337, projectId: 88, code: "CHAR_amp", label: "Amp", type: "personnage", description: "Une mécano de quinze ans.", promptGeneration,
  methodeGeneration: "generation", fichier: "88/CHAR_amp.png", fichierAt: new Date("2026-12-15T10:00:00Z"), valide: false, briefEntreeId: ID_AMP,
});
const ligneBrief = ligne(briefs, { id: 5, projectId: 88, statut: "valide", source: "conversation", contenu: contenuBrief, statuts: {}, version: 3 });

const observe = { prompt: "A cinematic sheet of a young pirate.", dernierEssaiId: 12, brief: { age: "adolescente, 15 ans", apparence: "yeux exorbités, sourire carnassier permanent", gestuelle: "", reconnaissable: "écusson" } };
const carte = (extra: Partial<CarteAsset> = {}): CarteAsset => ({
  id: carteId, etat: "proposee", observe, essaiNumero: 3,
  prompt: "A photoreal production plate of a young pirate mechanic.", raisonPrompt: "Retire « animated ».", methode: "generation", base: null,
  brief: [
    { champ: "age", valeur: "Une vingtaine d'années", raison: "Moins enfantin." },
    { champ: "apparence", valeur: "Traits fins, regard franc", raison: "Une attitude n'est pas un visage." },
  ],
  ...extra,
});
const ligneFil = (cartes: CarteAsset[] = [], messages: unknown[] = []) => ligne(agentConversations, {
  id: 8, uuid, projectId: 88, portee: "asset", cibleId: 337, profondeur: "discussion", messages, cartesDiscussion: cartes,
});

type Appel = { sql: string; params: unknown[] };
type Regle = [re: RegExp, lignes: unknown[][]];

/** Answers by the table a query reads (the number of queries of the registry's input is not what is tested here). */
function simuler(t: TestContext, regles: Regle[]) {
  const appels: Appel[] = [];
  const client = db.$client;
  t.mock.method(client, "begin", (agir: (c: unknown) => unknown) => agir(client));
  t.mock.method(client, "unsafe", (sql: string, params: unknown[]) => {
    appels.push({ sql, params });
    const regle = regles.find(([re]) => re.test(sql));
    assert.ok(regle, `requête non prévue : ${sql}`);
    return Object.assign(Promise.resolve(regle[1]), { values: async () => regle[1] });
  });
  return appels;
}

const lecturesCommunes: Regle[] = [
  [/^select max\(/, [[12]]],
  [/from "briefs"/, [ligneBrief]],
];

test("un tour envoie à l'artiste l'image de l'essai regardé, le prompt, l'entrée du brief et la clause de style", async (t) => {
  const appels = simuler(t, [
    [/^select max\(/, [[12]]],
    [/from "agent_conversations"/, [ligneFil()]],
    [/from "agent_runs"/, []],
    [/^select "code", "description" from "assets"/, []],
    [/from "plan_refs"/, []],
    [/from "projects"/, [["Final Fantasy CGI film still", "A long image prompt", null]]],
    [/from "asset_generations"/, [[11, essaiUuid, "generation", "termine", null, "A cinematic sheet of a young pirate.", "11.png", new Date("2026-12-15T10:00:00Z")]]],
    [/from "assets"/, [ligneAsset()]],
    ...lecturesCommunes,
    [/insert into "agent_runs"/, [[19, uuid]]],
    [/update "agent_conversations"/, []],
  ]);
  const r = await envoyerTourAsset(uuid, " Pourquoi ressort-elle en dessin animé ? ", essaiUuid);
  assert.deepEqual(r, { ok: true, runUuid: uuid });
  const insertion = appels.find((a) => /insert into "agent_runs"/.test(a.sql))!;
  assert.ok(insertion.params.includes("discussion-asset"));
  const entree = JSON.parse(String(insertion.params.find((v) => typeof v === "string" && v.includes("historiqueDiscussion"))));
  assert.equal(entree.message, "Pourquoi ressort-elle en dessin animé ?");
  assert.deepEqual(entree.image, { fichier: "generations/337/11.png" });
  assert.equal(entree.asset.promptActuel, "A cinematic sheet of a young pirate.");
  assert.equal(entree.detailsDuBrief.section, "personnages");
  assert.equal(entree.detailsDuBrief.entree.apparence, "yeux exorbités, sourire carnassier permanent");
  assert.equal(entree.clauseStyleDuProjet, "Final Fantasy CGI film still");
  assert.equal(entree.essaiRegarde.numero, 1);
  assert.deepEqual(entree.baseEdition, { essai: essaiUuid });
  assert.deepEqual(entree.champsBrief.champs.age, "adolescente, 15 ans");
  assert.equal(entree.consigne, undefined);
  const options = JSON.parse(String(insertion.params.find((v) => typeof v === "string" && v.includes("contexteDiscussion"))));
  assert.deepEqual(options.observe, observe);
});

test("écrire au lieu d'accepter refuse la carte ouverte, et l'artiste le lit dans l'historique", async (t) => {
  const message = { role: "assistant", content: "Voilà ma proposition.", at: "2026-12-15T10:00:00Z", discussion: { contexte: { sources: [], omissions: [] }, carteId } };
  const appels = simuler(t, [
    [/^select max\(/, [[12]]],
    [/from "agent_conversations"/, [ligneFil([carte()], [message])]],
    [/from "agent_runs"/, []],
    [/^select "code", "description" from "assets"/, []],
    [/from "plan_refs"/, []],
    [/from "projects"/, [["Final Fantasy CGI film still", "A long image prompt", null]]],
    [/from "asset_generations"/, []],
    [/from "assets"/, [ligneAsset()]],
    ...lecturesCommunes,
    [/insert into "agent_runs"/, [[19, uuid]]],
    [/update "agent_conversations"/, []],
  ]);
  const r = await envoyerTourAsset(uuid, "Non, garde les cheveux courts.", null);
  assert.equal(r.ok, true);
  const insertion = appels.find((a) => /insert into "agent_runs"/.test(a.sql))!;
  const entree = JSON.parse(String(insertion.params.find((v) => typeof v === "string" && v.includes("historiqueDiscussion"))));
  assert.equal(entree.historiqueDiscussion.at(-1).carte.etat, "refusee");
  const maj = appels.find((a) => /update "agent_conversations"/.test(a.sql))!;
  const cartes = maj.params.map((v) => { try { return JSON.parse(String(v)); } catch { return null; } }).find((v) => Array.isArray(v) && v[0]?.etat) as CarteAsset[];
  assert.deepEqual(cartes.map((c) => c.etat), ["refusee"]);
});

test("un essai sans image ne se regarde pas", async (t) => {
  simuler(t, [
    [/from "agent_conversations"/, [ligneFil()]],
    [/from "agent_runs"/, []],
    [/^select "code", "description" from "assets"/, []],
    [/from "plan_refs"/, []],
    [/from "projects"/, [["x", "y", null]]],
    [/from "asset_generations"/, [[11, essaiUuid, "generation", "echoue", null, "", null, new Date()]]],
    [/from "assets"/, [ligneAsset()]],
    ...lecturesCommunes,
  ]);
  const r = await envoyerTourAsset(uuid, "Regarde", essaiUuid);
  assert.equal(r.ok, false);
});

test("le tour reçu devient une réponse et une carte proposée, qui remplace la précédente", async (t) => {
  const ancienne = carte({ id: "11111111-1111-4111-8111-111111111111" });
  const appels = simuler(t, [[/from "agent_conversations"/, [ligneFil([ancienne])]], [/update "agent_conversations"/, []]]);
  const sortie = { reponse: "« animated » tire vers le dessin animé.", carte: { prompt: { valeur: "A photoreal plate.", raison: "Retire animated." }, methode: "generation", brief: { age: { valeur: "Une vingtaine d'années", raison: "Moins enfantin." } } } };
  const entree = { asset: { promptActuel: "x" }, champsBrief: { section: "personnages", champs: { age: "15 ans" } }, baseEdition: null };
  await db.transaction((tx) => enregistrerTourAsset(tx, { uuid: carteId, conversationId: 8, entree, options: { contexteDiscussion: { sources: [], omissions: [], essaiNumero: 1 }, observe } }, sortie));
  const maj = appels.find((a) => /update "agent_conversations"/.test(a.sql))!;
  const cartes = JSON.parse(String(maj.params[1])) as CarteAsset[];
  assert.deepEqual(cartes.map((c) => c.etat), ["remplacee", "proposee"]);
  assert.equal(cartes[1]!.id, carteId);
  assert.deepEqual(cartes[1]!.brief, [{ champ: "age", valeur: "Une vingtaine d'années", raison: "Moins enfantin." }]);
  assert.equal(JSON.parse(String(maj.params[0])).at(-1).discussion.carteId, carteId);
});

function accepter(t: TestContext, cartes: CarteAsset[], opts: { dernier?: number; asset?: unknown[] } = {}) {
  const demandes: DemandeGeneration[] = [];
  const appels = simuler(t, [
    [/from "agent_conversations"/, [ligneFil(cartes)]],
    [/from "agent_runs"/, []],
    [/^select max\(/, [[opts.dernier ?? 12]]],
    [/from "assets"/, [opts.asset ?? ligneAsset()]],
    [/from "briefs"/, [ligneBrief]],
    [/update "assets"/, []],
    [/update "briefs"/, []],
    [/update "agent_conversations"/, []],
  ]);
  const poser = async (_id: number, demande: DemandeGeneration) => { demandes.push(demande); return { ok: true as const, position: 1 }; };
  const copierBase = async () => "copie.png";
  return { appels, demandes, deps: { poser, copierBase } };
}

test("accepter remplace le prompt de l'asset, n'écrit que les corrections cochées et pose un essai en génération", async (t) => {
  const { appels, demandes, deps } = accepter(t, [carte()]);
  const r = await accepterCarteAsset(uuid, carteId, ["age"], deps);
  assert.ok(r.ok);
  assert.equal(r.ok && r.carte.etat, "acceptee");
  const assetMaj = appels.find((a) => /update "assets"/.test(a.sql))!;
  assert.ok(assetMaj.params.includes("A photoreal production plate of a young pirate mechanic."));
  const briefMaj = appels.find((a) => /update "briefs"/.test(a.sql))!;
  const contenu = JSON.parse(String(briefMaj.params.find((v) => typeof v === "string" && v.includes("personnages"))));
  assert.equal(contenu.personnages[0].age, "Une vingtaine d'années");
  assert.equal(contenu.personnages[0].apparence, "yeux exorbités, sourire carnassier permanent", "le champ décoché ne bouge pas");
  assert.equal(contenu.titre, "Pirates");
  assert.equal(demandes.length, 1);
  assert.equal(demandes[0]!.mode, "texte");
  assert.equal(demandes[0]!.prompt, "A photoreal production plate of a young pirate mechanic.");
  const conv = appels.find((a) => /update "agent_conversations"/.test(a.sql))!;
  assert.equal((JSON.parse(String(conv.params[0])) as CarteAsset[])[0]!.etat, "acceptee");
});

test("accepter une retouche lance l'essai en édition sur une copie de l'image et laisse le prompt de l'asset", async (t) => {
  const { appels, demandes, deps } = accepter(t, [carte({ methode: "edition", base: essaiUuid, brief: [] })]);
  assert.ok((await accepterCarteAsset(uuid, carteId, [], deps)).ok);
  assert.equal(appels.some((a) => /update "assets"|update "briefs"/.test(a.sql)), false);
  assert.equal(demandes[0]!.mode, "images");
  assert.deepEqual(demandes[0]!.sources, [{ origine: "import", fichier: "copie.png" }]);
});

test("une carte périmée ne s'applique pas : un autre essai ou un autre prompt entre-temps", async (t) => {
  for (const [dernier, asset] of [[13, ligneAsset()], [12, ligneAsset("Un prompt réécrit à la main.")]] as const) {
    const { appels, demandes, deps } = accepter(t, [carte()], { dernier, asset });
    const r = await accepterCarteAsset(uuid, carteId, ["age"], deps);
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.erreur, /a changé/);
    assert.equal(demandes.length, 0);
    assert.equal(appels.some((a) => /update "assets"|update "briefs"/.test(a.sql)), false);
    assert.equal((JSON.parse(String(appels.find((a) => /update "agent_conversations"/.test(a.sql))!.params[0])) as CarteAsset[])[0]!.etat, "perimee");
    t.mock.restoreAll();
  }
});

test("une carte remplacée ou refusée ne s'applique pas, une carte acceptée ne relance rien", async (t) => {
  for (const etat of ["remplacee", "refusee", "acceptee"] as const) {
    const { demandes, deps } = accepter(t, [carte({ etat })]);
    const r = await accepterCarteAsset(uuid, carteId, ["age"], deps);
    assert.equal(r.ok, etat === "acceptee");
    assert.equal(demandes.length, 0);
    t.mock.restoreAll();
  }
});

test("la file pleine refuse l'acceptation (la transaction est abandonnée)", async (t) => {
  const { deps } = accepter(t, [carte()]);
  const r = await accepterCarteAsset(uuid, carteId, ["age"], { ...deps, poser: async () => ({ ok: false as const, erreur: "La file est pleine (30 images en attente)." }) });
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.erreur, /file est pleine/);
});

test("refuser ferme la carte sans rien écrire d'autre", async (t) => {
  const appels = simuler(t, [[/from "agent_conversations"/, [ligneFil([carte()])]], [/update "agent_conversations"/, []]]);
  const r = await refuserCarteAsset(uuid, carteId);
  assert.ok(r.ok && r.carte.etat === "refusee");
  assert.equal(appels.length, 2);
});
