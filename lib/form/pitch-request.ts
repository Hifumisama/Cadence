import { minutesSecondes } from "../projects/design-ui";
import type { FormDraft, TaskKind } from "./draft";

/** What a writing of the pitch screen sends to the model (French labels). Pure. Style and music are optional: the form asks for the
 * pitch before them; when they are known they are background only (they never appear in the pitch). */

export const SKILL_FORM_PITCH = "form-pitch";
export const SKILL_PITCH_IDEA = "pitch-idea";

export type PitchAsk = { kind: "idea" } | { kind: "pitch" } | { kind: "revision"; change: string };
export type PitchContext = { visualStyle?: string; music?: string; /** Drawn when the user typed no genre, so that the ideas vary. */ randomGenre: string };

export type PitchRequest = { ok: true; skill: string; input: string; thinking: boolean; kind: TaskKind } | { ok: false; erreur: string };

export function buildPitchRequest(draft: FormDraft, ask: PitchAsk, context: PitchContext): PitchRequest {
  const { inputs } = draft;
  const current = draft.documents.pitch.current;
  const genre = inputs.genre.trim();
  const frame = [
    `Durée cible : ${minutesSecondes(inputs.durationSeconds)}`,
    `Langue des dialogues : ${inputs.language}`,
    ...(context.visualStyle ? [`Style visuel : ${context.visualStyle}`] : []),
    ...(context.music ? [`Musique : ${context.music}`] : []),
  ];

  if (ask.kind === "idea") {
    const lines = [`Genre et ton : ${genre || context.randomGenre}`, ...frame];
    if (inputs.proposedIdeas.length) lines.push("", "Idées déjà proposées (en inventer une nettement différente) :", ...inputs.proposedIdeas.map((i) => `- ${i}`));
    return { ok: true, skill: SKILL_PITCH_IDEA, input: lines.join("\n"), thinking: false, kind: "idea" };
  }

  const idea = inputs.idea.trim();
  const lines = [...(idea ? [`Idée : « ${idea} »`] : []), ...frame, ...(genre ? [`Genre : ${genre}`] : [])];

  if (ask.kind === "pitch") {
    if (idea.length < 3) return { ok: false, erreur: "Écris ton idée, même en quelques mots." };
    if (current?.toneByHand) lines.push(`Ton imposé : ${current.tone.trim()}`);
    if (current?.titleByHand) lines.push(`Titre imposé : ${current.title.trim()}`);
    return { ok: true, skill: SKILL_FORM_PITCH, input: lines.join("\n"), thinking: inputs.thinking, kind: "pitch" };
  }

  const change = ask.change.trim();
  if (!current?.text.trim()) return { ok: false, erreur: "Il n'y a pas encore de pitch à changer." };
  if (!change) return { ok: false, erreur: "Dis ce qu'on change." };
  lines.push("", `Pitch actuel : ${current.text.trim()}`);
  if (current.tone.trim()) lines.push(`Ton actuel : ${current.tone.trim()}`);
  if (current.title.trim()) lines.push(`Titre actuel : ${current.title.trim()}`);
  if (current.additions.length) lines.push("Ajouts de l'IA actuels :", ...current.additions.map((a) => `- ${a.ingredient} : ${a.added}`));
  lines.push("", `Retouche demandée : ${change}`);
  // A change must stay quick: no reasoning.
  return { ok: true, skill: SKILL_FORM_PITCH, input: lines.join("\n"), thinking: false, kind: "revision" };
}
