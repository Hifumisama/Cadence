import { minutesSecondes } from "../projects/design-ui";
import { CAST_SPEC } from "./cast";
import { cardFindings } from "./cast-checks";
import { findCard, type Card } from "./cards";
import type { FormDraft, TaskKind } from "./draft";

/** What a writing of the cast step sends to the model (French labels). Pure. Reasoning is for the creation only. */

export const SKILL_FORM_CAST = "form-cast";

export type CastAsk = { kind: "cards"; document: "cast" } | { kind: "cardsRevision"; document: "cast"; change: string } | { kind: "cardRevision"; document: "cast"; card: string; change: string };

export type CastRequest = { ok: true; skill: string; input: string; thinking: boolean; kind: TaskKind } | { ok: false; erreur: string };

const cardLines = (card: Card, number: number): string[] => [`Carte ${number}`, ...CAST_SPEC.fields.map((f) => `- ${f.key} : ${card.fields[f.key]?.replace(/\s+/g, " ").trim() ?? ""}`)];

export function buildCastRequest(draft: FormDraft, ask: CastAsk, context: { visualStyle?: string }): CastRequest {
  const { inputs } = draft;
  const pitch = draft.documents.pitch.current;
  if (!pitch?.text.trim()) return { ok: false, erreur: "Il faut d'abord un pitch." };
  const lines = [
    `Pitch : ${pitch.text.trim()}`,
    ...(inputs.genre.trim() ? [`Genre : ${inputs.genre.trim()}`] : []),
    ...(pitch.tone.trim() ? [`Ton : ${pitch.tone.trim()}`] : []),
    `Durée du film : ${minutesSecondes(inputs.durationSeconds)}`,
    `Langue des dialogues : ${inputs.language}`,
    ...(context.visualStyle ? [`Style visuel : ${context.visualStyle}`] : []),
  ];

  if (ask.kind === "cards") return { ok: true, skill: SKILL_FORM_CAST, input: [...lines, "", "Mode : création de la distribution"].join("\n"), thinking: inputs.thinking, kind: ask.kind };

  const value = draft.documents.cast.current;
  const cards = value?.cards ?? [];
  const change = ask.change.trim();
  if (!change) return { ok: false, erreur: "Dis ce qu'on change." };
  if (!cards.length) return { ok: false, erreur: "Il n'y a pas encore de personnage à changer." };
  lines.push("", "Distribution actuelle (la carte 1 est le héros) :", ...cards.flatMap((c, i) => ["", ...cardLines(c, i + 1)]), "");

  if (ask.kind === "cardsRevision") {
    lines.push("Mode : retouche de toute la distribution", `Retouche demandée : ${change}`);
  } else {
    const card = findCard(value, ask.card);
    if (!card) return { ok: false, erreur: "Ce personnage n'existe plus." };
    lines.push("Mode : retouche d'une seule carte", `Carte à modifier : ${cards.indexOf(card) + 1}`, `Retouche demandée : ${change}`);
  }
  // A change must stay quick: no reasoning.
  return { ok: true, skill: SKILL_FORM_CAST, input: lines.join("\n"), thinking: false, kind: ask.kind };
}

// --- the answer's check ------------------------------------------------------

/** The cards of a request, by number, read back from the message it was sent as. */
function requestedCards(input: string): Map<number, Record<string, string>> {
  const cards = new Map<number, Record<string, string>>();
  let current: Record<string, string> | null = null;
  for (const line of input.split(/\r?\n/)) {
    const head = /^Carte (\d+)$/.exec(line);
    if (head) {
      current = {};
      cards.set(Number(head[1]), current);
      continue;
    }
    const field = /^- (\w+) : (.*)$/.exec(line);
    if (current && field) current[field[1]!] = field[2]!;
    else if (!line) current = null;
  }
  return cards;
}

/** The contradictions of a rewritten cast (cast-checks.ts), for the one resend to the model. `entry`: the stored input of the task. */
export function controlCastOutput(entry: unknown): ((json: unknown) => string[]) | undefined {
  const content = Array.isArray(entry) ? (entry[0] as { content?: unknown } | undefined)?.content : entry;
  if (typeof content !== "string") return undefined;
  const before = requestedCards(content);
  return (json) => {
    const written = ((json as { cards?: unknown })?.cards ?? []) as (Record<string, string> & { number?: number })[];
    if (!Array.isArray(written)) return [];
    const one = /^Mode : retouche d'une seule carte$/m.test(content);
    // The cast as it will be: a single card among the others as they were, or the whole list returned.
    const others = (card: Record<string, string> & { number?: number }) =>
      one ? [...before].filter(([number]) => number !== Number(card.number)).map(([, fields]) => fields) : written.filter((c) => c !== card);
    return written.flatMap((card) => cardFindings(card, others(card), before.get(Number(card.number))?.appearance).map((finding) => `${card.name ?? "Carte"} : ${finding}`));
  };
}
