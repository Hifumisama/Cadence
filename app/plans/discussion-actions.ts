"use server";

import { z } from "zod";
import { accepterCarteDiscussion, envoyerTourDiscussion, lireDiscussionPlan, lireSuiviCarteDiscussion, nouvelleDiscussionPlan, ouvrirDiscussionPlan } from "@/lib/agents/discussion-plan";
import { idSchema, texteSchema, uuidSchema, verifier } from "@/lib/validation/args";

const planIdSchema = idSchema.max(2_147_483_647);

export async function ouvrirDiscussion(planId: number) {
  const v = verifier(planIdSchema, planId);
  return v.ok ? ouvrirDiscussionPlan(v.data) : v;
}

export async function reprendreDiscussion(uuid: string) {
  const v = verifier(uuidSchema, uuid);
  return v.ok ? lireDiscussionPlan(v.data) : null;
}

export async function suivreCarteDiscussion(planId: number) {
  const v = verifier(planIdSchema, planId);
  return v.ok ? lireSuiviCarteDiscussion(v.data) : null;
}

export async function viderDiscussion(planId: number) {
  const v = verifier(planIdSchema, planId);
  return v.ok ? nouvelleDiscussionPlan(v.data) : v;
}

export async function envoyerDiscussion(uuid: string, message: string, essaiNumero: number | undefined, montrerEssai: boolean) {
  const v = verifier(z.tuple([uuidSchema, texteSchema(4000), planIdSchema.optional(), z.boolean()]), [uuid, message, essaiNumero, montrerEssai]);
  return v.ok ? envoyerTourDiscussion(v.data[0], v.data[1], { essaiNumero: v.data[2], montrerEssai: v.data[3] }) : v;
}

export async function appliquerCarte(uuid: string, carteId: string) {
  const v = verifier(z.tuple([uuidSchema, uuidSchema]), [uuid, carteId]);
  return v.ok ? accepterCarteDiscussion(...v.data) : v;
}
