import type { IntentionMusique } from "../projects/design";

/** The film's score on every clip (2026-11-17, bench essais/mouvement/musique.ts, T14). Open H3 IR wrote a different `non_diegetic_music` on
 * each clip (orchestra, then solo piano, then orchestra) and most of them stopped two seconds before the end: a « suite » clip takes up the
 * previous clip's audio through the latent, then its own sheet contradicted it. With ONE description copied on a chain of linked clips, the
 * music goes on across the joins and sounds like a single piece. The description comes from the brief (`musique`); the code adds what makes
 * it continuous and keeps it under the sound effects (it took too much room in the bench). Pure. */

/** What the code appends: no start, no end, mixed under the sound effects and ambience (music « discrète », and projects designed before
 * the music intention existed). */
export const CONSIGNE_CONTINUITE_MUSIQUE =
  "It is already playing at the first frame and still playing at the last frame, with no fade-in, no fade-out and no pause. It is mixed low, under the sound effects and the ambience.";
/** The same for a score that carries the film (music « présente »): still under the dialogue. */
export const CONSIGNE_CONTINUITE_MUSIQUE_PRESENTE =
  "It is already playing at the first frame and still playing at the last frame, with no fade-in, no fade-out and no pause. It is clearly present in the mix, above the ambience, under the dialogue.";

/** A section that says « no music ». */
const estSansMusique = (texte: unknown): boolean => typeof texte === "string" && /^\s*(?:n\/?a|none|no music)\.?\s*$/i.test(texte);

/** Phrases about the score starting or stopping, which the brief's description must not carry (the code decides). */
const DEBUT_OU_FIN = /[^.]*\b(?:enters?|starts?|begins?|drops? out|fades?(?: in| out)?|stops?|ends?|cuts? out|silence|unscored)\b[^.]*\.?/gi;

/** A sentence that tells the film's story in music (« As the ship ascends, woodwinds join… », « At the summit… », « The score closes on… »,
 * « …under the market scenes »): copied on every clip, it made each clip play the whole arc (project 87, 2026-12-15). */
const CHRONOLOGIE = [
  /\b(?:when|whenever|while|during|until|once|then|finally|eventually|later|afterwards?|before|after)\b/i,
  /\bas (?:the|a|an|he|she|they|it|we|his|her|their|soon)\b/i,
  /\bat the (?:summit|end|climax|peak|top|start|beginning|finale|close|last|final|first)\b/i,
  /\b(?:scenes?|sequences?|moments?|climax|finale|reveal|flashback|ending|opening|emotional peak)\b/i,
  /\b(?:closes?|opens? (?:into|up|on)|resolves?|builds?|building|swells?|surges?|evolves?|evolving|grows?|shifts?|transitions?|returns?|joins?|enters?)\b/i,
];

/** The brief's description without its chronology: only the sentences that hold for ANY clip (instruments, tempo, meter, character) stay. The
 * score is the same on every clip (continuity across the joins, see above), so it can only describe what never changes. If every sentence
 * narrates, the first one stays (it names the score). Pure. */
export function sansChronologie(texte: string): string {
  const phrases = texte.split(/(?<=[.!?])\s+/).map((p) => p.trim()).filter(Boolean);
  const gardees = phrases.filter((p) => !CHRONOLOGIE.some((r) => r.test(p)));
  return (gardees.length ? gardees : phrases.slice(0, 1)).join(" ");
}

/** The `non_diegetic_music` section for a clip, from the brief's description without its chronology; `null` when the brief has none, or says
 * « no music » (the compiled text stays: see `sectionMusique`). */
export function musiqueDePlan(musiqueBrief: unknown, intention?: IntentionMusique): string | null {
  if (typeof musiqueBrief !== "string" || estSansMusique(musiqueBrief)) return null;
  const propre = sansChronologie(musiqueBrief.replace(DEBUT_OU_FIN, "").replace(/\s+/g, " ").trim());
  if (!propre) return null;
  const consigne = intention === "presente" ? CONSIGNE_CONTINUITE_MUSIQUE_PRESENTE : CONSIGNE_CONTINUITE_MUSIQUE;
  return `${/[.!?]$/.test(propre) ? propre : `${propre}.`} ${consigne}`;
}

/** The final `non_diegetic_music` of a clip: the DESIGN decides, not the creativity (ADR 0001: « Sobre », which used to switch the music off, no longer exists):
 * - the user wants no music (intention « aucune », or the brief says N/A): « N/A »;
 * - the user wants some (intention « discrète » or « présente »): the brief's description without its chronology, the same on every clip (`musiqueDePlan`), even if the compiler wrote
 *   « N/A » or nothing; without a description in the brief, the compiled text stays;
 * - no intention (a project designed before it existed): the compiled section if it is empty or N/A stays as it is, otherwise the brief's description. Pure. */
export function sectionMusique(compilee: string, musiqueBrief: unknown, intention?: IntentionMusique): string {
  if (intention === "aucune" || estSansMusique(musiqueBrief)) return "N/A";
  const voulue = intention === "discrete" || intention === "presente";
  if (!voulue && (!compilee.trim() || estSansMusique(compilee))) return compilee;
  return musiqueDePlan(musiqueBrief, intention) ?? compilee;
}
