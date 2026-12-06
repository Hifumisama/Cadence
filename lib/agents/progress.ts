/** « Où on en est » (the interview's right rail): the steps of the real course (synopsis, character sheets, set sheet, sequence, ending,
 * music) with where each stands, plus the details still open. Computed by the CODE from the notes sheet and the conversation, never
 * written by a model. The frame (style, rhythm, duration), the title and the genre are no steps: the form or the clap settle them. Pure. */

import { synopsisDejaValide } from "./chat-synopsis";
import { MAX_CHARACTER_SHEETS, sheetDecisions, sheetKey, type SheetDecision } from "./visual-sheet";
import { findDecision, names, coveredBySheet, pendingSheet, type SheetMessage } from "./sheet-flow";
import { detailsAPreciser, momentsTranches, valeurVide, type Fiche } from "./sheet";
import type { NoteAffichee } from "./sheet-display";

/** `todo`: not reached yet; `doing`: the interview is on it; `done`: said or validated; `left`: put off or left to the screenwriter. */
export type StepState = "todo" | "doing" | "done" | "left";

type ProgressStep = { key: string; label: string; state: StepState };

export type InterviewProgress = {
  steps: ProgressStep[];
  /** One short line about the details still open (outfits, music…); null when there is none. */
  toSpecify: string | null;
};

export const NO_PROGRESS: InterviewProgress = { steps: [], toSpecify: null };

type ProgressMessage = SheetMessage & { synopsis?: string | null };

const decisionState = (d: SheetDecision | undefined): StepState | null => (d?.etat === "validee" ? "done" : d?.etat === "passee" ? "left" : null);

export function interviewProgress(fiche: Fiche, history: readonly ProgressMessage[]): InterviewProgress {
  const author = history.filter((m) => m.role === "user");
  const synopsisOk = synopsisDejaValide(author.map((m) => m.content));
  const pending = pendingSheet(fiche, history);
  const decisions = sheetDecisions(history);
  const settled = (s: StepState): boolean => s === "done" || s === "left";

  // What a sheet that is not decided yet is: the one the interview is on, one that waits its turn, or one the interview moved past.
  const undecided = (cible: "personnage" | "lieu", nom: string | null): StepState => {
    if (!synopsisOk) return "todo";
    if (!pending) return "left";
    return pending.cible === cible && (cible === "lieu" || pending.nom === null || (nom !== null && sheetKey(cible, pending.nom) === sheetKey(cible, nom))) ? "doing" : "todo";
  };

  const synopsis: StepState = synopsisOk ? "done" : !valeurVide(fiche.contenu.arc) || history.some((m) => m.synopsis) ? "doing" : "todo";

  const characters: ProgressStep[] = [];
  if (synopsisOk) {
    const used = new Set<SheetDecision>();
    for (const nom of names(fiche.contenu.personnages).slice(0, MAX_CHARACTER_SHEETS)) {
      const d = findDecision(decisions, "personnage", nom);
      if (d) used.add(d);
      characters.push({ key: `personnage:${sheetKey("personnage", nom)}`, label: d?.etat === "validee" ? d.valeurs.nom || nom : nom, state: decisionState(d) ?? undecided("personnage", nom) });
    }
    // Sheets decided for characters the film sheet does not list (the author's own, or renamed).
    for (const d of decisions.values()) {
      if (d.cible !== "personnage" || used.has(d)) continue;
      characters.push({ key: `personnage:${sheetKey("personnage", d.nom)}`, label: d.etat === "validee" ? d.valeurs.nom || d.nom : d.nom, state: decisionState(d)! });
    }
  }
  if (!characters.length) characters.push({ key: "personnages", label: "Personnages", state: undecided("personnage", null) });

  const firstSet = names(fiche.contenu.lieux)[0] ?? null;
  const setDecision = firstSet ? findDecision(decisions, "lieu", firstSet) : [...decisions.values()].find((d) => d.cible === "lieu");
  const set: ProgressStep = { key: "decor", label: "Décor", state: decisionState(setDecision) ?? undecided("lieu", firstSet) };

  const sequenceState: StepState = momentsTranches(fiche)
    ? fiche.statuts.moments === "delegue" ? "left" : "done"
    : synopsisOk && !pending ? "doing" : "todo";
  const sequence: ProgressStep = { key: "sequence", label: "Séquence", state: sequenceState };

  const endingStatus = fiche.statuts.fin;
  const ending: ProgressStep = { key: "fin", label: "Fin", state: endingStatus === "fourni" ? "done" : endingStatus === "delegue" ? "left" : settled(sequenceState) ? "doing" : "todo" };

  const open = detailsAPreciser(fiche, author).filter((d) => !coveredBySheet(d.cle, history));
  const musicOpen = open.some((d) => d.cle === "musique");
  const musicDelegated = fiche.details?.musique === "delegue" || fiche.statuts.musique === "delegue";
  const musicKnown = musicDelegated || !valeurVide(fiche.contenu.musique);
  const music: ProgressStep = {
    key: "musique",
    label: "Musique",
    state: !musicOpen && musicKnown ? (musicDelegated ? "left" : "done") : settled(ending.state) ? "doing" : "todo",
  };

  const details = synopsisOk ? open.filter((d) => d.cle !== "musique").length : 0;
  return {
    steps: [{ key: "synopsis", label: "Synopsis", state: synopsis }, ...characters, set, sequence, ending, music],
    toSpecify: details > 0 ? `${details} détail${details > 1 ? "s" : ""}` : null,
  };
}

/** What the footer and « Terminer l'entretien » name as still open: the essentials of the notes neither said nor left to the screenwriter
 * (the moments: all there). Short labels, lower case. */
const SHORT: Record<string, string> = {
  arc: "Histoire",
  fin: "Fin",
  genreTon: "Genre",
  style: "Style",
  rythme: "Rythme",
  dureeEpisodeSecondes: "Durée",
  moments: "Moments",
  personnages: "Héros",
};

export const essentielsOuverts = (notes: readonly NoteAffichee[], momentsManquants: number): string[] =>
  notes
    .filter((n) => n.requis && !((n.statut === "fourni" || n.statut === "delegue") && (n.cle !== "moments" || momentsManquants === 0)))
    .map((n) => (SHORT[n.cle] ?? n.libelle).toLowerCase());
