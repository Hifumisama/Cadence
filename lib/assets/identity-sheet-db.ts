import { eq } from "drizzle-orm";
import { db } from "../../db";
import { assets, briefs } from "../../db/schema";
import type { BriefContenu } from "../agents/types";
import { withEntryIds } from "../agents/brief-entry-ids";
import { appliquerFiche } from "./identity-sheet-apply";
import { lireFiche, situerPersonnage, type CleChamp, type FicheIdentite } from "./identity-sheet";

/** The identity sheet of a character, with the database (rules in identity-sheet.ts and identity-sheet-apply.ts). */

/** The sheet of an asset read from its brief entry, or null when the asset has none (created by hand, or not a character): no sheet then. */
export async function lireFicheDeAsset(projectId: number, asset: { type: string; briefEntreeId: string | null }): Promise<FicheIdentite | null> {
  if (asset.type !== "personnage") return null;
  const [brief] = await db.select({ contenu: briefs.contenu }).from(briefs).where(eq(briefs.projectId, projectId));
  const lieu = situerPersonnage(brief?.contenu, asset);
  return lieu ? lireFiche(lieu.entree) : null;
}

export type ResultatEnregistrement = { ok: true; champs: CleChamp[]; invalidee: boolean; descriptionReecrite: boolean } | { ok: false; erreur: string };

/** One transaction: the brief entry (and its mini sheet) takes the new values, the description is rewritten, the image's validation is withdrawn when
 * what is seen changed. Nothing is written when the sheet is refused. */
export async function enregistrerFicheDeAsset(assetId: number, base: FicheIdentite, nouvelle: FicheIdentite): Promise<ResultatEnregistrement> {
  return db.transaction(async (tx) => {
    const [asset] = await tx.select().from(assets).where(eq(assets.id, assetId)).for("update");
    if (!asset) return { ok: false, erreur: "Cet asset n'existe pas." };
    const [brief] = await tx.select().from(briefs).where(eq(briefs.projectId, asset.projectId)).for("update");
    if (!brief) return { ok: false, erreur: "Ce projet n'a pas de brief." };
    const resultat = appliquerFiche(brief.contenu as BriefContenu, asset, base, nouvelle);
    if (!resultat.ok) return resultat;
    if (resultat.champs.length === 0) return { ok: true, champs: [], invalidee: false, descriptionReecrite: false };
    await tx.update(briefs).set({ contenu: withEntryIds(resultat.contenu, brief.contenu), version: brief.version + 1, updatedAt: new Date() }).where(eq(briefs.id, brief.id));
    const miseAJour: Partial<typeof assets.$inferInsert> = {};
    if (resultat.description !== null) miseAJour.description = resultat.description;
    if (resultat.invaliderImage) miseAJour.valide = false;
    if (Object.keys(miseAJour).length > 0) await tx.update(assets).set(miseAJour).where(eq(assets.id, asset.id));
    return { ok: true, champs: resultat.champs, invalidee: resultat.invaliderImage, descriptionReecrite: resultat.description !== null };
  });
}
