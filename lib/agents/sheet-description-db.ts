import { and, asc, eq } from "drizzle-orm";
import { agentRuns, assets } from "../../db/schema";
import type { Db } from "./appliers/common";
import { lireBriefDuProjet } from "./context";
import { detailsDuBrief } from "./registry";
import { creerRun } from "./runs";
import {
  BUT_DESCRIPTION,
  SKILL_DESCRIPTION,
  descriptionAEcrire,
  descriptionALancer,
  descriptionEcrivable,
  empreinteImage,
  type AssetADecrire,
  type OptionsDescription,
} from "./sheet-description";

/** The description rewritten from a validated sheet, with the database (rules in sheet-description.ts). */

const colonnes = {
  id: assets.id,
  projectId: assets.projectId,
  code: assets.code,
  type: assets.type,
  description: assets.description,
  fichier: assets.fichier,
  fichierAt: assets.fichierAt,
  valide: assets.valide,
  briefEntreeId: assets.briefEntreeId,
};

/** After an asset is validated: posts the task, unless this image was already described. Never blocks, never throws into the validation. */
export async function lancerDescriptionPlanche(db: Db, assetId: number): Promise<void> {
  try {
    const [asset] = await db.select(colonnes).from(assets).where(eq(assets.id, assetId));
    if (!asset) return;
    const runs = await db
      .select({ statut: agentRuns.statut, options: agentRuns.options })
      .from(agentRuns)
      .where(and(eq(agentRuns.projectId, asset.projectId), eq(agentRuns.but, BUT_DESCRIPTION)))
      .orderBy(asc(agentRuns.id));
    const dernier = runs.filter((r) => (r.options as Partial<OptionsDescription> | null)?.assetId === asset.id).at(-1) ?? null;
    if (!descriptionALancer(asset, dernier)) return;
    const brief = (await lireBriefDuProjet(db, asset.projectId))?.contenu ?? null;
    const details = detailsDuBrief(brief, asset);
    const options: OptionsDescription = { assetId: asset.id, code: asset.code, empreinte: empreinteImage(asset), description: asset.description ?? "" };
    await creerRun(db, {
      skill: SKILL_DESCRIPTION,
      // The image is read from the disk when the task runs (worker/agents/preparation.ts): never stored here.
      entree: {
        asset: { code: asset.code, type: asset.type, descriptionCanonique: asset.description ?? "" },
        ...(details ? { detailsDuBrief: details } : {}),
        planche: { fichier: asset.fichier },
      },
      but: BUT_DESCRIPTION,
      projectId: asset.projectId,
      conversationId: null,
      options,
      libelleSousTache: asset.code,
    });
  } catch (e) {
    console.error("[scripte-planche] tâche non posée :", e);
  }
}

/** Skill return (called by the worker, in its transaction): the description is replaced if nothing has moved since. The previous text stays in
 * the task's stored input. */
export async function ecrireDescriptionPlanche(db: Db, options: unknown, sortie: { description?: unknown }): Promise<void> {
  const o = (options ?? {}) as Partial<OptionsDescription>;
  if (typeof o.assetId !== "number") throw new Error("Description de planche sans asset.");
  const [asset] = await db.select(colonnes).from(assets).where(eq(assets.id, o.assetId));
  if (!descriptionEcrivable(asset ?? null, o)) return;
  const texte = descriptionAEcrire(sortie, asset!.description);
  if (texte) await db.update(assets).set({ description: texte }).where(eq(assets.id, asset!.id));
}
