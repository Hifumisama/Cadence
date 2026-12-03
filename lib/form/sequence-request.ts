import { bornesDuree } from "../agents/conversion";
import type { FormDraft, TaskKind } from "./draft";
import { placedPieces, readSetCards, type SequenceOutput, type SequenceValue } from "./sequence";
import { expectedPieces, type SequenceInput, type SequenceMode } from "./sequence-checks";

/** What a writing of the sequence step sends to the model (French keys, as JSON). Pure. Reasoning is for the creation only. */

export const SKILL_FORM_SEQUENCE = "form-sequence";
/** Room for a three-minute sequence and the reasoning before it. */
const THINKING_MAX_TOKENS = 24_000;

/** `auto`: asked by arriving on an empty step. */
export type SequenceAsk =
  | { kind: "sequence"; document: "sequence"; auto?: boolean }
  | { kind: "sequenceRevision"; document: "sequence"; change: string }
  | { kind: "piecesRevision"; document: "sequence"; pieces: string[]; change: string };

export type SequenceRequest =
  | { ok: true; skill: string; input: string; thinking: boolean; kind: TaskKind; targets?: string[]; maxTokens?: number }
  | { ok: false; erreur: string };

const flat = (text: string | undefined): string => (text ?? "").replace(/\s+/g, " ").trim();

/** The cards the sequence is written from: what the model reads of the cast and of the sets. Appearance and voice are left out. */
function sequenceSubjects(draft: FormDraft): Pick<SequenceInput, "personnages" | "decors"> {
  return {
    personnages: (draft.documents.cast.current?.cards ?? [])
      .map((c) => c.fields)
      .filter((f) => flat(f.name))
      .map((f) => ({ nom: flat(f.name), role: flat(f.role), taille: flat(f.size), facon_de_bouger: flat(f.movement), armes: flat(f.weapons), pouvoirs: flat(f.powers) })),
    decors: readSetCards(draft.documents.sets.current).map((s) => ({ nom: s.name, reperes: s.landmarks })),
  };
}

/** A stored sequence in the shape of an answer: actions A1…, pieces numbered across the film. */
export function sequenceToOutput(value: SequenceValue): SequenceOutput {
  let action = 0;
  const ids = new Map(value.scenes.flatMap((s) => s.pieces.flatMap((p) => p.actions)).map((a) => [a.id, `A${++action}`]));
  const placed = placedPieces(value);
  return {
    scenes: value.scenes.map((s) => ({
      title: s.title,
      set: s.set,
      ambiance: s.ambiance,
      actions: s.pieces.flatMap((p) => p.actions).map((a) => ({ id: ids.get(a.id)!, text: a.text, lines: a.lines.map(({ name, text }) => ({ name, text })) })),
    })),
    pieces: placed.map(({ piece, sceneIndex, number }) => ({
      title: piece.title,
      number,
      scene: sceneIndex + 1,
      fromAction: ids.get(piece.actions[0]?.id ?? "") ?? "",
      toAction: ids.get(piece.actions.at(-1)?.id ?? "") ?? "",
      seconds: piece.seconds,
      link: piece.link,
      start: piece.link === "coupe" ? piece.start : "",
      cast: piece.cast,
      // Read by the model, never returned: the code keeps the directive with its piece.
      ...(piece.directive.trim() ? { consigneAuteur: piece.directive.trim() } : {}),
    })),
    changes: [],
  };
}

export function buildSequenceRequest(draft: FormDraft, ask: SequenceAsk, context: { visualStyle?: string }): SequenceRequest {
  const { inputs } = draft;
  const pitch = draft.documents.pitch.current;
  if (!pitch?.text.trim()) return { ok: false, erreur: "Il faut d'abord un pitch." };
  const subjects = sequenceSubjects(draft);
  if (!subjects.personnages.length) return { ok: false, erreur: "Il faut d'abord les personnages." };

  const request = (mode: SequenceMode, extra: Partial<SequenceInput>): string => {
    const input: SequenceInput = {
      mode,
      pitch: pitch.text.trim(),
      ...(inputs.genre.trim() ? { genre: inputs.genre.trim() } : {}),
      ...(pitch.tone.trim() ? { ton: pitch.tone.trim() } : {}),
      ...(context.visualStyle ? { styleVisuel: context.visualStyle } : {}),
      dureeCibleSecondes: inputs.durationSeconds,
      dureeMaxSecondes: bornesDuree(inputs.durationSeconds).haut,
      // Counted by the code: without reasoning, the model cut too few pieces to reach the duration (real run 3).
      ...(mode === "retouche_morceaux" ? {} : { morceauxAttendus: expectedPieces(inputs.durationSeconds) }),
      langueDialogues: inputs.language,
      ...subjects,
      ...extra,
    };
    return JSON.stringify(input, null, 1);
  };
  const done = (input: string, thinking: boolean, targets?: string[]): SequenceRequest => ({
    ok: true,
    skill: SKILL_FORM_SEQUENCE,
    input,
    thinking,
    kind: ask.kind,
    ...(targets ? { targets } : {}),
    ...(thinking ? { maxTokens: THINKING_MAX_TOKENS } : {}),
  });

  if (ask.kind === "sequence") return done(request("creation", {}), inputs.thinking);

  const value = draft.documents.sequence.current;
  const placed = placedPieces(value);
  const change = ask.change.trim();
  if (!change) return { ok: false, erreur: "Dis ce qu'on change." };
  if (!value || !placed.length) return { ok: false, erreur: "Il n'y a pas encore de séquence à changer." };
  const current = { sequenceActuelle: sequenceToOutput(value), retouche: change };

  // A change must stay quick: no reasoning.
  if (ask.kind === "sequenceRevision") return done(request("retouche_sequence", current), false);
  const chosen = placed.filter((p) => ask.pieces.includes(p.piece.id));
  if (!chosen.length) return { ok: false, erreur: "Coche au moins un morceau à retoucher." };
  return done(request("retouche_morceaux", { ...current, morceauxARetoucher: chosen.map((p) => p.number) }), false, chosen.map((p) => p.piece.id));
}
