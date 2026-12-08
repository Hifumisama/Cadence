/** A clip's text formatted as a screenplay: actions and lines of dialogue. Pure, tested, and free of Node modules (client components read it).
 *
 * One action per line of the text. A line `NOM : « texte »` is a line of dialogue (lib/clips/dialogue-line.ts); every other non-empty line is an action.
 * Nothing is rewritten: the formatting is display, editing always happens on the raw text. */

import { lireReplique } from "./dialogue-line";

export type BlocLecture = { type: "action"; texte: string } | { type: "replique"; perso: string; texte: string };

export function blocsDeLecture(intent: string | null | undefined): BlocLecture[] {
  return (intent ?? "")
    .split(/\r\n?|\n/)
    .map((ligne) => ligne.trim())
    .filter(Boolean)
    .map((ligne): BlocLecture => {
      const r = lireReplique(ligne);
      return r ? { type: "replique", perso: r.nom, texte: r.texte.trim() } : { type: "action", texte: ligne };
    });
}
