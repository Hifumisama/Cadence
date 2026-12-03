import type { EntreeRelecture } from "../agents/review";
import { constatsImmobilite } from "../agents/stillness";
import { fingerprint } from "./cards";
import { cardFindings } from "./cast-checks";
import { elementsValidated, type FormDraft } from "./draft";
import { elementCards, elementPlacements } from "./elements";
import { matchingSets, placedPieces, readSetCards } from "./sequence";
import { sequenceFindings } from "./sequence-checks";
import { sequenceToScreenplay } from "./sequence-plans";

export const SKILL_FORM_REVIEW = "relecture-scenario";

export type ReviewAsk = { kind: "review"; document: "review" };
type Flag = { handles: string[]; message: string };
export type ReviewReport = { source: string; flags: Flag[] };
export type ReviewValue = { model?: ReviewReport; clappedAt?: string; warnings?: string[] };

const handle = (number: number): string => `P${String(number).padStart(2, "0")}`;
const characterNames = (draft: FormDraft): string[] => (draft.documents.cast.current?.cards ?? []).map((card) => card.fields.name?.trim() ?? "").filter(Boolean);

/** The same ordered pieces that will become the screenplay at the clap. */
export function reviewContext(draft: FormDraft) {
  const { pitch, sequence, sets, cast } = draft.documents;
  if (!sequence.current || !placedPieces(sequence.current).length) return null;
  const characters = characterNames(draft);
  const places = readSetCards(sets.current);
  const title = pitch.current?.title.trim() || "Sans titre";
  const summary = pitch.current?.text.trim() ?? "";
  const { screenplay } = sequenceToScreenplay(sequence.current, { title, summary, characters, sets: places });
  let number = 0;
  const plans = screenplay.scenes.flatMap((scene) => scene.plans.map((plan) => ({
    ...plan,
    plan: handle(++number),
    scene: scene.titre,
    liaison: plan.liaison ?? "coupe",
  })));
  const signalements = constatsImmobilite(plans, characters).map((finding) => finding.message);
  return {
    mode: "signalements_seuls",
    episode: screenplay.episode,
    briefEpisode: summary,
    briefExtrait: {
      genre: draft.inputs.genre,
      ton: pitch.current?.tone ?? "",
      dureeEpisodeSecondes: draft.inputs.durationSeconds,
      langueDialogues: draft.inputs.language,
      personnages: (cast.current?.cards ?? []).map(({ fields }) => ({ nom: fields.name, role: fields.role, taille: fields.size, armes: fields.weapons, pouvoirs: fields.powers })),
      lieux: places.map(({ name, landmarks }) => ({ nom: name, reperes: landmarks })),
    },
    scenes: screenplay.scenes.map(({ titre, fonction, ambiance }) => ({ titre, fonction, ambiance })),
    plans,
    registre: { personnages: characters, decors: places.map(({ name }) => name) },
    dureeCibleSecondes: draft.inputs.durationSeconds,
    signalements,
  } satisfies EntreeRelecture & Record<string, unknown>;
}

/** A size changes the images only (design notes, §5): the model reads it, a finished review does not go stale for it. */
export const reviewSource = (draft: FormDraft): string => fingerprint(JSON.stringify(reviewContext(draft), (key, value: unknown) => key === "taille" ? undefined : value));

export function reviewCodeFindings(draft: FormDraft): string[] {
  const value = draft.documents.sequence.current;
  const characters = characterNames(draft);
  const findings = sequenceFindings(value, { targetSeconds: draft.inputs.durationSeconds, language: draft.inputs.language, characters });
  const sets = readSetCards(draft.documents.sets.current);
  const cast = draft.documents.cast.current?.cards ?? [];
  return [
    ...findings.map(({ message }) => message),
    ...(elementsValidated(draft) ? elementCards(draft.documents.elements.current)
      .filter((card) => elementPlacements(value, card.fields).length === 0)
      .map((card) => `« ${card.fields.name} » : aucun morceau associé.`) : []),
    ...cast.flatMap((card) => cardFindings(card.fields, cast.filter((other) => other.id !== card.id).map((other) => other.fields), card.previous?.fields.appearance)
      .map((message) => `Personnage « ${card.fields.name?.trim() || "sans nom"} » · ${message}`)),
    ...(value?.scenes ?? []).flatMap(({ title, set }) => {
      const matches = matchingSets(set, sets);
      if (matches.length === 1) return [];
      const label = matches.length > 1 ? "Décor ambigu" : "Décor manquant";
      return [`${label} pour « ${title} »${set.trim() ? ` (${set.trim()})` : ""}.`];
    }),
  ];
}

function readFlags(raw: unknown, fromModel: boolean): Flag[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 14).flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const problem = fromModel ? entry.probleme : entry.message;
    const plans = fromModel ? entry.plans : entry.handles;
    if (typeof problem !== "string" || !problem.trim()) return [];
    const handles = Array.isArray(plans) ? plans.filter((value): value is string => typeof value === "string" && /^P\d{2,3}$/.test(value)) : [];
    return [{ message: problem.trim().slice(0, 1000), handles: [...new Set(handles)] }];
  });
}

export function readReview(raw: unknown): ReviewValue | null {
  if (!raw || typeof raw !== "object") return null;
  const { model, clappedAt, warnings } = raw as Partial<ReviewValue>;
  const readModel = model && typeof model.source === "string" && Array.isArray(model.flags)
    ? { model: { source: model.source, flags: readFlags(model.flags, false) } }
    : {};
  if (typeof clappedAt === "string" && Array.isArray(warnings)) {
    return { ...readModel, clappedAt, warnings: warnings.filter((value) => typeof value === "string") };
  }
  return "model" in readModel ? readModel : null;
}

/** Even if the model returns corrections, the persisted result consists solely of its findings. */
export function applyReview(raw: unknown, source: string): ReviewReport | null {
  if (!raw || typeof raw !== "object") return null;
  const { constats } = raw as { constats?: unknown };
  return Array.isArray(constats) ? { source, flags: readFlags(constats, true) } : null;
}

export function reviewPieceLabels(draft: FormDraft): Record<string, string> {
  return Object.fromEntries(placedPieces(draft.documents.sequence.current).map(({ number, piece }) => [
    handle(number),
    `Morceau ${number}${piece.title.trim() ? ` · ${piece.title.trim()}` : ""}`,
  ]));
}
