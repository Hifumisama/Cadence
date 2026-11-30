/** Open H3 IR's validator, called from the lab as a measuring instrument (labo/tools/h3ir_validate.py, Python of .venv-h3ir). It says how a
 * prompt fares against Open H3 IR's rules; whether a rule matters to Cadence is decided elsewhere (h3-rules.ts). */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { dureeEffectiveSecondes } from "../../lib/renders/image-grid";
import { LAB_ROOT, REPO_ROOT } from "./files";

type H3Finding = { rule: string; severity: "ERROR" | "WARN" | "INFO"; msg: string };
export type H3Measure = { id: string; tokens: number; findings: H3Finding[] };

/** The Context fields the lab fills (validate.py:243). Absent fields make their rules abstain. */
export type H3Context = {
  mode?: "ref2va";
  duration_s?: number;
  n_pictures?: number;
  n_videos?: number;
  n_audios?: number;
  expected_dialogue?: string[];
  forbid_keyframe_refs?: boolean;
  require_music_na?: boolean;
  pinned_shots?: number;
};

export const h3Python = (): string => process.env.H3IR_PYTHON ?? resolve(REPO_ROOT, ".venv-h3ir", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");

/** The context of a lab clip: duration on the frame grid (the validator checks the effective duration, not the nominal one). Pure. */
export function contextOfClip(clip: { dureeSecondes: number; pictures: number; dialogue?: string[]; musicNa?: boolean }): H3Context {
  return {
    mode: "ref2va",
    duration_s: dureeEffectiveSecondes(clip.dureeSecondes),
    n_pictures: clip.pictures,
    forbid_keyframe_refs: true,
    ...(clip.dialogue?.length ? { expected_dialogue: clip.dialogue } : {}),
    ...(clip.musicNa !== undefined ? { require_music_na: clip.musicNa } : {}),
  };
}

export function measureH3(items: { id: string; text: string; ctx: H3Context }[], python = h3Python()): H3Measure[] {
  if (!existsSync(python)) throw new Error(`Python d'Open H3 IR introuvable : ${python} (variable H3IR_PYTHON).`);
  const run = spawnSync(python, [resolve(LAB_ROOT, "tools", "h3ir_validate.py")], { input: JSON.stringify({ items }), encoding: "utf8", maxBuffer: 50 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(`Validation Open H3 IR impossible : ${run.stderr.slice(-800)}`);
  return (JSON.parse(run.stdout) as { items: H3Measure[] }).items;
}

/** Per prompt: errors and warnings, by rule. Pure. */
export function countFindings(measures: H3Measure[]): { id: string; errors: number; warnings: number; rules: string[] }[] {
  return measures.map((m) => ({
    id: m.id,
    errors: m.findings.filter((f) => f.severity === "ERROR").length,
    warnings: m.findings.filter((f) => f.severity === "WARN").length,
    rules: [...new Set(m.findings.filter((f) => f.severity !== "INFO").map((f) => f.rule))].sort(),
  }));
}
