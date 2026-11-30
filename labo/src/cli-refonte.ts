/** Commands of the refonte des fondations (phase 1) in the lab's CLI: missions, renders, video duels, Open H3 IR measures, frozen plans.
 * Kept apart from cli.ts so that the campaigns of `scenario-scene` stay as they were. */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { HttpComfyUIClient } from "../../worker/comfyui/httpClient";
import { assemblerPrompt } from "../../lib/clips/prompt";
import { datasetPath, gitState, LAB_ROOT } from "./files";
import type { PlansDataset } from "./export-plans";
import { contextOfClip, countFindings, measureH3, type H3Context } from "./h3-validate";
import { launchMission, missionSummary, planMission, readMissionDataset, readMissionRun, writeMissionDataset, type Arm } from "./mission";
import type { VisionOutput } from "./missions/vision";
import "./missions";
import { checkTranslation, SECTIONS, type TranslatorInput } from "./missions/h3-traducteur";
import { renderSession, type ClipRequest } from "./render";
import { serveDuels } from "./duel-server";
import { table } from "./score";
import { videoDuelReport, writeVideoDuels, type VideoDuelSpec } from "./video-duel";
import { writeMissionDuels } from "./mission-duel";
import type { DuelKey, DuelVotes } from "./duel";

export const USAGE_REFONTE = `
Refonte (phase 1) :
  export-plans <jeu> --projects 264,259       fige les plans, leurs fiches, références et rendus (lecture seule)
  mission <jeu> [--arms sans,avec] [--reps 1] [--only id] [--model X] [--temperature 0.2] [--launch]
                                              rejoue une mission du labo ; sans --launch, n'appelle rien
  mission-report <dossier d'essai>            tableau par bras (renvois, bloquants, signaux, durée, jetons)
  h3-measure <prompts.json>                   mesure des prompts avec le validateur d'Open H3 IR (instrument)
  render <clips.json> --session <nom> [--launch]
                                              rend des clips (GPU, worker de l'app arrêté) ; sans --launch, estime
  video-duels <spec.json> [--port 4751]       prépare et sert des duels vidéo à l'aveugle
  video-duels-score <dossier de lecture> --pair A,B
  mission-duels <dossier d'essai> [--pair sans,avec] [--rep 1] [--port 4752]
                                              duels à l'aveugle sur des structures courtes (P8)
  duels-compte <dossier de lecture> --pair sans,avec
  mission-dataset <jeu> --mission <skill> --from <dossier>
                                              fige un jeu de mission depuis des fichiers {id, entree}
  p1-compare <dossier d'essai> --plans <jeu de plans>
                                              P1 : traductions et fiches Open H3 IR mesurées par le même instrument
  p2-dataset <jeu de plans>                   P2 : scènes à découper (264 et Cabine 7)
  p2-traductions <essai de découpage> [--arm sans] [--rep 1] [--session nom-du-jeu]
                                              P2 : jeu du traducteur, bras A (clips de référence) et B (clips planifiés)
  p2-rendus <essai de traduction> --from <essai de découpage> --plans <jeu> [--arm sans] [--rep 1]
                                              P2 : clips à rendre (images, seeds partagées par rang)
  p2-duels <dossier de rendu> [--port 4751]   P2 : clips de chaque bras mis bout à bout par scène, duel à l'aveugle
  p4-chaine <essai de dramaturgie P8> [--arms sans,avec] [--only 264,cabine-7] [--launch]
                                              P4 : écriture scène par scène, états consolidés par le code d'une scène à l'autre
  p4-evaluation <chaine.json>                 P4 : jeu du relecteur narratif, textes A et B à l'aveugle (clé à part)
  p3p5-ecriture <jeu de plans> [--reps 2] [--launch]
                                              P3+P5 : écriture de 264, une chaîne entière par répétition
  p3p5-vision <chaines.json> --choice <rep>   P3+P5 : jeu de la vision de réalisation, depuis l'écriture choisie
  p3p5-decoupage <chaines.json> --choice <rep> --from <essai de vision> --plans <jeu>
                                              P3+P5 : jeu du découpage, avec la vision
  p3p5-traductions <essai de découpage> --choice 264-s1=1,264-s2=1,264-s3=1
                                              P3+P5 : jeu du traducteur, clips planifiés des répétitions choisies
  p3p5-rendus <essai de traduction> --from <essai de découpage> --choice … --plans <jeu>
                                              P3+P5 : clips des deux bras à rendre (clips.json)
  p3p5-duels <dossier de rendu> --plans <jeu> P3+P5 : scènes mises bout à bout et deux pages de duel prêtes, sans les servir`;

/** The arms a command line can ask for. A mission experiment that needs more writes its own arms in its file. */
const PRESETS: Record<string, Omit<Arm, "id">> = {
  sans: { label: "Sans réflexion", thinking: false },
  avec: { label: "Avec réflexion", thinking: true },
};

/** Minutes of GPU per preview clip: median of the worker's journal (about 3 min), not a measure of the lab's sessions. */
const MINUTES_PER_CLIP = 3;

function write(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  console.log(`Écrit : ${file}`);
}

const json = <T>(file: string): T => JSON.parse(readFileSync(resolve(file), "utf8")) as T;

/** Returns false when the command is not one of the refonte's. */
export async function refonteCommand(command: string, target: string, values: Record<string, string | boolean | undefined>): Promise<boolean> {
  const str = (k: string) => (typeof values[k] === "string" ? (values[k] as string) : undefined);
  if (command === "export-plans") {
    const projects = (str("projects") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (projects.length === 0) throw new Error("--projects est obligatoire (ex. --projects 264,259).");
    const { exportPlans } = await import("./export-plans");
    console.log(await exportPlans(target, projects));
  } else if (command === "mission") {
    const dataset = readMissionDataset(target);
    const arms = (str("arms") ?? "sans").split(",").map((id) => {
      const preset = PRESETS[id];
      if (!preset) throw new Error(`Bras inconnu : « ${id} » (${Object.keys(PRESETS).join(", ")}).`);
      return { id, ...preset, ...(str("temperature") ? { temperature: Number(str("temperature")) } : {}) };
    });
    const plan = planMission({ mission: dataset.mission, dataset: target, arms, repetitions: Number(str("reps") ?? 1), only: str("only")?.split(","), model: str("model") });
    console.log(`Mission ${plan.mission.skill} : ${plan.cases.length} cas × ${arms.length} bras × ${plan.manifest.repetitions} répétition(s) = ${plan.calls} appels (hors renvois)`);
    console.log(`Modèle : ${plan.manifest.model} ; bras : ${plan.manifest.arms.map((a) => `${a.id} ${JSON.stringify(a.body)}`).join(" · ")}`);
    if (values.launch !== true) {
      console.log("Rien n'a été appelé. Ajoute --launch pour lancer (consomme le GPU de la machine LLM).");
      return true;
    }
    const folder = await launchMission(plan, (line) => console.log(line));
    console.log(`Essai : ${folder}\nPas de lecture des sorties avant la comparaison à l'aveugle ; « mission-report » donne les mesures.`);
  } else if (command === "mission-report") {
    const folder = resolve(target);
    const { manifest, records } = readMissionRun(folder);
    const rows = missionSummary(manifest, records).map((s) => [s.arm, s.label, String(s.calls), String(s.failures), String(s.resends), String(s.blocking), String(s.signals), String(s.truncated), `${s.meanSeconds} s`, String(s.meanTokensOut)]);
    write(join(folder, "summary.md"), `# ${manifest.mission} · ${manifest.id}\n\nModèle ${manifest.model}, commit ${manifest.commit}${manifest.dirty ? " (modifié)" : ""}.\n\n${table(["Bras", "Réglage", "Appels", "Échecs", "Renvois", "Bloquants restants", "Signaux", "Coupés", "Durée moyenne", "Jetons de sortie"], rows)}\n`);
  } else if (command === "h3-measure") {
    const items = json<{ id: string; text: string; ctx: H3Context }[]>(target);
    const measures = measureH3(items);
    const out = resolve(target).replace(/\.json$/, "") + ".mesure.json";
    write(out, `${JSON.stringify({ measures, counts: countFindings(measures) }, null, 2)}\n`);
  } else if (command === "render") {
    const clips = json<ClipRequest[]>(target);
    const session = str("session");
    if (!session || !/^[a-z0-9-]+$/.test(session)) throw new Error("--session est obligatoire : lettres minuscules, chiffres et tirets.");
    console.log(`${clips.length} clip(s), environ ${clips.length * MINUTES_PER_CLIP} min de GPU (médiane du journal, à titre indicatif).`);
    if (values.launch !== true) {
      console.log("Rien n'a été rendu. Ajoute --launch, avec l'accord de l'auteur et le worker de l'app arrêté.");
      return true;
    }
    const url = process.env.COMFYUI_URL;
    if (!url) throw new Error("COMFYUI_URL manque dans l'environnement.");
    const out = join(LAB_ROOT, "runs", `${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}-rendu-${session}`);
    await renderSession(new HttpComfyUIClient(url), clips, out, session, (line) => console.log(line));
    console.log(`Rendus : ${out}`);
  } else if (command === "video-duels") {
    const spec = json<VideoDuelSpec>(target);
    const folder = dirname(resolve(target));
    console.log(`Page : ${writeVideoDuels(folder, spec)}`);
    const server = await serveDuels(folder, Number(str("port") ?? 4751), spec.name);
    console.log(`Duels à ouvrir : ${server.url}`);
    console.log(`Réponses enregistrées : ${await server.saved}`);
  } else if (command === "mission-duels") {
    const pair = (str("pair") ?? "sans,avec").split(",");
    if (pair.length !== 2) throw new Error("--pair attend deux bras, ex. --pair sans,avec.");
    const folder = resolve(target);
    const name = writeMissionDuels(folder, pair as [string, string], Number(str("rep") ?? 1));
    const server = await serveDuels(folder, Number(str("port") ?? 4752), name);
    console.log(`Duels à ouvrir : ${server.url}`);
    console.log(`Réponses enregistrées : ${await server.saved}`);
  } else if (command === "video-duels-score" || command === "duels-compte") {
    const folder = resolve(target);
    const pair = (str("pair") ?? "").split(",");
    if (pair.length !== 2) throw new Error("--pair attend deux bras, ex. --pair A,B.");
    write(join(folder, "verdict.md"), videoDuelReport(json<DuelKey>(join(folder, "key.json")), json<DuelVotes>(join(folder, "votes.json")), pair as [string, string], command === "duels-compte" ? "Duels" : "Duels vidéo"));
    console.log(`Lecture : ${basename(folder)}`);
  } else if (command === "mission-dataset") {
    const mission = str("mission");
    const from = str("from");
    if (!mission || !from) throw new Error("--mission et --from sont obligatoires (ex. --mission h3-traducteur --from labo/corpus/p1-reference).");
    const folder = resolve(from);
    const cases = readdirSync(folder)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((f) => {
        const file = json<{ id?: string; entree?: unknown }>(join(folder, f));
        if (!file.id || file.entree === undefined) throw new Error(`${f} : « id » et « entree » sont obligatoires.`);
        return { id: file.id, input: file.entree };
      });
    const path = writeMissionDataset({ name: target, mission, createdAt: new Date().toISOString(), commit: gitState().commit, source: relative(LAB_ROOT, folder), cases });
    console.log(`${cases.length} cas : ${path}`);
  } else if (command === "p8-datasets") {
    // `target` is the frozen plans dataset (for the screenplays of 264 and 259).
    const { buildP8Datasets } = await import("./p8-datasets");
    for (const path of await buildP8Datasets(target)) console.log(`Jeu : ${path}`);
  } else if (command === "p2-dataset") {
    // `target` is the frozen plans dataset.
    const { buildP2Dataset } = await import("./p2");
    console.log(`Jeu : ${writeMissionDataset(buildP2Dataset(json<PlansDataset>(datasetPath(target)), gitState().commit))}`);
  } else if (command === "p2-traductions") {
    // `target` is a découpage run; the arm and repetition whose clips are translated.
    const { buildP2Translations } = await import("./p2");
    console.log(`Jeu : ${writeMissionDataset(buildP2Translations(resolve(target), str("arm") ?? "sans", Number(str("rep") ?? 1), gitState().commit, str("session")))}`);
  } else if (command === "p2-rendus") {
    // `target` is the translation run; --from the découpage run; --plans the frozen plans dataset.
    const from = str("from");
    const plansName = str("plans");
    if (!from || !plansName) throw new Error("--from (essai de découpage) et --plans (jeu figé) sont obligatoires.");
    const media = process.env.MEDIA_ROOT;
    if (!media) throw new Error("MEDIA_ROOT manque dans l'environnement.");
    const { buildP2Renders } = await import("./p2");
    const clips = buildP2Renders(resolve(target), json<PlansDataset>(datasetPath(plansName)), resolve(from), str("arm") ?? "sans", Number(str("rep") ?? 1), media);
    write(join(resolve(target), "clips.json"), JSON.stringify(clips, null, 1));
    console.log(`${clips.length} clip(s) : ${clips.map((c) => c.id).join(", ")}`);
  } else if (command === "p4-chaine") {
    // `target` is the P8 dramaturgy run whose `sans` r1 gives the corpus films.
    const { filmsP4, runP4Chain } = await import("./p4");
    const only = str("only")?.split(",");
    const films = filmsP4(resolve(target)).filter((f) => !only || only.includes(f.id));
    const arms = (str("arms") ?? "sans,avec").split(",").map((id) => ({ id, ...PRESETS[id]!, temperature: 0.7 }));
    const calls = films.reduce((n, f) => n + f.scenes.length, 0) * arms.length;
    console.log(`P4 : ${films.map((f) => `${f.id} (${f.scenes.length} scènes${f.current ? ", bras A existant" : ""})`).join(", ")} ; ${arms.length} bras ; ${calls} appels (hors renvois)`);
    if (values.launch !== true) {
      console.log("Rien n'a été appelé. Ajoute --launch pour lancer (consomme le GPU de la machine LLM).");
      return true;
    }
    const chains = await runP4Chain(films, arms, (line) => console.log(line));
    const out = join(LAB_ROOT, "runs", `p4-chaine-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`);
    write(out, JSON.stringify({ dramaturgie: resolve(target), films: films.map((f) => f.id), chains }, null, 1));
  } else if (command === "p4-evaluation") {
    const { filmsP4, buildP4Evaluation } = await import("./p4");
    const chain = json<{ dramaturgie: string; films: string[]; chains: Record<string, string[]> }>(target);
    const films = filmsP4(chain.dramaturgie).filter((f) => chain.films.includes(f.id));
    const { dataset, key } = buildP4Evaluation(films, chain.chains, gitState().commit);
    console.log(`Jeu : ${writeMissionDataset(dataset)} (${dataset.cases.length} textes)`);
    write(resolve(target).replace(/\.json$/, ".cle.json"), JSON.stringify(key, null, 1));
  } else if (command.startsWith("p3p5-")) {
    return p3p5Command(command, target, values);
  } else if (command === "p2-duels") {
    // `target` is the render folder of P2: each arm's clips of a scene end to end, then the blind duel served.
    const { writeSceneDuels } = await import("./p2");
    const specPath = writeSceneDuels(resolve(target));
    const spec = json<VideoDuelSpec>(specPath);
    console.log(`Page : ${writeVideoDuels(dirname(specPath), spec)}`);
    const server = await serveDuels(dirname(specPath), Number(str("port") ?? 4751), spec.name);
    console.log(`Duels à ouvrir : ${server.url}`);
    console.log(`Réponses enregistrées : ${await server.saved}`);
  } else if (command === "p1-compare") {
    const plansName = str("plans");
    if (!plansName) throw new Error("--plans est obligatoire : le jeu figé des plans (bras A, Open H3 IR).");
    write(join(resolve(target), "p1-compare.md"), p1Compare(resolve(target), json<PlansDataset>(datasetPath(plansName))));
  } else return false;
  return true;
}

/** The steps of the last video session of phase 1 (p3p5.ts). */
async function p3p5Command(command: string, target: string, values: Record<string, string | boolean | undefined>): Promise<boolean> {
  const need = (k: string) => {
    const v = values[k];
    if (typeof v !== "string") throw new Error(`--${k} est obligatoire.`);
    return v;
  };
  const p = await import("./p3p5");
  const plansOf = (name: string) => json<PlansDataset>(datasetPath(name)).plans;
  const chainFolders = () => {
    const rep = Number(need("choice"));
    const folders = json<{ chains: { rep: number; folders: string[] }[] }>(target).chains.find((c) => c.rep === rep)?.folders;
    if (!folders) throw new Error(`Pas de chaîne r${rep} dans ${target}.`);
    return p.chainOf(folders);
  };
  const mediaRoot = () => {
    const media = process.env.MEDIA_ROOT;
    if (!media) throw new Error("MEDIA_ROOT manque dans l'environnement.");
    return resolve(media);
  };
  if (command === "p3p5-ecriture") {
    const film = p.filmOf264(plansOf(target));
    const reps = Number(values.reps ?? 2);
    console.log(`264 : ${film.scenes.map((s) => `${s.scene.titre} (${s.scene.dureeSecondes} s)`).join(", ")} ; ${reps} chaîne(s), ${reps * film.scenes.length} appels (hors renvois)`);
    if (values.launch !== true) {
      console.log("Rien n'a été appelé. Ajoute --launch pour lancer (consomme le GPU de la machine LLM).");
      return true;
    }
    const { runP4Chain } = await import("./p4");
    const chains: { rep: number; folders: string[] }[] = [];
    for (let rep = 1; rep <= reps; rep++) {
      const folders = await runP4Chain([film], [{ id: "sans", ...PRESETS.sans!, temperature: 0.7 }], (line) => console.log(line));
      chains.push({ rep, folders: folders.sans! });
    }
    write(join(LAB_ROOT, "runs", `p3p5-chaines-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`), JSON.stringify({ chains }, null, 1));
  } else if (command === "p3p5-vision") {
    console.log(`Jeu : ${writeMissionDataset(p.visionDataset(chainFolders(), gitState().commit))}`);
  } else if (command === "p3p5-decoupage") {
    const vision = readMissionRun(resolve(need("from"))).records.find((r) => r.output)?.output;
    if (!vision) throw new Error("L'essai de vision n'a pas de sortie.");
    console.log(`Jeu : ${writeMissionDataset(p.decoupageDataset(chainFolders(), vision as VisionOutput, plansOf(need("plans")), p.extraIdentities(), gitState().commit))}`);
  } else if (command === "p3p5-traductions") {
    console.log(`Jeu : ${writeMissionDataset(p.translationDataset(resolve(target), p.parseChoice(need("choice")), gitState().commit))}`);
  } else if (command === "p3p5-rendus") {
    const clips = p.buildRenders(resolve(target), resolve(need("from")), p.parseChoice(need("choice")), plansOf(need("plans")), mediaRoot());
    write(join(resolve(target), "clips.json"), JSON.stringify(clips, null, 1));
    console.log(`${clips.length} clip(s) : ${clips.map((c) => c.id + (c.previous ? " (suite)" : "")).join(", ")}`);
  } else if (command === "p3p5-duels") {
    const plans = plansOf(need("plans"));
    const titles = Object.fromEntries(p.filmOf264(plans).scenes.map((s, k) => [`264-s${k + 1}`, s.scene.titre]));
    for (const specPath of p.writeFinalSpecs(resolve(target), plans, mediaRoot(), titles)) {
      console.log(`Page : ${writeVideoDuels(dirname(specPath), json<VideoDuelSpec>(specPath))}`);
      console.log(`À servir : npm run labo -- video-duels "${specPath.replace(/\\/g, "/")}" --port 4751`);
    }
  } else return false;
  return true;
}

/** P1: every translation of a run (arms B…) next to the Open H3 IR prompt of the same plan (arm A), measured by the same instrument and by
 * the translator's own rules. A measure, not a judgement: the videos decide. */
function p1Compare(folder: string, plans: PlansDataset): string {
  const { manifest, records } = readMissionRun(folder);
  const prompt = (sections: Record<string, string>) => assemblerPrompt(SECTIONS.map((section) => ({ section, contenu: sections[section] ?? "" })));
  const contextOf = (input: TranslatorInput): H3Context =>
    contextOfClip({ dureeSecondes: input.dureeSecondes, pictures: input.sujets.length, dialogue: input.plans.flatMap((p) => p.repliques.map((r) => r.texte)), musicNa: input.musique === null });
  const items: { id: string; text: string; ctx: H3Context; arm: string; caseId: string; sections: Record<string, string>; input: TranslatorInput }[] = [];
  for (const caseId of manifest.cases) {
    const input = records.find((r) => r.caseId === caseId)?.input as TranslatorInput | undefined;
    const a = plans.plans.find((p) => p.id === caseId);
    if (!input) continue;
    if (a) items.push({ id: `${caseId}__A`, text: a.prompt, ctx: contextOf(input), arm: "A (Open H3 IR)", caseId, sections: a.sections, input });
    for (const r of records.filter((x) => x.caseId === caseId && x.output)) {
      const sections = r.output as Record<string, string>;
      items.push({ id: `${caseId}__${r.arm}__r${r.repetition}`, text: prompt(sections), ctx: contextOf(input), arm: `${r.arm} r${r.repetition}`, caseId, sections, input });
    }
  }
  const counts = new Map(countFindings(measureH3(items)).map((c) => [c.id, c]));
  const rows = items.map((it) => {
    const own = checkTranslation(it.sections, it.input);
    const c = counts.get(it.id)!;
    const words = (it.sections.detailed_description ?? "").split(/\s+/).filter(Boolean).length;
    return [it.caseId, it.arm, String(own.blocking.length), own.blocking.join(" ; ") || "–", String(c.errors), String(c.warnings), c.rules.join(", ") || "–", String(words)];
  });
  const failed = records.filter((r) => !r.output).map((r) => `- ${r.caseId} ${r.arm} r${r.repetition} : ${r.error}`);
  return `# P1 · traducteur contre Open H3 IR · ${manifest.id}

Mesures seulement : le validateur d'Open H3 IR est un **instrument** (ses règles ne sont pas des exigences de Cadence), les règles du
traducteur sont celles de \`labo/src/missions/h3-traducteur.ts\`. Le verdict vient des vidéos.

${table(["Plan", "Bras", "Bloquants (règles Cadence)", "Détail", "Erreurs Open H3 IR", "Avertissements", "Règles Open H3 IR relevées", "Mots"], rows)}
${failed.length ? `\n## Échecs\n\n${failed.join("\n")}\n` : ""}`;
}
