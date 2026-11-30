/** P3+P5, the last video session of phase 1 (labo/proposals/experiment-p3p5-final.md): the whole Cadence chain on the film 264, against
 * `main`. Arm A = the app's plans (their frozen prompts, images, seeds and « suite » links); arm B = writing (P4) → directing vision (P5)
 * → découpage (P2) → clips planned by the code → translator (P1). Both arms aim at the app's scene durations.
 *
 * Each step reads the previous one's run and writes a frozen mission dataset; the choice between repetitions is given by the command line,
 * per the criteria written before the calls. */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PlansDataset } from "./export-plans";
import { datasetPath, LAB_ROOT } from "./files";
import { readMissionRun, type MissionDataset, type MissionRecord } from "./mission";
import { planClips, type DecoupageInput, type DecoupageOutput } from "./missions/decoupage";
import type { EcritureInput, EcritureOutput } from "./missions/ecriture";
import type { VisionInput, VisionOutput } from "./missions/vision";
import { assemble, concatArgs, identitiesOf264, PROFILE, reference } from "./p2";
import { appFilms, textOfScene, type FilmP4 } from "./p4";
import { submissionOf, type ClipRequest } from "./render";
import type { VideoDuelSpec } from "./video-duel";

const SCENES: { id: string; plans: number[] }[] = [
  { id: "264-s1", plans: [1379, 1380] },
  { id: "264-s2", plans: [1381, 1382, 1383, 1384] },
  { id: "264-s3", plans: [1385, 1386, 1387, 1388, 1389, 1390] },
];

type Plan = PlansDataset["plans"][number];
const planOf = (plans: Plan[], id: number): Plan => {
  const found = plans.find((p) => p.planId === id);
  if (!found) throw new Error(`plan ${id} absent du jeu figé`);
  return found;
};
const secondsOf = (plans: Plan[], ids: number[]) => ids.reduce((n, id) => n + planOf(plans, id).seconds, 0);

/** The film 264 as the writing receives it (the treatment's scenes), aiming at the durations of the app's plans, as arm A does. Pure. */
function film264(film: FilmP4, plans: Plan[]): FilmP4 {
  if (film.scenes.length !== SCENES.length) throw new Error(`264 : ${film.scenes.length} scènes dans le traitement, ${SCENES.length} attendues.`);
  return { ...film, scenes: film.scenes.map((s, k) => ({ ...s, scene: { ...s.scene, dureeSecondes: secondsOf(plans, SCENES[k]!.plans) } })) };
}

export const filmOf264 = (plans: Plan[]): FilmP4 => film264(appFilms().find((f) => f.id === "264")!, plans);

/** Style and music of the film, as the P1 reference clips (arm A's decisions) state them: both arms get the same. */
const frame = () => {
  const first = reference(1379).entree;
  return { style: first.style, langue: "Sans dialogue", musique: first.musique };
};

type Written = { input: EcritureInput; output: EcritureOutput };

/** One chain of the writing, scene by scene, from its run folders. */
export function chainOf(folders: string[]): Written[] {
  return folders.map((folder, k) => {
    const record = readMissionRun(folder).records.find((r) => r.caseId === `264-s${k + 1}` && r.output);
    if (!record) throw new Error(`${folder} : pas de scène ${k + 1} écrite.`);
    return { input: record.input as EcritureInput, output: record.output as EcritureOutput };
  });
}

export function visionDataset(chain: Written[], commit: string): MissionDataset {
  const input: VisionInput = {
    cadre: frame(),
    film: chain[0]!.input.film,
    scenes: chain.map(({ input: i, output: o }) => ({
      titre: i.scene.titre,
      fonction: i.scene.fonction,
      resume: o.resume,
      ambiance: i.scene.ambiance,
      dureeSecondes: i.scene.dureeSecondes,
      ...(i.scene.notesAuteur ? { notesAuteur: i.scene.notesAuteur } : {}),
    })),
  };
  return { name: "p3p5-vision", mission: "vision-realisation", createdAt: new Date().toISOString(), commit, source: "P3+P5 : écriture choisie de 264", cases: [{ id: "264", input }] };
}

type Identity = DecoupageInput["identites"][number];

/** The identities of a scene: the subjects of the P1 reference clips when the scene has them, else the file written for the last scene
 * (the same subjects of the app's fiches, in French). Every image of the app's plans of the scene must have its identity. */
function identitiesOf(scene: (typeof SCENES)[number], plans: Plan[], extra: Identity[]): Identity[] {
  const codes = [...new Set(scene.plans.flatMap((id) => planOf(plans, id).refs.map((r) => r.code)))];
  const referenced = scene.plans.every((id) => existsSync(join(LAB_ROOT, "corpus", "p1-reference", `264-p${id}.json`)));
  const pool = referenced ? identitiesOf264(plans, scene.plans) : [...identitiesOf264(plans, [1379]).filter((i) => i.type === "personnage"), ...extra];
  return codes.map((code) => {
    const found = pool.find((i) => i.code === code);
    if (!found) throw new Error(`${scene.id} : pas d'identité pour ${code}.`);
    return found;
  });
}

export function decoupageDataset(chain: Written[], vision: VisionOutput, plans: Plan[], extra: Identity[], commit: string): MissionDataset {
  const cases = chain.map(({ input: i, output: o }, k) => {
    const scene = SCENES[k]!;
    const own = vision.scenes[k]!;
    const input: DecoupageInput = {
      cadre: frame(),
      scene: { titre: i.scene.titre, texte: textOfScene(o), ambiance: i.scene.ambiance, dureeSecondes: i.scene.dureeSecondes },
      identites: identitiesOf(scene, plans, extra),
      profil: PROFILE,
      vision: { partiPris: vision.partiPris, fils: vision.fils, scene: { rythme: own.rythme, camera: own.camera, son: own.son } },
    };
    return { id: scene.id, input };
  });
  return { name: "p3p5-decoupage", mission: "decoupage", createdAt: new Date().toISOString(), commit, source: "P3+P5 : écriture et vision de 264", cases };
}

/** `264-s1=1,264-s2=2,264-s3=1`: the repetition kept for each scene. Pure. */
export function parseChoice(text: string): Record<string, number> {
  const choice = Object.fromEntries(text.split(",").map((part) => part.split("=")).map(([id, rep]) => [id!, Number(rep)]));
  for (const s of SCENES) if (!Number.isInteger(choice[s.id])) throw new Error(`--choice : répétition manquante pour ${s.id}.`);
  return choice;
}

function chosen(decoupageRun: string, choice: Record<string, number>): { scene: (typeof SCENES)[number]; record: MissionRecord }[] {
  const { records } = readMissionRun(decoupageRun);
  return SCENES.map((scene) => {
    const record = records.find((r) => r.caseId === scene.id && r.repetition === choice[scene.id] && r.output);
    if (!record) throw new Error(`${scene.id} r${choice[scene.id]} : pas de découpage.`);
    return { scene, record };
  });
}

const clipsOf = (record: MissionRecord) => planClips(record.input as DecoupageInput, record.output as DecoupageOutput);

export function translationDataset(decoupageRun: string, choice: Record<string, number>, commit: string): MissionDataset {
  const cases = chosen(decoupageRun, choice).flatMap(({ scene, record }) => clipsOf(record).map((c, k) => ({ id: `B-${scene.id}-c${k + 1}`, input: c.input })));
  return { name: "p3p5-traduction", mission: "h3-traducteur", createdAt: new Date().toISOString(), commit, source: `P3+P5 : clips planifiés par le code (${Object.entries(choice).map(([s, r]) => `${s} r${r}`).join(", ")})`, cases };
}

/** The seed and file of the render the app kept, or its last one. */
const renderOf = (plan: Plan) => {
  const render = plan.renders.find((r) => r.final) ?? plan.renders.at(-1);
  if (!render?.seed) throw new Error(`plan ${plan.planId} : aucun rendu avec sa seed dans le jeu figé`);
  return { seed: render.seed, file: render.file };
};

/** The clips to render, scene by scene, arm A then arm B. A: the app's prompts, images, seeds and « suite » links. B: the translations,
 * with the images of the identities and, for the k-th clip of a scene, the seed of the app's k-th plan of it (the last one beyond). */
export function renderRequests(
  plans: Plan[],
  mediaRoot: string,
  b: { scene: string; codes: string[]; dureeSecondes: number; sections: Record<string, string> }[],
): ClipRequest[] {
  return SCENES.flatMap((scene) => {
    const own = scene.plans.map((id) => planOf(plans, id));
    const fileOf = new Map(own.flatMap((p) => p.refs.map((r) => [r.code, join(mediaRoot, r.file ?? "")] as const)));
    const armA: ClipRequest[] = own.map((p, k) => ({
      id: `${scene.id}-A-c${k + 1}`,
      prompt: p.prompt,
      refs: p.refs.map((r) => ({ slot: r.slot, path: join(mediaRoot, r.file ?? "") })),
      seed: renderOf(p).seed,
      dureeSecondes: p.seconds,
      ...(p.link === "suite" && k > 0 ? { previous: `${scene.id}-A-c${k}` } : {}),
    }));
    const armB: ClipRequest[] = b
      .filter((c) => c.scene === scene.id)
      .map((c, k) => ({
        id: `${scene.id}-B-c${k + 1}`,
        prompt: assemble(c.sections),
        refs: c.codes.map((code, j) => ({ slot: j + 1, path: fileOf.get(code)! })),
        seed: renderOf(own[Math.min(k, own.length - 1)]!).seed,
        dureeSecondes: c.dureeSecondes,
      }));
    return [...armA, ...armB];
  });
}

export function buildRenders(translationRun: string, decoupageRun: string, choice: Record<string, number>, plans: Plan[], mediaRoot: string): ClipRequest[] {
  const { records } = readMissionRun(translationRun);
  const b = chosen(decoupageRun, choice).flatMap(({ scene, record }) =>
    clipsOf(record).map((c, k) => {
      const id = `B-${scene.id}-c${k + 1}`;
      const translated = records.find((r) => r.caseId === id && r.output);
      if (!translated) throw new Error(`pas de traduction pour ${id}`);
      if (translated.findings?.blocking.length) throw new Error(`${id} : traduction non conforme (${translated.findings.blocking.join(" ; ")}).`);
      return { scene: scene.id, codes: c.codes, dureeSecondes: c.input.dureeSecondes, sections: translated.output as Record<string, string> };
    }),
  );
  const requests = renderRequests(plans, mediaRoot, b);
  // Refused now rather than in the middle of the night: references, slots, durations.
  for (const r of requests) submissionOf(r, r.id);
  return requests;
}

/** The two readings of the single duel: arm A re-rendered with the current pipeline, or the app's own renders. B is the same in both. */
export function writeFinalSpecs(renderFolder: string, plans: Plan[], mediaRoot: string, titles: Record<string, string>): string[] {
  const clips = (scene: string, arm: string) => {
    const files: string[] = [];
    for (let k = 1; existsSync(join(renderFolder, `${scene}-${arm}-c${k}.mp4`)); k++) files.push(join(renderFolder, `${scene}-${arm}-c${k}.mp4`));
    return files;
  };
  const join_ = (files: string[], out: string) => {
    if (files.length === 0) throw new Error(`${out} : aucun clip à mettre bout à bout.`);
    const size = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", files[0]!], { encoding: "utf8" }).trim().split(",").map(Number);
    execFileSync("ffmpeg", concatArgs(files, size[0]!, size[1]!, out), { stdio: "ignore" });
    return out;
  };
  return (["meme-pipeline", "originaux"] as const).map((variant) => {
    const folder = join(renderFolder, variant);
    mkdirSync(folder, { recursive: true });
    const items = SCENES.map((scene) => {
      const planned = scene.plans.length;
      const own = clips(scene.id, "A");
      const originals = scene.plans.map((id) => join(mediaRoot, renderOf(planOf(plans, id)).file ?? ""));
      if (variant === "meme-pipeline" && own.length !== planned) throw new Error(`${scene.id} : ${own.length} clip(s) A rendus sur ${planned}.`);
      const versions = { A: join_(variant === "originaux" ? originals : own, join(folder, `${scene.id}-A.mp4`)), B: join_(clips(scene.id, "B"), join(folder, `${scene.id}-B.mp4`)) };
      return { caseId: scene.id, title: titles[scene.id] ?? scene.id, context: "La scène entière, jouée d'un bout à l'autre.", versions };
    });
    const spec: VideoDuelSpec = { name: "lecture", question: "Laquelle gardes-tu ?", pair: ["A", "B"], items };
    const path = join(folder, "duels.json");
    writeFileSync(path, `${JSON.stringify(spec, null, 1)}\n`);
    return path;
  });
}

/** The identities of the last scene, written by hand from the app's fiches: they hold the project's texts, so they live with the datasets. */
export const extraIdentities = (): Identity[] => (JSON.parse(readFileSync(datasetPath("p3p5-identites"), "utf8")) as { identites: Identity[] }).identites;
