/** What a change card says must be revised, line by line (no import: the card, on the screen, recomputes it as the user ticks the lines). */

/** What taking a new tone, a removed character or a removed place does to the moments. */
export const REVOIR_MOMENTS = "les moments du film seront réécrits pour suivre";
/** What taking a new duration does, unless the moments are already rewritten. */
export const REVOIR_NOMBRE_MOMENTS = "le nombre de moments suivra la nouvelle durée (un toutes les dix secondes environ)";

/** The sentences of the lines taken, without repeats; the moments' count is no longer said once the moments are rewritten. */
export function fusionnerARevoir(listes: readonly (readonly string[])[]): string[] {
  const phrases = [...new Set(listes.flat())];
  return phrases.includes(REVOIR_MOMENTS) ? phrases.filter((p) => p !== REVOIR_NOMBRE_MOMENTS) : phrases;
}
