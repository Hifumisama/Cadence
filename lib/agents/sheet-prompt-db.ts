import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import { agentConversations, agentRuns, assets, planRefs, projects } from "../../db/schema";
import { horsAffiches } from "../assets/assets-visible";
import { libelleCourt } from "../assets/assetCode";
import type { Db } from "./appliers/common";
import { entreePromptAssetCandidat, lireBriefDuProjet } from "./context";
import { creerRun } from "./runs";
import { CONSIGNE_REGISTRE } from "./service-shared";
import { ficheVersBrief } from "./sheet";
import { ficheCourante } from "./sheet-db";
import {
  BUT_PROMPT_FICHE,
  assetsDeFichePerimes,
  candidatDeFiche,
  ecritParLaFiche,
  promptFicheALancer,
  signaturePromptFiche,
  type OptionsPromptFiche,
} from "./sheet-prompt";
import type { BriefContenu } from "./types";
import { withEntryIds } from "./brief-entry-ids";
import type { SheetTarget } from "./visual-sheet";

/** The prompt written at a sheet's validation, with the database (rules in sheet-prompt.ts). */

/** The brief as it is now: the written one, otherwise the interview sheet turned into one (no brief yet during the interview). `stored`: the
 * written one; the other one's entry ids are made for this reading only (they find the entry's details), never kept on an asset: the asset is
 * attached to its entry when the draft is written (`ecrireBrouillon`). */
async function briefActuel(db: Db, projectId: number): Promise<{ contenu: BriefContenu; stored: boolean } | null> {
  const brief = await lireBriefDuProjet(db, projectId);
  if (brief && brief.statut !== "partiel") return { contenu: brief.contenu, stored: true };
  const [conv] = await db.select().from(agentConversations).where(and(eq(agentConversations.projectId, projectId), eq(agentConversations.portee, "projet")));
  if (!conv) return null;
  const [projet] = await db.select({ nom: projects.nom }).from(projects).where(eq(projects.id, projectId));
  return { contenu: withEntryIds(ficheVersBrief(await ficheCourante(db, conv), projet?.nom ?? "").contenu), stored: false };
}

/** The asset of a sheet's candidate: the one that keeps its entry's id, otherwise the one bearing its code. */
async function assetDuCandidat(db: Db, projectId: number, cand: { code: string; briefEntreeId: string | null }, stored: boolean) {
  if (stored && cand.briefEntreeId) {
    const [lie] = await db.select().from(assets).where(and(eq(assets.projectId, projectId), eq(assets.briefEntreeId, cand.briefEntreeId)));
    if (lie) return lie;
  }
  const [parCode] = await db.select().from(assets).where(and(eq(assets.projectId, projectId), eq(assets.code, cand.code)));
  return parCode ?? null;
}

const runsDeFiche = (db: Db, projectId: number) =>
  db
    .select({ id: agentRuns.id, statut: agentRuns.statut, options: agentRuns.options, resultat: agentRuns.resultat })
    .from(agentRuns)
    .where(and(eq(agentRuns.projectId, projectId), eq(agentRuns.but, BUT_PROMPT_FICHE)))
    .orderBy(asc(agentRuns.id));

const codeDuRun = (r: { options: unknown }): string | undefined => (r.options as Partial<OptionsPromptFiche> | null)?.code;

async function clauseStyle(db: Db, projectId: number): Promise<string> {
  const [p] = await db.select({ clauseStyle: projects.clauseStyle }).from(projects).where(eq(projects.id, projectId));
  return p?.clauseStyle ?? "";
}

/** After a validation is written: posts the task for this character or set, unless nothing that feeds it has changed. */
export async function lancerPromptFiche(db: Db, projectId: number, cible: SheetTarget, nom: string): Promise<void> {
  const actuel = await briefActuel(db, projectId);
  const brief = actuel?.contenu;
  const cand = brief && candidatDeFiche(brief, cible, nom);
  if (!actuel || !brief || !cand) return;
  const signature = signaturePromptFiche(brief, cand, await clauseStyle(db, projectId));
  const dernier = (await runsDeFiche(db, projectId)).filter((r) => codeDuRun(r) === cand.code).at(-1) ?? null;
  const asset = await assetDuCandidat(db, projectId, cand, actuel.stored);
  if (!promptFicheALancer(dernier, signature, !!asset)) return;
  // `existantId: null`: the input is built from the sheet as validated, never from the asset an earlier validation wrote.
  const e = await entreePromptAssetCandidat(db, projectId, { ...cand, existantId: null }, CONSIGNE_REGISTRE, undefined, brief);
  if (!e) return;
  if (dernier?.statut === "en_attente") await db.update(agentRuns).set({ statut: "annulee", finishedAt: new Date() }).where(and(eq(agentRuns.id, dernier.id), eq(agentRuns.statut, "en_attente")));
  const options: OptionsPromptFiche = { cible, nom, code: cand.code, signature, description: cand.description, variante: e.variante };
  await creerRun(db, { skill: "concept-artist", entree: e.entree, but: BUT_PROMPT_FICHE, projectId, conversationId: null, options, libelleSousTache: cand.libelle });
}

/** Skill return (called by the worker, in its transaction): if the sheet still says what the task was given, the asset is created (or
 * updated, when nobody has touched it) with the brief's description and the prompt. Otherwise the result is dropped. */
export async function ecrirePromptFiche(db: Db, projectId: number, options: unknown, sortie: { promptGeneration?: unknown }): Promise<void> {
  const { cible, nom, signature } = (options ?? {}) as Partial<OptionsPromptFiche>;
  const prompt = typeof sortie.promptGeneration === "string" ? sortie.promptGeneration.trim() : "";
  if (!prompt) throw new Error("Le prompt écrit pour la fiche est vide.");
  const actuel = await briefActuel(db, projectId);
  const brief = actuel?.contenu;
  const cand = brief && cible && candidatDeFiche(brief, cible, nom ?? "");
  if (!actuel || !brief || !cand || signaturePromptFiche(brief, cand, await clauseStyle(db, projectId)) !== signature) return;
  const valeurs = { description: cand.description, promptGeneration: prompt, methodeGeneration: "generation" };
  const existant = await assetDuCandidat(db, projectId, cand, actuel.stored);
  if (!existant) {
    // A written brief's entry id is kept; during the interview the asset is attached when the draft is written.
    const briefEntreeId = actuel.stored ? cand.briefEntreeId : null;
    await db.insert(assets).values({ projectId, code: cand.code, type: cand.type, label: libelleCourt(cand.nom, cand.type), briefEntreeId, ...valeurs }).onConflictDoNothing();
    return;
  }
  const intact = !existant.promptGeneration?.trim() ? !existant.valide && !existant.fichier : ecritParLaFiche(existant, await runsDeFiche(db, projectId));
  if (intact) await db.update(assets).set(valeurs).where(eq(assets.id, existant.id));
}

/** Whether a task of this project is still pending or running: the registry step waits for it. */
export async function promptFicheEnCours(db: Db, projectId: number): Promise<boolean> {
  const l = await db
    .select({ id: agentRuns.id })
    .from(agentRuns)
    .where(and(eq(agentRuns.projectId, projectId), eq(agentRuns.but, BUT_PROMPT_FICHE), inArray(agentRuns.statut, ["en_attente", "en_cours"])))
    .limit(1);
  return l.length > 0;
}

/** Removes the interview's assets that no longer match the brief (`assetsDeFichePerimes`), before the registry reads what exists. */
export async function retirerAssetsDeFichePerimes(db: Db, projectId: number, candidats: { code: string; description: string }[]): Promise<void> {
  const runs = await runsDeFiche(db, projectId);
  if (runs.length === 0) return;
  const existants = await db.select().from(assets).where(and(eq(assets.projectId, projectId), horsAffiches));
  const refs = await db.select({ id: planRefs.assetId }).from(planRefs).innerJoin(assets, eq(assets.id, planRefs.assetId)).where(eq(assets.projectId, projectId));
  const parents = await db.select({ id: assets.deriveDeId }).from(assets).where(and(eq(assets.projectId, projectId), isNotNull(assets.deriveDeId)));
  const lies = new Set([...refs, ...parents].flatMap((l) => (l.id == null ? [] : [l.id])));
  const perimes = assetsDeFichePerimes(existants, candidats, runs, lies);
  if (perimes.length) await db.delete(assets).where(inArray(assets.id, perimes.map((a) => a.id)));
}
