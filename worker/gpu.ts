import { domaineAliberer, type DomaineGpu } from "../lib/renders/gpu";

export type Liberateurs = {
  comfyui: (signal: AbortSignal) => Promise<boolean>;
  llm: (signal: AbortSignal) => Promise<{ ok: boolean; detail: string }>;
};

const DELAI_MAX_MS = 40_000;

export class GpuReleaseError extends Error {
  /** For how long releases have kept failing (0: first failure, or a mere wait before retrying). */
  blockedMs = 0;
}

/** Keep release failures distinct from accepted requests and from a turn that needs no release. */
export async function libererAvant(
  dernier: DomaineGpu | null,
  prochain: DomaineGpu,
  lib: Liberateurs,
  journal: (message: string) => void = console.log,
  delaiMs: number = DELAI_MAX_MS,
): Promise<DomaineGpu | null> {
  const aLiberer = domaineAliberer(dernier, prochain);
  if (!aLiberer) return null;
  const qui = aLiberer === "comfyui" ? "ComfyUI" : "llama-swap";
  const contexte = dernier == null ? "domaine précédent inconnu" : `${dernier} → ${prochain}`;
  const controller = new AbortController();
  const message = `délai de ${delaiMs} ms dépassé`;
  let timeout: ReturnType<typeof setTimeout>;
  const elapsed = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      reject(new Error(message));
      controller.abort();
    }, delaiMs);
  });
  try {
    const release = aLiberer === "comfyui"
      ? lib.comfyui(controller.signal).then((ok) => ({ ok, detail: ok ? "déchargement confirmé par la file ComfyUI" : "déchargement ComfyUI non confirmé" }))
      : lib.llm(controller.signal);
    const result = await Promise.race([release, elapsed]);
    if (!result.ok) throw new Error(`déchargement refusé ou non confirmé (${result.detail})`);
    journal(`[worker] GPU (${contexte}) : ${result.detail} (${qui})`);
    return aLiberer;
  } catch (e) {
    const reason = `[worker] GPU (${contexte}) : libération ${qui} impossible (${(e as Error).message})`;
    journal(reason);
    throw new GpuReleaseError(reason);
  } finally {
    clearTimeout(timeout!);
  }
}
