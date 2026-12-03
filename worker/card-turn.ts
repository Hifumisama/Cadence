import { and, eq } from "drizzle-orm";
import { db } from "../db";
import { formulaires } from "../db/schema";
import type { GenreTache } from "../lib/renders/gpu";
import { libererAvant, type Liberateurs } from "./gpu";
import type { VerrouGpu } from "./gpu-lock";

/** A task's turn on the graphics card. Most tasks share it (worker/gpu-lock.ts). Some take it alone:
 * - the upscale, which does not fit next to the text model (unloaded first);
 * - the writings of an « exclusive project » (P6): a project being created (the installer, 2026-10-19), or being filled in through the
 *   film form, and any writing of the form. Their large model does not fit next to ComfyUI, released before them; calls of the same
 *   group run together (they share the server's slots);
 * - after a writing of the form, the next image or video: the text model is unloaded for it, alone on the card.
 * So while the form's model writes, images wait, and the swap between the two always happens. */

export type Writing = "creation" | "form" | null;

/** What may sit in the card's memory since the last release. Both true at startup: unknown. */
export type CardState = { comfyMayBeLoaded: boolean; formModelMayBeLoaded: boolean };

export const newCardState = (): CardState => ({ comfyMayBeLoaded: true, formModelMayBeLoaded: true });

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
  /** An LLM call of an exclusive project. */
  writing: Writing;
  upscale: boolean;
  release: Liberateurs;
  log: (message: string) => void;
  record: (event: string, fields: Record<string, unknown>) => void;
  now?: () => number;
};

/** Below this wait, nothing is worth saying. */
const WAIT_SAID_MS = 1_000;

const AGAIN = Symbol("again");

export async function takeCard<T>(turn: Turn, work: () => Promise<T>): Promise<T> {
  const { lock, state, kind, id, writing, upscale } = turn;
  const now = turn.now ?? Date.now;
  const comfy = kind !== "llm";
  const asked = now();
  for (;;) {
    const swap = comfy && (upscale || state.formModelMayBeLoaded);
    const alone = upscale || writing != null || swap;
    const result = await lock.avec(
      alone,
      async (): Promise<T | typeof AGAIN> => {
        // A form writing ran while this task waited for a shared turn: it needs the card alone after all.
        if (!alone && comfy && state.formModelMayBeLoaded) return AGAIN;
        const waitedMs = now() - asked;
        const reason = upscale ? "upscale" : writing ? `rédaction (${writing})` : swap ? "bascule texte vers ComfyUI" : "partagé";
        turn.record("attente_gpu", { genre: kind, id, attenteMs: waitedMs, seul: alone, motif: reason });
        if (waitedMs >= WAIT_SAID_MS) turn.log(`[worker] GPU : ${kind} ${id} a attendu son tour ${Math.round(waitedMs / 1000)} s (${reason})`);

        // Best effort, never blocking.
        const releaseStart = now();
        const freed = swap
          ? await libererAvant(null, "comfyui", turn.release, turn.log)
          : writing && state.comfyMayBeLoaded
            ? await libererAvant(null, "llm", turn.release, turn.log)
            : null;
        if (swap) state.formModelMayBeLoaded = false;
        if (freed === "comfyui") state.comfyMayBeLoaded = false;
        if (freed) turn.record("liberation_duree", { liberee: freed, dureeMs: now() - releaseStart });
        if (writing === "form") state.formModelMayBeLoaded = true;

        const done = await work();
        if (comfy) state.comfyMayBeLoaded = true;
        return done;
      },
      writing && !upscale ? writing : null,
    );
    if (result !== AGAIN) return result;
  }
}
