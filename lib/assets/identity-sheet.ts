import { normaliserNuancier } from "../agents/palette";
import { PALETTE_ROLES } from "../agents/visual-sheet";
import { construireCode, slugifyCode } from "./assetCode";

/** The identity sheet of a character (2026-12-16, ticket 05): what the interview fixed (age, look, outfit, bearing, voice, recognisable trait,
 * colours), read from the character's brief entry and shown on the asset page. The brief entry is the SOURCE; the mini sheet (`visuel`) and the
 * asset's description are copies kept in agreement when the sheet is saved (identity-sheet-apply.ts). PURE and client-safe: the screen reads it
 * to build the form and the saving banner. Every read tolerates missing fields (older briefs). */

export const SEXES = ["Femme", "Homme", "Autre", "Sans objet"] as const;
export const NATURES = [
  { valeur: "humanoide", libelle: "Humanoïde" },
  { valeur: "creature", libelle: "Créature" },
] as const;
export type NatureFiche = (typeof NATURES)[number]["valeur"];

/** The role each colour of the chart plays, as the screen says it. */
export const LIBELLE_ROLE_COULEUR: Record<string, string> = {
  principale: "Tenue",
  secondaire: "Secondaire",
  accent: "Accent",
  cheveux: "Cheveux",
  peau: "Peau",
  corps: "Corps",
  yeux: "Yeux",
  tenue: "Tenue",
};

export type CouleurFiche = { nom: string; hex: string; role: string };
/** `couleur`: the NAME of a colour of the chart (empty = none). */
type PieceFiche = { piece: string; couleur: string };

export type FicheIdentite = {
  sexe: string;
  nature: NatureFiche;
  age: string;
  role: string;
  reconnaissable: string;
  silhouette: string;
  visage: string;
  cheveux: string;
  peau: string;
  vetements: PieceFiche[];
  matieres: string[];
  accessoires: string[];
  palette: CouleurFiche[];
  gestuelle: string;
  voix: string;
};

export type CleChamp = keyof FicheIdentite;

/** Label of each field (in the saving banner) and whether it changes what is SEEN (the image) or only how the character plays (the clips). */
export const CHAMPS_FICHE: Record<CleChamp, { libelle: string; visible: boolean }> = {
  sexe: { libelle: "sexe", visible: true },
  nature: { libelle: "nature", visible: true },
  age: { libelle: "âge", visible: true },
  role: { libelle: "rôle", visible: false },
  reconnaissable: { libelle: "signe reconnaissable", visible: true },
  silhouette: { libelle: "silhouette", visible: true },
  visage: { libelle: "visage", visible: true },
  cheveux: { libelle: "cheveux", visible: true },
  peau: { libelle: "peau", visible: true },
  vetements: { libelle: "vêtements", visible: true },
  matieres: { libelle: "matières", visible: true },
  accessoires: { libelle: "accessoires", visible: true },
  palette: { libelle: "palette", visible: true },
  gestuelle: { libelle: "gestuelle", visible: false },
  voix: { libelle: "voix", visible: false },
};

const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const texte = (v: unknown): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const majuscule = (t: string): string => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

/** A list written as one line (« A, B (c, d), E »): cut at commas, semicolons and line breaks that are not inside brackets. */
export function listeDepuisTexte(t: string): string[] {
  const parts: string[] = [];
  let profondeur = 0;
  let courant = "";
  for (const c of t) {
    if (c === "(") profondeur++;
    else if (c === ")") profondeur = Math.max(0, profondeur - 1);
    if (profondeur === 0 && (c === "," || c === ";" || c === "\n")) {
      parts.push(courant);
      courant = "";
    } else courant += c;
  }
  parts.push(courant);
  return parts.map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
}

const SEGMENTS_APPARENCE = ["silhouette", "visage", "cheveux", "peau"] as const;
type SegmentApparence = (typeof SEGMENTS_APPARENCE)[number];

/** The `apparence` of an entry written by the interview (« Femme. Silhouette : … Visage : … Cheveux : … Peau : … ») cut into its parts. Free
 * prose without these labels gives nothing (the mini sheet then supplies the fields). */
export function decouperApparence(apparence: string): { sexe: string; segments: Partial<Record<SegmentApparence, string>> } {
  const motif = /(silhouette|visage|cheveux|peau)\s*:\s*/gi;
  const reperes = [...apparence.matchAll(motif)].map((m) => ({ cle: m[1]!.toLowerCase() as SegmentApparence, debut: m.index!, fin: m.index! + m[0].length }));
  const nettoyer = (t: string): string => majuscule(t.replace(/[\s.;,]+$/, "").replace(/^[\s.;,]+/, "").replace(/\s+/g, " ").trim());
  const segments: Partial<Record<SegmentApparence, string>> = {};
  reperes.forEach((r, i) => {
    const valeur = nettoyer(apparence.slice(r.fin, reperes[i + 1]?.debut ?? apparence.length));
    if (valeur && !segments[r.cle]) segments[r.cle] = valeur;
  });
  const tete = nettoyer(reperes.length ? apparence.slice(0, reperes[0]!.debut) : "");
  return { sexe: tete.length <= 40 ? tete : "", segments };
}

/** The entry's `apparence` written back from the sheet's look fields, in the interview's format. */
export function composerApparence(f: Pick<FicheIdentite, "sexe" | "silhouette" | "visage" | "cheveux" | "peau">): string {
  const fin = (t: string): string => t.replace(/[\s.;,]+$/, "");
  return [
    f.sexe ? `${fin(f.sexe)}.` : "",
    f.silhouette ? `Silhouette : ${fin(f.silhouette)}.` : "",
    f.visage ? `Visage : ${fin(f.visage)}.` : "",
    f.cheveux ? `Cheveux : ${fin(f.cheveux)}.` : "",
    f.peau ? `Peau : ${fin(f.peau)}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** The entry of the brief a character asset comes from: the one whose name builds the asset's code (as the registry does). */
export function situerPersonnage(contenu: unknown, asset: { code: string; type: string }): { index: number; entree: Record<string, unknown> } | null {
  if (asset.type !== "personnage") return null;
  const liste = record(contenu).personnages;
  if (!Array.isArray(liste)) return null;
  const index = liste.findIndex((e) => {
    const nom = texte(record(e).nom);
    return !!slugifyCode(nom) && construireCode("personnage", nom) === asset.code;
  });
  return index < 0 ? null : { index, entree: record(liste[index]) };
}

const NATURES_CONNUES: readonly string[] = NATURES.map((n) => n.valeur);

/** The sheet of an entry. Fields come from the entry itself first, then from the validated mini sheet (`visuel`) when the entry does not say. */
export function lireFiche(entree: unknown): FicheIdentite {
  const e = record(entree);
  const visuel = record(e.visuel);
  const tenue = record(e.tenue);
  const tenueVisuel = record(visuel.tenue);
  const apparence = decouperApparence(texte(e.apparence));

  const natureBrute = texte(visuel.nature);
  const nature: NatureFiche = NATURES_CONNUES.includes(natureBrute) ? (natureBrute as NatureFiche) : "humanoide";

  const nuancier = normaliserNuancier(tenue.nuancier);
  const palette: CouleurFiche[] = (nuancier.length ? nuancier : normaliserNuancier(visuel.palette)).map((c) => ({ nom: c.nom, hex: c.hex, role: c.role ?? "" }));
  const couleurDuRole = (role: string): string => palette.find((c) => c.role === role)?.nom ?? "";

  const pieces = Array.isArray(tenue.pieces) ? tenue.pieces : [];
  let vetements: PieceFiche[] = pieces
    .map((p) => ({ piece: texte(record(p).piece), couleur: texte(record(p).couleur) }))
    .filter((p) => p.piece);
  if (!vetements.length && Array.isArray(tenueVisuel.pieces)) {
    vetements = tenueVisuel.pieces
      .map((p) => ({ piece: texte(record(p).piece), couleur: couleurDuRole(texte(record(p).role)) }))
      .filter((p) => p.piece);
  }
  if (!vetements.length) vetements = listeDepuisTexte(texte(tenue.coupe)).map((piece) => ({ piece, couleur: "" }));

  const matieres = listeDepuisTexte(texte(tenue.matieres) || texte(tenueVisuel.matieres));
  const accessoires = tenue.accessoires !== undefined && texte(tenue.accessoires)
    ? listeDepuisTexte(texte(tenue.accessoires))
    : (Array.isArray(visuel.accessoires) ? visuel.accessoires : []).map(texte).filter(Boolean);

  return {
    sexe: apparence.sexe || texte(visuel.genre),
    nature,
    age: texte(e.age) || texte(visuel.age),
    role: texte(e.role),
    reconnaissable: texte(e.reconnaissable) || texte(tenue.signeDistinctif) || texte(visuel.signe),
    silhouette: apparence.segments.silhouette ?? majuscule(texte(visuel.silhouette)),
    visage: apparence.segments.visage ?? majuscule(texte(visuel.visage)),
    cheveux: apparence.segments.cheveux ?? majuscule(texte(visuel.cheveux)),
    peau: apparence.segments.peau ?? majuscule(couleurDuRole("peau")),
    vetements,
    matieres,
    accessoires,
    palette,
    gestuelle: texte(e.gestuelle),
    voix: texte(e.voix),
  };
}

/** A sheet as the screen sends it back: texts trimmed, empty lines dropped. Two sheets with the same content are equal. */
export function normaliserFiche(f: FicheIdentite): FicheIdentite {
  const nettoyer = (t: string): string => t.replace(/\s+/g, " ").trim();
  return {
    ...f,
    sexe: nettoyer(f.sexe),
    age: nettoyer(f.age),
    role: nettoyer(f.role),
    reconnaissable: nettoyer(f.reconnaissable),
    silhouette: nettoyer(f.silhouette),
    visage: nettoyer(f.visage),
    cheveux: nettoyer(f.cheveux),
    peau: nettoyer(f.peau),
    gestuelle: nettoyer(f.gestuelle),
    voix: nettoyer(f.voix),
    vetements: f.vetements.map((v) => ({ piece: nettoyer(v.piece), couleur: nettoyer(v.couleur) })).filter((v) => v.piece),
    matieres: f.matieres.map(nettoyer).filter(Boolean),
    accessoires: f.accessoires.map(nettoyer).filter(Boolean),
    palette: f.palette.map((c) => ({ nom: nettoyer(c.nom), hex: c.hex.toLowerCase(), role: c.role })),
  };
}

/** The fields that differ between two sheets, in the order of the screen. */
export function champsModifies(avant: FicheIdentite, apres: FicheIdentite): CleChamp[] {
  const a = normaliserFiche(avant);
  const b = normaliserFiche(apres);
  return (Object.keys(CHAMPS_FICHE) as CleChamp[]).filter((cle) => JSON.stringify(a[cle]) !== JSON.stringify(b[cle]));
}

const enumerer = (noms: string[]): string => (noms.length > 1 ? `${noms.slice(0, -1).join(", ")} et ${noms.at(-1)}` : (noms[0] ?? ""));

/** What a change costs, said before saving: a visible field makes the image « à refaire » (the artist then proposes his decisions before any
 * generation); a playing field only touches the clips. `aImage`: without an image there is nothing to redo. */
export function effetsDesChamps(cles: readonly CleChamp[], aImage: boolean): { titre: string; visible: string | null; jeu: string | null } {
  const visibles = cles.filter((c) => CHAMPS_FICHE[c].visible).map((c) => CHAMPS_FICHE[c].libelle);
  const jeu = cles.filter((c) => !CHAMPS_FICHE[c].visible).map((c) => CHAMPS_FICHE[c].libelle);
  const titre = cles.length === 0 ? "Aucun champ modifié" : `${cles.length} champ${cles.length > 1 ? "s" : ""} modifié${cles.length > 1 ? "s" : ""} : ${cles.map((c) => CHAMPS_FICHE[c].libelle).join(", ")}`;
  return {
    titre,
    visible: visibles.length
      ? aImage
        ? `${majuscule(enumerer(visibles))} ${visibles.length > 1 ? "changent" : "change"} ce qu'on voit : l'image passera « à refaire » (sa validation est retirée) et l'artiste proposera ses décisions avant de générer.`
        : `${majuscule(enumerer(visibles))} ${visibles.length > 1 ? "changent" : "change"} ce qu'on voit : le prochain essai en tiendra compte.`
      : null,
    jeu: jeu.length ? `${majuscule(enumerer(jeu))} ${jeu.length > 1 ? "ne touchent" : "ne touche"} que les plans.` : null,
  };
}

/** The roles a character's colour chart may take, by nature. */
export const rolesDeNature = (nature: NatureFiche): readonly string[] => PALETTE_ROLES[nature];
