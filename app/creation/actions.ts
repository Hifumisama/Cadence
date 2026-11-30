"use server";

import { revalidatePath } from "next/cache";
import { arreterCreation, lancerCreation, reprendreCreation } from "@/lib/agents/creation-db";

import type { Resultat } from "@/lib/agents/types";
import { idSchema, verifier } from "@/lib/validation/args";

/** The installer (lib/agents/creation.ts): a single request chains the whole project creation. These actions
 * only write the state; the worker advances the steps (lib/agents/creation-db.ts, `piloterCreations`). */

export async function lancerCreationProjet(projectId: number): Promise<Resultat<{ creationId: number }>> {
  const v = verifier(idSchema, projectId);
  if (!v.ok) return v;
  const r = await lancerCreation(projectId);
  revalidatePath(`/p/${projectId}/creation`);
  return r;
}

export async function reprendreCreationProjet(projectId: number): Promise<Resultat> {
  const v = verifier(idSchema, projectId);
  if (!v.ok) return v;
  const r = await reprendreCreation(projectId);
  revalidatePath(`/p/${projectId}/creation`);
  return r;
}

export async function arreterCreationProjet(projectId: number): Promise<Resultat> {
  const v = verifier(idSchema, projectId);
  if (!v.ok) return v;
  const r = await arreterCreation(projectId);
  revalidatePath(`/p/${projectId}/creation`);
  return r;
}
