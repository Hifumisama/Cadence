import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { assets, briefs } from "../../db/schema";
import type { Db } from "../agents/appliers/common";
import { libelleDuBrief } from "../agents/registry";
import type { BriefContenu } from "../agents/types";
import { TYPES_ASSET } from "./assetCode";

/** Short labels of assets (« Nena », not « CHAR_nena_la_ruelle »): the clip's references are matched on them (lib/h3ir/references-clip.ts). */

async function briefDuProjet(db: Db, projectId: number): Promise<BriefContenu | undefined> {
  const [b] = await db.select({ contenu: briefs.contenu }).from(briefs).where(eq(briefs.projectId, projectId));
  return b?.contenu as BriefContenu | undefined;
}

/** The label of an asset about to be created: from the brief entry it is made from, otherwise its code made readable. */
export async function libelleDeCreation(db: Db, projectId: number, asset: { code: string; type: string; briefEntreeId: string | null }): Promise<string> {
  return libelleDuBrief(await briefDuProjet(db, projectId), asset);
}

/** Catch-up for assets created before 2026-12-15 (label NULL or empty): fills it the same way. Only an empty label is written, so a label
 * the user typed never moves; run at each worker start (nothing to do once caught up). Returns the number of assets labelled. */
export async function remplirLibellesManquants(db: Db): Promise<number> {
  const vides = await db
    .select({ id: assets.id, projectId: assets.projectId, code: assets.code, type: assets.type, briefEntreeId: assets.briefEntreeId })
    .from(assets)
    .where(and(or(isNull(assets.label), eq(assets.label, "")), inArray(assets.type, [...TYPES_ASSET])));
  const briefsParProjet = new Map<number, BriefContenu | undefined>();
  for (const a of vides) {
    if (!briefsParProjet.has(a.projectId)) briefsParProjet.set(a.projectId, await briefDuProjet(db, a.projectId));
    const label = libelleDuBrief(briefsParProjet.get(a.projectId), a);
    await db.update(assets).set({ label }).where(and(eq(assets.id, a.id), or(isNull(assets.label), eq(assets.label, ""))));
  }
  return vides.length;
}
