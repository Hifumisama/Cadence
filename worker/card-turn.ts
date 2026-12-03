import { and, eq } from "drizzle-orm";
import { db } from "../db";
import { formulaires } from "../db/schema";
import { domaineDe, type DomaineGpu, type GenreTache } from "../lib/renders/gpu";
import { GpuReleaseError, libererAvant, type Liberateurs } from "./gpu";
import type { VerrouGpu } from "./gpu-lock";

export type Writing = "creation" | "form" | null;

/** Both domains start unknown. A failed operation can still have loaded a model. */
export type CardState = {
  mayBeLoaded: Record<DomaineGpu, boolean>;
  retryAt: Partial<Record<DomaineGpu, number>>;
  /** Unbroken series of failed releases, per side. */
  failing: Partial<Record<DomaineGpu, { since: number; last: number }>>;
  releasing?: Promise<void>;
};

export const newCardState = (): CardState => ({ mayBeLoaded: { comfyui: true, llm: true }, retryAt: {}, failing: {} });

/** Is the project being filled in through the film form? */
export async function formInProgress(projectId: number | null): Promise<boolean> {
  if (projectId == null) return false;
  const [form] = await db.select({ id: formulaires.id }).from(formulaires).where(and(eq(formulaires.projectId, projectId), eq(formulaires.statut, "en_cours"))).limit(1);
  return form != null;
}

export type Turn = {
  lock: VerrouGpu;
  state: CardState;
  kind: GenreTache;
  id: number;
  writing: Writing;
  upscale: boolean;
  release: Liberateurs;
  /** A service that does not answer has nothing to protect: its release is not required. */
  reachable: (domain: DomaineGpu) => Promise<boolean>;
  log: (message: string) => void;
  record: (event: string, fields: Record<string, unknown>) => void;
  now?: () => number;
};

const WAIT_SAID_MS = 1_000;
const RELEASE_RETRY_MS = 5_000;
/** Failures further apart than this are not one series. */
const SERIES_GAP_MS = 120_000;

export async function takeCard<T>(turn: Turn, work: () => Promise<T>): Promise<T> {
  const { lock, state, kind, id, writing, upscale } = turn;
  const now = turn.now ?? Date.now;
  const domain = domaineDe(kind);
  const other = domain === "llm" ? "comfyui" : "llm";
  const asked = now();
  const reason = upscale ? "upscale" : writing ? `rédaction (${writing})` : domain;
  const checkRetry = () => {
    if ((state.retryAt[other] ?? 0) > now()) throw new GpuReleaseError("Déchargement GPU en attente de relance.");
  };
  checkRetry();
  return lock.avec(true, async () => {
    checkRetry();
    const waitedMs = now() - asked;
    turn.record("attente_gpu", { genre: kind, id, attenteMs: waitedMs, seul: true, motif: reason });
    if (waitedMs >= WAIT_SAID_MS) turn.log(`[worker] GPU : ${kind} ${id} a attendu son tour ${Math.round(waitedMs / 1000)} s (${reason})`);

    if (state.mayBeLoaded[other]) {
      // Compatible LLM turns wait for the same confirmation before any of them sends a request.
      if (!state.releasing) {
        const start = now();
        const releaseOther = async () => {
          if (!(await turn.reachable(other))) {
            // Still presumed loaded: the next turn asks again, in case it is back.
            turn.log(`[worker] GPU : ${other === "comfyui" ? "ComfyUI" : "llama-swap"} injoignable, ${kind} ${id} part sans déchargement`);
            return;
          }
          await libererAvant(other, domain, turn.release, turn.log);
          state.mayBeLoaded[other] = false;
          turn.record("liberation_duree", { liberee: other, dureeMs: now() - start });
        };
        state.releasing = releaseOther().then(() => {
          delete state.retryAt[other];
          delete state.failing[other];
        }).catch((error: unknown) => {
          const at = now();
          const series = state.failing[other];
          const since = series && at - series.last <= SERIES_GAP_MS ? series.since : start;
          state.failing[other] = { since, last: at };
          state.retryAt[other] = at + RELEASE_RETRY_MS;
          if (error instanceof GpuReleaseError) error.blockedMs = at - since;
          throw error;
        }).finally(() => {
          delete state.releasing;
        });
      }
      await state.releasing;
    }
    state.mayBeLoaded[domain] = true;
    return work();
  }, upscale ? null : writing ?? domain);
}
