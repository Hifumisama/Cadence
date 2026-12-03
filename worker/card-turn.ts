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
  releasing?: Promise<void>;
};

export const newCardState = (): CardState => ({ mayBeLoaded: { comfyui: true, llm: true }, retryAt: {} });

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
  log: (message: string) => void;
  record: (event: string, fields: Record<string, unknown>) => void;
  now?: () => number;
};

const WAIT_SAID_MS = 1_000;
const RELEASE_RETRY_MS = 5_000;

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
        state.releasing = libererAvant(other, domain, turn.release, turn.log).then(() => {
          state.mayBeLoaded[other] = false;
          delete state.retryAt[other];
          turn.record("liberation_duree", { liberee: other, dureeMs: now() - start });
        }).catch((error: unknown) => {
          state.retryAt[other] = now() + RELEASE_RETRY_MS;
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
