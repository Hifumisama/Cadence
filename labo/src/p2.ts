/** P2 (découpage, H1b) in the lab, from frozen material only:
 * - `buildP2Dataset`: the scenes to cut. Two scenes of 264 (their prose = the app's plan descriptions joined, so the clip boundaries of the
 *   app do not leak; identities = the subjects of the P1 reference clips, so both arms describe them with the same words) and the two scenes
 *   of Cabine 7 (dialogue; text stage only until the author plays the film in the app).
 * - `buildP2Translations`: arm A = the P1 reference clips of the same scenes (Open H3 IR's shot choices), arm B = the clips the code plans
 *   from a découpage run; both become one translator dataset, so the same translator (P1) writes both arms.
 * - `buildP2Renders`: the clips to render, with their images and a seed per clip shared by the two arms of the same scene (same rank).
 * - `writeSceneDuels`: each arm's clips of a scene put end to end, and the spec of the blind duel (one scene, played through). */

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assemblerPrompt } from "../../lib/clips/prompt";
import type { PlansDataset } from "./export-plans";
import { LAB_ROOT } from "./files";
import { readMissionRun, type MissionCase, type MissionDataset, type MissionRecord } from "./mission";
import { planClips, type DecoupageInput, type DecoupageOutput } from "./missions/decoupage";
import { SECTIONS, type TranslatorInput } from "./missions/h3-traducteur";
import { scenesOf, screenplayOf } from "./p8-datasets";
import type { ClipRequest } from "./render";

export const PROFILE: DecoupageInput["profil"] = { clipMaxSecondes: 10, clipMinSecondes: 4, planMinSecondes: 1.2 };

/** The scenes of 264 cut in P2, with the plans (clips) the app made of them. */
const SCENES_264: { id: string; title: string; plans: number[] }[] = [
  { id: "264-s1", title: "Pied à terre sur l'île", plans: [1379, 1380] },
  { id: "264-s2", title: "La découverte de la falaise", plans: [1381, 1382, 1383, 1384] },
];

type Reference = { id: string; entree: TranslatorInput };
export const reference = (planId: number): Reference => JSON.parse(readFileSync(join(LAB_ROOT, "corpus", "p1-reference", `264-p${planId}.json`), "utf8")) as Reference;

/** The identity code of each reference subject: the asset in the same slot of the app's plan. */
export function identitiesOf264(plans: PlansDataset["plans"], planIds: number[]): DecoupageInput["identites"] {
  const out = new Map<string, DecoupageInput["identites"][number]>();
  for (const id of planIds) {
    const plan = plans.find((p) => p.planId === id);
    if (!plan) throw new Error(`plan ${id} absent du jeu figé`);
    for (const s of reference(id).entree.sujets) {
      const code = plan.refs.find((r) => r.slot === s.image)?.code;
      if (!code) throw new Error(`plan ${id} : pas d'image en position ${s.image}`);
      if (!out.has(code)) out.set(code, { code, nom: s.nom, type: s.type === "decor" ? "decor" : "personnage", description: s.description });
    }
  }
  return [...out.values()];
}

export function buildP2Dataset(plans: PlansDataset, commit: string): MissionDataset {
  const cases: MissionCase[] = SCENES_264.map((s) => {
    const own = s.plans.map((id) => plans.plans.find((p) => p.planId === id)!);
    const first = reference(s.plans[0]!).entree;
    return {
      id: s.id,
      input: {
        cadre: { style: first.style, langue: "French", musique: first.musique },
        scene: { titre: s.title, texte: own.map((p) => (p.description ?? "").trim()).join(" "), ambiance: own[0]!.sceneAmbiance ?? first.ambiance, dureeSecondes: own.reduce((n, p) => n + p.seconds, 0) },
        identites: identitiesOf264(plans.plans, s.plans),
        profil: PROFILE,
      } satisfies DecoupageInput,
    };
  });
  const cabine = JSON.parse(readFileSync(join(LAB_ROOT, "corpus", "cabine-7", "identites.json"), "utf8")) as { cadre: DecoupageInput["cadre"]; identites: DecoupageInput["identites"] };
  const screenplay = screenplayOf(readFileSync(join(LAB_ROOT, "corpus", "cabine-7", "scenario.txt"), "utf8"));
  scenesOf(screenplay).forEach((s, k) => {
    const body = s.texte.slice(s.texte.indexOf("SCÈNE"));
    cases.push({
      id: `cabine-7-s${k + 1}`,
      input: {
        cadre: cabine.cadre,
        scene: { titre: s.scene, texte: body, ambiance: s.scene.replace(/^SCÈNE \d+ — /u, ""), dureeSecondes: 45 },
        identites: cabine.identites,
        profil: PROFILE,
      } satisfies DecoupageInput,
    });
  });
  return { name: "p2-decoupage", mission: "decoupage", createdAt: new Date().toISOString(), commit, source: "264 (descriptions des plans de l'app, jeu de plans figé ; identités des clips de référence P1) + labo/corpus/cabine-7", cases };
}

/** Translator cases: `A-<scene>-c<k>` from the reference clips, `B-<scene>-c<k>` from the découpage of `arm`, repetition `rep`. */
export function buildP2Translations(decoupageRun: string, arm: string, rep: number, commit: string, name = "p2-traduction"): MissionDataset {
  const { records } = readMissionRun(decoupageRun);
  const cases: MissionCase[] = [];
  for (const s of SCENES_264) s.plans.forEach((id, k) => cases.push({ id: `A-${s.id}-c${k + 1}`, input: reference(id).entree }));
  const own = records.filter((r: MissionRecord) => r.arm === arm && r.repetition === rep && r.output);
  for (const r of own) {
    planClips(r.input as DecoupageInput, r.output as DecoupageOutput).forEach((c, k) => cases.push({ id: `B-${r.caseId}-c${k + 1}`, input: c.input }));
  }
  return { name, mission: "h3-traducteur", createdAt: new Date().toISOString(), commit, source: `A : labo/corpus/p1-reference ; B : planification par le code de ${decoupageRun} (bras ${arm}, r${rep})`, cases };
}

/** Clips to render for a scene of 264: arm A's and arm B's translations (repaired first answers kept by the run), with the images of their
 * identities and, for the k-th clip of either arm, the seed of the app's k-th clip of the scene (the last one when B has more clips). */
export function buildP2Renders(translationRun: string, plans: PlansDataset, decoupageRun: string, arm: string, rep: number, mediaRoot: string): ClipRequest[] {
  const { records } = readMissionRun(translationRun);
  const decoupage = readMissionRun(decoupageRun).records.filter((r) => r.arm === arm && r.repetition === rep && r.output);
  const out: ClipRequest[] = [];
  for (const s of SCENES_264) {
    const own = s.plans.map((id) => plans.plans.find((p) => p.planId === id)!);
    const seeds = own.map((p) => (p.renders.find((r) => r.final) ?? p.renders.at(-1))!.seed);
    const fileOf = new Map(own.flatMap((p) => p.refs.map((r) => [r.code, join(mediaRoot, r.file ?? "")] as const)));
    const prompt = (caseId: string) => {
      const r = records.find((x) => x.caseId === caseId && x.output);
      if (!r) throw new Error(`pas de traduction pour ${caseId}`);
      return r.output as Record<string, string>;
    };
    own.forEach((p, k) => {
      const caseId = `A-${s.id}-c${k + 1}`;
      // A run may translate arm B only (a re-render of B against clips of A already rendered).
      if (!records.some((x) => x.caseId === caseId && x.output)) return;
      out.push({ id: `${s.id}-A-c${k + 1}`, prompt: assemble(prompt(caseId)), refs: p.refs.map((r) => ({ slot: r.slot, path: join(mediaRoot, r.file ?? "") })), seed: seeds[k]!, dureeSecondes: reference(s.plans[k]!).entree.dureeSecondes });
    });
    const d = decoupage.find((r) => r.caseId === s.id);
    if (!d || !records.some((x) => x.caseId.startsWith(`B-${s.id}-`))) continue;
    planClips(d.input as DecoupageInput, d.output as DecoupageOutput).forEach((c, k) => {
      out.push({ id: `${s.id}-B-c${k + 1}`, prompt: assemble(prompt(`B-${s.id}-c${k + 1}`)), refs: c.codes.map((code, j) => ({ slot: j + 1, path: fileOf.get(code)! })), seed: seeds[Math.min(k, seeds.length - 1)]!, dureeSecondes: c.input.dureeSecondes });
    });
  }
  return out;
}

export const assemble = (o: Record<string, string>) => assemblerPrompt(SECTIONS.map((section) => ({ section, contenu: o[section] ?? "" })) as never);


/** The ffmpeg arguments that put clips end to end, each scaled and padded to the first one's size (clips may differ by their images' shape),
 * with their sound. Pure. */
export function concatArgs(files: string[], width: number, height: number, out: string): string[] {
  const fit = files.map((_, k) => `[${k}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24[v${k}]`);
  const chain = files.map((_, k) => `[v${k}][${k}:a]`).join("");
  return ["-y", ...files.flatMap((f) => ["-i", f]), "-filter_complex", `${fit.join(";")};${chain}concat=n=${files.length}:v=1:a=1[v][a]`, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "18", "-c:a", "aac", out];
}

/** For each scene of 264 rendered in `folder` (`<scene>-<arm>-c<k>.mp4`), the two arms end to end, and the duel spec next to them. */
export function writeSceneDuels(folder: string): string {
  const files = readdirSync(folder).filter((f) => /^264-s\d+-[AB]-c\d+\.mp4$/.test(f));
  const scenes = [...new Set(files.map((f) => f.split("-").slice(0, 2).join("-")))].sort();
  const items = scenes.map((scene) => {
    const versions: Record<string, string> = {};
    for (const arm of ["A", "B"]) {
      const own = files.filter((f) => f.startsWith(`${scene}-${arm}-c`)).sort((x, y) => Number(x.match(/c(\d+)/)![1]) - Number(y.match(/c(\d+)/)![1]));
      if (own.length === 0) throw new Error(`${scene} : aucun clip du bras ${arm}`);
      const size = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", join(folder, own[0]!)], { encoding: "utf8" }).trim().split(",").map(Number);
      const out = join(folder, `${scene}-${arm}.mp4`);
      execFileSync("ffmpeg", concatArgs(own.map((f) => join(folder, f)), size[0]!, size[1]!, out), { stdio: "ignore" });
      versions[arm] = out;
    }
    const title = SCENES_264.find((s) => s.id === scene)?.title ?? scene;
    return { caseId: scene, title, context: "La scène entière, jouée d'un bout à l'autre.", versions };
  });
  const spec = join(folder, "duels.json");
  writeFileSync(spec, JSON.stringify({ name: "lecture-p2", question: "Laquelle gardes-tu ?", pair: ["A", "B"], items }, null, 1));
  return spec;
}
