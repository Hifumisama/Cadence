/** The pitch of a film (design step « Pitch », skill `pitch`): a micro-story from the user's idea, with the list of what the model
 * added, then rewritten at each change they ask, or edited by hand. Pure. */

export const PITCH_MIN_LENGTH = 20;
export const PITCH_MAX_LENGTH = 1200;
const MAX_VERSIONS = 20;

/** The pitch always goes to this model (the user's choice), whatever the header badge says. */
export const PITCH_MODEL = "qwen3.8-27b-swift1.5-mtp-thinking-m";

/** With reasoning, nothing is added to the request: the model's server preset decides how it reasons. Without, it is cut. The
 * reasoning counts in the output limit, hence the room. */
export const reasoningOptions = (thinking: boolean) =>
  thinking ? { corps: {}, maxTokens: 16_000 } : { corps: { chat_template_kwargs: { enable_thinking: false } } };

export type PitchText = { pitch: string; additions: { ingredient: string; added: string }[] };

/** The successive texts on screen, the last one being the current pitch. `byHand`: the user typed in it. */
export type PitchVersion = PitchText & { byHand?: boolean };

export const addVersion = (versions: PitchVersion[], next: PitchVersion): PitchVersion[] => [...versions, next].slice(-MAX_VERSIONS);

/** Typing in a written text opens ONE hand-made version (so that going back returns to the text as it was), then keeps writing in it. */
export function editByHand(versions: PitchVersion[], pitch: string): PitchVersion[] {
  const last = versions.at(-1);
  if (last?.byHand) return [...versions.slice(0, -1), { ...last, pitch }];
  return addVersion(versions, { pitch, additions: last?.additions ?? [], byHand: true });
}

export type Frame = { duration: string; visualStyle: string; genre?: string; dialogue: string; music: string };

export type Revision = { current: PitchText; change: string };

/** The input of `pitch-idea`: the genre first (it leads), the rest of the frame, then the ideas not to come back to. */
export function buildIdeaInput(frame: Frame & { genre: string }, proposed: string[] = []): string {
  const lines = [
    `Genre et ton : ${frame.genre.trim()}`,
    `Durée cible : ${frame.duration}`,
    `Style visuel : ${frame.visualStyle}`,
    `Langue des dialogues : ${frame.dialogue}`,
    `Musique : ${frame.music}`,
  ];
  if (proposed.length) lines.push("", "Idées déjà proposées (en inventer une nettement différente) :", ...proposed.map((i) => `- ${i}`));
  return lines.join("\n");
}

/** The single user message the skill receives (French labels). An empty genre is left out: the skill then infers it. */
export function buildPitchInput(idea: string, frame: Frame, revision?: Revision): string {
  const genre = frame.genre?.trim();
  const lines = [
    `Idée : « ${idea.trim()} »`,
    `Durée cible : ${frame.duration}`,
    `Style visuel : ${frame.visualStyle}`,
    ...(genre ? [`Genre et ton : ${genre}`] : []),
    `Langue des dialogues : ${frame.dialogue}`,
    `Musique : ${frame.music}`,
  ];
  if (revision) {
    const { pitch, additions } = revision.current;
    lines.push("", `Pitch actuel : ${pitch.trim()}`);
    if (additions.length) lines.push("Ajouts de l'IA actuels :", ...additions.map((a) => `- ${a.ingredient} : ${a.added}`));
    lines.push("", `Retouche demandée : ${revision.change.trim()}`);
  }
  return lines.join("\n");
}
