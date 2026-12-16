import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { getTableColumns } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { db } from "../../db";
import { assets, briefs } from "../../db/schema";
import { enregistrerFicheDeAsset } from "./identity-sheet-db";
import { lireFiche } from "./identity-sheet";
import { AMP } from "./identity-sheet-fixture";

const ligne = (table: PgTable, donnees: Record<string, unknown>) => Object.keys(getTableColumns(table)).map((cle) => donnees[cle] ?? null);
const ligneAsset = ligne(assets, { id: 337, projectId: 88, code: "CHAR_amp", label: "Amp", type: "personnage", description: "Vieille description 15-16 ans.", methodeGeneration: "generation", fichier: "88/CHAR_amp.png", fichierAt: new Date("2026-12-15T10:00:00Z"), valide: true, briefEntreeId: AMP.id });
const ligneBrief = ligne(briefs, { id: 5, projectId: 88, statut: "valide", source: "conversation", contenu: { titre: "Flammes", personnages: [AMP], lieux: [], style: { nom: "CGI", clause: "x" } }, statuts: {}, version: 3 });

function simuler(t: TestContext) {
  const appels: { sql: string; params: unknown[] }[] = [];
  const client = db.$client;
  t.mock.method(client, "begin", (agir: (c: unknown) => unknown) => agir(client));
  t.mock.method(client, "unsafe", (sql: string, params: unknown[]) => {
    appels.push({ sql, params });
    const rep = /^select .* from "assets"/.test(sql) ? [ligneAsset] : /^select .* from "briefs"/.test(sql) ? [ligneBrief] : [];
    return Object.assign(Promise.resolve(rep), { values: async () => rep });
  });
  return appels;
}

test("enregistrer la fiche écrit l'entrée du brief (version + 1), la description et retire la validation, en une transaction", async (t) => {
  const appels = simuler(t);
  const base = lireFiche(AMP);
  const r = await enregistrerFicheDeAsset(337, base, { ...base, cheveux: "Courts, en bataille" });
  assert.deepEqual(r, { ok: true, champs: ["cheveux"], invalidee: true, descriptionReecrite: true });
  const majBrief = appels.find((a) => /^update "briefs"/.test(a.sql))!;
  const contenu = JSON.parse(String(majBrief.params.find((v) => typeof v === "string" && v.includes("personnages"))));
  assert.equal(contenu.personnages[0].visuel.cheveux, "Courts, en bataille");
  assert.ok(majBrief.params.includes(4));
  const majAsset = appels.find((a) => /^update "assets"/.test(a.sql))!;
  assert.ok(majAsset.params.some((v) => typeof v === "string" && /courts, en bataille/.test(v)));
  assert.ok(majAsset.params.includes(false));
});

test("une fiche refusée n'écrit rien", async (t) => {
  const appels = simuler(t);
  const base = lireFiche(AMP);
  const r = await enregistrerFicheDeAsset(337, { ...base, age: "Autre âge" }, { ...base, cheveux: "Courts" });
  assert.equal(r.ok, false);
  assert.equal(appels.filter((a) => /^update /.test(a.sql)).length, 0);
});

test("un changement de jeu écrit le brief seul : l'asset n'est pas touché", async (t) => {
  const appels = simuler(t);
  const base = lireFiche(AMP);
  const r = await enregistrerFicheDeAsset(337, base, { ...base, voix: "Grave." });
  assert.deepEqual(r, { ok: true, champs: ["voix"], invalidee: false, descriptionReecrite: false });
  assert.equal(appels.filter((a) => /^update "assets"/.test(a.sql)).length, 0);
  assert.equal(appels.filter((a) => /^update "briefs"/.test(a.sql)).length, 1);
});
