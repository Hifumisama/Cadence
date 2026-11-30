/** The closed vocabulary of framing shared by the découpage (P2), which chooses from it, and the translator (P1), which renders it with
 * MiniMax's terms. Source: the P1 video probe of 2026-11-30, where « plan rapproché » written as "close-up" lost a clip. Closed, so the code
 * can check it; a value outside it is a defect of the producer, not a creative choice. */

/** Shot sizes, French term of Cadence → the English term the translator must write (a neighbour is a defect). */
export const SHOT_SIZES: Record<string, RegExp> = {
  "plan d'ensemble": /extreme wide shot/i,
  "plan large": /(?<!extreme )wide shot/i,
  "plan moyen": /medium shot/i,
  "plan américain": /medium full shot/i,
  "plan rapproché": /medium close-up/i,
  "gros plan": /(?<!medium |extreme )close-up/i,
  "très gros plan": /extreme close-up/i,
};

export const VALEURS = Object.keys(SHOT_SIZES);

/** Camera movements: the découpage starts `mouvement` with one of them (then free words: amplitude, speed, what it reveals); the translator
 * renders each with the English term of the right. Source: the P2 probe of 2026-11-30, where the author found the camera too static. */
const MOVEMENTS: Record<string, string> = {
  fixe: "static camera",
  "travelling d'accompagnement": "tracking shot that follows the subject",
  "travelling avant": "push in",
  "travelling arrière": "pull back",
  "travelling latéral": "lateral tracking shot alongside the subject",
  panoramique: "pan",
  "mouvement de grue": "crane shot",
  "caméra portée": "handheld camera",
};

/** The type of a movement written by the découpage, or null if it does not start with one. Pure. */
export const movementType = (mouvement: string): string | null =>
  Object.keys(MOVEMENTS).find((m) => mouvement.trim().toLowerCase().startsWith(m)) ?? null;

export const ANGLES =["à hauteur d'yeux", "contre-plongée", "plongée", "vue de dessus"];
