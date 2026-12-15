import { db } from "@/db";
import { assetGenerationSources, assetGenerations, assets, projects } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { access } from "node:fs/promises";
import { join } from "node:path";
import { formatParDefaut, nouvelleSeed, raisonDemandeInvalide, type DemandeGeneration } from "./asset-generation";
import { styleDesEditions, styleDesImages } from "../projects/design";
import { PLAFOND_LOT_IMAGES, preparerLot, type EcarteLot } from "./generation-batch";
import { MEDIA_ROOT, cheminAssetMedia, cheminSourceImportMedia, estImage, estNomSourceImport } from "../media";
import { nbImagesEnAttente, rangDansLaFile } from "../tasks/queries-tasks";
import { PLAFOND_FILE_IMAGES } from "../tasks/tasks";
import type { Db } from "../agents/appliers/common";

// Queueing of image generations, WITHOUT Next (nor revalidatePath): the worker also calls it (images launched
// all by themselves during the creation of a project, see lib/assets/images-auto.ts). The server actions of
// app/assets/generation-actions.ts wrap it and refresh the screen.

/** `position`: 1 = the generation goes right away; n = n-1 tasks go ahead. */
type ResultatLancement = { ok: true; position: number } | { ok: false; erreur: string };

async function existe(chemin: string): Promise<boolean> {
  try {
    await access(chemin);
    return true;
  } catch {
    return false;
  }
}

/** Source resolved at launch: the file name is a snapshot (see
 * assetGenerationSources). */
type SourceResolue = { origine: "asset" | "import"; assetId: number | null; fichier: string };

/** Puts a request in the queue: several generations can wait (even
 * for a single asset), up to PLAFOND_FILE_IMAGES waiting in total. `d`: the transaction that already holds the caller's writes (the concept artist's
 * discussion, lib/agents/discussion-asset.ts: the prompt and the attempt go together or not at all). */
export async function poserGeneration(assetId: number, demande: DemandeGeneration, plafond: number = PLAFOND_FILE_IMAGES, adoptionAuto = false, d: Db = db): Promise<ResultatLancement> {
  const [asset] = await d.select().from(assets).where(eq(assets.id, assetId));
  if (!asset) return { ok: false, erreur: "Cet asset n'existe pas." };
  const raison = raisonDemandeInvalide(demande);
  if (raison) return { ok: false, erreur: raison };
  if ((await nbImagesEnAttente()) >= plafond) {
    return { ok: false, erreur: `La file est pleine (${plafond} images en attente) : laisse le worker en vider quelques-unes.` };
  }

  const prompt = demande.prompt.trim();
  const sources: SourceResolue[] = [];

  if (demande.mode === "images") {
    for (const [i, src] of demande.sources.entries()) {
      if (src.origine === "asset") {
        const [source] = await d.select().from(assets).where(eq(assets.id, src.assetId));
        if (!source || source.projectId !== asset.projectId) {
          return { ok: false, erreur: `Image ${i + 1} : cet asset n'existe pas dans le projet.` };
        }
        if (!source.fichier) return { ok: false, erreur: `Image ${i + 1} : « ${source.code} » n'a pas encore d'image.` };
        if (!estImage(source.fichier)) return { ok: false, erreur: `Image ${i + 1} : « ${source.code} » n'est pas une image.` };
        if (!(await existe(join(MEDIA_ROOT, cheminAssetMedia(source.fichier))))) {
          return { ok: false, erreur: `Image ${i + 1} : le fichier de « ${source.code} » est introuvable sur le stockage.` };
        }
        sources.push({ origine: "asset", assetId: source.id, fichier: source.fichier });
      } else {
        if (!estNomSourceImport(src.fichier)) return { ok: false, erreur: `Image ${i + 1} : nom de fichier invalide.` };
        if (!(await existe(join(MEDIA_ROOT, cheminSourceImportMedia(assetId, src.fichier))))) {
          return { ok: false, erreur: `Image ${i + 1} : l'image importée n'est plus disponible, dépose-la à nouveau.` };
        }
        sources.push({ origine: "import", assetId: null, fichier: src.fichier });
      }
    }
  }

  const [projet] = await d.select({ clauseStyle: projects.clauseStyle, stylePromptImage: projects.stylePromptImage, styleReference: projects.styleReference }).from(projects).where(eq(projects.id, asset.projectId));
  const texte = demande.mode === "texte";

  const genId = await d.transaction(async (tx) => {
    const [gen] = await tx
      .insert(assetGenerations)
      .values({
        assetId,
        methode: texte ? "generation" : "edition",
        prompt,
        // Snapshot of what is submitted. Text: the LONG prompt of the style when the project has one (design), otherwise the
        // short clause. Edit: the short clause, which the worker recalls on the last line of the instructions (styleDesEditions).
        // The format only concerns text mode (the edit follows image 1).
        clauseStyle: texte ? styleDesImages(projet, asset.type) : styleDesEditions(projet),
        ...(texte ? { aspect: demande.aspect, megapixels: demande.megapixels } : {}),
        seed: nouvelleSeed(),
        adoptionAuto,
      })
      .returning({ id: assetGenerations.id });
    if (sources.length > 0) {
      await tx.insert(assetGenerationSources).values(
        sources.map((s, i) => ({ generationId: gen!.id, position: i + 1, origine: s.origine, assetId: s.assetId, fichier: s.fichier })),
      );
    }
    return gen!.id;
  });
  return { ok: true, position: await rangDansLaFile(genId) };
}

/** « Repartir de zéro » without an instruction (asset sheet, 2026-12-15): a NEW generation from the asset's own prompt, with no base image, at the
 * default format of its type. An attempt like the others: never adopted on its own. */
export async function poserGenerationNeuve(assetId: number): Promise<ResultatLancement> {
  const [asset] = await db.select({ type: assets.type, prompt: assets.promptGeneration }).from(assets).where(eq(assets.id, assetId));
  if (!asset) return { ok: false, erreur: "Cet asset n'existe pas." };
  const prompt = (asset.prompt ?? "").trim();
  if (!prompt) return { ok: false, erreur: "Cet asset n'a pas encore de prompt : écris une consigne pour repartir de zéro." };
  const format = formatParDefaut(asset.type);
  return poserGeneration(assetId, { mode: "texte", prompt, aspect: format.aspect, megapixels: format.megapixels, sources: [] });
}

/** BATCH generation (asset registry): each ticked asset goes into the queue with ITS prompt, at the default format
 * of its type (text), or in edit from the image of its master (derivative). The assets that cannot go (voice, sound,
 * without prompt, already queued, derivative whose master has no image) are returned with their reason: nothing
 * is silently ignored. Rules in lib/assets/generation-batch.ts. */
export async function poserGenerationsLot(
  projectId: number,
  assetIds: number[],
): Promise<{ ok: true; lancees: number; ecartes: EcarteLot[] } | { ok: false; erreur: string }> {
  if (assetIds.length === 0) return { ok: false, erreur: "Coche au moins un asset." };
  const tous = await db.select().from(assets).where(eq(assets.projectId, projectId));
  const voulus = new Set(assetIds);
  const selection = tous.filter((a) => voulus.has(a.id));
  if (selection.length !== voulus.size) return { ok: false, erreur: "Un des assets cochés n'existe plus dans ce projet." };
  const enFile = await db
    .select({ assetId: assetGenerations.assetId })
    .from(assetGenerations)
    .where(and(inArray(assetGenerations.assetId, tous.map((a) => a.id)), inArray(assetGenerations.statut, ["en_attente", "en_cours"])));
  const plan = preparerLot(selection, tous, new Set(enFile.map((g) => g.assetId)), Math.max(0, PLAFOND_LOT_IMAGES - (await nbImagesEnAttente())));

  let lancees = 0;
  const ecartes = [...plan.ecartes];
  for (const l of plan.aLancer) {
    const a = tous.find((x) => x.id === l.assetId)!;
    const format = formatParDefaut(a.type);
    const r = await poserGeneration(
      a.id,
      {
        mode: l.mode,
        prompt: a.promptGeneration ?? "",
        aspect: format.aspect,
        megapixels: format.megapixels,
        sources: l.sourceAssetId != null ? [{ origine: "asset", assetId: l.sourceAssetId }] : [],
      },
      PLAFOND_LOT_IMAGES,
      true, // a batch: the result is adopted on its own at the end of the generation
    );
    if (r.ok) lancees += 1;
    else ecartes.push({ assetId: a.id, code: a.code, raison: r.erreur });
  }
  return { ok: true, lancees, ecartes };
}

