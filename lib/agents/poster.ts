import { and, desc, eq, isNull } from "drizzle-orm";
import { assetGenerations, assets, episodes, projects } from "../../db/schema";
import { cibleDeCodeAffiche, personnagesAffiche, titreDansPrompt, type CibleAffiche } from "../posters/posters";
import { horsAffiches } from "../assets/assets-visible";
import { VARIANTE_AFFICHE } from "../llm/variants";
import { libelleAsset } from "../assets/assetCode";
import { imageActuelle } from "../assets/queries-generations";
import type { Db } from "./appliers/common";
import { extraitsBrief, lireBriefDuProjet, type EntreeSkill } from "./context";

/** What a poster dresses, resolved once: the project concerned, the title to cite and what feeds the prompt (summary,
 * genre and tone). The brief is authoritative for a project; an episode has its own summary. */
export type ContexteAffiche = { projectId: number; titre: string; resume: string | null; genreTon: string | null };

export async function resoudreAffiche(db: Db, cible: CibleAffiche, id: number): Promise<ContexteAffiche | null> {
  if (cible === "projects") {
    const [projet] = await db.select().from(projects).where(eq(projects.id, id));
    if (!projet) return null;
    const brief = await briefUtilisable(db, projet.id);
    let resume = brief?.arc || null;
    // A film has only its single episode: its summary stands for the whole film.
    if (!resume) {
      const [ep] = await db.select({ resume: episodes.resume }).from(episodes).where(eq(episodes.projectId, projet.id)).orderBy(episodes.numero).limit(1);
      resume = ep?.resume?.trim() || null;
    }
    return { projectId: projet.id, titre: projet.nom, resume, genreTon: brief?.genreTon ?? null };
  }
  const [episode] = await db.select().from(episodes).where(eq(episodes.id, id));
  if (!episode) return null;
  const brief = await briefUtilisable(db, episode.projectId);
  return {
    projectId: episode.projectId,
    titre: episode.titre,
    resume: episode.resume?.trim() || brief?.arc || null,
    genreTon: brief?.genreTon ?? null,
  };
}

/** The project's brief, unless it is empty or partial (nothing written to draw on). */
async function briefUtilisable(db: Db, projectId: number) {
  const brief = await lireBriefDuProjet(db, projectId);
  return brief && brief.statut !== "partiel" ? brief.contenu : null;
}

/** The characters of the poster and their images: those of `personnages` (by default the brief's) found in the registry (see
 * `personnagesAffiche`). Read server side (disk access to know whether the image exists). A character's STATE (an asset derived from
 * another, e.g. the heroine after her transformation) is never retained: the poster shows them in their main look
 * (project 259: « la danseuse » also matched « la danseuse cendrée »). */
export async function lirePersonnagesAffiche(db: Db, projectId: number, personnages?: { nom: string }[]) {
  const brief = personnages ? null : await lireBriefDuProjet(db, projectId);
  const lignes = await db
    .select({ id: assets.id, code: assets.code, label: assets.label, type: assets.type, description: assets.description, fichier: assets.fichier, briefEntreeId: assets.briefEntreeId })
    .from(assets)
    .where(and(eq(assets.projectId, projectId), eq(assets.type, "personnage"), isNull(assets.deriveDeId), horsAffiches))
    .orderBy(assets.code);
  const registre = lignes.map((a) => ({
    id: a.id,
    code: a.code,
    libelle: libelleAsset(a),
    description: a.description ?? "",
    fichier: a.fichier,
    briefEntreeId: a.briefEntreeId,
    aImage: imageActuelle({ id: 0, code: a.code, type: "personnage", fichier: a.fichier }) != null,
  }));
  const choix = personnagesAffiche(personnages ?? (brief && brief.statut !== "partiel" ? brief.contenu.personnages : []), registre);
  return choix.map((c) => ({ ...c.asset, nom: c.nom ?? c.asset.code }));
}

/** The latest prompt of this poster that passes `garde`, or "". */
export async function promptPasseAffiche(db: Db, assetId: number, garde: (g: { prompt: string; statut: string }) => boolean): Promise<string> {
  const essais = await db
    .select({ prompt: assetGenerations.prompt, statut: assetGenerations.statut })
    .from(assetGenerations)
    .where(eq(assetGenerations.assetId, assetId))
    .orderBy(desc(assetGenerations.id));
  return essais.find(garde)?.prompt ?? "";
}

/** The `concept-artist` skill input, `affiche` variant, for the poster asset of a project or an episode: title,
 * summary, tone, characters (with the rank of the image that shows them), what was made before. */
export async function entreePromptAffiche(db: Db, projectId: number, assetId: number, consigne: string, retour?: string, images?: { rang: number; libelle: string }[]): Promise<EntreeSkill | null> {
  const [asset] = await db.select().from(assets).where(and(eq(assets.id, assetId), eq(assets.projectId, projectId)));
  const cible = asset ? cibleDeCodeAffiche(asset.code) : null;
  if (!asset || !cible) return null;
  const contexteAffiche = await resoudreAffiche(db, cible.cible, cible.id);
  if (!contexteAffiche) return null;
  const [projet] = await db.select({ clauseStyle: projects.clauseStyle }).from(projects).where(eq(projects.id, projectId));
  const brief = await lireBriefDuProjet(db, projectId);
  const { contexte } = extraitsBrief(brief?.contenu ?? null);
  const retenus = await lirePersonnagesAffiche(db, projectId);
  // Without attempt images (a request to the agent), the characters that have an image are the references, in order.
  const references = images ?? retenus.filter((p) => p.aImage).map((p, i) => ({ rang: i + 1, libelle: p.libelle }));
  const precedente = await promptPasseAffiche(db, assetId, (g) => g.statut === "termine");

  return {
    skill: "concept-artist",
    variante: VARIANTE_AFFICHE,
    contexte: [
      { type: "asset", libelle: `Affiche · ${contexteAffiche.titre}`, ref: asset.code },
      ...retenus.map((p) => ({ type: "asset" as const, libelle: `Personnage ${p.code}${p.aImage ? " (image en référence)" : " (sans image)"}`, ref: p.code })),
      ...(projet?.clauseStyle ? [{ type: "projet" as const, libelle: "Clause de style du projet (information)" }] : []),
      ...contexte,
    ],
    entree: {
      cible: cible.cible === "projects" ? "projet" : "episode",
      titre: contexteAffiche.titre,
      resume: contexteAffiche.resume ?? "",
      genreTon: contexteAffiche.genreTon ?? "",
      clauseStyleDuProjet: projet?.clauseStyle ?? "",
      titreDansImage: titreDansPrompt(asset.promptGeneration ?? ""),
      personnages: retenus.map((p) => {
        const image = references.find((r) => r.libelle === p.libelle)?.rang;
        return { nom: p.nom, description: p.description, ...(image ? { image } : {}) };
      }),
      relance: precedente !== "",
      affichePrecedente: precedente,
      consigne,
      ...(retour ? { retourUtilisateur: retour } : {}),
    },
  };
}
