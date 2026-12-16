import { and, eq, inArray, isNull } from "drizzle-orm";
import { assets, briefs } from "../../db/schema";
import type { Db } from "./appliers/common";
import { linksToStore } from "./brief-asset-links";
import { withEntryIds } from "./brief-entry-ids";

/** The links between assets and brief entries, with the database (rules in brief-asset-links.ts and brief-entry-ids.ts). */

const TYPES_WITH_ENTRY = ["personnage", "decor", "prop", "vfx"];

/** After a write of the project's brief: the assets still without an entry are attached to the entry they were made from, when it is clear
 * (`linksToStore`). The links already stored are never changed. Returns the number of assets attached. */
export async function attachAssetsToBrief(db: Db, projectId: number): Promise<number> {
  const [brief] = await db.select({ contenu: briefs.contenu }).from(briefs).where(eq(briefs.projectId, projectId));
  if (!brief) return 0;
  const rows = await db
    .select({ id: assets.id, code: assets.code, type: assets.type, label: assets.label, deriveDeId: assets.deriveDeId, briefEntreeId: assets.briefEntreeId })
    .from(assets)
    .where(and(eq(assets.projectId, projectId), inArray(assets.type, TYPES_WITH_ENTRY)));
  if (!rows.some((a) => a.briefEntreeId == null)) return 0;
  const links = linksToStore(brief.contenu, rows);
  for (const [assetId, entryId] of links) {
    await db.update(assets).set({ briefEntreeId: entryId }).where(and(eq(assets.id, assetId), isNull(assets.briefEntreeId)));
  }
  return links.size;
}

/** The one-time step of 2026-12-16 (ADR 0003), idempotent, run by `npm run db:migrate` after the SQL migrations: an id for every entry of
 * every stored brief (the content is otherwise unchanged; no new version), then the assets attached to them. Re-running it changes nothing
 * that is already set. */
export async function giveBriefEntriesIds(db: Db): Promise<{ briefs: number; assets: number }> {
  const all = await db.select({ id: briefs.id, projectId: briefs.projectId, contenu: briefs.contenu }).from(briefs);
  let changed = 0;
  let attached = 0;
  for (const b of all) {
    const contenu = withEntryIds(b.contenu);
    if (contenu !== b.contenu) {
      await db.update(briefs).set({ contenu }).where(eq(briefs.id, b.id));
      changed += 1;
    }
    attached += await attachAssetsToBrief(db, b.projectId);
  }
  return { briefs: changed, assets: attached };
}
