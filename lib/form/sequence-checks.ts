import { bornesDuree } from "../agents/conversion";
import { constatsImmobilite, finitAuRepos } from "../agents/stillness";
import { SANS_DIALOGUE } from "../projects/design";
import {
  PIECE_MAX_SECONDS,
  PIECE_MIN_SECONDS,
  PIECES_MAX,
  applySequence,
  isVoiceOverSpeaker,
  nameKey,
  placedPieces,
  pieceCharacters,
  readOutput,
  totalSeconds,
  type SequenceOutput,
  type SequenceValue,
} from "./sequence";

/** The code checks of the sequence. The same findings send the model back once (lib/llm/checks.ts) and are then shown to the author as
 * warnings on the stored sequence. Pure. Messages in French. */

const SPEAKERS_MAX = 3;

export type SequenceMode = "creation" | "retouche_sequence" | "retouche_morceaux";

/** What a writing of the sequence sends to the model (agents/skills/form-sequence), as JSON: the checks read it back. */
export type SequenceInput = {
  mode: SequenceMode;
  pitch: string;
  genre?: string;
  ton?: string;
  styleVisuel?: string;
  dureeCibleSecondes: number;
  dureeMaxSecondes: number;
  /** How many pieces a whole sequence of this duration takes (absent when only chosen pieces are rewritten). */
  morceauxAttendus?: number;
  langueDialogues: string;
  personnages: { nom: string; role: string; taille: string; facon_de_bouger: string; armes: string; pouvoirs: string }[];
  decors: { nom: string; reperes: string }[];
  /** The current sequence in the shape of an answer, each piece carrying its number (rework modes). */
  sequenceActuelle?: SequenceOutput;
  retouche?: string;
  /** The numbers of the pieces to rewrite. */
  morceauxARetoucher?: number[];
};

/** The input of a run: the object itself, or the JSON of its first message (what the worker stored). Null when unreadable. */
export function readSequenceInput(entree: unknown): SequenceInput | null {
  let raw = entree;
  if (Array.isArray(raw)) {
    const content = (raw[0] as { content?: unknown } | undefined)?.content;
    try {
      raw = typeof content === "string" ? JSON.parse(content) : null;
    } catch {
      return null;
    }
  }
  const o = raw as Partial<SequenceInput> | null;
  return o && typeof o.dureeCibleSecondes === "number" && Array.isArray(o.personnages) ? (o as SequenceInput) : null;
}

export type SequenceContext = {
  targetSeconds: number;
  language: string;
  /** The character cards' names. */
  characters: string[];
};

export type Finding = { pieceId?: string; message: string };

const pieceLabel = (number: number, title: string) => `Morceau ${number} « ${title.trim() || "sans titre"} »`;

const PIECE_USUAL_SECONDS = 8;

export const expectedPieces = (targetSeconds: number): number => Math.min(PIECES_MAX, Math.ceil(targetSeconds / PIECE_USUAL_SECONDS));

/** A film too short: when pieces are missing, say how many, since lengthening the ones there cannot be enough or barely. */
function shortAdvice(count: number, targetSeconds: number, low: number): string {
  const missing = expectedPieces(targetSeconds) - count;
  if (missing <= 0) return "ajoute les actions que l'histoire réclame, ou donne plus de durée aux morceaux qui portent l'enjeu.";
  const ceiling = count * PIECE_MAX_SECONDS < low ? ` Même tous à ${PIECE_MAX_SECONDS} s, ${count} morceaux ne font que ${count * PIECE_MAX_SECONDS} s.` : "";
  return `il manque environ ${missing} morceau(x) : écris de nouvelles actions que l'histoire réclame et découpe-les en morceaux de plus (environ ${expectedPieces(targetSeconds)} au total).${ceiling}`;
}

function durationFinding(value: SequenceValue, targetSeconds: number): string | null {
  const total = totalSeconds(value);
  const count = placedPieces(value).length;
  const { bas, haut } = bornesDuree(targetSeconds);
  if (!count || (total >= bas && total <= haut)) return null;
  const advice =
    total > haut
      ? `Trop long de ${total - haut} s au moins : fusionne les morceaux d'une même unité d'action ou retire ce qui ne sert pas l'histoire.`
      : `Trop court de ${bas - total} s au moins : ${shortAdvice(count, targetSeconds, bas)}`;
  return `Durée totale : ${total} s en ${count} morceaux, pour ${targetSeconds} s visées : le total doit tenir entre ${bas} et ${haut} s. ${advice}`;
}

/** What is wrong with a sequence, piece by piece, then as a whole. */
export function sequenceFindings(value: SequenceValue | null, context: SequenceContext): Finding[] {
  if (!value) return [];
  const placed = placedPieces(value);
  const known = new Set(context.characters.map(nameKey));
  const silent = context.language === SANS_DIALOGUE;
  const findings: Finding[] = [];
  const titles = new Map<string, number>();

  for (const [i, { piece, number }] of placed.entries()) {
    const label = pieceLabel(number, piece.title);
    const say = (message: string) => findings.push({ pieceId: piece.id, message: `${label} : ${message}` });
    if (piece.seconds < PIECE_MIN_SECONDS || piece.seconds > PIECE_MAX_SECONDS) say(`il dure ${piece.seconds} s : un morceau dure de ${PIECE_MIN_SECONDS} à ${PIECE_MAX_SECONDS} s.`);

    const title = piece.title.trim().toLowerCase();
    const twin = titles.get(title);
    if (title && twin) say(`même titre que le morceau ${twin} : chaque morceau a son propre titre.`);
    else titles.set(title, number);

    if (piece.link === "coupe" && !piece.start.trim()) say("il s'ouvre sur une coupe sans « Au départ » : dis où sont les personnages, par rapport aux repères du lieu.");
    const before = placed[i - 1];
    if (piece.link === "suite" && before &&finitAuRepos(before.piece.actions.map((a) => a.text).join(" "))) {
      say(`il prolonge le morceau ${before.number} (suite), qui finit au repos : le morceau ${before.number} doit s'arrêter au milieu d'un geste, ou celui-ci s'ouvrir sur une coupe.`);
    }

    const lines = piece.actions.flatMap((a) => a.lines);
    if (silent && lines.length) say("le film est sans dialogue, mais le morceau a des répliques.");
    const strangers = [...new Set(lines.map((l) => l.name.trim()).filter((n) => n && !isVoiceOverSpeaker(n) && !known.has(nameKey(n))))];
    if (strangers.length) say(`« ${strangers.join(" », « ")} » parle sans être un personnage du film (les répliques sont dites par un personnage, ou par « voix off »).`);
    const unknown = [...new Set(piece.cast.filter((n) => n.trim() && !known.has(nameKey(n))))];
    if (unknown.length) say(`« ${unknown.join(" », « ")} » est listé dans les présents sans être un personnage du film.`);
    const speakers = new Set(lines.map((l) => nameKey(l.name)).filter(Boolean));
    if (speakers.size > SPEAKERS_MAX) say(`${speakers.size} personnes parlent : ${SPEAKERS_MAX} au plus dans un morceau.`);
    const spoken = piece.actions.some((a) => {
      const name = /^\s*([^:«»]{1,60}?)\s*:\s*«/u.exec(a.text)?.[1] ?? "";
      return name !== "" && (known.has(nameKey(name)) || isVoiceOverSpeaker(name));
    });
    if (spoken) say("une réplique est écrite dans une action : elle va dans les répliques.");
  }

  const stillness = constatsImmobilite(
    placed.map(({ piece, number }) => ({ plan: pieceLabel(number, piece.title), description: [piece.link === "coupe" ? piece.start : "", ...piece.actions.map((a) => a.text)].join(" ") })),
    context.characters,
  );
  for (const found of stillness) {
    findings.push({ pieceId: placed.find((p) => pieceLabel(p.number, p.piece.title) === found.plan)?.piece.id, message: found.message });
  }

  const duration = durationFinding(value, context.targetSeconds);
  if (duration) findings.push({ message: duration });
  return findings;
}

/** Whether the proposed pieces cover each scene's actions, contiguously and in order, as the answer states them (before any assembly). */
function boundaryErrors(output: SequenceOutput): string[] {
  const errors: string[] = [];
  const ids = output.scenes.flatMap((s) => s.actions.map((a) => a.id));
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (twice.length) errors.push(`Identifiants d'actions répétés (${[...new Set(twice)].join(", ")}) : chaque action a un identifiant unique dans tout le film.`);
  for (const p of output.pieces) {
    if (p.scene < 1 || p.scene > output.scenes.length) errors.push(`Morceau « ${p.title} » : scene vaut ${p.scene}, il y a ${output.scenes.length} scène(s) (numérotées à partir de 1).`);
  }
  const order = output.pieces.map((p) => p.scene);
  if (order.some((s, i) => i > 0 && s < order[i - 1]!)) errors.push("Les morceaux se suivent dans l'ordre du film : ceux de la scène 1, puis ceux de la scène 2…");

  for (const [i, scene] of output.scenes.entries()) {
    const name = `Scène ${i + 1} « ${scene.title} »`;
    const own = output.pieces.filter((p) => p.scene === i + 1);
    if (!scene.actions.length) {
      errors.push(`${name} : elle n'a aucune action.`);
      continue;
    }
    if (!own.length) {
      errors.push(`${name} : aucun morceau ne la couvre.`);
      continue;
    }
    const at = new Map(scene.actions.map((a, k) => [a.id, k]));
    let next = 0;
    let wrong = false;
    for (const p of own) {
      const from = at.get(p.fromAction);
      const to = at.get(p.toAction);
      if (from !== next || to === undefined || to < from) {
        errors.push(
          `${name}, morceau « ${p.title} » (${p.fromAction} à ${p.toAction}) : les morceaux couvrent les actions de la scène dans l'ordre, sans trou ni recouvrement${scene.actions[next] ? ` ; celui-ci doit commencer à ${scene.actions[next]!.id}` : ""}.`,
        );
        wrong = true;
        break;
      }
      next = to + 1;
    }
    if (!wrong && next !== scene.actions.length) errors.push(`${name} : les actions à partir de ${scene.actions[next]!.id} ne sont dans aucun morceau.`);
  }
  return errors;
}

const repeated = (titles: string[]): string[] => {
  const keys = titles.map((t) => t.toLowerCase()).filter(Boolean);
  return [...new Set(titles.filter((t, i) => t && keys.indexOf(t.toLowerCase()) !== i))];
};

/** The errors of an answer of the skill, as the model is sent back with them. */
export function controlSequenceOutput(json: unknown, input: SequenceInput): string[] {
  const output = readOutput(json);
  const context: SequenceContext = { targetSeconds: input.dureeCibleSecondes, language: input.langueDialogues, characters: input.personnages.map((p) => p.nom) };
  const errors = boundaryErrors(output);

  for (const p of output.pieces) {
    if (p.seconds < PIECE_MIN_SECONDS || p.seconds > PIECE_MAX_SECONDS) errors.push(`Morceau « ${p.title} » : ${p.seconds} s ; un morceau dure de ${PIECE_MIN_SECONDS} à ${PIECE_MAX_SECONDS} s.`);
  }

  const nothing = { current: null, previous: null };
  if (input.mode !== "retouche_morceaux") {
    for (const i of output.scenes.keys()) {
      const first = output.pieces.find((p) => p.scene === i + 1);
      if (first && first.link !== "coupe") errors.push(`Morceau « ${first.title} » : le premier morceau d'une scène est toujours une « coupe ».`);
    }
    const pieceTwins = repeated(output.pieces.map((p) => p.title));
    if (pieceTwins.length) errors.push(`Titres de morceaux répétés (« ${pieceTwins.join(" », « ")} ») : chaque morceau a un titre unique.`);
    const sceneTwins = repeated(output.scenes.map((s) => s.title));
    if (sceneTwins.length) errors.push(`Titres de scènes répétés (« ${sceneTwins.join(" », « ")} ») : chaque scène a un titre unique.`);
    const value = applySequence(nothing, json, { source: "", idPrefix: "n" }).current;
    return [...errors, ...sequenceFindings(value, context).map((f) => f.message)];
  }

  // Chosen pieces: the answer is checked as it would land among the others, and only for what it brings.
  const before = applySequence(nothing, input.sequenceActuelle, { source: "", idPrefix: "c" }).current;
  if (!before) return errors;
  const asked = input.morceauxARetoucher ?? [];
  const missing = asked.filter((n) => !output.pieces.some((p) => p.number === n));
  if (missing.length) errors.push(`Morceaux demandés absents de la réponse : ${missing.join(", ")}. Rends chacun d'eux, avec son numéro dans « number ».`);
  const extra = [...new Set(output.pieces.map((p) => p.number).filter((n) => !asked.includes(n)))];
  if (extra.length) errors.push(`Ne rends que les morceaux demandés (${asked.join(", ")}) : « number » vaut le numéro du morceau réécrit, pas ${extra.join(", ")}.`);

  const targets = placedPieces(before).filter((p) => asked.includes(p.number)).map((p) => p.piece.id);
  const after = applySequence({ current: before, previous: null }, json, { targets, source: "", idPrefix: "n" }).current!;
  const brought = new Set(after.report ? [...after.report.changed, ...after.report.added] : []);
  const kept = new Set(placedPieces(before).filter((p) => !targets.includes(p.piece.id)).map((p) => p.piece.title.toLowerCase()));
  const taken = repeated(output.pieces.map((p) => p.title)).concat(output.pieces.map((p) => p.title).filter((t) => kept.has(t.toLowerCase())));
  if (taken.length) errors.push(`Titres déjà pris (« ${[...new Set(taken)].join(" », « ")} ») : chaque morceau a un titre unique dans le film.`);

  const labels = placedPieces(after).filter((p) => brought.has(p.piece.id)).map((p) => pieceLabel(p.number, p.piece.title));
  const found = sequenceFindings(after, context)
    // A link or a repeat may involve a new piece and be said on its neighbour.
    .filter((f) => f.pieceId !== undefined && (brought.has(f.pieceId) || labels.some((l) => f.message.includes(l))))
    .map((f) => f.message);
  // The duration is only held against the answer when it moves the total further from the target.
  const { bas, haut } = bornesDuree(context.targetSeconds);
  const off = (total: number) => Math.max(0, bas - total, total - haut);
  const duration = off(totalSeconds(after)) > off(totalSeconds(before)) ? durationFinding(after, context.targetSeconds) : null;
  return [...errors, ...found, ...(duration ? [duration] : [])];
}
