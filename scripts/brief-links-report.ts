import "dotenv/config";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "../db";
import { assets, briefs, projects } from "../db/schema";
import { findBriefEntry } from "../lib/agents/brief-entry-ids";

/** Report of the links between assets and brief entries (ADR 0003): per project, the character, set, object and effect assets with their
 * entry, and those left without one (made by hand, a state, a power, or a tie the migration did not guess). Read only.
 *
 *   npx tsx scripts/brief-links-report.ts [--project 88]
 */

const TYPES = ["personnage", "decor", "prop", "vfx"];
const i = process.argv.indexOf("--project");
const only = i >= 0 ? Number(process.argv[i + 1]) : null;

const rows = await db
  .select({ projectId: assets.projectId, projet: projects.nom, code: assets.code, label: assets.label, type: assets.type, deriveDeId: assets.deriveDeId, briefEntreeId: assets.briefEntreeId })
  .from(assets)
  .innerJoin(projects, eq(projects.id, assets.projectId))
  .where(only ? and(inArray(assets.type, TYPES), eq(assets.projectId, only)) : inArray(assets.type, TYPES))
  .orderBy(asc(assets.projectId), asc(assets.code));
const contenus = new Map((await db.select({ projectId: briefs.projectId, contenu: briefs.contenu }).from(briefs)).map((b) => [b.projectId, b.contenu]));

let linked = 0;
let unlinked = 0;
let dangling = 0;
const byProject = new Map<number, typeof rows>();
for (const r of rows) byProject.set(r.projectId, [...(byProject.get(r.projectId) ?? []), r]);
for (const [projectId, list] of byProject) {
  const contenu = contenus.get(projectId);
  const lines: string[] = [];
  let ok = 0;
  for (const a of list) {
    const entry = findBriefEntry(contenu, a);
    if (entry) {
      ok += 1;
      if (only) lines.push(`  ✓ ${a.code} (« ${a.label ?? ""} ») → ${entry.section}[${entry.index}] « ${String(entry.entree.nom ?? "")} »`);
      continue;
    }
    const why = a.briefEntreeId ? "entrée disparue du brief" : a.deriveDeId != null ? "état dérivé" : contenu ? "sans entrée" : "projet sans brief";
    if (a.briefEntreeId) dangling += 1;
    lines.push(`  · ${a.code} (« ${a.label ?? ""} », ${a.type}) : ${why}`);
  }
  linked += ok;
  unlinked += list.length - ok;
  console.log(`Projet ${projectId} « ${list[0]!.projet} » : ${ok}/${list.length} rattaché(s)`);
  for (const l of lines) console.log(l);
}
console.log(`\nTotal : ${linked} asset(s) rattaché(s), ${unlinked} sans entrée (dont ${dangling} dont l'entrée a quitté le brief), ${byProject.size} projet(s).`);
await db.$client.end();
