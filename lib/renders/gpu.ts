/** GPU domain and scheduling rules shared by the worker and the task display. */

export type GenreTache = "image" | "llm" | "video";

/** The two sides that fight over VRAM. */
export type DomaineGpu = "comfyui" | "llm";

export const DOMAINE_GENRE: Record<GenreTache, DomaineGpu> = {
  image: "comfyui",
  video: "comfyui",
  llm: "llm",
};

export const domaineDe = (genre: GenreTache): DomaineGpu => DOMAINE_GENRE[genre];

/** Taking order, smaller = higher priority: short tasks first
 * (an image is redone in seconds, an LLM call lasts 1 to 3 min, a video 1 min 30
 * to 4 min). Two kinds can share a tier: then the domain of the previous
 * task breaks the tie (fewer model reloads). */
export const PRIORITE_GENRE: Record<GenreTache, number> = { image: 0, llm: 1, video: 2 };

/** Which domain to unload before launching a task of the domain `prochain`?
 * - same domain as the previous task: nothing (the models are already there);
 * - different domain: we unload the OTHER domain (the one that has just served);
 * - previous unknown (worker that has just started): we unload the other domain
 *   out of caution, it is harmless when it is already empty (one extra call). */
export function domaineAliberer(dernier: DomaineGpu | null, prochain: DomaineGpu): DomaineGpu | null {
  if (dernier === prochain) return null;
  return prochain === "llm" ? "comfyui" : "llm";
}
