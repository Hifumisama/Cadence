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

export const ANGLES = ["à hauteur d'yeux", "contre-plongée", "plongée", "vue de dessus"];
