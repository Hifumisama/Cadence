import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { agentRuns, episodes, plans, scenes } from "../../db/schema";
import type { Tx } from "../clips/clip-order";
import { liaisonOuDefaut } from "../clips/clip-link";
import { sansEtatDeFin } from "../clips/intent";
import { blocsDeLecture } from "../clips/intent-reading";
import { BUT_RELECTURE_SCENE, remarquesValides, SKILL_RELECTURE_SCENE, type EntreeRelectureScene } from "./scene-review";
import { creerRun } from "./runs";
import { ERR } from "./service-shared";
import { traitementDeScene } from "./treatment";
import type { Resultat } from "./types";

const champsScene = { id: scenes.id, titre: scenes.titre, fonction: scenes.fonction, traitement: scenes.traitement };
type SceneLue = Pick<typeof scenes.$inferSelect, keyof typeof champsScene>;

function resumerScene(scene: SceneLue) {
  const traitement = traitementDeScene(scene.traitement);
  return {
    titre: scene.titre,
    fonction: scene.fonction?.trim() || traitement?.intention || null,
    ...(traitement ? { etatEntree: traitement.etatEntree, etatSortie: traitement.etatSortie } : {}),
  };
}

async function texteAuRaccord(tx: Tx, scene: SceneLue, episodeId: number, bord: "debut" | "fin") {
  const trier = bord === "fin" ? desc : asc;
  const [p] = await tx.select({ description: plans.description }).from(plans)
    .where(and(eq(plans.sceneId, scene.id), eq(plans.episodeId, episodeId)))
    .orderBy(trier(plans.ordre), trier(plans.id)).limit(1);
  const texte = sansEtatDeFin(p?.description);
  if (texte.length <= 500) return texte || null;
  return bord === "fin" ? `…${texte.slice(-499)}` : `${texte.slice(0, 499)}…`;
}

/** A review starts only from the screenplay action. The scene row serializes starts and its result is replaced on success. */
export async function lancerRelectureScene(sceneId: number): Promise<Resultat<{ runUuid: string }>> {
  return db.transaction(async (tx) => {
    const [scene] = await tx.select({ ...champsScene, relecture: scenes.relecture, episodeId: scenes.episodeId, projectId: episodes.projectId })
      .from(scenes).innerJoin(episodes, eq(episodes.id, scenes.episodeId))
      .where(eq(scenes.id, sceneId)).for("update", { of: scenes });
    if (!scene) return ERR("Scène introuvable.");
    if (scene.relecture) {
      const [run] = await tx.select({ statut: agentRuns.statut }).from(agentRuns).where(eq(agentRuns.id, scene.relecture.runId));
      if (run?.statut === "en_attente" || run?.statut === "en_cours") return ERR("Cette scène a déjà une relecture en file ou en cours.");
    }

    const lignes = await tx.select({ uuid: plans.uuid, titre: plans.titre, description: plans.description, dureeSecondes: plans.dureeGenerationSecondes, liaison: plans.liaison })
      .from(plans).where(and(eq(plans.sceneId, sceneId), eq(plans.episodeId, scene.episodeId), eq(plans.projectId, scene.projectId)))
      .orderBy(asc(plans.ordre), asc(plans.id));
    if (lignes.length === 0) return ERR("Ajoute un plan avant de relire la scène.");

    const scenesEpisode = await tx.select(champsScene).from(scenes).where(eq(scenes.episodeId, scene.episodeId)).orderBy(asc(scenes.ordre), asc(scenes.id));
    const rang = scenesEpisode.findIndex((s) => s.id === sceneId);
    const avant = scenesEpisode[rang - 1];
    const apres = scenesEpisode[rang + 1];
    const traitement = traitementDeScene(scene.traitement);
    const entree: EntreeRelectureScene = {
      scene: { ...resumerScene(scene), ...(traitement?.moments.length ? { moments: traitement.moments } : {}) },
      plans: lignes.map(({ description, liaison, ...plan }) => {
        return { ...plan, liaison: liaisonOuDefaut(liaison), deroulement: blocsDeLecture(sansEtatDeFin(description)) };
      }),
      scenePrecedente: avant ? { ...resumerScene(avant), dernierPlan: await texteAuRaccord(tx, avant, scene.episodeId, "fin") } : null,
      sceneSuivante: apres ? { ...resumerScene(apres), premierPlan: await texteAuRaccord(tx, apres, scene.episodeId, "debut") } : null,
    };
    const run = await creerRun(tx, {
      skill: SKILL_RELECTURE_SCENE, but: BUT_RELECTURE_SCENE, entree, projectId: scene.projectId, conversationId: null,
      options: { sceneId, episodeId: scene.episodeId }, libelleSousTache: `Relecture · ${scene.titre}`.slice(0, 200),
    });
    await tx.update(scenes).set({ relecture: { runId: run.id, remarques: scene.relecture?.remarques ?? null } }).where(eq(scenes.id, sceneId));
    return { ok: true, runUuid: run.uuid };
  });
}

export async function enregistrerRelectureScene(tx: Tx, run: Pick<typeof agentRuns.$inferSelect, "id" | "projectId" | "options" | "entree">, sortie: unknown) {
  const { sceneId, episodeId } = (run.options ?? {}) as { sceneId?: number; episodeId?: number };
  if (sceneId == null || episodeId == null || run.projectId == null) throw new Error("Cette relecture n’a pas de scène.");
  const presents = await tx.select({ uuid: plans.uuid }).from(plans)
    .where(and(eq(plans.sceneId, sceneId), eq(plans.episodeId, episodeId), eq(plans.projectId, run.projectId)));
  const entree = run.entree as EntreeRelectureScene;
  const remarques = remarquesValides(sortie, entree.plans, presents.map((p) => p.uuid));
  // Match the current request even if an old task completes or is replayed after a later review.
  await tx.update(scenes).set({ relecture: { runId: run.id, remarques } }).where(and(
    eq(scenes.id, sceneId), eq(scenes.episodeId, episodeId), sql`${scenes.relecture}->>'runId' = ${String(run.id)}`,
  ));
}
