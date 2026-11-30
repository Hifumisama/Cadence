/** Builds the two datasets of P8 (narrative axis) from what exists, never by hand:
 * - `p8-dramaturgie`: the one-line pitch of the R&D (dragon), the three screenplays of the corpus (labo/corpus/<film>/scenario.txt) and the
 *   briefs of 264 and 259 (read-only transaction: the author's own texts stay in the ignored datasets, they are not committed);
 * - `p8-evaluation`: the same three screenplays split by scene, and the screenplays of 264 and 259 as the current app wrote them (plan
 *   descriptions grouped by scene, from a frozen plans dataset). */

import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inArray } from "drizzle-orm";
import { db } from "../../db";
import { briefs } from "../../db/schema";
import { datasetPath, gitState, LAB_ROOT } from "./files";
import type { PlansDataset } from "./export-plans";
import { writeMissionDataset, type MissionDataset } from "./mission";

/** The three films of the corpus and the frame their README gives them. */
const FILMS: Record<string, { dureeSecondes: number; langue: string; style: string; musique: string }> = {
  "cabine-7": { dureeSecondes: 90, langue: "Français", style: "Cinematic Photography", musique: "présente" },
  "la-derniere-livraison": { dureeSecondes: 90, langue: "Français", style: "Pixar Animation", musique: "discrète" },
  "le-marche-des-ombres": { dureeSecondes: 90, langue: "Français", style: "Ghibli Style", musique: "présente" },
};

/** The screenplay without the opening request to the interview ("Voici mon scénario…"), which is addressed to the app, not part of the film. */
export const screenplayOf = (text: string): string => text.replace(/^Voici mon scénario[^\n]*\n+/u, "").trim();

/** Scenes of a screenplay written with « SCÈNE N — … » headings; the text before the first one (title, characters) goes with it. Pure. */
export function scenesOf(screenplay: string): { scene: string; texte: string }[] {
  const parts = screenplay.split(/\n(?=SCÈNE \d+)/u);
  const head = parts[0]!.startsWith("SCÈNE") ? "" : `${parts.shift()!.trim()}\n\n`;
  return parts.map((p, k) => ({ scene: p.split("\n")[0]!.trim(), texte: `${k === 0 ? head : ""}${p.trim()}` }));
}

/** Plan descriptions grouped by scene, in screenplay order. Pure. */
function screenplayFromPlans(plans: PlansDataset["plans"], project: number): { scene: string; texte: string }[] {
  const own = plans.filter((p) => p.project === project);
  const scenes = [...new Set(own.map((p) => p.sceneTitle ?? "(hors scène)"))].filter((s) => !/^banc\b/i.test(s));
  return scenes.map((scene) => ({ scene, texte: own.filter((p) => (p.sceneTitle ?? "(hors scène)") === scene).map((p) => p.description ?? "").join("\n\n") }));
}

export async function buildP8Datasets(plansName: string): Promise<string[]> {
  const plans = JSON.parse(readFileSync(datasetPath(plansName), "utf8")) as PlansDataset;
  const commit = gitState().commit;
  const now = new Date().toISOString();
  const corpus = Object.entries(FILMS).map(([film, cadre]) => ({ film, cadre, screenplay: screenplayOf(readFileSync(join(LAB_ROOT, "corpus", film, "scenario.txt"), "utf8")) }));
  const dragon = JSON.parse(readFileSync(join(LAB_ROOT, "corpus", "p8-dragon.json"), "utf8")) as { id: string; cadre: unknown; vision: unknown };

  const rows = await db.transaction(async (tx) => tx.select().from(briefs).where(inArray(briefs.projectId, [264, 259])), { accessMode: "read only" });
  const fromBrief = rows.map((b) => {
    const c = b.contenu as Record<string, unknown>;
    const music = c.musique ? "présente" : "aucune";
    return {
      id: `brief-${b.projectId}`,
      project: b.projectId,
      input: {
        cadre: { dureeSecondes: Number(c.dureeEpisodeSecondes), langue: String(c.langueDialogues ?? ""), musique: music },
        vision: { pitch: String(c.arc ?? ""), ...(Array.isArray(c.moments) ? { momentsValides: c.moments } : {}), personnages: c.personnages ?? [], lieux: c.lieux ?? [] },
      },
    };
  });

  const dramaturgie: MissionDataset = {
    name: "p8-dramaturgie",
    mission: "dramaturgie",
    createdAt: now,
    commit,
    source: "labo/corpus (pitch du dragon, 3 scénarios fournis) + briefs de 264 et 259 (base, lecture seule)",
    cases: [
      { id: dragon.id, input: { cadre: dragon.cadre, vision: dragon.vision } },
      ...corpus.map((f) => ({ id: `fourni-${f.film}`, input: { cadre: f.cadre, vision: { pitch: "", documentsAuteur: [f.screenplay] } } })),
      ...fromBrief.map((b) => ({ id: b.id, input: b.input })),
    ],
  };
  const evaluation: MissionDataset = {
    name: "p8-evaluation",
    mission: "evaluation-narrative",
    createdAt: now,
    commit,
    source: `labo/corpus (3 scénarios) + scénarios de 264 et 259 écrits par l'app (jeu ${plansName})`,
    cases: [
      ...corpus.map((f) => ({ id: `fourni-${f.film}`, input: { cadre: f.cadre, vision: { pitch: "" }, scenario: scenesOf(f.screenplay) } })),
      ...fromBrief.map((b) => ({ id: `app-${b.project}`, input: { cadre: b.input.cadre, vision: b.input.vision, scenario: screenplayFromPlans(plans.plans, b.project) } })),
    ],
  };
  return [writeMissionDataset(dramaturgie), writeMissionDataset(evaluation)];
}
