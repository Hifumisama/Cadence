/** Blind VIDEO duels (refonte des fondations, phase 1): two renders of the same clip or the same scene played side by side, one question,
 * "which do you keep?". The author judges videos, never long texts (feedback of 2026-11-27).
 *
 * Blindness: each video is COPIED into the reading folder under a name that says nothing (`d3-1.mp4`); the arm behind each side is only in
 * `key.json`, which the page does not contain. Sides are balanced: each arm is on the left as often as on the right. Votes use the same
 * format as the text duels (`DuelVotes`), checked by the same function. */

import { randomBytes, randomInt } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkDuelVotes, type DuelKey, type DuelVotes } from "./duel";
import { LAB_ROOT } from "./files";
import { renderPage } from "./page";
import { shuffle } from "./reading";
import { table } from "./score";

/** What a session compares. `versions`: the video of each arm for this item (a clip, or a scene already joined by `concatClips`). */
export type VideoDuelSpec = {
  name: string;
  question: string;
  pair: [string, string];
  items: { caseId: string; title: string; context?: string; versions: Record<string, string> }[];
};

export type VideoDuelData = { readingId: string; question: string; duels: { id: string; title: string; context: string; videos: [string, string] }[] };

/** Draws the sides and lists the copies to make. Pure apart from the random source. */
export function buildVideoDuels(
  spec: VideoDuelSpec,
  random: (max: number) => number = randomInt,
  readingId: string = randomBytes(6).toString("hex"),
): { data: VideoDuelData; key: DuelKey; copies: { from: string; to: string }[] } {
  const [a, b] = spec.pair;
  if (a === b) throw new Error("Un duel oppose deux bras différents.");
  if (spec.items.length === 0) throw new Error("Aucun duel à préparer.");
  const firstIsA = shuffle(spec.items.map((_, i) => i % 2 === 0), random);
  const key: DuelKey = { readingId, run: spec.name, repetition: 1, duels: {} };
  const copies: { from: string; to: string }[] = [];
  const duels = spec.items.map((item, index) => {
    const id = `d${index + 1}`;
    const sides: [string, string] = firstIsA[index] ? [a, b] : [b, a];
    const videos = sides.map((arm, side) => {
      const from = item.versions[arm];
      if (!from) throw new Error(`${item.caseId} : pas de vidéo pour le bras ${arm}.`);
      const name = `${id}-${side + 1}.mp4`;
      copies.push({ from, to: name });
      return `media/${name}`;
    }) as [string, string];
    key.duels[id] = { caseId: item.caseId, sides };
    return { id, title: item.title, context: item.context ?? "", videos };
  });
  return { data: { readingId, question: spec.question, duels }, key, copies };
}

/** Writes the reading once (`<folder>/<spec.name>/`): page, key and copies. A second call keeps them, so answers already given stay valid. */
export function writeVideoDuels(folder: string, spec: VideoDuelSpec): string {
  const target = join(folder, spec.name);
  const page = join(target, "duels.html");
  if (existsSync(join(target, "key.json"))) return page;
  const { data, key, copies } = buildVideoDuels(spec);
  for (const c of copies) if (!existsSync(c.from)) throw new Error(`Vidéo introuvable : ${c.from}`);
  mkdirSync(join(target, "media"), { recursive: true });
  for (const c of copies) copyFileSync(c.from, join(target, "media", c.to));
  writeFileSync(page, renderPage(data, readFileSync(resolve(LAB_ROOT, "src", "page", "duel-video.html"), "utf8")));
  writeFileSync(join(target, "key.json"), `${JSON.stringify(key, null, 2)}\n`);
  return page;
}

/** Wins per arm, ties, "neither" and skips. The decision rule itself is written BEFORE the session, in the experiment's file. */
export function videoDuelCount(key: DuelKey, votes: DuelVotes, pair: [string, string]) {
  checkDuelVotes(key, votes);
  const rows = Object.entries(key.duels).map(([id, duel]) => {
    const vote = votes.duels[id]!;
    const winner = vote.choice === "1" ? duel.sides[0] : vote.choice === "2" ? duel.sides[1] : vote.choice;
    return { caseId: duel.caseId, winner, comment: vote.comment?.trim() ?? "" };
  });
  const count = (w: string) => rows.filter((r) => r.winner === w).length;
  return { rows, wins: { [pair[0]]: count(pair[0]), [pair[1]]: count(pair[1]), equal: count("equal"), none: count("none"), skip: count("skip") } };
}

export function videoDuelReport(key: DuelKey, votes: DuelVotes, pair: [string, string], title = "Duels vidéo"): string {
  const { rows, wins } = videoDuelCount(key, votes, pair);
  const labels: Record<string, string> = { equal: "égalité", none: "aucune", skip: "passé" };
  return `# ${title} ${pair[0]} contre ${pair[1]} (${key.run})

${table(["Bras", "Victoires"], [[pair[0], String(wins[pair[0]])], [pair[1], String(wins[pair[1]])], ["égalités", String(wins.equal)], ["aucune", String(wins.none)], ["passés", String(wins.skip)]])}

${table(["Cas", "Préférée", "Commentaire"], rows.map((r) => [r.caseId, labels[r.winner] ?? r.winner, r.comment || "–"]))}
`;
}
