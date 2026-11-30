/** Freezes the PLANS of some projects as the current app made them (refonte des fondations, P1/P2): their text, their compiled MiniMax H3
 * sheet, their reference images and their existing renders. It is the "arm A" material of the translator and découpage benches: what Open
 * H3 IR wrote, with the very images and seed it was rendered with. Read-only transaction; a frozen set is never overwritten. */

import "dotenv/config";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import { assets, episodes, jobs, planPromptSections, planRefs, plans, scenes } from "../../db/schema";
import { assemblerPrompt } from "../../lib/clips/prompt";
import { cheminAssetMedia } from "../../lib/media";
import { datasetPath, gitState } from "./files";

export type FrozenRef = { slot: number; type: string; code: string; assetType: string; label: string | null; description: string | null; role: string | null; file: string | null };
export type FrozenRender = { jobId: number; renderNumber: number; final: boolean; seed: string | null; seconds: number | null; file: string | null; prompt: string | null; kept: boolean };

export type FrozenPlan = {
  /** `<project>-p<planId>`: stable, readable. */
  id: string;
  project: number;
  planId: number;
  sceneTitle: string | null;
  sceneAmbiance: string | null;
  order: number;
  title: string;
  description: string | null;
  link: string;
  seconds: number;
  highlight: boolean;
  /** The six sections as stored, and the prompt the worker would assemble from them. */
  sections: Record<string, string>;
  prompt: string;
  refs: FrozenRef[];
  renders: FrozenRender[];
};

export type PlansDataset = { name: string; kind: "plans"; exportedAt: string; commit: string; projects: number[]; plans: FrozenPlan[] };

/** Paths are relative to MEDIA_ROOT, as in the database: a dataset stays readable on another machine. */
export async function exportPlans(name: string, projects: number[], database = db, target = datasetPath(name)): Promise<string> {
  if (existsSync(target)) throw new Error(`Le jeu « ${name} » existe déjà (${target}) : un jeu figé ne s'écrase pas. Choisis un autre nom.`);
  if (projects.length === 0) throw new Error("Aucun projet demandé.");

  const frozen = await database.transaction(
    async (tx) => {
      const rows = await tx
        .select({ plan: plans, sceneTitle: scenes.titre, sceneAmbiance: scenes.ambiance })
        .from(plans)
        .innerJoin(episodes, eq(episodes.id, plans.episodeId))
        .leftJoin(scenes, eq(scenes.id, plans.sceneId))
        .where(inArray(plans.projectId, projects))
        .orderBy(asc(plans.projectId), asc(episodes.numero), asc(plans.ordre), asc(plans.id));
      const ids = rows.map((r) => r.plan.id);
      if (ids.length === 0) return [];
      const [sections, refs, renders] = await Promise.all([
        tx.select().from(planPromptSections).where(inArray(planPromptSections.planId, ids)).orderBy(asc(planPromptSections.ordre)),
        tx
          .select({ ref: planRefs, code: assets.code, assetType: assets.type, label: assets.label, description: assets.description, file: assets.fichier })
          .from(planRefs)
          .leftJoin(assets, eq(assets.id, planRefs.assetId))
          .where(inArray(planRefs.planId, ids))
          .orderBy(asc(planRefs.slot)),
        tx.select().from(jobs).where(and(inArray(jobs.planId, ids), eq(jobs.statut, "termine"))).orderBy(desc(jobs.id)),
      ]);
      return rows.map(({ plan, sceneTitle, sceneAmbiance }): FrozenPlan => {
        const own = sections.filter((s) => s.planId === plan.id);
        return {
          id: `${plan.projectId}-p${plan.id}`,
          project: plan.projectId,
          planId: plan.id,
          sceneTitle,
          sceneAmbiance,
          order: plan.ordre,
          title: plan.titre,
          description: plan.description,
          link: plan.liaison,
          seconds: plan.dureeGenerationSecondes,
          highlight: plan.creativite === "extreme",
          sections: Object.fromEntries(own.map((s) => [s.section, s.contenu])),
          prompt: assemblerPrompt(own),
          refs: refs
            .filter((r) => r.ref.planId === plan.id)
            .map((r) => ({ slot: r.ref.slot, type: r.ref.type, code: r.code ?? "", assetType: r.assetType ?? "", label: r.label, description: r.description, role: r.ref.role, file: r.file ? cheminAssetMedia(r.file) : null })),
          renders: renders
            .filter((j) => j.planId === plan.id)
            .map((j) => ({ jobId: j.id, renderNumber: j.numeroRendu, final: j.activerUpscale, seed: j.seedUtilisee, seconds: j.dureeUtilisee, file: j.cheminSortie, prompt: j.promptUtilise, kept: plan.renduRetenuId === j.id })),
        };
      });
    },
    { accessMode: "read only" },
  );

  if (frozen.length === 0) throw new Error(`Aucun plan pour les projets ${projects.join(", ")}.`);
  const dataset: PlansDataset = { name, kind: "plans", exportedAt: new Date().toISOString(), commit: gitState().commit, projects, plans: frozen };
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify(dataset, null, 2)}\n`, { flag: "wx" });
  return `${frozen.length} plans exportés dans ${target}`;
}
