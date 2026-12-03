import { sansClesAbandonnees } from "../agents/brief";
import type { BriefContenu, StatutChamp } from "../agents/types";
import { MAX_REFS_VISUELLES } from "../clips/clip-checks";
import { RYTHME_PAR_DEFAUT } from "../projects/design";
import { cardToCharacterBrief } from "./cast";
import { AVAILABLE_STEPS, DOCUMENT_KEYS, STEP_LABELS, elementsValidated, isValidated, projectName, type DocumentKey, type FormDraft } from "./draft";
import { cardToElementBrief, elementCards, elementPieceIds, elementPlacements } from "./elements";
import { musicForProduction } from "./music";
import { matchingSets, pieceCharacters, placedPieces, readSetCards, sequenceProblem, type SetCard } from "./sequence";
import { sequenceFindings } from "./sequence-checks";
import { cardToPlaceBrief } from "./sets";
import { openImpact } from "./impact";

/** « Relecture et clap »: what is validated and missing, and the brief the validated documents make together. Pure, and used by the
 * screen; each plan's reference images are chosen in clap-references.ts, the database side is clap-db.ts. No model is called. */

// --- the summary -------------------------------------------------------------

export type ReviewedStep = { key: DocumentKey; label: string; state: "validated" | "stale" | "missing" | "coming" };

export function reviewSteps(draft: FormDraft): ReviewedStep[] {
  return DOCUMENT_KEYS.filter((k) => k !== "review").map((key) => {
    const doc = draft.documents[key];
    const validated = key === "elements" ? elementsValidated(draft) : isValidated(doc);
    const state = !AVAILABLE_STEPS.includes(key) ? "coming" : validated ? "validated" : doc.validatedRevision != null ? "stale" : "missing";
    return { key, label: STEP_LABELS[key], state };
  });
}

/** Why the clap cannot be struck yet. Images never block it. */
export function clapProblem(draft: FormDraft): string | null {
  if (Object.keys(draft.tasks).length) return "Le scénariste écrit encore.";
  const open = reviewSteps(draft).filter((s) => s.state === "missing" || s.state === "stale");
  if (open.length) return `Il reste à valider : ${open.map((s) => s.label).join(", ")}.`;
  return sequenceProblem(draft.documents.sequence.current);
}

const validatedSets = (draft: FormDraft): SetCard[] => (!AVAILABLE_STEPS.includes("sets") || isValidated(draft.documents.sets) ? readSetCards(draft.documents.sets.current) : []);

const characterNames = (draft: FormDraft): string[] => (draft.documents.cast.current?.cards ?? []).map((c) => (c.fields.name ?? "").trim()).filter(Boolean);

/** The pieces whose subjects do not all fit among a plan's references (P12), or leave no room for the continuity image. */
function referenceWarnings(draft: FormDraft, sets: SetCard[]): string[] {
  const elements = elementsValidated(draft) ? (draft.documents.elements.current?.cards ?? []) : [];
  const characters = characterNames(draft);
  return placedPieces(draft.documents.sequence.current).flatMap(({ scene, pieceIndex, piece, number }) => {
    const count = pieceCharacters(piece, characters).filter((c) => c.present).length
      + (matchingSets(scene.set, sets).length === 1 ? 1 : 0)
      + elements.filter((card) => elementPieceIds(card.fields).includes(piece.id)).length;
    if (count > MAX_REFS_VISUELLES) return [`Morceau ${number} : ${count} références pour ${MAX_REFS_VISUELLES} places, certaines ne seront pas posées.`];
    if (count === MAX_REFS_VISUELLES && pieceIndex > 0 && piece.link === "suite") return [`Morceau ${number} : ses ${count} références occupent toutes les places, sans en laisser à l'image de raccord.`];
    return [];
  });
}

/** What is worth knowing before the clap, none of it blocking. */
export function clapWarnings(draft: FormDraft): string[] {
  const sequence = draft.documents.sequence.current;
  if (!sequence) return [];
  const sets = validatedSets(draft);
  const missing = sets.length
    ? sequence.scenes.flatMap((scene) => {
      if (!scene.pieces.length) return [];
      const matches = matchingSets(scene.set, sets);
      if (matches.length === 1) return [];
      const label = matches.length > 1 ? "Décor ambigu" : "Décor manquant";
      return [`${label} : la scène « ${scene.title.trim() || "sans titre"} » se passe dans « ${scene.set.trim()} ». Ses plans n'auront pas d'image de décor.`];
    })
    : ["Aucun décor validé : les plans n'auront pas d'image de décor."];
  const findings = sequenceFindings(sequence, { targetSeconds: draft.inputs.durationSeconds, language: draft.inputs.language, characters: characterNames(draft) });
  const unused = elementsValidated(draft) ? elementCards(draft.documents.elements.current)
    .filter((card) => elementPlacements(sequence, card.fields).length === 0)
    .map((card) => `« ${card.fields.name} » : aucun morceau associé.`) : [];
  return [...openImpact(draft).map(({ label, reasons }) => `À revoir · ${label} : ${reasons.join(" ")}`), ...missing, ...findings.map((f) => f.message), ...unused, ...referenceWarnings(draft, sets)];
}

// --- the brief ---------------------------------------------------------------

/** Objects and effects kept by the author. Placement belongs to the sequence and the crowd has its own registry image. */
export const elementsBrief = (draft: FormDraft): BriefContenu["elements"] => elementsValidated(draft)
  ? elementCards(draft.documents.elements.current).map((card) => cardToElementBrief(card.fields))
  : undefined;

export const musicBrief = (draft: FormDraft): BriefContenu["musique"] => isValidated(draft.documents.music)
  ? musicForProduction(draft.documents.music.current).brief.musique
  : undefined;

/** The brief as the union of the validated documents: a document not validated says nothing. `style`: the one the style step set in the
 * project's brief. */
export function briefFromDraft(draft: FormDraft, style: BriefContenu["style"]): { contenu: BriefContenu; statuts: Record<string, StatutChamp> } {
  const { inputs, documents } = draft;
  const pitch = isValidated(documents.pitch) ? documents.pitch.current : null;
  const title = projectName(draft);
  const arc = pitch?.text.trim() ?? "";
  const genreTon = [inputs.genre.trim(), pitch?.tone.trim()].filter(Boolean).join(" · ");
  const elements = elementsBrief(draft);
  const musique = musicBrief(draft);
  const contenu: BriefContenu = sansClesAbandonnees({
    titre: title,
    source: "pitch",
    arc,
    ...(genreTon ? { genreTon } : {}),
    style,
    langueDialogues: inputs.language,
    dureeEpisodeSecondes: inputs.durationSeconds,
    rythme: RYTHME_PAR_DEFAUT,
    episodes: [{ titre: title, resume: arc }],
    personnages: isValidated(documents.cast) ? (documents.cast.current?.cards ?? []).map((c) => cardToCharacterBrief(c.fields)) : [],
    lieux: isValidated(documents.sets) ? (documents.sets.current?.cards ?? []).map((c) => cardToPlaceBrief(c.fields)) : [],
    ...(elements ? { elements } : {}),
    ...(musique ? { musique } : {}),
    inventions: (pitch?.additions ?? []).map((a) => `${a.ingredient} : ${a.added}`),
    questionsOuvertes: [],
  });
  return { contenu, statuts: Object.fromEntries(Object.keys(contenu).map((k) => [k, "fourni" as const])) };
}
