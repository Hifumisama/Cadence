/** P4 (écriture de scène à enveloppe et états, H2) in the lab, judged on facts (roadmap revised 2026-11-30: no video).
 * - `filmsP4`: the films to write, scene by scene, from frozen material only.
 *   · « app » films (259, 261, 264): the inputs the current `scenario-scene` received (dataset `duration-259-261-264`); its stored output is
 *     arm A, at no cost. No dialogue, no revelation, one character: they test prose, continuity and duration.
 *   · « corpus » films (Cabine 7, La Dernière Livraison, Le Marché des Ombres): the dramaturgy of P8 (setting `sans`, r1) and the author's
 *     screenplay; dialogue, objects and revelations. No arm A: the facts (lines kept, revelations, contradictions) judge.
 * - `runP4Chain`: the scenes are written IN ORDER, each with the states the code consolidated from the previous ones (computed: world.ts;
 *   narrative: the previous `etatSortie`), the objects declared before, and the summary of the previous scene. One mission run per step and
 *   arm, since each arm carries its own world.
 * - `buildP4Evaluation`: arm A and the chained arms of each film, as screenplays for the narrative reviewer (P8), cases named blind. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { datasetPath, gitState, LAB_ROOT } from "./files";
import { launchMission, planMission, readMissionRun, type Arm, type MissionDataset } from "./mission";
import { kindsOf, type EcritureInput, type EcritureOutput } from "./missions/ecriture";
import { scenesOf, screenplayOf } from "./p8-datasets";
import { consolidate, sameName } from "./world";

type SceneSeed = { scene: EcritureInput["scene"]; informations: EcritureInput["informations"] };
export type FilmP4 = {
  id: string;
  kind: "app" | "corpus";
  cadre: EcritureInput["cadre"];
  film: EcritureInput["film"];
  entites: EcritureInput["entites"];
  narratifInitial: string;
  scenes: SceneSeed[];
  /** What the evaluation needs besides the screenplay. */
  evaluation: { cadre: Record<string, unknown>; vision: Record<string, unknown> };
  /** Arm A: the current writing's text, scene by scene (app films only). */
  current?: { scene: string; texte: string }[];
};

type AppCase = { id: string; project: number; sceneRank: number; input: Record<string, any>; stored: { plans: { description: string }[] } };

export function appFilms(): FilmP4[] {
  const data = JSON.parse(readFileSync(datasetPath("duration-259-261-264"), "utf8")) as { cases: AppCase[] };
  const projects = [...new Set(data.cases.map((c) => c.project))];
  return projects.map((project) => {
    const own = data.cases.filter((c) => c.project === project).sort((a, b) => a.sceneRank - b.sceneRank);
    const first = own[0]!.input;
    const brief = first.briefExtrait as Record<string, any>;
    const entites: EcritureInput["entites"] = [
      ...(brief.personnages ?? []).map((p: any) => ({ nom: p.nom, type: "personnage" as const, description: [p.role, p.apparence, p.tenue?.coupe].filter(Boolean).join(" ; ") })),
      ...(brief.lieux ?? []).map((l: any) => ({ nom: l.nom, type: "lieu" as const, description: l.description ?? "" })),
      ...(brief.elements ?? []).map((e: any) => ({ nom: e.nom, type: "objet" as const, description: e.description ?? "" })),
    ];
    const cadre = { langue: String(brief.langueDialogues ?? ""), style: String(brief.style?.nom ?? ""), musique: "" };
    return {
      id: String(project),
      kind: "app" as const,
      cadre,
      film: { titre: String(first.episode?.titre ?? project), propos: String(first.episode?.resume ?? "") },
      entites,
      narratifInitial: String(first.scene.etatEntree ?? ""),
      scenes: own.map((c) => ({
        scene: {
          titre: c.input.scene.titre,
          position: c.input.scene.position,
          fonction: c.input.scene.fonction,
          resume: c.input.scene.intention,
          evenements: c.input.scene.moments ?? [],
          ambiance: c.input.scene.ambiance,
          dureeSecondes: c.input.scene.dureeCibleSecondes,
          ...(c.input.scene.momentsDeLAuteur ? { notesAuteur: c.input.scene.momentsDeLAuteur } : {}),
        },
        informations: [],
      })),
      evaluation: {
        cadre: { dureeSecondes: Number(brief.dureeEpisodeSecondes), langue: cadre.langue, style: cadre.style },
        vision: { pitch: String(brief.arc ?? ""), ...(Array.isArray(brief.moments) ? { momentsValides: brief.moments } : {}), personnages: brief.personnages ?? [], lieux: brief.lieux ?? [] },
      },
      current: own.map((c) => ({ scene: c.input.scene.titre, texte: c.stored.plans.map((p) => p.description).join("\n\n") })),
    };
  });
}

type Dramaturgie = {
  propos: string;
  personnages: { nom: string; desir: string; arc: string }[];
  sequences: { titre: string; fonction: string; scenes: { titre: string; lieu: string; resume: string; dureeSecondes: number; evenements: string[] }[] }[];
  faitsAReveler: { fait: string; revelation: string }[];
};

function corpusFilms(dramaturgieRun: string): FilmP4[] {
  const { records } = readMissionRun(dramaturgieRun);
  return records
    .filter((r) => r.caseId.startsWith("fourni-") && r.arm === "sans" && r.repetition === 1 && r.output)
    .map((r) => {
      const id = r.caseId.replace(/^fourni-/, "");
      const input = r.input as { cadre: Record<string, unknown>; vision: { documentsAuteur: string[] } };
      const o = r.output as Dramaturgie;
      const screenplay = screenplayOf(readFileSync(join(LAB_ROOT, "corpus", id, "scenario.txt"), "utf8"));
      const authorScenes = scenesOf(screenplay);
      const flat = o.sequences.flatMap((s) => s.scenes.map((scene) => ({ scene, fonction: s.fonction })));
      const titles = flat.map((f) => sameName(f.scene.titre));
      const lieux = [...new Set(flat.map((f) => f.scene.lieu))];
      return {
        id,
        kind: "corpus" as const,
        cadre: { langue: String(input.cadre.langue ?? ""), style: String(input.cadre.style ?? ""), musique: String(input.cadre.musique ?? "") },
        film: { titre: screenplay.split("\n")[0]!.trim(), propos: o.propos },
        entites: [
          ...o.personnages.map((p) => ({ nom: p.nom, type: "personnage" as const, description: `${p.desir} ${p.arc}`.trim() })),
          ...lieux.map((l) => ({ nom: l, type: "lieu" as const, description: l })),
        ],
        narratifInitial: "",
        scenes: flat.map((f, k) => ({
          scene: {
            titre: f.scene.titre,
            position: `${k + 1} sur ${flat.length}`,
            fonction: f.fonction,
            resume: f.scene.resume,
            evenements: f.scene.evenements,
            ambiance: f.scene.lieu,
            dureeSecondes: f.scene.dureeSecondes,
            // The author's scene of the same rank, when the dramaturgy kept the author's cut.
            ...(authorScenes.length === flat.length ? { texteAuteur: authorScenes[k]!.texte } : {}),
          },
          // A fact is revealed in its scene and hidden before; after, it is known and no longer listed.
          informations: o.faitsAReveler.filter((f) => titles.indexOf(sameName(f.revelation)) >= k).map((f) => ({ fait: f.fait, aReveler: titles.indexOf(sameName(f.revelation)) === k })),
        })),
        evaluation: { cadre: input.cadre, vision: { pitch: "", documentsAuteur: input.vision.documentsAuteur } },
      };
    });
}

export function filmsP4(dramaturgieRun: string): FilmP4[] {
  return [...appFilms(), ...corpusFilms(dramaturgieRun)];
}

/** What a film's writer of scene k receives, given what the same arm wrote before (null for the first scene). Pure. */
export function inputOfScene(film: FilmP4, k: number, before: { input: EcritureInput; output: EcritureOutput } | null): EcritureInput {
  const seed = film.scenes[k]!;
  const next = film.scenes[k + 1];
  const declared = before ? [...before.input.entites, ...before.output.nouveauxObjets.filter((o) => !before.input.entites.some((e) => sameName(e.nom) === sameName(o.nom))).map((o) => ({ nom: o.nom, type: "objet" as const, description: o.description }))] : film.entites;
  return {
    cadre: film.cadre,
    film: film.film,
    scene: seed.scene,
    entites: declared,
    etatsEntree: before
      ? { calcules: consolidate(before.input.etatsEntree.calcules, before.output.temps, kindsOf(before.input, before.output)).state, narratif: before.output.etatSortie }
      : { calcules: [], narratif: film.narratifInitial },
    voisines: { precedente: before?.output.resume ?? "", suivante: next ? next.scene.resume : "" },
    informations: seed.informations,
  };
}

/** Writes every film scene by scene for each arm; returns the run folders, by arm then step. */
export async function runP4Chain(films: FilmP4[], arms: Arm[], log: (line: string) => void): Promise<Record<string, string[]>> {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const steps = Math.max(...films.map((f) => f.scenes.length));
  const folders: Record<string, string[]> = {};
  for (const arm of arms) {
    const previous = new Map<string, { input: EcritureInput; output: EcritureOutput }>();
    folders[arm.id] = [];
    for (let k = 0; k < steps; k++) {
      const cases = films
        .filter((f) => k < f.scenes.length && (k === 0 || previous.has(f.id)))
        .map((f) => ({ id: `${f.id}-s${k + 1}`, input: inputOfScene(f, k, previous.get(f.id) ?? null), meta: { film: f.id, step: k + 1 } }));
      if (cases.length === 0) break;
      const dataset: MissionDataset = { name: `p4-${stamp}-${arm.id}-e${k + 1}`, mission: "ecriture-scene", createdAt: new Date().toISOString(), commit: gitState().commit, source: "p4 : chaîne scène par scène", cases };
      const plan = planMission({ mission: "ecriture-scene", dataset: dataset.name, arms: [arm], repetitions: 1 }, new Date(), () => dataset);
      log(`Bras ${arm.id}, scène ${k + 1} : ${cases.length} film(s)`);
      const folder = await launchMission(plan, log);
      folders[arm.id]!.push(folder);
      previous.clear();
      for (const r of readMissionRun(folder).records) if (r.output) previous.set(String((cases.find((c) => c.id === r.caseId)!.meta as { film: string }).film), { input: r.input as EcritureInput, output: r.output as EcritureOutput });
    }
  }
  return folders;
}

/** A beat as a screenplay reads it: the prose, then its lines. Pure. */
export const textOfScene = (o: EcritureOutput): string =>
  o.temps.map((t) => [t.prose.trim(), ...t.repliques.map((r) => `${r.locuteur.toUpperCase()}${r.mode === "ecran" ? "" : ` (${r.mode === "voix_off" ? "voix off" : "intérieure"})`} : « ${r.texte} »`)].join("\n")).join("\n\n");

/** The reviewer's dataset: for each film, arm A (when it exists) and each chained arm; cases are named by a letter drawn per film, the key
 * is returned apart (blind reading). */
export function buildP4Evaluation(films: FilmP4[], chains: Record<string, string[]>, commit: string, random = Math.random): { dataset: MissionDataset; key: Record<string, string> } {
  const written = new Map<string, Map<string, EcritureOutput[]>>();
  for (const [arm, folders] of Object.entries(chains)) {
    const own = new Map<string, EcritureOutput[]>();
    for (const folder of folders) for (const r of readMissionRun(folder).records) if (r.output) own.set(r.caseId, [r.output as EcritureOutput]);
    written.set(arm, own);
  }
  const key: Record<string, string> = {};
  const cases = films.flatMap((f) => {
    const versions: { origin: string; scenario: { scene: string; texte: string }[] }[] = [];
    if (f.current) versions.push({ origin: "A", scenario: f.current });
    for (const [arm, own] of written) {
      const scenes = f.scenes.map((s, k) => own.get(`${f.id}-s${k + 1}`)?.[0]);
      if (scenes.every(Boolean)) versions.push({ origin: `B-${arm}`, scenario: scenes.map((o, k) => ({ scene: f.scenes[k]!.scene.titre, texte: textOfScene(o!) })) });
    }
    const letters = ["x", "y", "z", "w"].slice(0, versions.length);
    for (let k = letters.length - 1; k > 0; k--) {
      const j = Math.floor(random() * (k + 1));
      [letters[k], letters[j]] = [letters[j]!, letters[k]!];
    }
    return versions.map((v, k) => {
      const id = `${f.id}-${letters[k]!}`;
      key[id] = v.origin;
      return { id, input: { ...f.evaluation, scenario: v.scenario } };
    });
  });
  return { dataset: { name: `p4-evaluation-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}`, mission: "evaluation-narrative", createdAt: new Date().toISOString(), commit, source: "p4 : textes A et B, à l'aveugle", cases }, key };
}
