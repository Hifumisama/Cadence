import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { resolve } from "node:path";
import { semerStyles } from "./seed-styles";
import * as schema from "./schema";
import { giveBriefEntriesIds } from "../lib/agents/brief-asset-links-db";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL manquant (voir .env.example)");
}

const client = postgres(connectionString, { max: 1 });
const db = drizzle(client, { schema });

await migrate(db, { migrationsFolder: "./db/migrations" });
console.log("Migrations Cadence appliquées.");
console.log(`${await semerStyles(db, resolve(process.env.MEDIA_ROOT ?? "./data"))} styles semés.`);
// ADR 0003 (2026-12-16): an id on every brief entry, assets attached to their entry. Idempotent: nothing to do once done.
const liens = await giveBriefEntriesIds(db);
console.log(`Identifiants du brief : ${liens.briefs} brief(s) complété(s), ${liens.assets} asset(s) rattaché(s).`);
await client.end();
