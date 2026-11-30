/** Renders clips for the lab, straight through ComfyUI, without the worker's queue or the database: a clip is a prompt, its reference
 * images, a seed and a duration. It reuses the worker's own graph wiring (`injecterGeneration`) and wait (`attendreResultat`), so a lab
 * render is wired exactly like a production preview (0.4 MP, VID_Generation.json).
 *
 * RULES OF USE: a GPU session is only launched with the author's agreement, and the app's worker is stopped meanwhile (one ComfyUI queue).
 * Every remote name carries the `labo_` prefix (outputs, references, latent folder), so nothing collides with the app's files. */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { dureeEffectiveSecondes } from "../../lib/renders/image-grid";
import { verifierEntree, type WorkflowJson } from "../../worker/comfyui/mapping";
import { injecterGeneration, NODE_IDS_GENERATION } from "../../worker/comfyui/mappingThreeSteps";
import type { ComfyUIClient, SubmissionInput } from "../../worker/comfyui/types";
import { attendreResultat } from "../../worker/waiting";
import { REPO_ROOT } from "./files";

export type ClipRequest = {
  /** Unique within a session: names the output file. Letters, digits, dashes and underscores. */
  id: string;
  prompt: string;
  refs: { slot: number; path: string }[];
  seed: string;
  /** Nominal seconds (4 to 10), like a plan's generation duration. */
  dureeSecondes: number;
  /** Identifier of an earlier clip of the same session whose first-pass latent this one continues, like the app's « suite » plans
   * (VID_Generation_suite.json, whose output is trimmed of the context frames). */
  previous?: string;
};

export type ClipResult = {
  id: string;
  file: string | null;
  /** Duration measured in the file (ffprobe), null if unknown. */
  measuredSeconds: number | null;
  /** Duration the graph was asked for, on the frame grid. */
  effectiveSeconds: number;
  elapsedMs: number;
  promptId: string | null;
  error: string | null;
};

const NEVER_CANCELLED = { promesse: new Promise<"annulee">(() => {}) };
const WORKFLOW = resolve(REPO_ROOT, "workflows", "video-generation", "VID_Generation.json");
const WORKFLOW_SUITE = resolve(REPO_ROOT, "workflows", "video-generation", "VID_Generation_suite.json");
const prefixOf = (session: string, id: string) => `labo_${session}_${id}`;

/** Remote name of a reference: prefixed and fingerprinted by its path, so two images with the same name never overwrite each other. */
export const remoteRefName = (path: string): string => `labo_${createHash("sha256").update(resolve(path)).digest("hex").slice(0, 10)}_${basename(path)}`;

/** The submission the worker would build, from a lab request. Pure. */
export function submissionOf(request: ClipRequest, prefix: string): SubmissionInput {
  if (!/^[A-Za-z0-9_-]+$/.test(request.id)) throw new Error(`Identifiant de clip invalide : « ${request.id} ».`);
  const input: SubmissionInput = {
    promptAssemble: request.prompt,
    seed: request.seed,
    prefixeSortie: prefix,
    dureeSecondes: request.dureeSecondes,
    fps: 24,
    refsImage: request.refs.map((r) => ({ slot: r.slot, cheminLocal: r.path, nomDistant: remoteRefName(r.path) })),
    refsVideo: [],
    activerUpscale: false,
    megapixels: 0.4,
  };
  verifierEntree(input);
  return input;
}

function probeSeconds(file: string): number | null {
  if (!existsSync(file)) return null;
  try {
    const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const seconds = Number(out.trim());
    return Number.isFinite(seconds) ? Math.round(seconds * 100) / 100 : null;
  } catch {
    return null;
  }
}

/** One preview clip. Never throws for a render failure: the result says it (a session goes on with the next clip). */
async function renderClip(
  client: ComfyUIClient,
  request: ClipRequest,
  outDir: string,
  options: { session: string; delaiMs?: number; intervalleMs?: number; workflow?: WorkflowJson } = { session: "s" },
): Promise<ClipResult> {
  const prefix = prefixOf(options.session, request.id);
  const started = Date.now();
  const result: ClipResult = { id: request.id, file: null, measuredSeconds: null, effectiveSeconds: dureeEffectiveSecondes(request.dureeSecondes), elapsedMs: 0, promptId: null, error: null };
  try {
    const input = submissionOf(request, prefix);
    for (const ref of input.refsImage) {
      if (!existsSync(ref.cheminLocal)) throw new Error(`Image de référence introuvable : ${ref.cheminLocal}`);
      await client.uploadRef(ref.cheminLocal, ref.nomDistant!);
    }
    const workflow = options.workflow ?? (JSON.parse(readFileSync(request.previous ? WORKFLOW_SUITE : WORKFLOW, "utf8")) as WorkflowJson);
    const graph = injecterGeneration(workflow, input, prefix, request.previous ? prefixOf(options.session, request.previous) : undefined);
    const suivi = await client.ouvrirSuivi(() => {}).catch(() => null);
    try {
      result.promptId = await client.submitGraph(graph);
      const issue = await attendreResultat({
        suivi,
        promptId: result.promptId,
        delaiMs: options.delaiMs ?? 30 * 60_000,
        intervalleMs: options.intervalleMs ?? 5000,
        lire: () => client.pollImage(result.promptId!, NODE_IDS_GENERATION.apercu),
        surveillance: NEVER_CANCELLED,
      });
      if (issue === "delai") {
        // Unlike the worker today (defect D9), a lab render that times out is interrupted: nothing piles up behind it.
        await client.interrompre(result.promptId);
        throw new Error("Délai dépassé : rendu interrompu.");
      }
      if (issue === "annulee") throw new Error("Annulé.");
      if (issue.statut === "erreur") throw new Error(issue.message);
      mkdirSync(outDir, { recursive: true });
      const file = join(outDir, `${request.id}.mp4`);
      await client.fetchOutput(issue.cheminSortieDistant, file);
      result.file = file;
      result.measuredSeconds = probeSeconds(file);
    } finally {
      suivi?.fermer();
    }
  } catch (e) {
    result.error = (e as Error).message.replace(/https?:\/\/[^\s)]+/g, "<url>");
  }
  result.elapsedMs = Date.now() - started;
  return result;
}

/** Renders clips in order and writes `renders.json` after each one (a stopped session keeps what it made). */
export async function renderSession(client: ComfyUIClient, requests: ClipRequest[], outDir: string, session: string, log: (line: string) => void): Promise<ClipResult[]> {
  if (new Set(requests.map((r) => r.id)).size !== requests.length) throw new Error("Deux clips portent le même identifiant.");
  if (!(await client.healthcheck())) throw new Error("ComfyUI ne répond pas.");
  const results: ClipResult[] = [];
  for (const [i, request] of requests.entries()) {
    // A continuation without its previous clip would render something else under the same name: it fails, saying so.
    const orphan = request.previous !== undefined && !results.some((x) => x.id === request.previous && x.error === null);
    const r: ClipResult = orphan
      ? { id: request.id, file: null, measuredSeconds: null, effectiveSeconds: dureeEffectiveSecondes(request.dureeSecondes), elapsedMs: 0, promptId: null, error: `Clip précédent « ${request.previous} » non rendu dans cette séance.` }
      : await renderClip(client, request, outDir, { session });
    results.push(r);
    writeFileSync(join(outDir, "renders.json"), `${JSON.stringify(results, null, 2)}\n`);
    log(`${i + 1}/${requests.length} ${request.id} : ${r.error ?? `ok (${Math.round(r.elapsedMs / 1000)} s, ${r.measuredSeconds ?? "?"} s mesurées)`}`);
  }
  return results;
}
