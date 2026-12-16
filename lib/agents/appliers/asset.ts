import { and, eq } from "drizzle-orm";
import { assets } from "../../../db/schema";
import { TYPES_ASSET, construireCode, estMethodeAsset, slugifyCode } from "../../assets/assetCode";
import { TYPE_AFFICHE } from "../../posters/posters";
import { statutAsset } from "../../assets/asset-state";
import { masterDe } from "../../assets/registry-assets";
import { libelleDeCreation } from "../../assets/short-labels-db";
import type { ChangementBrut } from "../changes";
import { apres, entierRef, REFUS_SUPPRESSION, texte, type Applicateur, type Db } from "./common";
import { isEntryId } from "../brief-entry-ids";

/** `asset` target: create (code built from the type and a suffix, never typed in full,
 * unique in the project, never a voice: it is created at the voice casting) or modify the description,
 * the generation prompt, the method, the duration of a sound.
 * `apres` (creation) = { type, suffixe, description?, promptGeneration?, methodeGeneration?,
 * deriveDeCode? | deriveDeCle?, dureeSecondes?, briefEntreeId? (registry: the brief entry it is made from) }; (modification) = only the fields changed, plus `siInchange` (registry step): the texts the
 * task was given; a field that now holds another text was typed since and is not written. */

const CHAMPS_MODIFIABLES = ["description", "promptGeneration", "methodeGeneration"] as const;

/** Single-level registry: the chosen parent is always a master (a derivative of a derivative attaches to the master). */
const masterDuParent = (db: Db, id: number) =>
  masterDe(id, async (x) => (await db.select({ p: assets.deriveDeId }).from(assets).where(eq(assets.id, x)))[0]?.p ?? null);

async function parCode(db: Db, projectId: number, code: string) {
  const [a] = await db.select().from(assets).where(and(eq(assets.projectId, projectId), eq(assets.code, code)));
  return a ?? null;
}

/** The brief entry a created asset keeps: the one given, unless another asset of the project already keeps it (one asset per entry). */
async function entreeLibre(db: Db, projectId: number, id: unknown): Promise<string | null> {
  if (!isEntryId(id)) return null;
  const [pris] = await db.select({ id: assets.id }).from(assets).where(and(eq(assets.projectId, projectId), eq(assets.briefEntreeId, id)));
  return pris ? null : id;
}

/** Checks for a creation; returns the reason for a refusal, or the retained code. The parent is an existing
 * asset (`deriveDeCode`) or a creation from the same proposal (`deriveDeCle`, step 3: a missing asset derived from another
 * missing asset): `cles` = the keys of the proposal (construction: their set, the parent has no id yet; application: key → real id, already created). */
async function verifierCreation(
  db: Db,
  projectId: number,
  a: Record<string, unknown>,
  cles?: Map<string, number> | Set<string>,
): Promise<{ erreur: string } | { code: string; deriveDeId: number | null }> {
  const type = texte(a.type);
  if (!type || !(TYPES_ASSET as readonly string[]).includes(type)) return { erreur: `Type d'asset inconnu : « ${type ?? ""} ».` };
  if (type === "voix") return { erreur: "Une voix se crée au casting vocal, pas par une proposition." };
  const suffixe = slugifyCode(texte(a.suffixe) ?? "");
  if (!suffixe) return { erreur: "Nom d'asset manquant." };
  const code = construireCode(type, suffixe);
  if (await parCode(db, projectId, code)) return { erreur: `Le code ${code} existe déjà dans ce projet.` };
  let deriveDeId: number | null = null;
  const parent = texte(a.deriveDeCode);
  const cleParent = texte(a.deriveDeCle);
  if (cleParent) {
    if (cles instanceof Map) {
      const id = cles.get(cleParent);
      if (id == null) return { erreur: "Le parent proposé n'a pas été créé avant ce dérivé." };
      deriveDeId = await masterDuParent(db, id);
    } else if (!cles?.has(cleParent)) return { erreur: "Le parent proposé ne fait pas partie de cette proposition." };
  } else if (parent) {
    const p = await parCode(db, projectId, parent);
    if (!p) return { erreur: `Le parent ${parent} n'existe pas dans ce projet.` };
    deriveDeId = await masterDuParent(db, p.id);
  }
  const methode = texte(a.methodeGeneration);
  if (methode) {
    if (!estMethodeAsset(methode)) return { erreur: `Méthode inconnue : « ${methode} ».` };
    if (methode === "edition" && deriveDeId == null && !cleParent) return { erreur: "Une édition exige un parent." };
  }
  return { code, deriveDeId };
}

type GivenTexts = { description?: string; promptGeneration?: string };

/** Removes from `values` what would overwrite a text typed since the task was given `given` (a typed prompt keeps its method too). Pure. */
export function keepTypedTexts(values: { description?: string | null; promptGeneration?: string | null; methodeGeneration?: string | null }, current: { description: string | null; promptGeneration: string | null }, given: GivenTexts): void {
  const typed = (field: keyof GivenTexts) => {
    const now = (current[field] ?? "").trim();
    return !!now && now !== (given[field] ?? "").trim();
  };
  if (typed("description")) delete values.description;
  if (typed("promptGeneration")) {
    delete values.promptGeneration;
    delete values.methodeGeneration;
  }
}

export const applicateurAsset: Applicateur = {
  cibleType: "asset",

  async cible(db, ctx, ch) {
    if (ch.operation === "creer") return { type: "asset", operation: "creer" };
    const id = entierRef(ch.cibleRef);
    if (id == null) return "Asset introuvable.";
    const [a] = await db.select({ id: assets.id }).from(assets).where(and(eq(assets.id, id), eq(assets.projectId, ctx.projectId)));
    return a ? { type: "asset", operation: ch.operation, assetId: a.id } : "Asset introuvable dans ce projet.";
  },

  async previsualiser(db, ctx, ch) {
    if (ch.operation === "supprimer") return { ...ch, refuseRaison: REFUS_SUPPRESSION };
    const a = apres(ch);
    if (ch.operation === "creer") {
      const v = await verifierCreation(db, ctx.projectId, a, ctx.clesNouvelles);
      if ("erreur" in v) return { ...ch, refuseRaison: v.erreur };
      return { ...ch, libelle: ch.libelle || `Asset · ${v.code}`, apres: { ...a, code: v.code } };
    }
    const id = entierRef(ch.cibleRef);
    const [courant] = id == null ? [] : await db.select().from(assets).where(and(eq(assets.id, id), eq(assets.projectId, ctx.projectId)));
    if (!courant) return { ...ch, refuseRaison: "Asset introuvable dans ce projet." };
    const sortie: ChangementBrut = { ...ch };
    const avant: Record<string, unknown> = {};
    const garde: Record<string, unknown> = {};
    for (const champ of CHAMPS_MODIFIABLES) {
      if (a[champ] === undefined) continue;
      avant[champ] = courant[champ] ?? null;
      garde[champ] = a[champ];
    }
    sortie.avant = avant;
    sortie.apres = a.siInchange ? { ...garde, siInchange: a.siInchange } : garde;
    if (statutAsset(courant) === "valide") {
      sortie.ecrase = `${courant.code} est validé : son texte sera remplacé${courant.fichier ? " (l'image existante ne sera pas régénérée)" : ""}.`;
      sortie.avertissements = [...(ch.avertissements ?? []), { type: "ecrase_valide", texte: "Remplace le texte d'un asset validé." }];
    }
    return sortie;
  },

  async verifier(tx, ctx, ch) {
    if (ch.operation === "supprimer") return REFUS_SUPPRESSION;
    if (ch.operation === "creer") {
      const v = await verifierCreation(tx, ctx.projectId, apres(ch), ctx.cles);
      return "erreur" in v ? v.erreur : null;
    }
    const id = entierRef(ch.cibleRef);
    const [courant] = id == null ? [] : await tx.select({ id: assets.id }).from(assets).where(and(eq(assets.id, id), eq(assets.projectId, ctx.projectId)));
    return courant ? null : "Asset introuvable dans ce projet.";
  },

  async appliquer(tx, ctx, ch) {
    const a = apres(ch);
    if (ch.operation === "creer") {
      const v = await verifierCreation(tx, ctx.projectId, a, ctx.cles);
      if ("erreur" in v) throw new Error(v.erreur);
      const type = texte(a.type)!;
      const methode = texte(a.methodeGeneration);
      const briefEntreeId = await entreeLibre(tx, ctx.projectId, a.briefEntreeId);
      const [cree] = await tx.insert(assets).values({
        projectId: ctx.projectId,
        code: v.code,
        // The short name the clips' texts use (« Nena »): the references are matched on it (lib/h3ir/references-clip.ts).
        label: await libelleDeCreation(tx, ctx.projectId, { code: v.code, type, briefEntreeId }),
        briefEntreeId,
        type,
        description: texte(a.description) ?? null,
        promptGeneration: texte(a.promptGeneration) ?? null,
        methodeGeneration: methode ?? (v.deriveDeId ? null : "generation"),
        deriveDeId: v.deriveDeId,
      }).returning({ id: assets.id });
      // A derivative created by the same proposal attaches to it by this key (`deriveDeCle`).
      if (ch.cle && cree) ctx.cles.set(ch.cle, cree.id);
      return;
    }
    const id = entierRef(ch.cibleRef)!;
    const valeurs: Partial<typeof assets.$inferInsert> = {};
    if (texte(a.description) !== undefined) valeurs.description = texte(a.description);
    if (texte(a.promptGeneration) !== undefined) valeurs.promptGeneration = texte(a.promptGeneration);
    const methode = texte(a.methodeGeneration);
    if (methode && estMethodeAsset(methode)) {
      const [courant] = await tx.select().from(assets).where(eq(assets.id, id));
      if (courant && (methode !== "edition" || courant.deriveDeId != null || courant.type === TYPE_AFFICHE)) valeurs.methodeGeneration = methode;
    }
    if (a.siInchange) {
      const [current] = await tx.select().from(assets).where(eq(assets.id, id));
      if (current) keepTypedTexts(valeurs, current, a.siInchange as GivenTexts);
    }
    if (Object.keys(valeurs).length) await tx.update(assets).set(valeurs).where(eq(assets.id, id));
  },
};
