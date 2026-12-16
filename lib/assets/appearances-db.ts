import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import { briefs, planRefs, plans } from "../../db/schema";
import { codesEnVoixOff } from "../agents/conversion";
import { calculerAuFilm, type CasePlan } from "./appearances";

/** « Au film » of a character, with the database (rules in appearances.ts): one case per clip of the episode. */
export async function lireAuFilm(
  projectId: number,
  episodeId: number,
  asset: { id: number; code: string; label: string | null; briefEntreeId: string | null },
  perimes: ReadonlySet<number>,
): Promise<CasePlan[]> {
  const lignes = await db
    .select({ planId: plans.id, uuid: plans.uuid, episodeId: plans.episodeId, titre: plans.titre, description: plans.description })
    .from(plans)
    .where(and(eq(plans.projectId, projectId), eq(plans.episodeId, episodeId)))
    .orderBy(asc(plans.ordre), asc(plans.id));
  if (lignes.length === 0) return [];
  const refs = await db
    .select({ planId: planRefs.planId, refId: planRefs.id })
    .from(planRefs)
    .where(and(eq(planRefs.assetId, asset.id), inArray(planRefs.planId, lignes.map((l) => l.planId))));
  const [brief] = await db.select({ contenu: briefs.contenu }).from(briefs).where(eq(briefs.projectId, projectId));
  const personnages = (brief?.contenu as { personnages?: { id?: string; voix?: string }[] } | undefined)?.personnages ?? [];
  const enVoixOff = codesEnVoixOff(personnages, [asset]).has(asset.code);
  return calculerAuFilm(
    lignes.map((l, i) => ({ ...l, position: i + 1 })),
    refs,
    asset,
    enVoixOff,
    perimes,
  );
}

