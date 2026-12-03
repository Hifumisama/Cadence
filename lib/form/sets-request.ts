import { minutesSecondes } from "../projects/design-ui";
import { findCard, type Card, type CardsAsk } from "./cards";
import type { CastRequest } from "./cast-request";
import type { FormDraft } from "./draft";
import { SETS_SPEC, castReadBySets } from "./sets";

/** What a writing of the sets step sends to the model (French labels). Pure. Reasoning is for the creation only. */

export const SKILL_FORM_SETS = "form-sets";

export type SetsAsk = CardsAsk<"sets">;

const flat = (text: string): string => text.replace(/\s+/g, " ").trim();

const cardLines = (card: Card, number: number): string[] => [`Carte ${number}`, ...SETS_SPEC.fields.map((f) => `- ${f.key} : ${flat(card.fields[f.key] ?? "")}`)];

export function buildSetsRequest(draft: FormDraft, ask: SetsAsk, context: { visualStyle?: string }): CastRequest {
  const { inputs } = draft;
  const pitch = draft.documents.pitch.current;
  if (!pitch?.text.trim()) return { ok: false, erreur: "Il faut d'abord un pitch." };
  const characters = castReadBySets(draft.documents.cast.current?.cards ?? []);
  if (!characters.length) return { ok: false, erreur: "Il faut d'abord les personnages." };
  const lines = [
    `Pitch : ${pitch.text.trim()}`,
    ...(inputs.genre.trim() ? [`Genre : ${inputs.genre.trim()}`] : []),
    ...(pitch.tone.trim() ? [`Ton : ${pitch.tone.trim()}`] : []),
    `Durée du film : ${minutesSecondes(inputs.durationSeconds)}`,
    ...(context.visualStyle ? [`Style visuel : ${context.visualStyle}`] : []),
    "Personnages :",
    ...characters.map((c) => `* ${[c.name, flat(c.role), c.size ? `taille : ${flat(c.size)}` : ""].filter(Boolean).join(" ; ")}`),
  ];

  if (ask.kind === "cards") return { ok: true, skill: SKILL_FORM_SETS, input: [...lines, "", "Mode : création des décors"].join("\n"), thinking: inputs.thinking, kind: ask.kind };

  const value = draft.documents.sets.current;
  const cards = value?.cards ?? [];
  const change = ask.change.trim();
  if (!change) return { ok: false, erreur: "Dis ce qu'on change." };
  if (!cards.length) return { ok: false, erreur: "Il n'y a pas encore de décor à changer." };
  lines.push("", "Décors actuels :", ...cards.flatMap((c, i) => ["", ...cardLines(c, i + 1)]), "");

  if (ask.kind === "cardsRevision") {
    lines.push("Mode : retouche de tous les décors", `Retouche demandée : ${change}`);
  } else {
    const card = findCard(value, ask.card);
    if (!card) return { ok: false, erreur: "Ce décor n'existe plus." };
    lines.push("Mode : retouche d'une seule carte", `Carte à modifier : ${cards.indexOf(card) + 1}`, `Retouche demandée : ${change}`);
  }
  // A change must stay quick: no reasoning.
  return { ok: true, skill: SKILL_FORM_SETS, input: lines.join("\n"), thinking: false, kind: ask.kind };
}
