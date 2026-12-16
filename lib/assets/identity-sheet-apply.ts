import { isDeepStrictEqual } from "node:util";
import { descriptionPersonnage } from "../agents/registry";
import { checkSheetValues } from "../agents/sheet-values";
import type { BriefContenu } from "../agents/types";
import { CHAMPS_FICHE, champsModifies, composerApparence, lireFiche, normaliserFiche, situerPersonnage, type CleChamp, type CouleurFiche, type FicheIdentite } from "./identity-sheet";

/** Saving an identity sheet (ticket 05): the brief entry takes the new values, the validated mini sheet (`visuel`) is put in agreement with it (else the
 * contradiction stays in what is sent to the drawer: project 88, Amp, 19 years old against 15-16, long hair against short), and the asset's description
 * (a copy derived from the entry) is rewritten. PURE: reads and writes are in identity-sheet-db.ts. */

export type ResultatApplication =
  | { ok: true; contenu: BriefContenu; champs: CleChamp[]; description: string | null; invaliderImage: boolean }
  | { ok: false; erreur: string };

const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

const ERREUR_PERIMEE = "La fiche a changé depuis son affichage (une discussion ou un autre onglet). Recharge la page avant de la modifier.";

/** « tenue principale rouge vif, tenue secondaire noir, accents orange vif » (the brief's `tenue.couleurs`), or "" without these three roles. */
function couleursEnTexte(palette: readonly CouleurFiche[]): string {
  const de = (role: string): string => palette.find((c) => c.role === role)?.nom.toLowerCase() ?? "";
  return [de("principale") && `tenue principale ${de("principale")}`, de("secondaire") && `tenue secondaire ${de("secondaire")}`, de("accent") && `accents ${de("accent")}`].filter(Boolean).join(", ");
}

/** The mini sheet put in agreement with the sheet. A humanoid's age, gender, silhouette, face and hair come from it; the colour chart, the outfit, the
 * accessories and the recognisable trait are common to every nature. Anything else the mini sheet holds (powers, placeholder) stays. */
function visuelEnAccord(visuelActuel: Record<string, unknown>, nom: string, f: FicheIdentite): { ok: true; visuel: Record<string, unknown> } | { ok: false; erreur: string } {
  const anciennesPieces = Array.isArray(record(visuelActuel.tenue).pieces) ? (record(visuelActuel.tenue).pieces as unknown[]) : [];
  const roleDe = (piece: string, couleur: string): "principale" | "secondaire" => {
    const ancienne = anciennesPieces.map(record).find((p) => p.piece === piece)?.role;
    if (ancienne === "principale" || ancienne === "secondaire") return ancienne;
    const roleCouleur = f.palette.find((c) => c.nom === couleur)?.role;
    return roleCouleur === "principale" || roleCouleur === "tenue" ? "principale" : "secondaire";
  };
  const v: Record<string, unknown> = {
    ...visuelActuel,
    nature: f.nature,
    nom,
    resume: "",
    signe: f.reconnaissable,
    palette: f.palette.map((c) => ({ role: c.role, nom: c.nom, hex: c.hex })),
    tenue: { pieces: f.vetements.map((p) => ({ piece: p.piece, role: roleDe(p.piece, p.couleur) })), matieres: f.matieres.join(", ") },
    accessoires: f.accessoires,
  };
  if (f.nature === "humanoide") Object.assign(v, { age: f.age, genre: f.sexe, silhouette: f.silhouette, visage: f.visage, cheveux: f.cheveux });
  const verifie = checkSheetValues("personnage", v);
  if (!verifie.ok) return { ok: false, erreur: `Fiche refusée : ${verifie.error}` };
  const { nom: _nom, resume: _resume, ...stocke } = verifie.values as unknown as Record<string, unknown>;
  void _nom;
  void _resume;
  return { ok: true, visuel: stocke };
}

/** Applies the new values to the character's entry in the brief. `base`: the sheet as the screen showed it, refused if the entry has moved since.
 * `description`: the asset's current description, replaced (in the result) only when what is seen changed. */
export function appliquerFiche(
  contenu: BriefContenu,
  asset: { type: string; briefEntreeId: string | null; description: string | null; fichier: string | null; valide: boolean },
  base: FicheIdentite,
  nouvelle: FicheIdentite,
): ResultatApplication {
  const lieu = situerPersonnage(contenu, asset);
  if (!lieu) return { ok: false, erreur: "Cet asset n'a pas d'entrée dans le brief : pas de fiche à enregistrer." };
  const avant = normaliserFiche(lireFiche(lieu.entree));
  if (!isDeepStrictEqual(avant, normaliserFiche(base))) return { ok: false, erreur: ERREUR_PERIMEE };

  const f = normaliserFiche(nouvelle);
  const noms = f.palette.map((c) => c.nom.toLowerCase());
  if (f.palette.some((c) => !c.nom)) return { ok: false, erreur: "Palette : chaque couleur a besoin d'un nom." };
  if (new Set(noms).size !== noms.length) return { ok: false, erreur: "Palette : deux couleurs portent le même nom." };

  const champs = champsModifies(avant, f);
  if (champs.length === 0) return { ok: true, contenu, champs, description: null, invaliderImage: false };
  const a = (cle: CleChamp) => champs.includes(cle);
  const visibles = champs.some((c) => CHAMPS_FICHE[c].visible);

  const entree: Record<string, unknown> = { ...lieu.entree };
  for (const cle of ["age", "role", "reconnaissable", "gestuelle", "voix"] as const) if (a(cle)) entree[cle] = f[cle];
  if (["sexe", "silhouette", "visage", "cheveux", "peau"].some((c) => a(c as CleChamp))) entree.apparence = composerApparence(f);

  if (["vetements", "matieres", "accessoires", "palette", "reconnaissable"].some((c) => a(c as CleChamp))) {
    const tenue: Record<string, unknown> = { ...record(entree.tenue) };
    if (a("vetements")) {
      const anciennes = (Array.isArray(tenue.pieces) ? (tenue.pieces as unknown[]) : []).map(record);
      tenue.pieces = f.vetements.map((p) => {
        const matiere = anciennes.find((x) => x.piece === p.piece)?.matiere;
        return { piece: p.piece, ...(p.couleur ? { couleur: p.couleur } : {}), ...(typeof matiere === "string" && matiere ? { matiere } : {}) };
      });
      tenue.coupe = f.vetements.map((p) => p.piece).join(", ");
    }
    if (a("matieres")) tenue.matieres = f.matieres.join(", ");
    if (a("accessoires")) tenue.accessoires = f.accessoires.join(", ");
    if (a("palette")) {
      tenue.nuancier = f.palette.map((c) => ({ hex: c.hex, nom: c.nom, ...(c.role ? { role: c.role } : {}) }));
      const couleurs = couleursEnTexte(f.palette);
      if (couleurs) tenue.couleurs = couleurs;
    }
    if (a("reconnaissable") && "signeDistinctif" in tenue) tenue.signeDistinctif = f.reconnaissable;
    entree.tenue = tenue;
  }

  // The mini sheet follows whenever what is seen changes; a change of playing only (bearing, voice, role) leaves it alone.
  const visuelActuel = record(entree.visuel);
  const aUnVisuel = Object.keys(visuelActuel).length > 0;
  if (visibles) {
    if (aUnVisuel) {
      const accord = visuelEnAccord(visuelActuel, String(entree.nom ?? ""), f);
      if (!accord.ok) return accord;
      entree.visuel = accord.visuel;
    } else if (a("nature")) {
      return { ok: false, erreur: "La nature se change dans la fiche validée de l'entretien : cette entrée n'en a pas." };
    }
  }

  const personnages = [...contenu.personnages];
  personnages[lieu.index] = entree as unknown as BriefContenu["personnages"][number];
  const suivant: BriefContenu = { ...contenu, personnages };

  let description: string | null = null;
  if (visibles) {
    const ecrite = descriptionPersonnage(personnages[lieu.index]!).trim();
    if (ecrite && ecrite !== (asset.description ?? "").trim()) description = ecrite;
  }
  return { ok: true, contenu: suivant, champs, description, invaliderImage: visibles && !!asset.fichier && asset.valide };
}
