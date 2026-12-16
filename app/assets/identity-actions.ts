"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { NATURES, type CleChamp, type FicheIdentite } from "@/lib/assets/identity-sheet";
import { enregistrerFicheDeAsset } from "@/lib/assets/identity-sheet-db";
import { idSchema, verifier } from "@/lib/validation/args";

const ligne = (max = 600) => z.string().max(max);
const ficheSchema = z.strictObject({
  sexe: ligne(40),
  nature: z.enum(NATURES.map((n) => n.valeur) as [string, ...string[]]),
  age: ligne(300),
  role: ligne(300),
  reconnaissable: ligne(300),
  silhouette: ligne(300),
  visage: ligne(300),
  cheveux: ligne(300),
  peau: ligne(300),
  vetements: z.array(z.strictObject({ piece: ligne(300), couleur: ligne(40) })).max(8),
  matieres: z.array(ligne(300)).max(12),
  accessoires: z.array(ligne(300)).max(8),
  palette: z.array(z.strictObject({ nom: ligne(40), hex: z.string().regex(/^#[0-9a-f]{6}$/i), role: ligne(20) })).max(5),
  gestuelle: ligne(1000),
  voix: ligne(1000),
});

/** « Enregistrer » on the identity sheet: the brief entry is the source, the mini sheet and the description follow (lib/assets/identity-sheet-apply.ts). */
export async function enregistrerFicheAsset(
  assetId: number,
  base: FicheIdentite,
  nouvelle: FicheIdentite,
): Promise<{ ok: true; champs: CleChamp[] } | { ok: false; erreur: string }> {
  const v = verifier(z.tuple([idSchema, ficheSchema, ficheSchema]), [assetId, base, nouvelle]);
  if (!v.ok) return v;
  const r = await enregistrerFicheDeAsset(assetId, v.data[1] as FicheIdentite, v.data[2] as FicheIdentite);
  if (!r.ok) return r;
  revalidatePath("/", "layout");
  return { ok: true, champs: r.champs };
}
