import { createHash } from "node:crypto";
import { construireCode, slugifyCode } from "../assets/assetCode";
import { avecGabarit, type SujetImage } from "../assets/sheet-templates";
import { candidatsRegistre, couleursValidees, detailsDuBrief, type CandidatRegistre } from "./registry";
import type { BriefContenu } from "./types";
import type { SheetTarget } from "./visual-sheet";

/** The image prompt of a character or a set is written as soon as its mini sheet is validated, during the interview (2026-12-08): about
 * 20 s per asset that the preparation no longer waits for. A task attached to the project, without a conversation (like the clap poster):
 * it never blocks the chat, goes after the other LLM calls, and is only redone if what feeds it has changed (`signaturePromptFiche`).
 * PURE rules; the reads and writes are in sheet-prompt-db.ts. */

/** `agent_runs.but` (varchar(12)). */
export const BUT_PROMPT_FICHE = "prompt-fiche";

/** The registry step's refusal while such a task is pending: `estOccupe` reads it, the step waits instead of writing a duplicate. */
export const ATTENTE_PROMPTS_FICHE = "L'écriture d'un prompt de fiche est déjà en cours : le registre attend qu'elle finisse.";

export type OptionsPromptFiche = { cible: SheetTarget; nom: string; code: string; signature: string; description: string; variante?: string };

/** One task of that purpose, as the rules read it. */
export type RunPromptFiche = { statut: string; options: unknown; resultat: unknown };

const options = (r: RunPromptFiche): Partial<OptionsPromptFiche> => (r.options ?? {}) as Partial<OptionsPromptFiche>;

/** The registry candidate of a validated sheet: same code and description as the registry will build. Null if the brief no longer has it. */
export function candidatDeFiche(brief: Pick<BriefContenu, "personnages" | "lieux">, cible: SheetTarget, nom: string): CandidatRegistre | null {
  const type = cible === "personnage" ? "personnage" : "decor";
  if (!slugifyCode(nom)) return null;
  const code = construireCode(type, nom);
  return candidatsRegistre(brief, []).find((c) => c.code === code) ?? null;
}

/** JSON with sorted keys: a sheet read back from a jsonb column keeps the same fingerprint. */
const stable = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
};

/** Fingerprint of what feeds the prompt: the asset, its brief entry and the project's style. */
export function signaturePromptFiche(brief: Pick<BriefContenu, "personnages" | "lieux" | "elements">, cand: Pick<CandidatRegistre, "code" | "type" | "description">, clauseStyle: string): string {
  const couleurs = couleursValidees(brief, cand);
  const canon = stable({ code: cand.code, description: cand.description, details: detailsDuBrief(brief, cand), style: clauseStyle, ...(couleurs ? { couleurs } : {}) });
  return createHash("sha1").update(canon).digest("hex").slice(0, 16);
}

/** Whether a task must be posted: not when the latest task of this asset has the same fingerprint and is on its way, or done with its asset there. */
export function promptFicheALancer(dernier: RunPromptFiche | null, signature: string, assetExiste: boolean): boolean {
  if (!dernier || options(dernier).signature !== signature) return true;
  if (dernier.statut === "en_attente" || dernier.statut === "en_cours") return false;
  return !(dernier.statut === "termine" && assetExiste);
}

export type AssetDeFiche = { code: string; type: string; description: string | null; promptGeneration: string | null; valide: boolean; fichier: string | null };

/** The asset is exactly what one of these tasks wrote: nobody has touched it since (no image, not validated, same texts). */
export function ecritParLaFiche(asset: AssetDeFiche, runs: RunPromptFiche[]): boolean {
  if (asset.valide || asset.fichier) return false;
  return runs.some((r) => {
    const o = options(r);
    const sortie = r.resultat as SujetImage | null;
    return o.code === asset.code && typeof sortie?.promptGeneration === "string" && asset.description === o.description && asset.promptGeneration === avecGabarit(sortie, asset.type, "generation");
  });
}

/** The assets written during the interview that the registry step removes: their character or set has left the brief, or its description
 * has changed (they are then created again, from the brief as it is). Only untouched ones (`ecritParLaFiche`) without any clip reference
 * nor derived asset (`lies`). */
export function assetsDeFichePerimes<A extends AssetDeFiche & { id: number }>(existants: A[], candidats: Pick<CandidatRegistre, "code" | "description">[], runs: RunPromptFiche[], lies: ReadonlySet<number>): A[] {
  const attendu = new Map(candidats.map((c) => [c.code, c.description]));
  return existants.filter((a) => !lies.has(a.id) && ecritParLaFiche(a, runs) && attendu.get(a.code) !== a.description);
}
