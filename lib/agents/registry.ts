import { construireCode, libelleAsset, libelleCourt, slugifyCode } from "../assets/assetCode";
import { ressemblant } from "./similar-codes";
import type { BriefContenu } from "./types";
import { normaliserNuancier, normaliserPieces, nuancierEnTexte, piecesEnTexte, sansHex } from "./palette";
import { readVisual } from "./sheet-values";
import { characterText, placeText } from "./sheet-text";

/** Step 2 of the pipeline: the asset REGISTRY from the brief. Pure (no reads): from the brief's
 * characters, places, objects and effects (`elements`, and the powers of the validated character sheets) to the "candidates"
 * to create or complete, one per asset. Voices do not go through here (voice casting), nor sounds. "L'histoire d'abord": the
 * screenplay declares no asset; what a clip needs beyond the brief is chosen when its sheet is generated. */

const PREFIXE_CLE_ASSET = "asset:";
export const cleSousTacheAsset = (code: string): string => `${PREFIXE_CLE_ASSET}${code}`;
export function codeDeCleAsset(cle: string | null | undefined): string | null {
  return cle && cle.startsWith(PREFIXE_CLE_ASSET) && cle.length > PREFIXE_CLE_ASSET.length ? cle.slice(PREFIXE_CLE_ASSET.length) : null;
}

type TypeMaster = "personnage" | "decor" | "prop" | "vfx";

/** The longest free part of a registry code (project 88: a power written as a sentence gave a 60-character code, and the run's
 * `cle_sous_tache`, varchar(80), refused the batch). Cut between two words. */
const MAX_SUFFIXE = 40;
export function shortSuffix(suffixe: string): string {
  if (suffixe.length <= MAX_SUFFIXE) return suffixe;
  let out = "";
  for (const w of suffixe.split("_")) {
    const next = out ? `${out}_${w}` : w;
    if (next.length > MAX_SUFFIXE) break;
    out = next;
  }
  return out || suffixe.slice(0, MAX_SUFFIXE);
}

const LINKING = new Set(["peut", "tout", "tous", "avec", "dans", "pour", "les", "des", "une", "que", "qui", "son", "ses", "sur"]);
const stems = (t: string): string[] => slugifyCode(t).split("_").filter((w) => w.length >= 4 && !LINKING.has(w)).map((w) => w.slice(0, 5));

/** A power the sheet writes as a sentence (« peut enflammer tout ce que les chaînes effleurent ») already covered by an effect of the
 * brief (« Flammes de l'enfer »): at least half of the effect's word stems appear inside the sentence's words (project 88). */
export function powerCoveredBy(power: string, effectNames: string[]): string | null {
  const words = slugifyCode(power).split("_");
  for (const name of effectNames) {
    const s = stems(name);
    if (!s.length) continue;
    const found = s.filter((st) => words.some((w) => w.includes(st))).length;
    if (found * 2 >= s.length) return name;
  }
  return null;
}

export type AssetExistant = {
  id: number;
  code: string;
  type: string;
  description: string | null;
  promptGeneration: string | null;
};

export type CandidatRegistre = {
  /** The batch subtask's key: "asset:CHAR_maya". */
  cle: string;
  code: string;
  type: TypeMaster;
  /** Code suffix (without type prefix), as the applier rebuilds it. */
  suffixe: string;
  nom: string;
  /** Canonical description in French, from the brief. */
  description: string;
  /** The asset already exists in the registry. */
  existantId: number | null;
  /** It already has a generation prompt. */
  aPrompt: boolean;
  /** It already has a canonical description (otherwise the brief's one completes it). */
  aDescription: boolean;
  /** Label of the selection line and of the subtask. */
  libelle: string;
  /** Ticked outright: create what is missing, write the absent prompts; does not touch what is already written. */
  aTraiter: boolean;
};

const LIBELLE_TYPE: Record<TypeMaster, string> = { personnage: "Personnage", decor: "Décor", prop: "Objet", vfx: "Effet" };

/** A character's canonical description: what is SEEN (age, look, recognisable trait), never their role
 * nor their voice (an image asset described by a voice gives a random image). A brief written before these fields
 * falls back to "rôle : trait". */
export function descriptionPersonnage(p: BriefContenu["personnages"][number]): string {
  const sheet = readVisual("personnage", p);
  if (sheet && sheet.nature !== "lieu") return characterText(sheet);
  const age = (p.age ?? "").trim();
  const apparence = (p.apparence ?? "").trim();
  const trait = (p.reconnaissable ?? "").trim();
  const tenue = descriptionTenue(p.tenue);
  if (apparence) {
    const tete = [age, apparence].filter(Boolean).map((s) => s.replace(/[.\s]+$/, "")).join(". ");
    return [trait ? `${tete}. ${trait}` : tete, tenue].filter(Boolean).join(". ");
  }
  const role = (p.role ?? "").trim();
  return [age, [role, trait].filter(Boolean).join(" : "), tenue].filter(Boolean).join(". ");
}

/** A brief text field, without trailing punctuation nor hex values (the swatches' values never go into a prompt). */
const net = (s: string | undefined): string => sansHex(s ?? "").replace(/[.\s]+$/, "");

/** The brief's costume (enriched interview, 2026-11-08) as one canonical description sentence; "" without a costume. The evolution (continuity) is not
 * in it: the character's sheet shows its reference costume. */
function descriptionTenue(t: BriefContenu["personnages"][number]["tenue"]): string {
  if (!t) return "";
  // The pieces (data, 2026-11-18) say each garment with its colour and material: they replace the cut/colours/materials phrases.
  const pieces = piecesEnTexte(normaliserPieces(t.pieces));
  const corps = pieces || [net(t.coupe), net(t.couleurs) || nuancierEnTexte(normaliserNuancier(t.nuancier)), net(t.matieres)].filter(Boolean).join(", ");
  const parties = [corps ? `Tenue : ${corps}` : "", net(t.accessoires) ? `accessoires : ${net(t.accessoires)}` : "", net(t.signeDistinctif) ? `signe distinctif : ${net(t.signeDistinctif)}` : ""];
  return parties.filter(Boolean).join(" ; ");
}

/** A place's canonical description: its description, then its look (light, materials, palette, ambiance) when the interview noted it. */
function descriptionLieu(l: BriefContenu["lieux"][number]): string {
  const sheet = readVisual("lieu", l);
  if (sheet?.nature === "lieu") return placeText(sheet);
  const a = l.aspect;
  const aspect = a ? [net(a.lumiere), net(a.matieres), net(a.palette) || nuancierEnTexte(normaliserNuancier(a.nuancier)), net(a.ambiance)].filter(Boolean).join(", ") : "";
  if (!aspect) return l.description ?? "";
  return [net(l.description), aspect].filter(Boolean).join(". ");
}

/** Brief data as the image skill reads it (`concept-artist`): colours by name only. No hex value (validated sheets and older colour
 * charts alike) and no placeholder drawing: neither may reach an image prompt. The powers go through since 2026-12-11: the concept artist
 * decides whether the sheet shows them (they also keep their own VFX asset, made by the inventory). A copy. */
export function withoutScreenData<T>(value: T): T {
  if (typeof value === "string") return (/#[0-9a-f]{6}/i.test(value) ? sansHex(value) : value) as T;
  if (Array.isArray(value)) return value.map(withoutScreenData) as T;
  if (!value || typeof value !== "object") return value;
  const kept = Object.entries(value).filter(([k]) => !["hex", "repere"].includes(k));
  return Object.fromEntries(kept.map(([k, v]) => [k, withoutScreenData(v)])) as T;
}

/** The colour chart the author validated on screen for this character or set, WITH its hex values (`withoutScreenData` removes them
 * from everything else): `concept-artist` returns them in `couleurs`. Null without a validated mini sheet. Pure. */
export function couleursValidees(brief: Pick<BriefContenu, "personnages" | "lieux"> | null | undefined, asset: { code: string; type: string }): { role?: string; nom: string; hex: string }[] | null {
  if (!brief || (asset.type !== "personnage" && asset.type !== "decor")) return null;
  const entrees = ((asset.type === "personnage" ? brief.personnages : brief.lieux) ?? []) as { nom?: string; visuel?: { palette?: unknown } }[];
  const entree = entrees.find((x) => !!slugifyCode(x.nom ?? "") && construireCode(asset.type, x.nom ?? "") === asset.code);
  const palette = normaliserNuancier(entree?.visuel?.palette);
  return palette.length ? palette : null;
}

/** The brief entry an asset is derived from, as is (with its `tenue`, `aspect` sub-fields and their `statut`), for `concept-artist`:
 * the canonical description copies the costume and the look, but loses their status ("incertain", "déduit"); the skill reads it here. A character
 * or a place: same code as the one the registry builds from its name (a state, `CHAR_x_agee`, is not its subject: nothing). A prop or
 * a VFX: the brief element of the same nature whose name covers the code ("La lanterne de cuivre" ↔ `PROP_lanterne`), the code coming from
 * the inventory. Null without a match. Pure. */
export type DetailsDuBrief =
  | { section: "personnages"; entree: BriefContenu["personnages"][number] }
  | { section: "lieux"; entree: BriefContenu["lieux"][number] }
  | { section: "elements"; entree: NonNullable<BriefContenu["elements"]>[number] };

export function detailsDuBrief(brief: Pick<BriefContenu, "personnages" | "lieux" | "elements"> | null | undefined, asset: { code: string; type: string }): DetailsDuBrief | null {
  if (!brief) return null;
  const memeCode = (type: string, nom: string | undefined) => !!slugifyCode(nom ?? "") && construireCode(type, nom ?? "") === asset.code;
  if (asset.type === "personnage") {
    const p = (brief.personnages ?? []).find((x) => memeCode("personnage", x.nom));
    return p ? { section: "personnages", entree: withoutScreenData(p) } : null;
  }
  if (asset.type === "decor") {
    const l = (brief.lieux ?? []).find((x) => memeCode("decor", x.nom));
    return l ? { section: "lieux", entree: withoutScreenData(l) } : null;
  }
  if (asset.type === "prop" || asset.type === "vfx") {
    const elements = (brief.elements ?? []).filter((e) => e.nature === asset.type && slugifyCode(e.nom ?? ""));
    const exact = elements.find((e) => memeCode(asset.type, e.nom));
    if (exact) return { section: "elements", entree: withoutScreenData(exact) };
    const suffixe = asset.code.includes("_") ? asset.code.slice(asset.code.indexOf("_") + 1) : asset.code;
    const codes = elements.map((e) => ({ code: construireCode(asset.type, e.nom), type: asset.type, e }));
    const proche = ressemblant(asset.type, suffixe, codes);
    const e = proche ? codes.find((c) => c.code === proche)?.e : undefined;
    return e ? { section: "elements", entree: withoutScreenData(e) } : null;
  }
  return null;
}

/** The short label of an asset from the brief entry whose name builds its code (a character, a set, an exact element; `libelleCourt`), otherwise
 * its code made readable (« PROP_echarpe_rouge » → « Echarpe rouge »). Filled at creation, and read in place of an empty label (assets created
 * before 2026-12-15). Pure. */
export function libelleDuBrief(brief: Pick<BriefContenu, "personnages" | "lieux" | "elements"> | null | undefined, asset: { code: string; type: string }): string {
  const memeCode = (nom: string | undefined) => !!slugifyCode(nom ?? "") && construireCode(asset.type, nom ?? "") === asset.code;
  const entrees: { nom?: string }[] =
    asset.type === "personnage" ? (brief?.personnages ?? []) : asset.type === "decor" ? (brief?.lieux ?? []) : (brief?.elements ?? []).filter((e) => e.nature === asset.type);
  const nom = entrees.find((e) => memeCode(e.nom))?.nom;
  return nom ? libelleCourt(nom, asset.type) : libelleAsset({ code: asset.code });
}

/** The "contexte utilisé" label of the brief entry read by `concept-artist` (with the detail's status when it is still to be confirmed). */
export function libelleDetailsDuBrief(d: DetailsDuBrief): string {
  const nom = d.entree.nom?.trim() || "?";
  const [quoi, statut] =
    d.section === "personnages" ? ["tenue", d.entree.tenue?.statut] : d.section === "lieux" ? ["aspect", d.entree.aspect?.statut] : ["élément", d.entree.statut];
  const douteux = statut === "incertain" || statut === "deduit" ? ` (${statut === "incertain" ? "incertain" : "déduit"})` : "";
  return `Brief · ${nom} : ${quoi}${douteux}`;
}

/** Words of a name or of an accessory, without articles and linking words. */
const significantWords = (s: string): string[] => slugifyCode(s).split("_").filter((m) => m && !["le", "la", "les", "l", "un", "une", "des", "de", "du", "d", "son", "sa", "ses"].includes(m));

/** Counts that open an accessory (« Deux anneaux-lames… ») and never open an object's name. */
const COUNT_WORDS = new Set(["deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "douze", "paire", "pair"]);

/** An object that never leaves its owner is not an asset: it stays in the character's description. Said only on a CLEAR match (in doubt the
 * asset is created): the object's name, its owner's name aside, is the beginning of one of a character's worn accessories
 * (« Les lunettes de Maya » ↔ « lunettes rondes »; not « La lanterne de cuivre » ↔ « lanterne »). Pure. */
export function isCarriedObject(element: { nom?: string; nature?: string }, personnages: BriefContenu["personnages"] | undefined): boolean {
  if (element.nature !== "prop") return false;
  return (personnages ?? []).some((p) => {
    const owner = new Set(significantWords(p.nom ?? ""));
    const name = significantWords(element.nom ?? "").filter((m) => !owner.has(m));
    if (name.length === 0) return false;
    const sheet = readVisual("personnage", p);
    const worn = [...(p.tenue?.accessoires ?? "").split(/[,;.]| et /), ...(sheet && sheet.nature !== "lieu" ? sheet.accessoires : [])];
    return worn.some((a) => {
      const words = significantWords(a).filter((m) => !COUNT_WORDS.has(m) && !/^\d+$/.test(m)); // « Deux anneaux-lames » ↔ « Anneaux-lames de Liora »
      return name.every((m, i) => words[i] === m);
    });
  });
}

const elementDescription = (e: NonNullable<BriefContenu["elements"]>[number]): string =>
  [e.description, e.couleur, e.ampleur, e.comportement].map(net).filter(Boolean).join(". ");

/** The registry candidates for a brief, in brief order (characters, places, objects and effects, then powers). A name
 * that would give a code already taken by a previous candidate is ignored (no duplicate). An object or an effect that the registry
 * (or, for a power, an effect of the brief) already holds under a close name is not proposed again. */
export function candidatsRegistre(brief: Pick<BriefContenu, "personnages" | "lieux" | "elements">, existants: AssetExistant[]): CandidatRegistre[] {
  const parCode = new Map(existants.map((a) => [a.code, a]));
  const vus = new Set<string>();
  const sortie: CandidatRegistre[] = [];
  const ajouter = (type: TypeMaster, nom: string, description: string) => {
    const suffixe = shortSuffix(slugifyCode(nom));
    if (!suffixe) return;
    const code = construireCode(type, suffixe);
    if (vus.has(code)) return;
    vus.add(code);
    const existant = parCode.get(code) ?? null;
    const aPrompt = !!existant?.promptGeneration?.trim();
    sortie.push({
      cle: cleSousTacheAsset(code),
      code,
      type,
      suffixe,
      nom: nom.trim(),
      description: description.trim(),
      existantId: existant?.id ?? null,
      aPrompt,
      aDescription: !!existant?.description?.trim(),
      libelle: `${LIBELLE_TYPE[type]} · ${nom.trim()}`,
      aTraiter: !existant || !aPrompt,
    });
  };
  for (const p of brief.personnages ?? []) ajouter("personnage", p.nom ?? "", descriptionPersonnage(p));
  for (const l of brief.lieux ?? []) ajouter("decor", l.nom ?? "", descriptionLieu(l));
  /** A name without its leading article (« La lanterne » → `PROP_lanterne`). */
  const addElement = (type: "prop" | "vfx", nom: string, description: string) => {
    const short = nom.trim().replace(/^(?:(?:le|la|les|un|une|des)\s+|l['’])/i, "");
    const suffixe = shortSuffix(slugifyCode(short));
    if (!suffixe) return;
    if (!parCode.has(construireCode(type, suffixe))) {
      const proposed = sortie.map((c) => ({ code: c.code, type: c.type }));
      if (ressemblant(type, suffixe, existants.filter((a) => !proposed.some((c) => c.code === a.code)).map((a) => ({ code: a.code, type: a.type })))) return;
    }
    ajouter(type, short, description);
  };
  for (const e of brief.elements ?? []) {
    if ((e.nature === "prop" || e.nature === "vfx") && !isCarriedObject(e, brief.personnages)) addElement(e.nature, e.nom ?? "", elementDescription(e));
  }
  for (const p of brief.personnages ?? []) {
    const sheet = readVisual("personnage", p);
    for (const power of sheet && sheet.nature !== "lieu" ? sheet.pouvoirs : []) {
      const effects = sortie.filter((c) => c.type === "vfx");
      if (ressemblant("vfx", shortSuffix(slugifyCode(power)), effects)) continue; // the same effect as an element or another power
      if (powerCoveredBy(power, effects.map((c) => c.nom))) continue; // a sentence describing an effect the brief already names
      addElement("vfx", power, `Pouvoir « ${net(power)} » de ${(p.nom ?? "").trim()} : le phénomène seul`);
    }
  }
  return sortie;
}
