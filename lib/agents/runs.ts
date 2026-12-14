import { and, asc, count, eq } from "drizzle-orm";
import { db } from "../../db";
import { agentRuns, assetGenerations } from "../../db/schema";
import type { Tx } from "../clips/clip-order";
import { BUT_DESCRIPTION } from "./sheet-description";
import { BUT_PROMPT_FICHE } from "./sheet-prompt";
import { BUT_RELECTURE_SCENE } from "./scene-review";
import type { EtatTache } from "./types";

/** LLM tasks of the agent system (agent_runs): queuing and reading the state. */

type DbOuTx = typeof db | Tx;
export type ButRun = "tour" | "brief" | "proposition" | "affiche" | "essai" | "prompt-fiche" | "decrit-asset" | typeof BUT_RELECTURE_SCENE;

export async function creerRun(
  d: DbOuTx,
  p: {
    skill: string;
    entree: object;
    but: ButRun;
    projectId: number;
    conversationId: number | null;
    propositionId?: number | null;
    options?: { modele?: string; variante?: string; [cle: string]: unknown } | null;
    /** Batch: the subtask ("ep:12") and what the review says about it ("Épisode 1 · Le sel"). */
    cleSousTache?: string | null;
    libelleSousTache?: string | null;
    /** The request (iteration…) this task is a step of: lib/tasks/requests.ts. */
    demandeId?: number | null;
  },
): Promise<{ id: number; uuid: string }> {
  const [run] = await d
    .insert(agentRuns)
    .values({
      skill: p.skill,
      entree: p.entree,
      options: p.options ?? null,
      projectId: p.projectId,
      but: p.but,
      conversationId: p.conversationId,
      propositionId: p.propositionId ?? null,
      cleSousTache: p.cleSousTache ?? null,
      libelleSousTache: p.libelleSousTache ?? null,
      demandeId: p.demandeId ?? null,
    })
    .returning({ id: agentRuns.id, uuid: agentRuns.uuid });
  return run!;
}

/** The order the worker takes the pending calls in: the steps of a request first (see worker/scheduler.ts), the prompts of the validated
 * sheets (sheet-prompt.ts) after everything else, so that an interview turn never waits behind them; then FIFO. Pure. */
export function ordreFileLlm(a: RangFileLlm, b: RangFileLlm): number {
  const palier = (r: RangFileLlm) => (r.demandeId != null ? 0 : r.but === BUT_PROMPT_FICHE || r.but === BUT_DESCRIPTION ? 2 : 1);
  return palier(a) - palier(b) || a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id;
}
type RangFileLlm = { id: number; createdAt: Date; demandeId: number | null; but: string | null };

/** A task's state for the interface; `positionFile` = rank among the pending GPU tasks
 * that go before it (images first, then older LLM calls; the video goes after). */
export async function etatTache(runId: number | null): Promise<EtatTache | null> {
  if (runId == null) return null;
  const [r] = await db.select().from(agentRuns).where(eq(agentRuns.id, runId));
  if (!r) return null;
  let positionFile: number | null = null;
  if (r.statut === "en_attente") {
    const [{ n: images } = { n: 0 }] = await db.select({ n: count() }).from(assetGenerations).where(eq(assetGenerations.statut, "en_attente"));
    const attente = await lireFileLlm();
    positionFile = images + attente.filter((x) => ordreFileLlm(x, r) < 0).length + 1;
  }
  return {
    runUuid: r.uuid,
    but: (r.but ?? "tour") as ButRun,
    statut: r.statut as EtatTache["statut"],
    progressionJetons: r.progressionJetons,
    fluxTexte: r.statut === "en_cours" ? r.fluxTexte : null,
    fluxReflexion: r.statut === "en_cours" ? r.fluxReflexion : null,
    erreur: r.erreur,
    positionFile,
  };
}

const lireFileLlm = () => db.select({ id: agentRuns.id, createdAt: agentRuns.createdAt, demandeId: agentRuns.demandeId, but: agentRuns.but }).from(agentRuns).where(eq(agentRuns.statut, "en_attente"));

/** The rank of EACH pending agent task in the GPU queue (1 = next), in the order
 * the worker takes them: pending images go first, then the LLM calls from oldest to
 * newest. A single read for a whole batch. */
export async function positionsFile(): Promise<Map<number, number>> {
  const [{ n: images } = { n: 0 }] = await db.select({ n: count() }).from(assetGenerations).where(eq(assetGenerations.statut, "en_attente"));
  const attente = (await lireFileLlm()).sort(ordreFileLlm);
  return new Map(attente.map((r, i) => [r.id, Number(images) + i + 1]));
}

/** The task occupying the conversation (pending or running), or null: the one a refusal must NAME
 * so the user can cancel it. Priority to the oldest running one, otherwise to the oldest pending one. */
export type TacheBloquante = { runUuid: string; skill: string; but: ButRun; statut: "en_attente" | "en_cours"; libelle: string | null };

export async function tacheBloquante(conversationId: number, buts?: ButRun[], d: DbOuTx = db): Promise<TacheBloquante | null> {
  const l = await d
    .select({ uuid: agentRuns.uuid, skill: agentRuns.skill, statut: agentRuns.statut, but: agentRuns.but, libelle: agentRuns.libelleSousTache })
    .from(agentRuns)
    .where(eq(agentRuns.conversationId, conversationId))
    .orderBy(asc(agentRuns.createdAt), asc(agentRuns.id));
  const actifs = l.filter((r) => (r.statut === "en_attente" || r.statut === "en_cours") && (!buts || buts.includes((r.but ?? "tour") as ButRun)));
  const r = actifs.find((x) => x.statut === "en_cours") ?? actifs[0];
  if (!r) return null;
  return { runUuid: r.uuid, skill: r.skill, but: (r.but ?? "tour") as ButRun, statut: r.statut as "en_attente" | "en_cours", libelle: r.libelle };
}

/** `true` if a task of this conversation is pending or running (one turn at a time). */
export async function tacheActive(conversationId: number, buts?: ButRun[]): Promise<boolean> {
  return (await tacheBloquante(conversationId, buts)) != null;
}
