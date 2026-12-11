import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "../../db";
import { briefs, plans, projects } from "../../db/schema";
import { liaisonOuDefaut } from "../clips/clip-link";
import { lireConception } from "../projects/design-db";
import { directionDuStyle } from "../styles/signature";
import type { ContexteChefOperateur } from "./chef-operateur";
import { musiqueDePlan } from "./music";

/** What the director of photography reads besides the clip's brief (lib/h3ir/chef-operateur.ts): the clip's link, the neighbouring clips of its episode
 * in the scenario's order (`plans.ordre`), the project's art direction and its score. `null` if the clip is not of this project. */
export async function chargerContexteChefOperateur(projectId: number, planUuid: string): Promise<ContexteChefOperateur | null> {
  const [plan] = await db
    .select({ id: plans.id, episodeId: plans.episodeId, liaison: plans.liaison })
    .from(plans)
    .where(and(eq(plans.uuid, planUuid), eq(plans.projectId, projectId)));
  if (!plan) return null;

  const memeEpisode = plan.episodeId == null ? isNull(plans.episodeId) : eq(plans.episodeId, plan.episodeId);
  const suite = await db
    .select({ id: plans.id, description: plans.description })
    .from(plans)
    .where(and(eq(plans.projectId, projectId), memeEpisode))
    .orderBy(asc(plans.ordre), asc(plans.id));
  const i = suite.findIndex((p) => p.id === plan.id);

  const [projet] = await db.select({ clauseStyle: projects.clauseStyle, stylePromptImage: projects.stylePromptImage, styleReference: projects.styleReference }).from(projects).where(eq(projects.id, projectId));
  const [brief] = await db.select({ contenu: briefs.contenu }).from(briefs).where(eq(briefs.projectId, projectId));
  const intention = (await lireConception(db, projectId))?.musique?.intention;
  const musique = intention === "aucune" ? null : musiqueDePlan((brief?.contenu as { musique?: unknown } | undefined)?.musique, intention);

  return {
    liaison: liaisonOuDefaut(plan.liaison),
    precedent: i > 0 ? (suite[i - 1]!.description ?? null) : null,
    suivant: i >= 0 && i < suite.length - 1 ? (suite[i + 1]!.description ?? null) : null,
    directionArtistique: directionDuStyle(projet),
    musique,
  };
}
