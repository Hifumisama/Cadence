/** Lines of speech inside a clip's description. Pure and import-free on purpose: client components read it (lib/h3ir/brief.ts pulls
 * Node modules, which broke the Tournage page on 2026-12-08). */

/** A dialogue line of the description: « NOM : « texte » ». A full stop after the closing quote is tolerated (« Katara : « l'Air ». » : without this the line stayed
 * in the narration and was never spoken, clip 03 of project 236). */
export const LIGNE_REPLIQUE = /^[\s  ]*([^:«»\n]{1,60}?)[\s  ]*:[\s  ]*«[\s  ]*([\s\S]*?)[\s  ]*»[\s  .]*$/;

/** A line of speech of a description, or null. */
export function lireReplique(ligne: string): { nom: string; texte: string } | null {
  const m = LIGNE_REPLIQUE.exec(ligne);
  return m ? { nom: m[1]!.trim(), texte: m[2]! } : null;
}
