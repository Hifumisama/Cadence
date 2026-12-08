import { and, count, desc, eq } from "drizzle-orm";
import { db } from "../../db";
import { agentConversations, creationsProjet, plans } from "../../db/schema";
import { libelleEtatSousTache, libelleTache } from "./agents-display";
import { lireConversation, lireProposition } from "./queries-agents";
import { ETAPES_CREATION, fourchettePreparation, memesEtapes, normaliserEtapes, progression, scenarioPret, statutEffectif, type EtapeCreation, type StatutCreation } from "./creation";
import { lireCreation } from "./creation-db";
import type { VueSousTache } from "./types";

/** The state of a project's creation, as the installer's page reads it (and the API poll). For each step
 * that has worked: the detail of what is happening as it goes (a batch = its subtasks one by one, with their state; a single call
 * = its state and its token counter): these are the same tasks as the header's queue. */
type SousTacheVue = { libelle: string; statut: VueSousTache["statut"]; detail: string };
export type VueCreation = {
  statut: StatutCreation;
  erreur: string | null;
  faites: number;
  total: number;
  /** The screenplay can be read (written), even if the references are still being made (`scenarioPret`). */
  scenarioPret: boolean;
  /** The project's plans that do not have a sheet yet (draft status): what "Écrire les fiches" would write (requests per clip, outside the
   * creation). Decided by the clips themselves, not by the creation (an old creation may have written everything, or nothing). */
  plansSansFiche: number;
  etapes: {
    cle: string;
    libelle: string;
    detail: string;
    statut: EtapeCreation["statut"];
    resultat: string | null;
    erreur: string | null;
    /** What the current call is doing (step without subtasks): "En cours · 312 jetons", "En file · n°2"… */
    activite: string | null;
    sousTaches: SousTacheVue[];
  }[];
  misAJour: string;
};

export async function lireVueCreation(projectId: number): Promise<VueCreation | null> {
  const c = await lireCreation(projectId);
  if (!c) return null;
  const etapes = normaliserEtapes(c.etapes);
  const p = progression(etapes);
  const [conv] = await db.select({ uuid: agentConversations.uuid }).from(agentConversations).where(eq(agentConversations.projectId, projectId));

  const detailees = await Promise.all(
    // Shown in the creation's OWN order (an older one keeps its stored order), and with its own steps only: those added since (e.g.
    // "traitement") are not shown to it, those removed since (the sheets of the old phase 2) are ignored by `normaliserEtapes`.
    (etapes.length === 0 ? ETAPES_CREATION : etapes.map((x) => ETAPES_CREATION.find((d) => d.cle === x.cle)!)).map(async (def) => {
      const e = etapes.find((x) => x.cle === def.cle);
      let activite: string | null = null;
      let sousTaches: SousTacheVue[] = [];
      if (e && (e.statut === "en_cours" || e.statut === "fait") && e.propositionUuid) {
        const prop = await lireProposition(e.propositionUuid);
        if (prop?.lot) {
          sousTaches = prop.lot.sousTaches.map((s) => ({ libelle: s.libelle, statut: s.statut, detail: libelleEtatSousTache(s) }));
        } else if (e.statut === "en_cours") {
          activite = libelleTache(prop?.tache ?? null);
        }
      } else if (e?.statut === "en_cours" && def.cle === "brief" && conv) {
        activite = libelleTache((await lireConversation(conv.uuid))?.tache ?? null);
      }
      return {
        cle: def.cle,
        libelle: def.libelle,
        detail: def.detail,
        statut: e?.statut ?? ("a_venir" as const),
        resultat: e?.detail ?? null,
        erreur: e?.erreur ?? null,
        activite,
        sousTaches,
      };
    }),
  );

  const [sansFiche] = await db.select({ n: count() }).from(plans).where(and(eq(plans.projectId, projectId), eq(plans.statut, "brouillon")));
  return {
    statut: statutEffectif(etapes, c.statut as StatutCreation),
    erreur: statutEffectif(etapes, c.statut as StatutCreation) === "termine" ? null : c.erreur,
    faites: p.faites,
    total: p.total,
    scenarioPret: scenarioPret(etapes),
    plansSansFiche: Number(sansFiche?.n ?? 0),
    etapes: detailees,
    misAJour: c.updatedAt.toISOString(),
  };
}

/** How many clips wait for their sheet AFTER a finished creation (0 without a creation, or while it runs): the Brief page makes it a link to
 * the intents screen. Light: two queries. */
export async function plansSansFicheApresCreation(projectId: number): Promise<number> {
  const c = await lireCreation(projectId);
  if (!c || statutEffectif(normaliserEtapes(c.etapes), c.statut as StatutCreation) !== "termine") return 0;
  const [n] = await db.select({ n: count() }).from(plans).where(and(eq(plans.projectId, projectId), eq(plans.statut, "brouillon")));
  return Number(n?.n ?? 0);
}

/** What the clap says about the wait: the range of the last finished preparations (see `fourchettePreparation`), null without enough of them. */
export async function lireEstimationPreparation(): Promise<ReturnType<typeof fourchettePreparation>> {
  const lignes = await db
    .select({ debut: creationsProjet.createdAt, fin: creationsProjet.updatedAt, etapes: creationsProjet.etapes })
    .from(creationsProjet)
    .where(eq(creationsProjet.statut, "termine"))
    .orderBy(desc(creationsProjet.createdAt))
    .limit(48);
  return fourchettePreparation(lignes.filter((l) => memesEtapes(l.etapes)).slice(0, 12).map((l) => (l.fin.getTime() - l.debut.getTime()) / 60000));
}
