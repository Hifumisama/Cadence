import { sansClesAbandonnees } from "../agents/brief";
import type { BriefContenu, StatutChamp } from "../agents/types";
import { RYTHME_PAR_DEFAUT } from "../projects/design";
import { cardToCharacterBrief } from "./cast";
import { AVAILABLE_STEPS, DOCUMENT_KEYS, STEP_LABELS, isValidated, projectName, type DocumentKey, type FormDraft } from "./draft";
import { findSet, readSetCards, sequenceProblem, type SetCard } from "./sequence";
import { sequenceFindings } from "./sequence-checks";

/** « Relecture et clap »: what is validated and missing, and the brief the validated documents make together. Pure, and used by the
 * screen; each plan's reference images are chosen in clap-references.ts, the database side is clap-db.ts. No model is called. */

// --- the summary -------------------------------------------------------------

export type ReviewedStep = { key: DocumentKey; label: string; state: "validated" | "stale" | "missing" | "coming" };

export function reviewSteps(draft: FormDraft): ReviewedStep[] {
  return DOCUMENT_KEYS.filter((k) => k !== "review").map((key) => {
    const doc = draft.documents[key];
    const state = !AVAILABLE_STEPS.includes(key) ? "coming" : isValidated(doc) ? "validated" : doc.validatedRevision != null ? "stale" : "missing";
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

/** What is worth knowing before the clap, none of it blocking. */
export function clapWarnings(draft: FormDraft): string[] {
  const sequence = draft.documents.sequence.current;
  if (!sequence) return [];
  const sets = validatedSets(draft);
  const missing = sets.length
    ? sequence.scenes.filter((s) => s.pieces.length && !findSet(s.set, sets)).map((s) => `Décor manquant : la scène « ${s.title.trim() || "sans titre"} » se passe dans « ${s.set.trim()} ». Ses plans n'auront pas d'image de décor.`)
    : ["Aucun décor validé : les plans n'auront pas d'image de décor."];
  const findings = sequenceFindings(sequence, { targetSeconds: draft.inputs.durationSeconds, language: draft.inputs.language, characters: characterNames(draft) });
  return [...missing, ...findings.map((f) => f.message)];
}

// --- the brief ---------------------------------------------------------------

/** The set cards as the brief's places. */
function placeBrief(set: SetCard): BriefContenu["lieux"][number] {
  const description = [set.appearance, set.landmarks && `Repères : ${set.landmarks}`].filter(Boolean).join(" ");
  return { nom: set.name, description, ...(set.light ? { aspect: { lumiere: set.light } } : {}) };
}

/** Objects and effects (`brief.elements`): their step is not written yet (lot 8). */
const elementsBrief = (_draft: FormDraft): NonNullable<BriefContenu["elements"]> => [];

/** The brief as the union of the validated documents: a document not validated says nothing. `style`: the one the style step set in the
 * project's brief. */
export function briefFromDraft(draft: FormDraft, style: BriefContenu["style"]): { contenu: BriefContenu; statuts: Record<string, StatutChamp> } {
  const { inputs, documents } = draft;
  const pitch = isValidated(documents.pitch) ? documents.pitch.current : null;
  const title = projectName(draft);
  const arc = pitch?.text.trim() ?? "";
  const genreTon = [inputs.genre.trim(), pitch?.tone.trim()].filter(Boolean).join(" · ");
  const elements = elementsBrief(draft);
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
    lieux: validatedSets(draft).map(placeBrief),
    ...(elements.length ? { elements } : {}),
    inventions: (pitch?.additions ?? []).map((a) => `${a.ingredient} : ${a.added}`),
    questionsOuvertes: [],
  });
  return { contenu, statuts: Object.fromEntries(Object.keys(contenu).map((k) => [k, "fourni" as const])) };
}
