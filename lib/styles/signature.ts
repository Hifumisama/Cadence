import brut from "./bibliotheque.json";
import { clausesProduites } from "./clause";
import { slugStyle } from "./library";

/** A style's signature: its name (studio or work) and two or three VISIBLE drawing traits (outline, shadows, faces). Tried on images
 * (2026-12-08): the name and the traits together keep a style recognisable; the mood words of the short clause alone do not.
 * Library styles carry theirs in `bibliotheque.json`; any other style only gets the name, read from the long prompt. Pure. */

export type SignatureStyle = { nom: string; traits: string };

/** The two style texts a project keeps (`projects.clause_style`, `projects.style_prompt_image`). */
type StyleDuProjet = { clauseStyle: string; stylePromptImage?: string | null };

const entrees = brut as unknown as { name: string; descriptor: string; signature: SignatureStyle; direction?: string }[];
const SUFFIXE = /\s+(?:production|cinematography|cinematic-rendering|graphics|illustration)?\s*(?:technique|tradition|practice|method|direction|cinematography)$/;

/** « Influenced by: Hayao Miyazaki, Studio Ghibli production technique, … » → « Hayao Miyazaki, Studio Ghibli ». Only the leading
 * proper names (two at most): what follows are traditions and techniques. "" when there is none. */
export function nomDepuisPrompt(promptImage: string): string {
  const liste = /Influenced by:\s*([^.\n]+)/i.exec(promptImage)?.[1];
  if (!liste) return "";
  const noms: string[] = [];
  for (const item of liste.split(",")) {
    const nom = item.trim().replace(SUFFIXE, "");
    const propre = nom.split(/[\s/]+/).every((mot) => mot === "and" || /^[(]?[\p{Lu}\d]/u.test(mot)) && /^\p{Lu}/u.test(nom);
    if (!propre || noms.length === 2) break;
    noms.push(nom);
  }
  return noms.join(", ");
}

/** The library entry a project carries: the one whose long prompt it has (or, without a long prompt, whose clause it has). */
function entreeDuProjet(projet: StyleDuProjet | null | undefined) {
  const long = projet?.stylePromptImage?.trim() ?? "";
  const clause = projet?.clauseStyle?.trim() ?? "";
  return long ? entrees.find((e) => e.descriptor.trim() === long) : entrees.find((e) => clause !== "" && clausesProduites[slugStyle(e.name)] === clause);
}

/** The art direction of a library style (a few concrete sentences that the sheet writer translates for each subject), "" for any other style. */
export function directionDuStyle(projet: StyleDuProjet | null | undefined): string {
  return entreeDuProjet(projet)?.direction?.trim() ?? "";
}

/** The project's signature: the library entry whose long prompt it carries (or, without a long prompt, whose clause it carries),
 * otherwise the name read from the long prompt, without traits. */
export function signatureDuProjet(projet: StyleDuProjet | null | undefined): SignatureStyle | null {
  const long = projet?.stylePromptImage?.trim() ?? "";
  const entree = entreeDuProjet(projet);
  if (entree) return entree.signature;
  const nom = nomDepuisPrompt(long);
  return nom ? { nom, traits: "" } : null;
}

/** The sentence added to a prompt: « In the style of X. Trait, trait. » */
export function phraseSignature(s: SignatureStyle | null): string {
  if (!s) return "";
  return [`In the style of ${s.nom}.`, s.traits].filter(Boolean).join(" ");
}
