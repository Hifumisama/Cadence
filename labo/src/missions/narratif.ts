/** P8 (refonte des fondations): the narrative axis. Two missions, each with the checks the code can be sure of:
 * - `dramaturgie`: a revelation must name a scene that exists (blocking, contract), scene titles are unique (blocking: a revelation must be
 *   able to point at one), the duration is only a signal (an estimate at this stage), except when the author provided a screenplay and the
 *   structure falls far short of it (blocking: part of the screenplay is lost);
 * - `evaluation-narrative`: every quotation must exist, word for word, in the screenplay it reviews (blocking: a finding that cannot be
 *   quoted is not a finding). Judgement (is the finding right?) is the readers' and the author's, never the code's. */

import { registerMission } from "../mission";

type Cadre = { dureeSecondes: number; langue: string; style?: string; musique?: string };
type DramaturgieInput = { cadre: Cadre; vision: Record<string, unknown> };
type Scene = { titre: string; lieu: string; resume: string; dureeSecondes: number; evenements: string[] };
type DramaturgieOutput = { sequences: { titre: string; fonction: string; scenes: Scene[] }[]; faitsAReveler: { fait: string; connuDe: string[]; revelation: string }[] };

/** Compared the way a reader would: same letters, apostrophes and quotation marks of any kind, spaces (non-breaking ones too) collapsed,
 * and no space inside quotation marks (« On attend » and "On attend" are the same quotation). */
const norm = (s: string) =>
  s
    .normalize("NFC")
    .replace(/[’‘]/g, "'")
    .replace(/[«»“”"]/g, '"')
    .replace(/\s+/g, " ")
    .replace(/" /g, '"')
    .replace(/ "/g, '"')
    .trim()
    .toLowerCase();

/** With a screenplay provided, a structure under this share of the requested duration has lost part of it. Source: Le Marché des Ombres,
 * night of 2026-11-30: scene 2 dropped in 4 calls out of 30, all 4 at 30 to 35 s for 90 s; the 26 others kept it. */
const SCREENPLAY_FLOOR = 0.6;

export function checkDramaturgie(output: unknown, input: unknown): { blocking: string[]; signals: string[] } {
  const o = output as DramaturgieOutput;
  const i = input as DramaturgieInput;
  const scenes = o.sequences.flatMap((s) => s.scenes);
  const titles = scenes.map((s) => norm(s.titre));
  const blocking: string[] = [];
  const duplicates = [...new Set(titles.filter((t, k) => titles.indexOf(t) !== k))];
  for (const d of duplicates) blocking.push(`titres-uniques : deux scènes s'appellent « ${d} »`);
  for (const f of o.faitsAReveler) if (!titles.includes(norm(f.revelation))) blocking.push(`revelation-connue : « ${f.revelation} » n'est le titre d'aucune scène`);
  const signals: string[] = [];
  const total = scenes.reduce((s, x) => s + (Number(x.dureeSecondes) || 0), 0);
  if (Math.abs(total - i.cadre.dureeSecondes) > i.cadre.dureeSecondes * 0.2) signals.push(`duree : ${total} s pour ${i.cadre.dureeSecondes} s demandées`);
  if (scenes.length === 0) blocking.push("structure-vide : aucune scène");
  const provided = Array.isArray(i.vision.documentsAuteur) && i.vision.documentsAuteur.length > 0;
  if (provided && total < i.cadre.dureeSecondes * SCREENPLAY_FLOOR)
    blocking.push(`scenario-couvert : la structure ne dure que ${total} s pour ${i.cadre.dureeSecondes} s ; vérifie que chaque scène et chaque événement du texte de l'auteur y figurent`);
  return { blocking, signals };
}

type EvaluationInput = { scenario: { scene: string; texte: string }[] };
type EvaluationOutput = { constats: { citation: string }[]; pointsForts: { citation: string }[] };

export function checkEvaluation(output: unknown, input: unknown): { blocking: string[]; signals: string[] } {
  const o = output as EvaluationOutput;
  const text = norm((input as EvaluationInput).scenario.map((s) => s.texte).join("\n"));
  const quoted = [...o.constats, ...o.pointsForts].map((c) => c.citation);
  const blocking = quoted.filter((c) => !c.trim() || !text.includes(norm(c))).map((c) => `citations-exactes : « ${c.slice(0, 80)} » n'est pas dans le scénario`);
  return { blocking, signals: [] };
}

registerMission({ skill: "dramaturgie", label: "Dramaturgie (P8)", check: checkDramaturgie });
registerMission({ skill: "evaluation-narrative", label: "Évaluation narrative (P8)", check: checkEvaluation });
