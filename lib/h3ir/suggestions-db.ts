import { and, desc, eq } from "drizzle-orm";
import { assets, plans, propositionChangements, propositions } from "../../db/schema";
import type { Db } from "../agents/appliers/common";
import { SKILL_REFERENCES_PLAN } from "../agents/references-clip";
import { masterDe } from "../assets/registry-assets";
import { libelleDeCreation } from "../assets/short-labels-db";
import { suggestionsDepuisChangements, type AssetSuggere } from "./preparation";

/** The assets the `accessoiriste` skill SUGGESTS for a clip (2026-12-15): when the code had doubts on its references, the skill may flag two
 * missing assets at most. They are never created by the clip's request (lib/tasks/requests-sheets.ts): the clip page lists them, and the user
 * creates the one they want, as a plain asset (no prompt, no image: those are made from its asset page). Read from the LATEST choice of
 * references of the clip, whatever its proposal became (the sheet's proposal cancels it in the same conversation). */

/** A clip's suggested assets still absent from the registry (empty when its latest choice of references suggested none). */
export async function suggestionsDuPlan(db: Db, planId: number): Promise<AssetSuggere[]> {
  const [p] = await db.select({ projectId: plans.projectId }).from(plans).where(eq(plans.id, planId));
  if (!p) return [];
  const [prop] = await db
    .select({ id: propositions.id })
    .from(propositions)
    .where(and(eq(propositions.projectId, p.projectId), eq(propositions.skill, SKILL_REFERENCES_PLAN), eq(propositions.portee, "plan"), eq(propositions.cibleId, planId)))
    .orderBy(desc(propositions.id))
    .limit(1);
  if (!prop) return [];
  const lignes = await db
    .select({ cibleType: propositionChangements.cibleType, operation: propositionChangements.operation, apres: propositionChangements.apres, avertissements: propositionChangements.avertissements })
    .from(propositionChangements)
    .where(eq(propositionChangements.propositionId, prop.id));
  const registre = new Set((await db.select({ code: assets.code }).from(assets).where(eq(assets.projectId, p.projectId))).map((a) => a.code));
  return suggestionsDepuisChangements(lignes, registre);
}

/** Creates ONE suggested asset of the clip, read again here (never from the client): its code, type, description and parent if it still exists. No
 * prompt, no image, no reference added to the clip: the user goes on from its asset page. */
export async function creerAssetSuggere(db: Db, planId: number, code: string): Promise<{ ok: true; code: string; projectId: number } | { ok: false; erreur: string }> {
  const [p] = await db.select({ projectId: plans.projectId }).from(plans).where(eq(plans.id, planId));
  if (!p) return { ok: false, erreur: "Plan introuvable." };
  const s = (await suggestionsDuPlan(db, planId)).find((x) => x.code === code);
  if (!s) return { ok: false, erreur: "Cette suggestion n'existe plus (l'asset existe déjà, ou les références ont été choisies à nouveau)." };
  let deriveDeId: number | null = null;
  if (s.parent) {
    const [parent] = await db.select({ id: assets.id, type: assets.type }).from(assets).where(and(eq(assets.projectId, p.projectId), eq(assets.code, s.parent)));
    if (parent && parent.type === s.type) {
      deriveDeId = await masterDe(parent.id, async (x) => (await db.select({ p: assets.deriveDeId }).from(assets).where(eq(assets.id, x)))[0]?.p ?? null);
    }
  }
  const label = await libelleDeCreation(db, p.projectId, { ...s, briefEntreeId: null }); // a clip's suggestion has no brief entry
  const cree = await db
    .insert(assets)
    .values({ projectId: p.projectId, code: s.code, type: s.type, label, description: s.description || null, methodeGeneration: deriveDeId ? null : "generation", deriveDeId })
    .onConflictDoNothing()
    .returning({ id: assets.id });
  if (cree.length === 0) return { ok: false, erreur: `Le code ${s.code} existe déjà dans ce projet.` };
  return { ok: true, code: s.code, projectId: p.projectId };
}
