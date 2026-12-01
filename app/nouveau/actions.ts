"use server";

import { fichierApercuStyle } from "@/lib/styles/library";

import { randomInt, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { creerProjetSansRedirection } from "@/app/projects/actions";
import { ouvrirConversation } from "@/lib/agents/service-conversation";
import { DUREE_MAX_SECONDES, DUREE_MIN_SECONDES, GENRES, INTENTIONS_MUSIQUE, intentionMusiqueTexte, resoudreStyle, validerConception } from "@/lib/projects/design";
import { ecrireConception, poserStyleDuProjet } from "@/lib/projects/design-db";
import { IDEES_RETENUES, minutesSecondes } from "@/lib/projects/design-ui";
import { MEDIA_ROOT, TAILLE_MAX_UPLOAD_ASSET } from "@/lib/media";
import { listerStyles } from "@/lib/styles/styles-db";
import { z } from "zod";
import { uuidSchema, verifier } from "@/lib/validation/args";
import { creerRun, etatTache } from "@/lib/agents/runs";
import { agentRuns } from "@/db/schema";
import { PITCH_MAX_LENGTH, PITCH_MODEL, buildIdeaInput, buildPitchInput, reasoningOptions, type PitchText } from "@/lib/pitch/pitch";
import { demanderAnnulation } from "@/lib/tasks/cancellation-db";

/** Actions of the project design page (`/nouveau`). Each action returns `{ ok: true, … } | { ok: false, erreur }`: never
 * an exception for a business case. Plan: docs/PLAN_CONCEPTION_PROJET.md. */

type Echec = { ok: false; erreur: string };

/** Images of free styles live under `styles/libres/` (same folder as the library previews, `styles/<id>.webp`). The name
 * is a uuid: we only accept it in this exact form (never a path coming from the client). */
const MOTIF_IMAGE_LIBRE = /^libres\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;
const LARGEUR_IMAGE_STYLE = 720;
const HAUTEUR_IMAGE_STYLE = 1080; // 2:3

/** Uploads the presentation image (2:3, optional) of a free style, before the project exists: center-cropped to 2:3, WebP.
 * Returns the name to put in `style.image`. An abandoned image (project never created) stays on disk: a few dozen KB. */
export async function deposerImageStyleLibre(formData: FormData): Promise<{ ok: true; image: string } | Echec> {
  const fichier = formData.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) return { ok: false, erreur: "Aucun fichier reçu." };
  if (fichier.size > TAILLE_MAX_UPLOAD_ASSET) {
    return { ok: false, erreur: `Image trop volumineuse (${(fichier.size / 1024 / 1024).toFixed(1)} Mo, max ${TAILLE_MAX_UPLOAD_ASSET / 1024 / 1024} Mo).` };
  }
  const nom = `libres/${randomUUID()}.webp`;
  const cible = join(MEDIA_ROOT, "styles", nom);
  try {
    const { default: sharp } = await import("sharp");
    sharp.cache(false);
    await mkdir(dirname(cible), { recursive: true });
    await sharp(Buffer.from(await fichier.arrayBuffer()))
      .rotate()
      .resize({ width: LARGEUR_IMAGE_STYLE, height: HAUTEUR_IMAGE_STYLE, fit: "cover", position: "centre" })
      .webp({ quality: 82 })
      .toFile(cible);
  } catch {
    return { ok: false, erreur: "Ce fichier n'est pas une image lisible (PNG, JPEG, WebP…)." };
  }
  return { ok: true, image: nom };
}

const SKILL_PITCH = "pitch";
const SKILL_IDEE = "pitch-idea";

const styleSchema = z.discriminatedUnion("source", [
  z.object({ source: z.literal("bibliotheque"), styleId: z.string().max(120) }),
  z.object({ source: z.literal("libre"), nom: z.string().max(120), clause: z.string().max(2000) }),
]);

/** What both writings of the pitch step need: the genre typed there and the frame chosen before. */
const cadrePitchSchema = z.object({
  genreTon: z.string().max(120),
  dureeSecondes: z.number().int().min(DUREE_MIN_SECONDES).max(DUREE_MAX_SECONDES),
  langue: z.string().max(40),
  musique: z.enum(INTENTIONS_MUSIQUE),
  style: styleSchema,
});

const demandeIdeeSchema = cadrePitchSchema.extend({ precedentes: z.array(z.string().max(600)).max(IDEES_RETENUES) });

const demandePitchSchema = cadrePitchSchema.extend({
  idee: z.string().trim().min(3, "Écris ton idée, même en quelques mots.").max(600, "Reste court : 600 caractères au plus."),
  reflexion: z.boolean(),
  /** A change asked on the current pitch: it is rewritten, without reasoning (it must stay quick). */
  retouche: z
    .object({
      pitch: z.string().trim().min(1).max(PITCH_MAX_LENGTH),
      additions: z.array(z.object({ ingredient: z.string().max(40), added: z.string().max(200) })).max(10),
      consigne: z.string().trim().min(1).max(600, "Reste court : 600 caractères au plus."),
    })
    .optional(),
});

/** The frame as the pitch skills read it, or null when the library style no longer exists. */
async function cadreDuPitch(d: z.infer<typeof cadrePitchSchema>) {
  const choisi = d.style;
  const style = choisi.source === "libre" ? choisi : (await listerStyles()).find((s) => s.id === choisi.styleId);
  if (!style) return null;
  return {
    duration: minutesSecondes(d.dureeSecondes),
    visualStyle: `${style.nom}${style.clause ? ` (${style.clause})` : ""}`,
    genre: d.genreTon,
    dialogue: d.langue,
    music: intentionMusiqueTexte({ intention: d.musique }),
  };
}

const STYLE_INTROUVABLE: Echec = { ok: false, erreur: "Style introuvable dans la bibliothèque." };

/** Posts a writing of the pitch step in the worker's queue (the graphics card is shared with the renders). No project yet: the
 * task carries everything it needs, and the screen reads its result (`lirePitch`). */
async function poserTachePitch(skill: string, entree: string, reflexion: boolean): Promise<{ ok: true; runUuid: string }> {
  const run = await creerRun(db, {
    skill,
    entree: [{ role: "user", content: entree }],
    but: "pitch",
    projectId: null,
    conversationId: null,
    options: { modele: PITCH_MODEL, ...reasoningOptions(reflexion) },
  });
  return { ok: true, runUuid: run.uuid };
}

/** One idea for whoever has none, in the genre they typed; without one, a genre drawn here, so that the ideas vary. */
export async function demanderIdee(brut: z.input<typeof demandeIdeeSchema>): Promise<{ ok: true; runUuid: string } | Echec> {
  const v = verifier(demandeIdeeSchema, brut);
  if (!v.ok) return v;
  const cadre = await cadreDuPitch(v.data);
  if (!cadre) return STYLE_INTROUVABLE;
  const genre = cadre.genre.trim() || GENRES[randomInt(GENRES.length)]!.nom;
  return poserTachePitch(SKILL_IDEE, buildIdeaInput({ ...cadre, genre }, v.data.precedentes), false);
}

export async function demanderPitch(brut: z.input<typeof demandePitchSchema>): Promise<{ ok: true; runUuid: string } | Echec> {
  const v = verifier(demandePitchSchema, brut);
  if (!v.ok) return v;
  const d = v.data;
  const cadre = await cadreDuPitch(d);
  if (!cadre) return STYLE_INTROUVABLE;
  const entree = buildPitchInput(d.idee, cadre, d.retouche ? { current: { pitch: d.retouche.pitch, additions: d.retouche.additions }, change: d.retouche.consigne } : undefined);
  return poserTachePitch(SKILL_PITCH, entree, d.reflexion && !d.retouche);
}

export type SuiviPitch =
  | { statut: "en_attente"; rang: number | null }
  | { statut: "en_cours" }
  | { statut: "termine"; idee: string }
  | { statut: "termine"; texte: PitchText }
  | { statut: "echoue" | "annulee"; erreur: string };

export async function lirePitch(runUuid: string): Promise<{ ok: true; suivi: SuiviPitch } | Echec> {
  const v = verifier(uuidSchema, runUuid);
  if (!v.ok) return v;
  const [run] = await db.select().from(agentRuns).where(eq(agentRuns.uuid, v.data));
  if (!run || (run.skill !== SKILL_PITCH && run.skill !== SKILL_IDEE)) return { ok: false, erreur: "Cette demande n'existe plus." };
  if (run.statut === "termine") {
    return { ok: true, suivi: run.skill === SKILL_IDEE ? { statut: "termine", idee: (run.resultat as { idea: string }).idea.trim() } : { statut: "termine", texte: run.resultat as PitchText } };
  }
  if (run.statut === "en_attente") return { ok: true, suivi: { statut: "en_attente", rang: (await etatTache(run.id))?.positionFile ?? null } };
  if (run.statut === "en_cours") return { ok: true, suivi: { statut: "en_cours" } };
  return { ok: true, suivi: { statut: run.statut === "annulee" ? "annulee" : "echoue", erreur: run.erreur ?? "" } };
}

export async function annulerPitch(runUuid: string): Promise<void> {
  const v = verifier(uuidSchema, runUuid);
  if (v.ok) await demanderAnnulation(`llm:${v.data}`);
}

/** Creates the project from the design, when moving to the interview: project (provisional name, the title is set at the clap), design,
 * style set in the partial brief, then the entry conversation with the pre-filled sheet and the screenwriter's first message. All or nothing:
 * on failure the project is deleted (the other tables follow by cascade). The first episode is not created here: as for
 * « Créer avec l'agent », the proposal's skeleton does it (the film's episode exists as soon as the project is created). */
export async function creerProjetConcu(brut: unknown): Promise<{ ok: true; projectId: number; conversationUuid: string } | Echec> {
  // `brut` is validated in depth by validerConception below; only its shape (an object) is checked here.
  const v = verifier(z.object({}).passthrough(), brut);
  if (!v.ok) return v;
  const bibliotheque = await listerStyles();
  const valide = validerConception(brut, bibliotheque);
  if (!valide.ok) return { ok: false, erreur: valide.erreurs.join(" ") };
  const conception = valide.valeur;
  if (!conception.pitch) return { ok: false, erreur: "Il manque le pitch du film." };
  if (conception.style.source === "libre" && conception.style.image && !MOTIF_IMAGE_LIBRE.test(conception.style.image)) {
    return { ok: false, erreur: "Image de style invalide : dépose-la à nouveau." };
  }
  const style = resoudreStyle(conception, bibliotheque);
  if (!style.ok) return { ok: false, erreur: style.erreur };
  // For a library style, the image is its showcase (if it has been generated): the brief keeps the path relative to the `styles/` folder.
  const image = conception.style.source === "libre" ? conception.style.image : fichierApercuStyle(conception.style.styleId);

  const { projectId } = await creerProjetSansRedirection({ nom: "Sans titre" });
  try {
    await ecrireConception(db, projectId, conception);
    const pose = await poserStyleDuProjet(db, projectId, { ...style.style, ...(image ? { image } : {}) });
    if (!pose.ok) throw new Error(pose.erreur);
    const conv = await ouvrirConversation(projectId, "projet", null, "complete");
    if (!conv.ok) throw new Error(conv.erreur);
    return { ok: true, projectId, conversationUuid: conv.conversationUuid };
  } catch (e) {
    await db.delete(projects).where(eq(projects.id, projectId));
    return { ok: false, erreur: e instanceof Error ? e.message : "La création du projet a échoué." };
  }
}
