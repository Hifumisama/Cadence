import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, test } from "node:test";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import postgres from "postgres";
import * as schema from "./schema";
import { creerBaseDeTest } from "../lib/testing/test-db";

// Guards on the migrations (audit of 2026-11-29, phase 0).
//
// 1. The journal: drizzle's migrator only applies a migration whose `when` is LATER than the last one already applied
//    (drizzle-orm/pg-core/dialect.js). The journal's dates are set by hand, one day after the previous one, and have run
//    into the future (0089 = 2026-12-13). A new entry dated `Date.now()` would therefore be skipped IN SILENCE on every existing
//    database, while a fresh database (tests, CI) would play it: the tests would stay green. Rule: a new entry takes the previous
//    `when` + 86 400 000 (one day), never the current date. This test fails as soon as the order is broken.
// 2. Drift: `npm run db:generate` no longer works (snapshots stop at 0012, migrations are written by hand since 0013).
//    Nothing checked that the migrated database matches `db/schema.ts`: the second test compares them column by column.

const DOSSIER = resolve("db/migrations");
type Entree = { idx: number; when: number; tag: string };
const journal = JSON.parse(readFileSync(resolve(DOSSIER, "meta/_journal.json"), "utf8")) as { entries: Entree[] };

test("journal : index continus, un fichier par entrée et une entrée par fichier", () => {
  const fichiers = readdirSync(DOSSIER).filter((f) => f.endsWith(".sql")).map((f) => f.replace(/\.sql$/, "")).sort();
  journal.entries.forEach((e, i) => {
    assert.equal(e.idx, i, `l'entrée ${e.tag} devrait avoir l'index ${i}`);
    assert.equal(Number(e.tag.slice(0, 4)), i, `le fichier de l'entrée ${i} devrait commencer par ${String(i).padStart(4, "0")}`);
  });
  assert.deepEqual([...journal.entries.map((e) => e.tag)].sort(), fichiers, "journal et fichiers .sql ne correspondent pas");
});

test("journal : dates strictement croissantes (sinon la migration est sautée en silence sur une base existante)", () => {
  for (let i = 1; i < journal.entries.length; i++) {
    const avant = journal.entries[i - 1]!;
    const e = journal.entries[i]!;
    assert.ok(
      e.when > avant.when,
      `${e.tag} (${new Date(e.when).toISOString()}) n'est pas postérieure à ${avant.tag} (${new Date(avant.when).toISOString()}) : ` +
        `prendre le « when » précédent + 86400000, jamais la date du jour`,
    );
  }
});

const base = await creerBaseDeTest();
after(async () => {
  await base?.fermer();
  setTimeout(() => process.exit(process.exitCode ?? 0), 50).unref();
});

test("dérive : la base migrée a exactement les tables et colonnes de db/schema.ts", { skip: base ? false : "aucune base PostgreSQL joignable" }, async () => {
  const attendu = new Map<string, Map<string, boolean>>();
  for (const valeur of Object.values(schema)) {
    if (!is(valeur, PgTable)) continue;
    const config = getTableConfig(valeur);
    attendu.set(config.name, new Map(config.columns.map((c) => [c.name, c.notNull])));
  }

  const sql = postgres(base!.url, { max: 1 });
  try {
    const lignes = await sql<{ table_name: string; column_name: string; is_nullable: string }[]>`
      select table_name, column_name, is_nullable from information_schema.columns
      where table_schema = 'public' order by table_name, column_name`;
    const reel = new Map<string, Map<string, boolean>>();
    for (const l of lignes) {
      if (!reel.has(l.table_name)) reel.set(l.table_name, new Map());
      reel.get(l.table_name)!.set(l.column_name, l.is_nullable === "NO");
    }

    const ecarts: string[] = [];
    for (const [table, colonnes] of attendu) {
      const enBase = reel.get(table);
      if (!enBase) {
        ecarts.push(`table absente de la base : ${table}`);
        continue;
      }
      for (const [col, nonNul] of colonnes) {
        if (!enBase.has(col)) ecarts.push(`colonne absente de la base : ${table}.${col}`);
        else if (enBase.get(col) !== nonNul) ecarts.push(`nullabilité différente : ${table}.${col} (schéma ${nonNul ? "NOT NULL" : "NULL"})`);
      }
      for (const col of enBase.keys()) if (!colonnes.has(col)) ecarts.push(`colonne en base absente du schéma : ${table}.${col}`);
    }
    for (const table of reel.keys()) if (!attendu.has(table)) ecarts.push(`table en base absente du schéma : ${table}`);
    assert.deepEqual(ecarts, [], `dérive entre les migrations et db/schema.ts :\n${ecarts.join("\n")}`);
  } finally {
    await sql.end({ timeout: 1 });
  }
});
