"use server";

import { db } from "@/db";
import { assetGenerationSources, assetGenerations, assets, projects } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, unlink } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { creerRun } from "@/lib/agents/runs";
import { BUT_ESSAI, entreeEssaiAsset } from "@/lib/agents/asset-attempt";
import { libelleAsset } from "@/lib/assets/assetCode";
import { editionImposee } from "@/lib/assets/asset-state";
import {
  STATUT_TRADUCTION,
  formatParDefaut,
  maxImagesJointes,
  methodeDEssai,
  nouvelleSeed,
  raisonConsigneInvalide,
} from "@/lib/assets/asset-generation";
import { TYPE_AFFICHE } from "@/lib/posters/posters";
import { styleDesEditions, styleDesImages } from "@/lib/projects/design";
import { MEDIA_ROOT, cheminAssetMedia, cheminGenerationMedia, cheminSourceImportMedia, estImage, estNomSourceImport } from "@/lib/media";
import { nbImagesEnAttente } from "@/lib/tasks/queries-tasks";
import { poserGenerationNeuve } from "@/lib/assets/generation-launch";
import { PLAFOND_FILE_IMAGES } from "@/lib/tasks/tasks";
import { z } from "zod";
import { idSchema, texteSchema, uuidSchema, verifier } from "@/lib/validation/args";

const essaiSchema = z.object({
  consigne: texteSchema(4000),
  base: z.union([z.literal("actuelle"), z.literal("parent"), z.object({ essai: uuidSchema }), z.null()]),
  jointes: z
    .array(z.union([z.object({ origine: z.literal("asset"), assetId: idSchema }), z.object({ origine: z.literal("import"), fichier: z.string().max(255) })]))
    .max(10)
    .optional(),
});

// An asset's sheet works « like the clip sheet »: a directive is written in French, an agent translates it into a prompt (a generation
// without a base image, an edit with one, both with MiniMax H3 Image), the attempt goes into the image queue, and the attempt log keeps each one's directive, base and prompt.

type Resultat = { ok: true } | { ok: false; erreur: string };

/** Where an attempt starts from: the asset's current image, its parent's image (a character or set state), a previous attempt (by its uuid),
 * or nothing (a generation creates the image). */
export type BaseEssai = "actuelle" | "parent" | { essai: string } | null;

/** An image attached to the attempt: that of another asset in the registry, or a dropped image (see `deposerSourceImport`). */
export type ImageJointe = { origine: "asset"; assetId: number } | { origine: "import"; fichier: string };

/** Launches an attempt: records the attempt (status « traduction ») and the task that translates the directive. The result is an attempt in the log, never the asset's
 * image directly: it is adopted when it fits. */
export async function lancerEssai(
  assetId: number,
  p: { consigne: string; base: BaseEssai; jointes?: ImageJointe[] },
): Promise<Resultat & { uuid?: string }> {
  const v = verifier(z.tuple([idSchema, essaiSchema]), [assetId, p]);
  if (!v.ok) return v;
  const [asset] = await db.select().from(assets).where(eq(assets.id, assetId));
  if (!asset) return { ok: false, erreur: "Cet asset n'existe pas." };

  // A character or set state never starts from scratch: without a base, it starts from its parent's image (lib/assets/asset-state.ts).
  const parent = editionImposee(asset) ? ((await db.select().from(assets).where(eq(assets.id, asset.deriveDeId!)))[0] ?? null) : null;
  const baseVoulue: BaseEssai = p.base == null && parent ? "parent" : p.base;

  // The base image, and the prompt that produced it.
  let baseFichierRelatif: string | null = null;
  let promptBase = asset.promptGeneration ?? "";
  if (baseVoulue === "parent") {
    if (!parent) return { ok: false, erreur: "Cet asset n'est l'état d'aucun autre." };
    if (!parent.fichier || !estImage(parent.fichier)) {
      return { ok: false, erreur: `Cet état part de l'image de « ${libelleAsset(parent)} » : génère-la et adopte-la d'abord.` };
    }
    baseFichierRelatif = cheminAssetMedia(parent.fichier);
  } else if (baseVoulue === "actuelle") {
    if (!asset.fichier || !estImage(asset.fichier)) return { ok: false, erreur: "Cet asset n'a pas d'image à retoucher." };
    baseFichierRelatif = cheminAssetMedia(asset.fichier);
  } else if (baseVoulue) {
    const [essai] = await db
      .select()
      .from(assetGenerations)
      .where(and(eq(assetGenerations.uuid, baseVoulue.essai), eq(assetGenerations.assetId, assetId)));
    if (!essai || essai.statut !== "termine" || !essai.fichier) return { ok: false, erreur: "Cet essai n'a pas d'image à retoucher." };
    baseFichierRelatif = cheminGenerationMedia(assetId, essai.fichier);
    promptBase = essai.prompt;
  }
  const jointes = p.jointes ?? [];
  // A poster created from images (the main character, for example): the worker sets its 2:3 format, image 1 is the first attached image.
  const afficheDepuisImages = asset.type === TYPE_AFFICHE && baseFichierRelatif == null && jointes.length > 0;
  const aUneBase = baseFichierRelatif != null;
  if (jointes.length > maxImagesJointes(aUneBase)) {
    return {
      ok: false,
      erreur: aUneBase ? `Pour retoucher, ${maxImagesJointes(true)} images au plus s'ajoutent à l'image de base.` : `${maxImagesJointes(false)} images au plus.`,
    };
  }
  // Attached images are resolved BEFORE any write: a missing file leaves nothing behind.
  const sourcesJointes: { origine: "asset" | "import"; assetId: number | null; fichier: string; libelle: string }[] = [];
  for (const [i, j] of jointes.entries()) {
    if (j.origine === "asset") {
      const [source] = await db.select().from(assets).where(eq(assets.id, j.assetId));
      if (!source || source.projectId !== asset.projectId) return { ok: false, erreur: `Image jointe ${i + 1} : cet asset n'existe pas dans le projet.` };
      if (!source.fichier || !estImage(source.fichier)) return { ok: false, erreur: `Image jointe ${i + 1} : « ${libelleAsset(source)} » n'a pas d'image.` };
      sourcesJointes.push({ origine: "asset", assetId: source.id, fichier: source.fichier, libelle: libelleAsset(source) });
    } else {
      if (!estNomSourceImport(j.fichier)) return { ok: false, erreur: `Image jointe ${i + 1} : nom de fichier invalide.` };
      sourcesJointes.push({ origine: "import", assetId: null, fichier: j.fichier, libelle: "une image déposée" });
    }
  }
  const aDesImages = aUneBase || sourcesJointes.length > 0;
  const consigne = p.consigne.trim();
  // A poster is drawn from the project's title and summary: its directive may stay empty, even with images.
  // A state from its parent's image too: its description says what the parent becomes.
  const raison = raisonConsigneInvalide(consigne, aDesImages && !afficheDepuisImages && baseVoulue !== "parent", asset.description);
  if (raison) return { ok: false, erreur: raison };
  if ((await nbImagesEnAttente()) >= PLAFOND_FILE_IMAGES) {
    return { ok: false, erreur: `La file est pleine (${PLAFOND_FILE_IMAGES} images en attente) : laisse le worker en vider quelques-unes.` };
  }

  // The base is SNAPSHOTTED: the attempt keeps the image it started from, even if the asset changes afterwards (like imported sources).
  let nomBase: string | null = null;
  if (baseFichierRelatif) {
    const origine = join(MEDIA_ROOT, baseFichierRelatif);
    nomBase = `${randomUUID()}${extname(origine).toLowerCase() || ".png"}`;
    const cible = join(MEDIA_ROOT, cheminSourceImportMedia(assetId, nomBase));
    try {
      await mkdir(dirname(cible), { recursive: true });
      await copyFile(origine, cible);
    } catch {
      return { ok: false, erreur: "L'image de base est introuvable sur le stockage." };
    }
  }

  const images = [
    ...(baseFichierRelatif
      ? [{ rang: 1, role: "base" as const, libelle: baseVoulue === "parent" && parent ? `l'image de « ${libelleAsset(parent)} », dont cet asset est un état` : `l'image actuelle de « ${libelleAsset(asset)} »` }]
      : []),
    ...sourcesJointes.map((s, i) => ({ rang: (aUneBase ? 2 : 1) + i, role: "jointe" as const, libelle: s.libelle })),
  ];
  const entree = await entreeEssaiAsset(db, asset.projectId, assetId, { consigne, aUneBase, promptBase, images, depuisParent: baseVoulue === "parent" });
  if (!entree) return { ok: false, erreur: "Cet asset n'existe pas dans ce projet." };
  const [projet] = await db
    .select({ clauseStyle: projects.clauseStyle, stylePromptImage: projects.stylePromptImage, styleReference: projects.styleReference })
    .from(projects)
    .where(eq(projects.id, asset.projectId));
  const methode = methodeDEssai(aDesImages);
  const texte = methode === "generation";
  const format = formatParDefaut(asset.type);

  const uuid = await db.transaction(async (tx) => {
    const [gen] = await tx
      .insert(assetGenerations)
      .values({
        assetId,
        methode,
        statut: STATUT_TRADUCTION,
        prompt: "",
        consigne: consigne || null,
        // Editing: the short clause, recalled by the worker as the last line of the instructions (see lib/assets/generation-launch.ts).
        clauseStyle: texte ? styleDesImages(projet, asset.type) : styleDesEditions(projet),
        ...(texte ? { aspect: format.aspect, megapixels: format.megapixels } : {}),
        seed: nouvelleSeed(),
      })
      .returning({ id: assetGenerations.id, uuid: assetGenerations.uuid });
    const lignes = [
      ...(nomBase ? [{ origine: "import" as const, assetId: null, fichier: nomBase }] : []),
      ...sourcesJointes.map((s) => ({ origine: s.origine, assetId: s.assetId, fichier: s.fichier })),
    ];
    if (lignes.length > 0) {
      await tx.insert(assetGenerationSources).values(lignes.map((l, i) => ({ generationId: gen!.id, position: i + 1, ...l })));
    }
    await creerRun(tx, {
      skill: entree.skill,
      entree: entree.entree,
      but: BUT_ESSAI,
      projectId: asset.projectId,
      conversationId: null,
      options: { generationId: gen!.id, variante: entree.variante },
    });
    return gen!.uuid;
  });
  revalidatePath("/", "layout");
  return { ok: true, uuid };
}

/** « Repartir de zéro » (2026-12-15): once an asset has an image, every attempt is a retouch of it, which keeps what it should lose. This one
 * starts again WITHOUT a base image: with an instruction, the agent rewrites the prompt from it (a generation, `lancerEssai` with no base);
 * without one, the asset's own prompt goes as it is (no agent). A character or set state still starts from its parent's image (lancerEssai).
 * The result is an attempt in the log, never adopted on its own. */
export async function repartirDeZero(assetId: number, consigne: string): Promise<Resultat & { uuid?: string }> {
  const v = verifier(z.tuple([idSchema, texteSchema(4000)]), [assetId, consigne]);
  if (!v.ok) return v;
  const [asset] = await db.select().from(assets).where(eq(assets.id, assetId));
  if (!asset) return { ok: false, erreur: "Cet asset n'existe pas." };
  if (consigne.trim() || editionImposee(asset) || asset.type === TYPE_AFFICHE || !asset.promptGeneration?.trim()) {
    return lancerEssai(assetId, { consigne, base: null, jointes: [] });
  }
  const r = await poserGenerationNeuve(assetId);
  if (!r.ok) return r;
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Removes an asset's image: it becomes « sans image » (« à produire ») again, and the next attempt starts from scratch (a generation). The attempts remain. */
export async function retirerImageAsset(assetId: number): Promise<Resultat> {
  const v = verifier(idSchema, assetId);
  if (!v.ok) return v;
  const [asset] = await db.select().from(assets).where(eq(assets.id, assetId));
  if (!asset) return { ok: false, erreur: "Cet asset n'existe pas." };
  if (!asset.fichier) return { ok: true };
  await db.update(assets).set({ fichier: null, fichierAt: new Date(), valide: false }).where(eq(assets.id, assetId));
  await unlink(join(MEDIA_ROOT, cheminAssetMedia(asset.fichier))).catch(() => undefined);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Duplicates an asset: same type, same description, same prompt and a copy of the image, under a new code. For a variant (another outfit,
 * another lighting) you duplicate then retouch the copy, without touching the original. No link is kept between the two. */
export async function dupliquerAsset(assetId: number): Promise<{ ok: true; code: string } | { ok: false; erreur: string }> {
  const v = verifier(idSchema, assetId);
  if (!v.ok) return v;
  const [asset] = await db.select().from(assets).where(eq(assets.id, assetId));
  if (!asset) return { ok: false, erreur: "Cet asset n'existe pas." };
  const existants = new Set((await db.select({ code: assets.code }).from(assets).where(eq(assets.projectId, asset.projectId))).map((a) => a.code));
  let code = `${asset.code}_copie`;
  for (let n = 2; existants.has(code); n++) code = `${asset.code}_copie_${n}`;

  let fichier: string | null = null;
  if (asset.fichier) {
    fichier = `${asset.projectId}/${code}${extname(asset.fichier)}`;
    const cible = join(MEDIA_ROOT, cheminAssetMedia(fichier));
    try {
      await mkdir(dirname(cible), { recursive: true });
      await copyFile(join(MEDIA_ROOT, cheminAssetMedia(asset.fichier)), cible);
    } catch {
      fichier = null;
    }
  }
  await db.insert(assets).values({
    projectId: asset.projectId,
    code,
    label: `${libelleAsset(asset)} (copie)`.slice(0, 120),
    type: asset.type,
    description: asset.description,
    promptGeneration: asset.promptGeneration,
    methodeGeneration: asset.methodeGeneration,
    fichier,
    fichierAt: fichier ? new Date() : null,
  });
  revalidatePath("/", "layout");
  return { ok: true, code };
}
