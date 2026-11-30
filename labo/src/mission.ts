/** Missions of the new core (refonte des fondations, phase 1), prototyped in the lab.
 *
 * A MISSION is a skill that does not exist in production yet: its folder lives under `labo/proposals/<skill>/`, with the same layout as a
 * production skill (`SKILL.md` with its frontmatter, `assets/sortie.schema.json`, optional `references/`). An ARM is one way of running it
 * (reasoning on or off, output cap, temperature, number of resends, or another folder of the same skill). A run replays a mission dataset
 * with several arms through the production executor (`executerSkill`), without any database trace, and keeps every raw answer.
 *
 * Unlike `run.ts` (bound to `scenario-scene` and its campaigns), nothing here knows a particular skill: what a mission checks is given by
 * the mission itself. Its checks are split in two, as in the target architecture: BLOCKING findings trigger the resend (a format the code
 * can prove wrong), SIGNALS are only recorded (judgement, never a resend). */

import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { creerFournisseur, modelePourSkill } from "../../lib/llm/config";
import { executerSkill } from "../../lib/llm/execute";
import { chargerSkill } from "../../lib/llm/skills";
import { ErreurLlm, type FournisseurLlm } from "../../lib/llm/types";
import { datasetPath, gitState, LAB_ROOT } from "./files";
import { recording } from "./run";
import type { CallRecord } from "./types";

type Findings = { blocking: string[]; signals: string[] };

export type Mission = {
  /** Name of the skill, and of its folder under `labo/proposals/`. */
  skill: string;
  label: string;
  /** What the code can say about an output. Absent: only the schema is checked (by the executor). */
  check?: (output: unknown, input: unknown) => Findings;
  /** Mechanical corrections of what has only one right answer (a format detail), applied BEFORE the check, so that they never cost a
   * resend. Each one says what it changed; the run keeps the raw answer in its attempts. */
  repair?: (output: unknown, input: unknown) => { output: unknown; repairs: string[] };
};

export type Arm = {
  id: string;
  label: string;
  thinking: boolean;
  maxTokens?: number;
  /** Fixed and recorded: no arm relies on the server's default. */
  temperature?: number;
  /** Resends on BLOCKING findings (default 1). */
  maxResends?: number;
  /** Another folder of the same skill, relative to `labo/` (default `proposals/<skill>`). */
  skillDir?: string;
};

export type MissionCase = { id: string; input: unknown; meta?: Record<string, unknown> };

/** A frozen set of inputs for one mission. `source` says where the inputs come from (export, hand-written reference…). */
export type MissionDataset = { name: string; mission: string; createdAt: string; commit: string; source: string; cases: MissionCase[] };

export type MissionRecord = {
  caseId: string;
  arm: string;
  repetition: number;
  startedAt: string;
  input: unknown;
  attempts: CallRecord["attempts"];
  output: unknown;
  /** Mechanical corrections applied to the kept output (empty when none). */
  repairs?: string[];
  /** What the mission's check says about the KEPT output (after resends); null when it failed or has no check. */
  findings: Findings | null;
  resends: number;
  error: string | null;
  errorCode?: string;
  failedMs?: number;
};

export type MissionManifest = {
  kind: "mission";
  id: string;
  mission: string;
  dataset: string;
  startedAt: string;
  commit: string;
  dirty: boolean;
  model: string;
  repetitions: number;
  arms: (Arm & { body: Record<string, unknown>; systemHash: string; systemChars: number })[];
  cases: string[];
};

/** The missions the lab knows. Each step of the phase 1 adds its own (P1, P8…). */
const MISSIONS = new Map<string, Mission>();

export function registerMission(mission: Mission): void {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(mission.skill)) throw new Error(`Nom de mission invalide : « ${mission.skill} ».`);
  MISSIONS.set(mission.skill, mission);
}

function missionById(skill: string): Mission {
  const found = MISSIONS.get(skill);
  if (!found) throw new Error(`Mission inconnue : « ${skill} ». Missions définies : ${[...MISSIONS.keys()].join(", ") || "aucune"}.`);
  return found;
}

/** Only the reasoning switch: every arm says it explicitly, so the server's default never decides. */
const thinkingBody = (thinking: boolean): Record<string, unknown> => ({ chat_template_kwargs: { enable_thinking: thinking } });

export function readMissionDataset(name: string): MissionDataset {
  const dataset = JSON.parse(readFileSync(datasetPath(name), "utf8")) as MissionDataset;
  if (!dataset.mission || !Array.isArray(dataset.cases)) throw new Error(`Le jeu « ${name} » n'est pas un jeu de mission.`);
  return dataset;
}

/** Writes a mission dataset once: a frozen set is never overwritten. */
export function writeMissionDataset(dataset: MissionDataset, path = datasetPath(dataset.name)): string {
  const ids = dataset.cases.map((c) => c.id);
  if (new Set(ids).size !== ids.length) throw new Error("Deux cas portent le même identifiant.");
  mkdirSync(resolve(path, ".."), { recursive: true });
  writeFileSync(path, `${JSON.stringify(dataset, null, 2)}\n`, { flag: "wx" });
  return path;
}

/** Copies the mission's folder under `root/agents/skills/<skill>/` (the layout `chargerSkill` reads) and fingerprints the assembled prompt. */
function materializeMission(mission: Mission, arm: Arm, root: string, labRoot = LAB_ROOT): { systemHash: string; systemChars: number } {
  const source = resolve(labRoot, arm.skillDir ?? join("proposals", mission.skill));
  if (!existsSync(join(source, "SKILL.md"))) throw new Error(`Pas de SKILL.md dans ${source}.`);
  cpSync(source, join(root, "agents", "skills", mission.skill), { recursive: true, errorOnExist: true, force: false });
  const skill = chargerSkill(mission.skill, root);
  return { systemHash: createHash("sha256").update(skill.systeme).digest("hex"), systemChars: skill.caracteres };
}

export type MissionPlan = { manifest: MissionManifest; mission: Mission; cases: MissionCase[]; calls: number };

/** What a run would do, without writing or calling anything. */
export function planMission(
  options: { mission: string; dataset: string; arms: Arm[]; repetitions: number; only?: string[]; model?: string },
  now = new Date(),
  read: (name: string) => MissionDataset = readMissionDataset,
): MissionPlan {
  const mission = missionById(options.mission);
  const dataset = read(options.dataset);
  if (dataset.mission !== mission.skill) throw new Error(`Le jeu « ${options.dataset} » est fait pour la mission « ${dataset.mission} », pas « ${mission.skill} ».`);
  if (options.arms.length === 0) throw new Error("Au moins un bras est nécessaire.");
  if (new Set(options.arms.map((a) => a.id)).size !== options.arms.length) throw new Error("Deux bras portent le même identifiant.");
  if (!Number.isInteger(options.repetitions) || options.repetitions < 1) throw new Error("Le nombre de répétitions doit être un entier d'au moins 1.");
  const cases = dataset.cases.filter((c) => !options.only?.length || options.only.some((o) => c.id === o || c.id.startsWith(`${o}-`)));
  if (cases.length === 0) throw new Error("Aucun cas ne correspond.");
  const manifest: MissionManifest = {
    kind: "mission",
    id: `${now.toISOString().slice(0, 19).replace(/[:T]/g, "-")}-${mission.skill}-${options.dataset}`,
    mission: mission.skill,
    dataset: options.dataset,
    startedAt: now.toISOString(),
    ...gitState(),
    model: options.model ?? modelePourSkill(mission.skill),
    repetitions: options.repetitions,
    arms: options.arms.map((a) => ({ ...a, body: thinkingBody(a.thinking), systemHash: "", systemChars: 0 })),
    cases: cases.map((c) => c.id),
  };
  return { manifest, mission, cases, calls: cases.length * options.arms.length * options.repetitions };
}

const repaired = (mission: Mission, json: unknown, input: unknown) => (mission.repair ? mission.repair(json, input) : { output: json, repairs: [] });

async function executeOnce(record: MissionRecord, mission: Mission, arm: MissionManifest["arms"][number], root: string, model: string, provider: FournisseurLlm): Promise<void> {
  try {
    const result = await executerSkill(mission.skill, record.input as object, {
      racine: root,
      fournisseur: recording(provider, record, {}),
      modele: model,
      corps: arm.body,
      ...(arm.maxTokens ? { maxTokens: arm.maxTokens } : {}),
      ...(arm.temperature !== undefined ? { temperature: arm.temperature } : {}),
      maxRenvois: arm.maxResends ?? 1,
      enregistrer: null,
      ...(mission.check ? { controler: (json: unknown) => mission.check!(repaired(mission, json, record.input).output, record.input).blocking } : {}),
    });
    const kept = repaired(mission, result.json, record.input);
    record.output = kept.output;
    record.repairs = kept.repairs;
    record.resends = result.renvois;
    record.findings = mission.check ? mission.check(kept.output, record.input) : null;
  } catch (e) {
    record.resends = Math.max(0, record.attempts.length - 1);
    // Run files may be shared: the address of the LLM server stays out of them.
    record.error = (e as Error).message.replace(/https?:\/\/[^\s)]+/g, "<url>");
    if (e instanceof ErreurLlm) record.errorCode = e.code;
  }
}

/** Runs the plan: arms alternate inside each case and repetition, so that a drift of the server hits them equally. */
export async function launchMission(plan: MissionPlan, log: (line: string) => void, provider: FournisseurLlm = creerFournisseur(), runsRoot = resolve(LAB_ROOT, "runs"), labRoot = LAB_ROOT): Promise<string> {
  const folder = join(runsRoot, plan.manifest.id);
  if (existsSync(folder)) throw new Error(`Le dossier ${folder} existe déjà.`);
  mkdirSync(join(folder, "calls"), { recursive: true });
  const roots = new Map<string, string>();
  for (const arm of plan.manifest.arms) {
    const root = join(folder, "arms", arm.id);
    Object.assign(arm, materializeMission(plan.mission, arm, root, labRoot));
    roots.set(arm.id, root);
  }
  writeFileSync(join(folder, "manifest.json"), `${JSON.stringify(plan.manifest, null, 2)}\n`);

  let done = 0;
  for (let repetition = 1; repetition <= plan.manifest.repetitions; repetition++) {
    for (const item of plan.cases) {
      for (const arm of plan.manifest.arms) {
        const record: MissionRecord = { caseId: item.id, arm: arm.id, repetition, startedAt: new Date().toISOString(), input: item.input, attempts: [], output: null, findings: null, resends: 0, error: null };
        await executeOnce(record, plan.mission, arm, roots.get(arm.id)!, plan.manifest.model, provider);
        writeFileSync(join(folder, "calls", `${item.id}__${arm.id}__r${repetition}.json`), `${JSON.stringify(record, null, 2)}\n`);
        done += 1;
        const seconds = Math.round(record.attempts.reduce((s, a) => s + a.durationMs, 0) / 1000);
        // No content in the progress: a comparison is read blind first.
        log(`${done}/${plan.calls} ${item.id} ${arm.id} r${repetition} : ${record.error ?? "ok"} (${seconds} s)`);
      }
    }
  }
  return folder;
}

export function readMissionRun(folder: string): { manifest: MissionManifest; records: MissionRecord[] } {
  const manifest = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8")) as MissionManifest;
  if (manifest.kind !== "mission") throw new Error(`${folder} n'est pas un essai de mission.`);
  const calls = join(folder, "calls");
  const records = existsSync(calls)
    ? readdirSync(calls)
        .filter((f) => f.endsWith(".json"))
        .sort()
        .map((f) => JSON.parse(readFileSync(join(calls, f), "utf8")) as MissionRecord)
    : [];
  return { manifest, records };
}

/** Per arm: calls, failures, resends, blocking and signal findings, mean duration and tokens. Pure. */
export function missionSummary(manifest: MissionManifest, records: MissionRecord[]) {
  return manifest.arms.map((arm) => {
    const mine = records.filter((r) => r.arm === arm.id);
    const ok = mine.filter((r) => !r.error);
    const mean = (values: number[]) => (values.length ? Math.round(values.reduce((s, v) => s + v, 0) / values.length) : 0);
    return {
      arm: arm.id,
      label: arm.label,
      thinking: arm.thinking,
      calls: mine.length,
      failures: mine.length - ok.length,
      resends: mine.reduce((s, r) => s + r.resends, 0),
      blocking: ok.reduce((s, r) => s + (r.findings?.blocking.length ?? 0), 0),
      signals: ok.reduce((s, r) => s + (r.findings?.signals.length ?? 0), 0),
      meanSeconds: Math.round(mean(mine.map((r) => r.attempts.reduce((s, a) => s + a.durationMs, 0))) / 1000),
      meanTokensOut: mean(mine.map((r) => r.attempts.reduce((s, a) => s + a.tokensOut, 0))),
      truncated: mine.filter((r) => r.attempts.some((a) => a.stop === "length")).length,
    };
  });
}
