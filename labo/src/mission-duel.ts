/** Blind duels on the TEXT outputs of a mission run (P8: dramaturgy and narrative review), shown as SHORT structures: the author compares
 * ten lines, never two long texts (feedback of 2026-11-27). Same page, server, key and votes as the lab's text duels (duel.html,
 * duel-server.ts, DuelKey/DuelVotes): only the way a mission's output is shown is new. */

import { randomBytes, randomInt } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DUEL_REASONS } from "./campaign";
import type { DuelData, DuelKey } from "./duel";
import { LAB_ROOT } from "./files";
import { readMissionRun, type MissionManifest, type MissionRecord } from "./mission";
import { renderPage } from "./page";
import { shuffle } from "./reading";

type Shown = { title: string; description: string }[];

/** How each mission's output is shown in a duel: what it decides, in a few lines. Pure. */
export function shownOutput(mission: string, output: unknown): Shown {
  if (mission === "dramaturgie") {
    const o = output as {
      propos: string;
      enjeux: string;
      personnages: { nom: string; desir: string; arc: string }[];
      sequences: { titre: string; scenes: { titre: string; resume: string; dureeSecondes: number }[] }[];
      faitsAReveler: { fait: string; revelation: string }[];
    };
    return [
      { title: "Propos", description: o.propos },
      { title: "Enjeux", description: o.enjeux },
      { title: "Personnages", description: o.personnages.map((p) => `${p.nom} : veut ${p.desir} ; ${p.arc}`).join("\n") },
      ...o.sequences.flatMap((s) => s.scenes.map((sc) => ({ title: `${s.titre} · ${sc.titre} (${sc.dureeSecondes} s)`, description: sc.resume }))),
      { title: "Révélations", description: o.faitsAReveler.map((f) => `${f.fait} → ${f.revelation}`).join("\n") || "aucune" },
    ];
  }
  if (mission === "evaluation-narrative") {
    const o = output as { constats: { citation: string; probleme: string; type: string; gravite: string }[]; pointsForts: { citation: string; pourquoi: string }[] };
    return [
      ...o.constats.map((c) => ({ title: `Constat ${c.gravite} (${c.type})`, description: `« ${c.citation} »\n${c.probleme}` })),
      ...o.pointsForts.map((p) => ({ title: "Point fort", description: `« ${p.citation} »\n${p.pourquoi}` })),
    ];
  }
  throw new Error(`Pas d'affichage de duel pour la mission « ${mission} ».`);
}

/** What the reader is reminded of: the author's own words for this case, in short. Pure. */
function briefOf(caseId: string, input: unknown) {
  const vision = ((input as { vision?: { pitch?: string; momentsValides?: string[]; documentsAuteur?: string[] } }).vision ?? {});
  const intention = vision.pitch?.trim() || (vision.documentsAuteur?.length ? "Scénario fourni par l'auteur (même texte pour les deux versions)." : "");
  return { title: caseId, intention, entry: "", exit: "", moments: vision.momentsValides ?? [], authorMoments: "", authorWords: [] };
}

export function buildMissionDuels(
  manifest: MissionManifest,
  records: MissionRecord[],
  pair: [string, string],
  repetition = 1,
  random: (max: number) => number = randomInt,
  readingId: string = randomBytes(6).toString("hex"),
): { data: DuelData; key: DuelKey } {
  const [a, b] = pair;
  const usable = manifest.cases.filter((c) => [a, b].every((arm) => records.some((r) => r.caseId === c && r.arm === arm && r.repetition === repetition && r.output)));
  if (usable.length === 0) throw new Error(`Aucun cas n'a de sortie pour ${a} et ${b} à la répétition ${repetition}.`);
  const firstIsA = shuffle(usable.map((_, i) => i % 2 === 0), random);
  const key: DuelKey = { readingId, run: manifest.id, repetition, duels: {} };
  const duels = usable.map((caseId, index) => {
    const id = `d${index + 1}`;
    const sides: [string, string] = firstIsA[index] ? [a, b] : [b, a];
    const recordOf = (arm: string) => records.find((r) => r.caseId === caseId && r.arm === arm && r.repetition === repetition)!;
    key.duels[id] = { caseId, sides };
    return { id, ...briefOf(caseId, recordOf(a).input), texts: sides.map((arm) => shownOutput(manifest.mission, recordOf(arm).output)) as [Shown, Shown] };
  });
  return { data: { readingId, reasons: DUEL_REASONS, duels }, key };
}

/** Draws once into `<run>/duels-<a>-<b>-r<n>/`; a second call keeps the draw, so answers already given stay valid. Returns the folder name. */
export function writeMissionDuels(folder: string, pair: [string, string], repetition = 1): string {
  const name = `duels-${pair[0]}-${pair[1]}-r${repetition}`;
  const target = join(folder, name);
  if (existsSync(join(target, "key.json"))) return name;
  const { manifest, records } = readMissionRun(folder);
  const { data, key } = buildMissionDuels(manifest, records, pair, repetition);
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, "duels.html"), renderPage(data, readFileSync(resolve(LAB_ROOT, "src", "page", "duel.html"), "utf8")));
  writeFileSync(join(target, "key.json"), `${JSON.stringify(key, null, 2)}\n`);
  return name;
}
