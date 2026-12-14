import { isDeepStrictEqual } from "node:util";
import { asc, eq } from "drizzle-orm";
import { assets, planRefs, plans } from "../../db/schema";
import type { Tx } from "../clips/clip-order";
import { sansEtatDeFin } from "../clips/intent";
import { creativiteDuPlan } from "../h3ir/settings";
import type { Db } from "./appliers/common";
import type { PropositionDiscussion } from "./discussion-output";
import type { LigneDemande } from "../tasks/requests-shared";
import { etapeCouranteDemande, type ContexteIteration, type EtapeDemande } from "../tasks/requests";

type RefObservee = Pick<typeof planRefs.$inferSelect, "type" | "slot" | "assetId" | "role" | "retention"> & { code: string | null };
export type EtatPlanDiscussion = {
  intention: string;
  duree: number;
  references: RefObservee[];
  creativite: string;
};

type EtatCarteDiscussion = "proposee" | "acceptee" | "en_reecriture" | "rendu_en_file" | "appliquee" | "echec" | "perimee" | "remplacee";

export type CarteDiscussion = PropositionDiscussion & {
  id: string;
  observe: EtatPlanDiscussion;
  essaiNumero: number | null;
  etat: EtatCarteDiscussion;
  erreur?: string;
  demandeId?: number;
};

export const CARTE_PERIMEE = "Le plan a changé depuis cette carte. Demande une nouvelle proposition.";

export function referencesObservees(db: Db, planId: number) {
  return db.select({
    type: planRefs.type, slot: planRefs.slot, assetId: planRefs.assetId, role: planRefs.role, retention: planRefs.retention,
    code: assets.code, typeAsset: assets.type,
  }).from(planRefs).leftJoin(assets, eq(assets.id, planRefs.assetId)).where(eq(planRefs.planId, planId))
    .orderBy(asc(planRefs.type), asc(planRefs.slot), asc(planRefs.id));
}

export function etatPlanDiscussion(plan: Pick<typeof plans.$inferSelect, "description" | "dureeGenerationSecondes" | "creativite">, refs: RefObservee[]): EtatPlanDiscussion {
  return {
    intention: sansEtatDeFin(plan.description).trim(),
    duree: plan.dureeGenerationSecondes,
    references: refs.map(({ type, slot, assetId, role, retention, code }) => ({ type, slot, assetId, role, retention, code })),
    creativite: creativiteDuPlan(plan.creativite),
  };
}

/** Re-read the fields under lock before accepting or applying a card. */
export async function relireEtatPlanDiscussion(tx: Tx, planId: number): Promise<EtatPlanDiscussion | null> {
  const [plan] = await tx.select({ description: plans.description, dureeGenerationSecondes: plans.dureeGenerationSecondes, creativite: plans.creativite })
    .from(plans).where(eq(plans.id, planId)).for("update");
  if (!plan) return null;
  return etatPlanDiscussion(plan, await referencesObservees(tx, planId).for("update", { of: planRefs }));
}

export function ajouterCarteDiscussion(cartes: CarteDiscussion[], carte: CarteDiscussion): CarteDiscussion[] {
  return [...cartes.map((c): CarteDiscussion => c.etat === "proposee" ? { ...c, etat: "remplacee" } : c), carte];
}

export function transitionAcceptation(carte: CarteDiscussion, etatCourant: EtatPlanDiscussion, apres?: EtatPlanDiscussion): CarteDiscussion {
  if (carte.etat !== "proposee" && carte.etat !== "echec") return carte;
  if (!isDeepStrictEqual(apres ?? carte.observe, etatCourant)) return { ...carte, etat: "perimee", erreur: CARTE_PERIMEE };
  return { ...carte, etat: "acceptee", erreur: undefined };
}

export async function verifierEtatCarte(tx: Tx, planId: number, observe: EtatPlanDiscussion) {
  const etat = await relireEtatPlanDiscussion(tx, planId);
  if (!isDeepStrictEqual(etat, observe)) throw new Error(CARTE_PERIMEE);
}

/** Once accepted, the request has the authoritative runtime state. */
export function carteAvecDemande(carte: CarteDiscussion, demande?: Pick<LigneDemande, "statut" | "contexte" | "etapes" | "erreur">): CarteDiscussion {
  if (carte.etat !== "acceptee" || !demande) return carte;
  if (demande.statut === "en_attente") return carte;
  if (demande.statut === "termine") return { ...carte, etat: "appliquee" };
  if (demande.statut === "echoue" || demande.statut === "annulee") {
    return {
      ...carte,
      etat: demande.erreur?.includes(CARTE_PERIMEE) ? "perimee" : "echec",
      erreur: demande.erreur ?? "L’itération a été annulée.",
    };
  }
  const ctx = demande.contexte as ContexteIteration;
  const rendu = ctx.jobId != null || etapeCouranteDemande(demande.etapes as EtapeDemande[])?.cle === "rendu";
  return { ...carte, etat: rendu ? "rendu_en_file" : "en_reecriture" };
}
