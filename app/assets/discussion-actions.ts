"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { accepterCarteAsset, envoyerTourAsset, lireDiscussionAsset, nouvelleDiscussionAsset, ouvrirDiscussionAsset, refuserCarteAsset } from "@/lib/agents/discussion-asset";
import { idSchema, texteSchema, uuidSchema, verifier } from "@/lib/validation/args";

const assetIdSchema = idSchema.max(2_147_483_647);
/** The attempt the author is looking at: « actuelle » (the asset's image), an attempt's uuid, or nothing. */
const regardSchema = z.union([z.literal("actuelle"), uuidSchema]).nullable();

export async function ouvrirDiscussionDAsset(assetId: number) {
  const v = verifier(assetIdSchema, assetId);
  return v.ok ? ouvrirDiscussionAsset(v.data) : v;
}

export async function reprendreDiscussionDAsset(uuid: string) {
  const v = verifier(uuidSchema, uuid);
  return v.ok ? lireDiscussionAsset(v.data) : null;
}

export async function viderDiscussionDAsset(assetId: number) {
  const v = verifier(assetIdSchema, assetId);
  return v.ok ? nouvelleDiscussionAsset(v.data) : v;
}

export async function envoyerDiscussionDAsset(uuid: string, message: string, regard: string | null) {
  const v = verifier(z.tuple([uuidSchema, texteSchema(4000), regardSchema]), [uuid, message, regard]);
  return v.ok ? envoyerTourAsset(...v.data) : v;
}

/** « Accepter » on a card: the click is the go-ahead for the graphics card. `champs`: the brief corrections left ticked. */
export async function accepterCarteDAsset(uuid: string, carteId: string, champs: string[]) {
  const v = verifier(z.tuple([uuidSchema, uuidSchema, z.array(z.string().max(40)).max(10)]), [uuid, carteId, champs]);
  if (!v.ok) return v;
  const r = await accepterCarteAsset(...v.data);
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

export async function refuserCarteDAsset(uuid: string, carteId: string) {
  const v = verifier(z.tuple([uuidSchema, uuidSchema]), [uuid, carteId]);
  return v.ok ? refuserCarteAsset(...v.data) : v;
}
