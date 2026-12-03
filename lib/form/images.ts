/** The images drawn during the form: what each card's image is tied to and where its making stands. Pure; the database side is
 * images-db.ts. Per document: ALL the prompts are written first, then ALL the images are drawn, so that the card changes hands (text
 * model, image model) as little as possible. */

/** One making of an image. `source`: fingerprint of what it is drawn from. */
export type ImageJob =
  | { phase: "prompt" | "ready"; source: string; runUuid: string }
  | { phase: "image"; source: string; runUuid: string; generationId: number }
  | { phase: "failed"; source: string; runUuid: string; error: string; generationId?: number };

export type ImageEntry = {
  /** The registry asset of the card, whatever its name becomes. */
  assetId: number;
  /** Only assets created by this form can be removed with their card. */
  owned?: true;
  /** The name it was registered under: a card named otherwise at the next validation is a rename. */
  name: string;
  /** Fingerprint of what the asset's current image was drawn from; null while it has none. */
  made: string | null;
  /** Asset file timestamp for the image described by made. */
  madeAt?: number;
  job: ImageJob | null;
};

/** By item key: `<document>:<card>`. */
export type Images = Record<string, ImageEntry>;

export const imageKey = (document: string, cardId: string): string => `${document}:${cardId}`;
export const documentOfImage = (key: string): string => key.split(":")[0]!;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const text = (v: unknown): v is string => typeof v === "string" && v !== "";

function readJob(v: unknown): ImageJob | null {
  const o = obj(v);
  if (!text(o.source) || !text(o.runUuid)) return null;
  const base = { source: o.source, runUuid: o.runUuid };
  if (o.phase === "prompt" || o.phase === "ready") return { phase: o.phase, ...base };
  if (o.phase === "image" && typeof o.generationId === "number") return { phase: "image", ...base, generationId: o.generationId };
  if (o.phase === "failed") return { phase: "failed", ...base, ...(typeof o.generationId === "number" ? { generationId: o.generationId } : {}), error: typeof o.error === "string" ? o.error.slice(0, 500) : "" };
  return null;
}

export function readImageEntries(v: unknown): Images {
  return Object.fromEntries(
    Object.entries(obj(v)).flatMap(([key, raw]): [string, ImageEntry][] => {
      const o = obj(raw);
      if (typeof o.assetId !== "number" || typeof o.name !== "string") return [];
      return [[key, { assetId: o.assetId, ...(o.owned === true ? { owned: true } : {}), name: o.name, made: text(o.made) ? o.made : null, ...(typeof o.madeAt === "number" ? { madeAt: o.madeAt } : {}), job: readJob(o.job) }]];
    }),
  );
}

/** A card may remove its own registry row only before an image has ever been attached. */
export function canRemoveCardAsset(entry: ImageEntry, asset: { fichier: string | null; fichierAt: Date | null }): boolean {
  return entry.owned === true && !asset.fichier && !asset.fichierAt;
}

/** Whether the worker still has something to do with this entry. */
export const isMaking = (entry: ImageEntry): boolean => entry.job != null && entry.job.phase !== "failed";

/** The image (or the one being made) was drawn from something else than what the card says today (P9). */
export function isOutdated(drawnFrom: string | null, current: string): boolean {
  return drawnFrom != null && drawnFrom !== current;
}

/** A pending redraw never describes the file displayed next to it. */
export function displayedImageSource(entry: ImageEntry, fileAt: number | undefined, drawing?: Drawing): string | null {
  if (fileAt === undefined) return null;
  if (entry.job?.phase === "image" && drawing?.adoptedAt?.getTime() === fileAt) return entry.job.source;
  // Entries written before `madeAt` existed describe the asset's image: without this they all read as to redo.
  return entry.madeAt === undefined || entry.madeAt === fileAt ? entry.made : null;
}

export type PromptRun = { statut: string; resultat: unknown; erreur: string | null };
export type Drawing = { statut: string; erreur: string | null; adoptedAt: Date | null; finishedAt: Date | null };

/** The worker adopts a drawing just after marking it finished: it is given this long before the adoption is held to have failed. */
const ADOPTION_GRACE_MS = 60_000;

type Plan = {
  images: Images;
  /** Prompts that arrived: to write on their asset. */
  prompts: { key: string; prompt: string }[];
  /** Entries whose image can be queued now: every prompt of their document is over. */
  queue: string[];
};

const failed = (job: ImageJob, error: string): ImageJob => ({ phase: "failed", source: job.source, runUuid: job.runUuid, ...("generationId" in job ? { generationId: job.generationId } : {}), error });

function nextPromptJob(job: ImageJob, run: PromptRun | undefined): { job: ImageJob; prompt?: string } {
  if (run?.statut === "en_attente" || run?.statut === "en_cours") return { job };
  if (!run) return { job: failed(job, "L’écriture du prompt a disparu de la file.") };
  if (run.statut === "annulee") return { job: failed(job, "Écriture du prompt annulée.") };
  if (run.statut !== "termine") return { job: failed(job, `Le prompt n’a pas pu être écrit. ${run.erreur ?? ""}`.trim()) };
  const prompt = String(obj(run.resultat).promptGeneration ?? "").trim();
  return prompt ? { job: { phase: "ready", source: job.source, runUuid: job.runUuid }, prompt } : { job: failed(job, "Le prompt écrit est vide.") };
}

/** What a finished drawing leaves: the entry holds a new image (`made`), or says why not; unchanged while it waits or renders. */
function afterDrawing(entry: ImageEntry, job: ImageJob, drawing: Drawing | undefined, now: number): ImageEntry {
  if (!drawing) return { ...entry, job: failed(job, "La génération de l’image a disparu de la file.") };
  if (drawing.statut === "echoue") return { ...entry, job: failed(job, drawing.erreur ?? "La génération a échoué.") };
  if (drawing.statut === "annulee") return { ...entry, job: failed(job, "Génération annulée.") };
  if (drawing.statut !== "termine") return entry;
  if (drawing.adoptedAt) return { ...entry, made: job.source, madeAt: drawing.adoptedAt.getTime(), job: null };
  const waited = now - (drawing.finishedAt?.getTime() ?? 0);
  return waited < ADOPTION_GRACE_MS ? entry : { ...entry, job: failed(job, "L’image dessinée n’a pas pu être gardée.") };
}

/** One step of the making, from what the queue says. The same `images` object when nothing moves. */
export function planImages(images: Images, runs: ReadonlyMap<string, PromptRun>, drawings: ReadonlyMap<number, Drawing>, now: number): Plan {
  const next: Images = { ...images };
  const prompts: Plan["prompts"] = [];
  let moved = false;
  const set = (key: string, entry: ImageEntry) => {
    next[key] = entry;
    moved = true;
  };
  for (const [key, entry] of Object.entries(images)) {
    const job = entry.job;
    if (job?.phase === "prompt") {
      const r = nextPromptJob(job, runs.get(job.runUuid));
      if (r.job !== job) set(key, { ...entry, job: r.job });
      if (r.prompt) prompts.push({ key, prompt: r.prompt });
    } else if (job?.phase === "image") {
      const after = afterDrawing(entry, job, drawings.get(job.generationId), now);
      if (after !== entry) set(key, after);
    }
  }
  const writing = new Set(Object.entries(next).filter(([, e]) => e.job?.phase === "prompt").map(([k]) => documentOfImage(k)));
  const queue = Object.entries(next).filter(([k, e]) => e.job?.phase === "ready" && !writing.has(documentOfImage(k))).map(([k]) => k);
  return { images: moved ? next : images, prompts, queue };
}
