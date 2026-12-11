import brut from "./bibliotheque.json";
import { clausesProduites } from "./clause";
import { slugStyle } from "./library";

/** A style's signature: its name (studio or work) and two or three VISIBLE drawing traits (outline, shadows, faces). Tried on images
 * (2026-12-08): the name and the traits together keep a style recognisable; the mood words of the short clause alone do not.
 * Library styles carry theirs in `bibliotheque.json`; any other style only gets the name, read from the long prompt. Pure. */

export type SignatureStyle = { nom: string; traits: string };

/** The style texts a project keeps (`projects.clause_style`, `projects.style_prompt_image`) and the author's own reference (`projects.style_reference`). */
type StyleDuProjet = { clauseStyle: string; stylePromptImage?: string | null; styleReference?: string | null };

/** The author's own visual reference for the film (« Final Fantasy XIV »), "" when none. */
export const referenceDuProjet = (projet: StyleDuProjet | null | undefined): string => projet?.styleReference?.trim() ?? "";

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

/** The art direction of a library style (a few concrete sentences that the sheet writer translates for each subject), "" for any other style.
 * The author's reference, when set, leads it: it is the look of the whole film, the library direction only details it. */
export function directionDuStyle(projet: StyleDuProjet | null | undefined): string {
  return avecReference(projet, entreeDuProjet(projet)?.direction?.trim() ?? "");
}

/** `direction` led by the author's reference, when the project has one. */
export function avecReference(projet: StyleDuProjet | null | undefined, direction: string): string {
  const ref = referenceDuProjet(projet);
  if (!ref) return direction;
  const tete = `The whole film looks like ${ref}: every image and every clip follows that visual identity.`;
  return direction ? `${tete} ${direction}` : tete;
}

/** The project's signature: the author's reference when set (alone: the library traits describe another work, and they pushed the sheets of
 * « Le Duel des Cieux » toward photorealism), otherwise the library entry whose long prompt it carries (or, without a long prompt, whose clause it
 * carries), otherwise the name read from the long prompt, without traits. */
export function signatureDuProjet(projet: StyleDuProjet | null | undefined): SignatureStyle | null {
  const ref = referenceDuProjet(projet);
  if (ref) return { nom: ref, traits: "" };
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
