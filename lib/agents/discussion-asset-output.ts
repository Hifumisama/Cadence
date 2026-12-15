import { z } from "zod";
import type { DetailsDuBrief } from "./registry";

/** The concept artist's discussion about one asset (2026-12-15): reading of the model's answer. The reply and the card are validated apart, so a
 * malformed card is dropped without losing the reply (same rule as the plan discussion, lib/agents/discussion-output.ts). */

type SectionBrief = DetailsDuBrief["section"];

/** The flat text fields of a brief entry the artist may propose to correct (what feeds the image: age, look, colour…). Nested data
 * (outfit pieces, colour chart, validated mini sheet) is never rewritten from a discussion. */
const CHAMPS_BRIEF: Record<SectionBrief, readonly string[]> = {
  personnages: ["age", "apparence", "gestuelle", "reconnaissable"],
  lieux: ["description"],
  elements: ["description", "couleur", "ampleur", "comportement"],
};

export const champsBriefDe = (section: SectionBrief): readonly string[] => CHAMPS_BRIEF[section];

/** The current text of each correctable field of an entry (empty when the entry does not carry it). */
export function champsBriefActuels(section: SectionBrief, entree: unknown): Record<string, string> {
  const e = (entree && typeof entree === "object" ? entree : {}) as Record<string, unknown>;
  return Object.fromEntries(CHAMPS_BRIEF[section].map((champ) => [champ, typeof e[champ] === "string" ? (e[champ] as string) : ""]));
}

export type ChampBrief = { champ: string; valeur: string; raison: string };

export type PropositionAsset = {
  prompt: string;
  raisonPrompt: string;
  methode: "generation" | "edition";
  /** The attempt (« actuelle » or an attempt's uuid) an edit retouches; null for a generation. */
  base: string | null;
  brief: ChampBrief[];
};

/** What the validation reads from the stored input of a turn. */
type EntreeTour = {
  asset?: { promptActuel?: string };
  champsBrief?: { section: SectionBrief; champs: Record<string, string> } | null;
  baseEdition?: { essai: string } | null;
};

const MAX_PROMPT = 20_000;
const texte = z.string().trim().min(1);
const carteSchema = z.strictObject({
  prompt: z.strictObject({ valeur: texte.max(MAX_PROMPT), raison: texte }),
  methode: z.enum(["generation", "edition"]),
  brief: z.record(z.string(), z.strictObject({ valeur: texte.max(2_000), raison: texte })).optional(),
});

export function traiterSortieAsset(sortie: unknown, entree: unknown): { reponse: string; carte?: PropositionAsset } {
  const brute = sortie as { reponse?: unknown; carte?: unknown } | null;
  const reponse = texte.safeParse(brute?.reponse);
  if (!reponse.success) throw new Error("La discussion a reçu une réponse vide.");
  const lue = carteSchema.safeParse(brute?.carte);
  if (!lue.success) return { reponse: reponse.data };
  const { prompt, methode, brief } = lue.data;
  const ctx = (entree ?? {}) as EntreeTour;

  // An edit needs an image to retouch.
  if (methode === "edition" && !ctx.baseEdition) return { reponse: reponse.data };

  const connus = ctx.champsBrief?.champs ?? {};
  const champs: ChampBrief[] = [];
  for (const [champ, { valeur, raison }] of Object.entries(brief ?? {})) {
    if (!(champ in connus)) return { reponse: reponse.data }; // an unknown field rejects the whole card
    if (valeur !== connus[champ]!.trim()) champs.push({ champ, valeur, raison });
  }
  // A prompt written as it already is, with no correction of the brief beside it, changes nothing: no card.
  if (methode === "generation" && prompt.valeur === (ctx.asset?.promptActuel ?? "").trim() && champs.length === 0) return { reponse: reponse.data };

  return {
    reponse: reponse.data,
    carte: { prompt: prompt.valeur, raisonPrompt: prompt.raison, methode, base: methode === "edition" ? ctx.baseEdition!.essai : null, brief: champs },
  };
}
