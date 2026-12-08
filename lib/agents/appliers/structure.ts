import { and, eq } from "drizzle-orm";
import { episodes, scenes } from "../../../db/schema";
import { traitementDeScene } from "../treatment";
import { apres, entierRef, parentDe, REFUS_SUPPRESSION, texte, type Applicateur } from "./common";

/** Structure appliers: project (style clause), episode, scene. */

// --- project -----------------------------------------------------------------

/** `projet` target: REMOVED (2026-10-02). The project's style clause and notes are sections of the BRIEF
 * (`brief` target); `projects.clause_style` is only a copy of it (brief-db.ts).
 * Old proposals that still carry this type are refused with a clear message. */
export const applicateurProjet: Applicateur = {
  cibleType: "projet",

  async cible(_db, _ctx, ch) {
    return { type: "projet", operation: ch.operation };
  },

  async previsualiser(_db, _ctx, ch) {
    return { ...ch, refuseRaison: "La clause de style et les notes se modifient dans le brief du projet." };
  },

  async verifier() {
    return "La clause de style et les notes se modifient dans le brief du projet.";
  },

  async appliquer() {
    throw new Error("La clause de style et les notes se modifient dans le brief du projet.");
  },
};

// --- episode ----------------------------------------------------------------

export const applicateurEpisode: Applicateur = {
  cibleType: "episode",

  async cible(db, ctx, ch) {
    if (ch.operation === "creer") return { type: "episode", operation: "creer" };
    const id = entierRef(ch.cibleRef);
    if (id == null) return "Épisode introuvable.";
    const [e] = await db.select({ id: episodes.id }).from(episodes).where(and(eq(episodes.id, id), eq(episodes.projectId, ctx.projectId)));
    return e ? { type: "episode", operation: ch.operation, episodeId: e.id } : "Épisode introuvable dans ce projet.";
  },

  async previsualiser(db, ctx, ch) {
    if (ch.operation === "supprimer") return { ...ch, refuseRaison: REFUS_SUPPRESSION };
    if (ch.operation === "creer") return ch;
    const id = entierRef(ch.cibleRef);
    const [e] = id == null ? [] : await db.select({ titre: episodes.titre, resume: episodes.resume }).from(episodes).where(and(eq(episodes.id, id), eq(episodes.projectId, ctx.projectId)));
    if (!e) return { ...ch, refuseRaison: "Épisode introuvable dans ce projet." };
    return { ...ch, avant: { titre: e.titre, resume: e.resume } };
  },

  async verifier(tx, _ctx, ch) {
    if (ch.operation === "supprimer") return REFUS_SUPPRESSION;
    const a = apres(ch);
    if (ch.operation === "creer") return texte(a.titre)?.trim() ? null : "Titre d'épisode manquant.";
    const id = entierRef(ch.cibleRef);
    const [e] = id == null ? [] : await tx.select({ id: episodes.id }).from(episodes).where(eq(episodes.id, id));
    return e ? null : "Épisode introuvable.";
  },

  async appliquer(tx, ctx, ch) {
    const a = apres(ch);
    if (ch.operation === "modifier") {
      const valeurs: { titre?: string; resume?: string } = {};
      if (texte(a.titre) !== undefined) valeurs.titre = texte(a.titre)!.trim();
      if (texte(a.resume) !== undefined) valeurs.resume = texte(a.resume)!;
      if (Object.keys(valeurs).length) await tx.update(episodes).set(valeurs).where(eq(episodes.id, entierRef(ch.cibleRef)!));
      return;
    }
    const existants = await tx.select({ numero: episodes.numero }).from(episodes).where(eq(episodes.projectId, ctx.projectId));
    const numero = existants.reduce((m, e) => Math.max(m, e.numero), 0) + 1;
    const [cree] = await tx
      .insert(episodes)
      .values({ projectId: ctx.projectId, numero, titre: texte(a.titre)!.trim(), resume: texte(a.resume) ?? "" })
      .returning({ id: episodes.id });
    if (ch.cle) ctx.cles.set(ch.cle, cree!.id);
  },
};

// --- scene ------------------------------------------------------------------

/** The index (0-based) where to insert a new scene among the existing ones (in order), according to the place the change carries: `debut`, or `apresSceneId`.
 * Null without a place or if the anchor scene no longer exists: the scene goes to the end. Pure. */
export function placeDeScene(a: Record<string, unknown>, existantes: { id: number }[]): number | null {
  if (a.debut === true) return 0;
  if (typeof a.apresSceneId === "number") {
    const i = existantes.findIndex((s) => s.id === a.apresSceneId);
    return i === -1 ? null : i + 1;
  }
  return null;
}

export const applicateurScene: Applicateur = {
  cibleType: "scene",

  async cible(db, ctx, ch) {
    if (ch.operation === "creer") {
      const p = parentDe(apres(ch), "episodeCle", "episodeId", "cles" in ctx ? ctx.cles : ctx.clesNouvelles);
      if (p.nouveau) return { type: "scene", operation: "creer", episodeId: p.id, parentNouveau: true };
      if (p.id == null) return "Épisode de la scène inconnu.";
      const [e] = await db.select({ id: episodes.id }).from(episodes).where(and(eq(episodes.id, p.id), eq(episodes.projectId, ctx.projectId)));
      return e ? { type: "scene", operation: "creer", episodeId: e.id } : "Épisode introuvable dans ce projet.";
    }
    const id = entierRef(ch.cibleRef);
    if (id == null) return "Scène introuvable.";
    const [s] = await db
      .select({ id: scenes.id, episodeId: scenes.episodeId })
      .from(scenes)
      .innerJoin(episodes, eq(episodes.id, scenes.episodeId))
      .where(and(eq(scenes.id, id), eq(episodes.projectId, ctx.projectId)));
    return s ? { type: "scene", operation: ch.operation, episodeId: s.episodeId } : "Scène introuvable dans ce projet.";
  },

  async previsualiser(db, ctx, ch) {
    if (ch.operation === "supprimer") return { ...ch, refuseRaison: REFUS_SUPPRESSION };
    if (ch.operation === "creer") return ch;
    const id = entierRef(ch.cibleRef);
    const [s] = id == null ? [] : await db.select().from(scenes).where(eq(scenes.id, id));
    if (!s) return { ...ch, refuseRaison: "Scène introuvable." };
    return { ...ch, avant: { titre: s.titre, fonction: s.fonction, ambiance: s.ambiance, lieu: s.lieu, momentJournee: s.momentJournee } };
  },

  async verifier(tx, _ctx, ch) {
    if (ch.operation === "supprimer") return REFUS_SUPPRESSION;
    const a = apres(ch);
    if (!texte(a.titre)?.trim()) return "Titre de scène manquant.";
    if (ch.operation === "creer") {
      return parentDe(a, "episodeCle", "episodeId", _ctx.cles).id == null ? "Épisode de la scène inconnu." : null;
    }
    const id = entierRef(ch.cibleRef);
    const [s] = id == null ? [] : await tx.select({ id: scenes.id }).from(scenes).where(eq(scenes.id, id));
    return s ? null : "Scène introuvable.";
  },

  async appliquer(tx, _ctx, ch) {
    const a = apres(ch);
    const titre = texte(a.titre)!.trim();
    const fonction = texte(a.fonction)?.trim() || null;
    // Mood: set only when the proposal carries it (a modification that does not cite it leaves it). The scene
    // genre is removed (2026-11-09): that of an old proposal is ignored.
    const ambiance = "ambiance" in a ? texte(a.ambiance)?.trim() || null : undefined;
    // Heading: set only when the proposal carries it, like the mood.
    const heading = {
      ...(texte(a.lieu)?.trim() ? { lieu: texte(a.lieu)!.trim() } : {}),
      ...(texte(a.momentJournee)?.trim() ? { momentJournee: texte(a.momentJournee)!.trim() } : {}),
    };
    if (ch.operation === "modifier") {
      await tx.update(scenes).set({ titre, ...("fonction" in a ? { fonction } : {}), ...(ambiance !== undefined ? { ambiance } : {}), ...heading }).where(eq(scenes.id, entierRef(ch.cibleRef)!));
      return;
    }
    const episodeId = parentDe(a, "episodeCle", "episodeId", _ctx.cles).id!;
    const existantes = await tx.select({ id: scenes.id, ordre: scenes.ordre }).from(scenes).where(eq(scenes.episodeId, episodeId)).orderBy(scenes.ordre, scenes.id);
    const traitement = traitementDeScene(a.traitement);
    // A scene without a place goes to the end; with a place (`apresSceneId`, or `debut`), it is inserted and the scene order is rewritten densely.
    const place = placeDeScene(a, existantes);
    const ordre = place === null ? existantes.reduce((m, s) => Math.max(m, s.ordre), -1) + 1 : place;
    const [cree] = await tx.insert(scenes).values({ episodeId, ordre, titre, fonction, ambiance: ambiance ?? null, ...heading, ...(traitement ? { traitement } : {}) }).returning({ id: scenes.id });
    if (place !== null) {
      const sequence = [...existantes.map((s) => s.id)];
      sequence.splice(place, 0, cree!.id);
      for (const [i, id] of sequence.entries()) await tx.update(scenes).set({ ordre: i }).where(eq(scenes.id, id));
    }
    if (ch.cle) _ctx.cles.set(ch.cle, cree!.id);
  },
};
