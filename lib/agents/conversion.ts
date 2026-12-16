import { titreDansPrompt } from "../posters/posters";
import { assemblerAffiche, type CompositionAffiche } from "../posters/composition";
import { editionImposee } from "../assets/asset-state";
import { PREFIXE_PAR_TYPE, slugifyCode } from "../assets/assetCode";
import type { ChangementBrut } from "./changes";
import { estLiaison } from "../clips/clip-link";
import { CREATIVITE_TEMPS_FORT } from "../h3ir/settings";
import { mergeSceneLines } from "./screenplay-checks";
import { ajusterDureesScene, repartirDureesScenes } from "./treatment";
import type { Avertissement, PlaceScene, Position } from "./types";

/** From validated skill outputs to the changes of a proposal — IN CODE, without a second
 * call to the model. Pure, tested. The enrichment (current state, overwrite, scope) comes
 * afterwards, from the appliers. */

// --- concept-artist -----------------------------------------------------------

export type SortiePromptAsset = {
  promptGeneration: string;
  methode: "generation" | "edition";
  raisonMethode: string;
  sources?: string[];
  remarques: { type: string; message: string }[];
};

export type AssetCourant = {
  id: number;
  code: string;
  type: string;
  methodeGeneration: string | null;
  /** The asset it is a state of: a character or set state is always an edit of it (lib/assets/asset-state.ts). */
  deriveDeId?: number | null;
};

const TYPES_REMARQUE_SOUCIS = new Set(["voix-ou-musique", "description-vague", "incoherence-famille", "dependance-parent", "absence-ou-point-de-vue"]);

function avertissementsRemarques(remarques: { type: string; message: string }[]): Avertissement[] {
  return remarques.map((r) => ({ type: "info" as const, texte: TYPES_REMARQUE_SOUCIS.has(r.type) ? `${r.type} : ${r.message}` : r.message }));
}

/** An asset to modify: its prompt (and, if the agent recommends it differently, its method).
 * The canonical description is never rewritten by this skill. */
export function depuisPromptAsset(sortie: SortiePromptAsset, asset: AssetCourant): ChangementBrut[] {
  // A character or set state starts from its parent's image, whatever the skill recommends.
  const imposee = editionImposee(asset);
  const methode = imposee ? "edition" : sortie.methode;
  // A character or a set is a reference sheet that the model designs entirely (agents/skills/concept-artist): its prompt is kept as written.
  const apres: Record<string, unknown> = { promptGeneration: sortie.promptGeneration };
  if (methode !== (asset.methodeGeneration ?? "generation")) apres.methodeGeneration = methode;
  const avertissements = avertissementsRemarques(sortie.remarques ?? []);
  if (apres.methodeGeneration) {
    const raison = imposee && sortie.methode !== "edition" ? "Un état part toujours de l'image de son parent : même visage, même lieu." : sortie.raisonMethode;
    avertissements.unshift({ type: "info", texte: `Méthode ${imposee ? "imposée" : "recommandée"} : ${methode}. ${raison}` });
  }
  return [
    {
      groupe: "assets",
      cibleType: "asset",
      cibleRef: String(asset.id),
      libelle: `${asset.code} · prompt de génération`,
      operation: "modifier",
      apres,
      avertissements,
    },
  ];
}

/** A registry asset (step 2): to CREATE (does not exist) or to complete (its prompt is missing or is
 * rewritten). `description` is the canonical description from the brief: it creates the asset, or completes
 * an existing asset whose description is empty; it never replaces a written description. */
export type AssetDuRegistre = {
  code: string;
  type: string;
  suffixe: string;
  description: string;
  existant: AssetCourant | null;
  descriptionVide?: boolean;
  /** The brief entry the asset comes from: the created asset keeps its id (`assets.brief_entree_id`). */
  briefEntreeId?: string | null;
};

export function depuisRegistreAsset(sortie: SortiePromptAsset, a: AssetDuRegistre): ChangementBrut[] {
  if (a.existant) {
    const bruts = depuisPromptAsset(sortie, a.existant).map((c) => ({ ...c, groupe: "assets" }));
    if (a.descriptionVide && a.description.trim()) {
      for (const c of bruts) c.apres = { ...(c.apres as Record<string, unknown>), description: a.description.trim() };
    }
    return bruts;
  }
  return [
    {
      groupe: "assets",
      cibleType: "asset",
      cibleRef: null,
      libelle: `${a.code} · nouvel asset`,
      operation: "creer",
      apres: {
        type: a.type,
        suffixe: a.suffixe,
        description: a.description.trim(),
        promptGeneration: sortie.promptGeneration,
        methodeGeneration: "generation",
        ...(a.briefEntreeId ? { briefEntreeId: a.briefEntreeId } : {}),
      },
      avertissements: avertissementsRemarques(sortie.remarques ?? []),
    },
  ];
}

/** `{ liaison }` to write with a screenplay clip, or nothing if the output gives none (or an unknown value). */
const liaisonDe = (p: { liaison?: string }): { liaison?: string } => (estLiaison(p.liaison) ? { liaison: p.liaison } : {});
/** A clip the screenwriter marked as a TEMPS FORT (the one that carries the film's strong moment) is written with the stored value of a temps fort; an unmarked clip writes nothing
 * (the user may have set it by hand: a new screenplay never clears it). */
const tempsFortDe = (p: { tempsFort?: boolean }): { creativite?: string } => (p.tempsFort === true ? { creativite: CREATIVITE_TEMPS_FORT } : {});

// --- scenariste-episode -------------------------------------------------------

export type SortieScenarioEpisode = {
  episode: { titre: string; resume: string };
  scenes: {
    titre: string;
    fonction: string;
    /** Visual frame held across the whole scene. (The scene genre was removed on 2026-11-09: an old output that still
     * carries one is read, its genre ignored.) */
    ambiance?: string;
    /** The scene's heading (« EXT. POTAGER », « Nuit »). */
    lieu?: string;
    momentJournee?: string;
    plans: {
      /** Number (from 1) of the sequence moment the clip shows, among the moments the task was given (lib/clips/moments.ts). */
      moment?: number;
      titre: string;
      description: string;
      /** Link with the previous clip (lib/clips/clip-link.ts): absent from an older screenplay, in which case the clip's link does not change. */
      liaison?: string;
      dureeSecondes: number;
      /** The clip that carries the film's strong moment (skill `scenariste-scene`): compiled at the far end of every choice. Absent = a normal clip. */
      tempsFort?: boolean;
    }[];
  }[];
  inventions: string[];
  notes: string;
};

export type EpisodeCourant = {
  id: number;
  titre: string;
  resume: string;
  scenes: { id: number; titre: string }[];
  /** `creativite`: the stored value, to tell a temps fort already set (by hand or by an earlier screenplay). */
  plans: { uuid: string; titre: string; sceneId: number | null; creativite?: string | null }[];
};

const norme = (s: string) => s.trim().toLowerCase();

/** The brief's duration is a FLOOR (user decision 2026-11-17: « 2 minutes » means at least 120 s; project 261 gave 94 s): nothing under it,
 * up to +20 % above it. */
const ECART_DUREE_PLAFOND = 0.2;

/** The accepted total for a target duration: from the target itself to +20 %. Pure. */
export const bornesDuree = (cibleSecondes: number): { bas: number; haut: number } => ({
  bas: Math.ceil(cibleSecondes),
  haut: Math.floor(cibleSecondes * (1 + ECART_DUREE_PLAFOND)),
});

/** "Total duration" warning: a whole episode's screenplay is shorter than the brief's target, or more than 20 % longer. Pure. */
export function avertissementDuree(totalSecondes: number, cibleSecondes: number | null | undefined): Avertissement | null {
  if (!cibleSecondes || cibleSecondes <= 0 || totalSecondes <= 0) return null;
  const ecart = (totalSecondes - cibleSecondes) / cibleSecondes;
  const { bas, haut } = bornesDuree(cibleSecondes);
  if (totalSecondes >= bas && totalSecondes <= haut) return null;
  const pct = Math.round(Math.abs(ecart) * 100);
  return {
    type: "info",
    texte: `Durée totale des plans : ${totalSecondes} s pour ${cibleSecondes} s visées au brief (${ecart > 0 ? "+" : "−"}${pct} %). ${ecart > 0 ? "Plus long que voulu : resserre ou fusionne des plans." : "Plus court que voulu : ajoute de la matière ou revois la durée visée."}`,
  };
}

/** `{ lieu, momentJournee }` to write with a scene, only what the output gives. */
const headingOf = (sc: { lieu?: string; momentJournee?: string }): { lieu?: string; momentJournee?: string } => ({
  ...(sc.lieu?.trim() ? { lieu: sc.lieu.trim() } : {}),
  ...(sc.momentJournee?.trim() ? { momentJournee: sc.momentJournee.trim() } : {}),
});

/** Consecutive scenes with the same place and time are ONE scene (a local model cut one per clip, project 80, 2026-12-09): the first
 * keeps its title, function and mood, and takes the clips of the next ones. A scene that already exists in the episode is never absorbed,
 * nor one without a place. Pure. */
function mergeSameSetting(scenes: SortieScenarioEpisode["scenes"], existingTitles: ReadonlySet<string>): SortieScenarioEpisode["scenes"] {
  const setting = (sc: { lieu?: string; momentJournee?: string }) => (sc.lieu?.trim() ? `${norme(sc.lieu)}|${norme(sc.momentJournee ?? "")}` : null);
  const merged: SortieScenarioEpisode["scenes"] = [];
  for (const sc of scenes) {
    const last = merged.at(-1);
    if (last && setting(sc) !== null && setting(sc) === setting(last) && !existingTitles.has(norme(sc.titre))) {
      merged[merged.length - 1] = { ...last, plans: [...last.plans, ...sc.plans] };
    } else merged.push(sc);
  }
  return merged;
}

export type OptionsScenario = {
  /** The moments the plans' numbers refer to (lib/clips/moments.ts, `writingMoments`): a number becomes the moment's text. */
  moments?: string[];
  /** Target duration of an episode (brief): a WHOLE episode's screenplay is compared against it (deviation warning). */
  dureeCibleSecondes?: number | null;
  /** Prefix for the symbolic keys: a batch puts several episodes into ONE proposal, and their keys
   * ("scene-1"…) must not collide. */
  prefixeCle?: string;
  /** Display group imposed on all changes (batch: `ep-<id>`, one group per episode). */
  groupe?: string;
  /** Batch: an episode that ALREADY has content sees its changes flagged as an overwrite
   * (special review section, unticked). An empty skeleton overwrites nothing. */
  signalerEcrasement?: boolean;
  /** Number (among `moments`) of the moment the author marked as the film's strong moment: the CODE puts the temps fort on ONE clip showing it
   * (`planTempsFort`), the episode skill having no field for it. */
  momentTempsFort?: number | null;
};

/** The one clip of a whole-film screenplay that carries the marked strong moment: the first clip showing it, unless the screenwriter already marked a
 * clip, a clip of the episode is already a temps fort (set by hand or earlier: never a second one), or no clip shows the moment. Pure. */
function planTempsFort<P extends { moment?: number; tempsFort?: boolean }>(
  scenes: readonly { plans: readonly P[] }[],
  momentTempsFort: number | null | undefined,
  existants: readonly { creativite?: string | null }[] = [],
): P | null {
  if (!momentTempsFort) return null;
  const tous = scenes.flatMap((sc) => sc.plans);
  if (tous.some((p) => p.tempsFort === true) || existants.some((p) => p.creativite === CREATIVITE_TEMPS_FORT)) return null;
  return tous.find((p) => p.moment === momentTempsFort) ?? null;
}

/** Whole episode ("compléter / préparer l'épisode"): the episode, its scenes, its clips and their
 * descriptions (the dialogue is written there). What already exists (same title) is MODIFIED, the rest is created: never twice. The
 * new clips are added at the end of the episode, in the output's order. Nothing is deleted (a new screenplay that changes the titles ADDS its clips to those
 * that exist: the review says so). */
export function depuisScenarioEpisode(sortie: SortieScenarioEpisode, ep: EpisodeCourant, options: OptionsScenario = {}): ChangementBrut[] {
  const pref = options.prefixeCle ?? "";
  const g = (defaut: string) => options.groupe ?? defaut;
  const aDuContenu = ep.scenes.length > 0 || ep.plans.length > 0;
  const ecrase = (texte: string) => (options.signalerEcrasement && aDuContenu ? { ecrase: texte } : {});
  const changements: ChangementBrut[] = [];
  const inventions: Avertissement[] = (sortie.inventions ?? []).map((t) => ({ type: "invention", texte: t }));

  if (norme(sortie.episode.titre) !== norme(ep.titre) || sortie.episode.resume.trim() !== ep.resume.trim()) {
    changements.push({
      groupe: g("episodes"),
      cibleType: "episode",
      cibleRef: String(ep.id),
      libelle: `Épisode · ${sortie.episode.titre}`,
      operation: "modifier",
      apres: { titre: sortie.episode.titre, resume: sortie.episode.resume },
      ...ecrase("Le titre et le résumé actuels de l'épisode seront remplacés."),
    });
  }

  const momentOf = (p: { moment?: number }): { moment?: string } => {
    const text = options.moments?.[(p.moment ?? 0) - 1];
    return text ? { moment: text } : {};
  };

  let planCree = false;
  const scenes = mergeSameSetting(sortie.scenes, new Set(ep.scenes.map((s) => norme(s.titre))));
  const planFort = planTempsFort(scenes, options.momentTempsFort, ep.plans);
  const fort = (p: { tempsFort?: boolean }) => tempsFortDe(p === planFort ? { tempsFort: true } : p);
  for (const [i, sc] of scenes.entries()) {
    const existante = ep.scenes.find((s) => norme(s.titre) === norme(sc.titre));
    const cleScene = existante ? null : `${pref}scene-${i + 1}`;
    if (!existante) {
      changements.push({
        groupe: g("scenes"),
        cle: cleScene,
        cibleType: "scene",
        cibleRef: null,
        libelle: `Scène · ${sc.titre}`,
        operation: "creer",
        sousGroupe: sc.titre,
        apres: {
          titre: sc.titre,
          fonction: sc.fonction,
          episodeId: ep.id,
          ...(sc.ambiance?.trim() ? { ambiance: sc.ambiance.trim() } : {}),
          ...headingOf(sc),
        },
      });
    } else if (Object.keys(headingOf(sc)).length > 0) {
      // The scene already exists (created by the treatment): it receives its heading, nothing else changes.
      changements.push({
        groupe: g("scenes"),
        cibleType: "scene",
        cibleRef: String(existante.id),
        libelle: `Scène · ${existante.titre}`,
        operation: "modifier",
        sousGroupe: sc.titre,
        apres: { titre: existante.titre, ...headingOf(sc) },
      });
    }
    for (const [j, p] of sc.plans.entries()) {
      const dejaLa = ep.plans.find((x) => norme(x.titre) === norme(p.titre));
      const avert: Avertissement[] =
        !dejaLa && ep.plans.length > 0 && !planCree
          ? [{ type: "info", texte: `Cet épisode a déjà ${ep.plans.length} plan${ep.plans.length > 1 ? "s" : ""} : les plans nouveaux s'ajoutent à la fin, rien n'est supprimé.` }]
          : [];
      if (dejaLa) {
        changements.push({
          groupe: g("plans"),
          cibleType: "plan",
          cibleRef: dejaLa.uuid,
          libelle: `Plan · ${p.titre}`,
          operation: "modifier",
          sousGroupe: sc.titre,
          apres: { description: p.description, dureeGenerationSecondes: p.dureeSecondes, ...liaisonDe(p), ...fort(p), ...momentOf(p) },
          avertissements: avert,
          ...ecrase(`La description et la durée actuelles de « ${p.titre} » seront remplacées.`),
        });
      } else {
        planCree = true;
        const clePlan = `${pref}plan-${i + 1}-${j + 1}`;
        changements.push({
          groupe: g("plans"),
          cle: clePlan,
          cibleType: "plan",
          cibleRef: null,
          libelle: `Plan · ${p.titre}`,
          operation: "creer",
          position: { fin: true },
          sousGroupe: sc.titre,
          apres: {
            titre: p.titre,
            description: p.description,
            dureeGenerationSecondes: p.dureeSecondes,
            ...liaisonDe(p),
            ...fort(p),
            ...momentOf(p),
            episodeId: ep.id,
            ...(existante ? { sceneId: existante.id } : { sceneCle: cleScene }),
          },
          avertissements: avert,
        });
      }
    }
  }

  // The inventions and notes are attached to the first change (the review surfaces them).
  if (changements.length > 0) {
    const total = sortie.scenes.reduce((s, sc) => s + sc.plans.reduce((t, p) => t + (Number.isFinite(p.dureeSecondes) ? p.dureeSecondes : 0), 0), 0);
    const ecartDuree = avertissementDuree(total, options.dureeCibleSecondes);
    changements[0]!.avertissements = [
      ...(changements[0]!.avertissements ?? []),
      ...(ecartDuree ? [ecartDuree] : []),
      ...inventions,
      ...(sortie.notes?.trim() ? [{ type: "info" as const, texte: sortie.notes.trim() }] : []),
    ];
  }
  return changements;
}

// --- traitement-episode and scenariste-scene (step E: a feature film's screenplay, scene by scene) ---------------------

export type SortieTraitement = {
  scenes: {
    titre: string;
    fonction: string;
    ambiance?: string;
    intention: string;
    etatEntree: string;
    etatSortie: string;
    poids: number;
    momentsDeLAuteur?: string;
    moments?: string[];
  }[];
  inventions: string[];
  notes: string;
};

/** An episode's treatment becomes SCENES (creations, with their treatment): the durations in seconds are computed HERE from the weights, so that
 * their sum falls exactly on the target duration. A scene whose title already exists is left alone; two scenes with the same title are told apart (each scene's
 * screenplay finds its own by title). Pure, tested. */
export function depuisTraitement(
  sortie: SortieTraitement,
  ep: Pick<EpisodeCourant, "id" | "scenes">,
  options: { dureeEpisodeSecondes: number; prefixeCle?: string; groupe?: string },
): ChangementBrut[] {
  const pref = options.prefixeCle ?? "";
  const durees = repartirDureesScenes(sortie.scenes.map((s) => s.poids), options.dureeEpisodeSecondes);
  const pris = new Set(ep.scenes.map((s) => norme(s.titre)));
  const changements: ChangementBrut[] = [];
  for (const [i, sc] of sortie.scenes.entries()) {
    let titre = sc.titre.trim();
    for (let n = 2; pris.has(norme(titre)); n++) titre = `${sc.titre.trim()} (${n})`;
    pris.add(norme(titre));
    changements.push({
      groupe: options.groupe ?? "scenes",
      cle: `${pref}scene-${i + 1}`,
      cibleType: "scene",
      cibleRef: null,
      libelle: `Scène · ${titre}`,
      operation: "creer",
      sousGroupe: titre,
      apres: {
        titre,
        fonction: sc.fonction,
        episodeId: ep.id,
        ...(sc.ambiance?.trim() ? { ambiance: sc.ambiance.trim() } : {}),
        traitement: {
          intention: sc.intention,
          etatEntree: sc.etatEntree,
          etatSortie: sc.etatSortie,
          dureeCibleSecondes: durees[i]!,
          momentsDeLAuteur: sc.momentsDeLAuteur ?? "",
          ...(sc.moments?.length ? { moments: sc.moments } : {}),
        },
      },
      avertissements: i === 0 ? [...(sortie.inventions ?? []).map((t) => ({ type: "invention" as const, texte: t })), ...(sortie.notes?.trim() ? [{ type: "info" as const, texte: sortie.notes.trim() }] : [])] : [],
    });
  }
  return changements;
}

export type SortieScenarioScene = {
  lieu?: string;
  momentJournee?: string;
  plans: { moment?: number; titre: string; description?: string; deroulement?: { type: string; locuteur?: string; texte: string }[]; liaison?: string; dureeSecondes: number; tempsFort?: boolean }[];
  inventions: string[];
  notes: string;
};

/** The clips of ONE scene (created by the treatment): same changes as an episode screenplay restricted to this scene, whose durations are brought back to the
 * scene's target duration (`ajusterDureesScene`). Clips are compared only with the scene's own clips: a title reused elsewhere in the film does not
 * "modify" a clip of another scene. Pure, tested. */
export function depuisScenarioScene(
  sortie: SortieScenarioScene,
  ep: EpisodeCourant,
  scene: { id: number; titre: string; fonction: string; dureeCibleSecondes: number },
  options: { prefixeCle?: string; groupe?: string; moments?: string[] } = {},
): ChangementBrut[] {
  const durees = ajusterDureesScene(
    sortie.plans.map((p) => Number(p.dureeSecondes) || 0),
    scene.dureeCibleSecondes,
  );
  return depuisScenarioEpisode(
    {
      episode: { titre: ep.titre, resume: ep.resume },
      scenes: [{ titre: scene.titre, fonction: scene.fonction, ...headingOf(sortie), plans: mergeSceneLines(sortie).plans.map((p, i) => ({ ...p, description: p.description ?? "", dureeSecondes: durees[i]! })) }],
      inventions: sortie.inventions,
      notes: sortie.notes,
    },
    { ...ep, plans: ep.plans.filter((p) => p.sceneId === scene.id) },
    { ...options, dureeCibleSecondes: scene.dureeCibleSecondes },
  );
}

/** A single clip to insert at a position ("a cutaway clip after clip X"): the first
 * clip of the output's first scene, with its lines of dialogue. The scene is that of the reference clip. */
export function depuisPlanAInserer(
  sortie: SortieScenarioEpisode,
  cible: { episodeId: number; position: Position; sceneId: number | null },
): ChangementBrut[] {
  const p = sortie.scenes[0]?.plans[0];
  if (!p) return [];
  const info: Avertissement[] = [
    ...(sortie.inventions ?? []).map((t) => ({ type: "invention" as const, texte: t })),
    ...(sortie.notes?.trim() ? [{ type: "info" as const, texte: sortie.notes.trim() }] : []),
  ];
  return [
    {
      groupe: "plans",
      cle: "plan-insere",
      cibleType: "plan",
      cibleRef: null,
      libelle: `Plan · ${p.titre}`,
      operation: "creer",
      position: cible.position,
      apres: {
        titre: p.titre,
        description: p.description,
        dureeGenerationSecondes: p.dureeSecondes,
        ...liaisonDe(p),
        ...tempsFortDe(p),
        episodeId: cible.episodeId,
        ...(cible.sceneId != null ? { sceneId: cible.sceneId } : {}),
      },
      avertissements: info,
    },
  ];
}

/** A single SCENE to insert ("Nouvelle scène" between two scenes): the output's first scene, with its clips. The scene carries its place
 * (`apresSceneId` or `debut`); its clips join it by their key and sit in its block (the episode's order is grouped by scene). A
 * new scene has no treatment: it is written here in one piece, with its clips. Pure, tested. */
export function depuisSceneAInserer(
  sortie: SortieScenarioEpisode,
  cible: { episodeId: number; place: PlaceScene; titresPris?: string[] },
): ChangementBrut[] {
  const sc = sortie.scenes[0];
  if (!sc || sc.plans.length === 0) return [];
  const pris = new Set((cible.titresPris ?? []).map(norme));
  let titre = sc.titre.trim();
  for (let n = 2; pris.has(norme(titre)); n++) titre = `${sc.titre.trim()} (${n})`;
  const info: Avertissement[] = [
    ...(sortie.inventions ?? []).map((t) => ({ type: "invention" as const, texte: t })),
    ...(sortie.notes?.trim() ? [{ type: "info" as const, texte: sortie.notes.trim() }] : []),
  ];
  return [
    {
      groupe: "scenes",
      cle: "scene-inseree",
      cibleType: "scene",
      cibleRef: null,
      libelle: `Scène · ${titre}`,
      operation: "creer",
      sousGroupe: titre,
      apres: {
        titre,
        fonction: sc.fonction,
        episodeId: cible.episodeId,
        ...cible.place,
        ...(sc.ambiance?.trim() ? { ambiance: sc.ambiance.trim() } : {}),
        ...headingOf(sc),
      },
      avertissements: info,
    },
    ...sc.plans.map(
      (p, j): ChangementBrut => ({
        groupe: "plans",
        cle: `plan-insere-${j + 1}`,
        cibleType: "plan",
        cibleRef: null,
        libelle: `Plan · ${p.titre}`,
        operation: "creer",
        position: { fin: true },
        sousGroupe: titre,
        apres: {
          titre: p.titre,
          description: p.description,
          dureeGenerationSecondes: p.dureeSecondes,
          // The first clip of a new scene is a cut: no end state to carry over.
          ...liaisonDe(j === 0 ? { ...p, liaison: "coupe" } : p),
          ...tempsFortDe(p),
          episodeId: cible.episodeId,
          sceneCle: "scene-inseree",
        },
      }),
    ),
  ];
}

/** A single clip to correct (scope `plan`): its description and duration, from the output of the
 * `scenariste-episode` skill restricted to this clip. */
export function depuisCorrectionPlan(sortie: SortieScenarioEpisode, plan: { uuid: string; titre: string }): ChangementBrut[] {
  const p = sortie.scenes[0]?.plans[0];
  if (!p) return [];
  return [
    {
      groupe: "plans",
      cibleType: "plan",
      cibleRef: plan.uuid,
      libelle: `Plan · ${plan.titre}`,
      operation: "modifier",
      apres: { description: p.description, dureeGenerationSecondes: p.dureeSecondes, ...liaisonDe(p), ...tempsFortDe(p) },
      avertissements: [
        ...(sortie.inventions ?? []).map((t) => ({ type: "invention" as const, texte: t })),
      ],
    },
  ];
}

/** The codes of the character assets whose brief entry (the one whose id they keep) says the voice is a voice-over (thoughts, inner monologue):
 * its `voix` says so plainly. */
export function codesEnVoixOff(personnages: { id?: string; voix?: string }[], assets: { code: string; briefEntreeId: string | null }[]): Set<string> {
  const voixOff = /voix\s*off|pens[ée]e|monologue|int[ée]rieur|inner|voice-?over/i;
  const ids = new Set(personnages.filter((p) => typeof p.id === "string" && voixOff.test(p.voix ?? "")).map((p) => p.id));
  return new Set(assets.filter((a) => a.briefEntreeId && ids.has(a.briefEntreeId)).map((a) => a.code));
}

/** "PROP_lettre" (prop type) → suffix "lettre": the prefix the model wrote is removed, the final code
 * is rebuilt from the type (registry convention). */
export function suffixeDeCode(code: string): string {
  const prefixes = Object.values(PREFIXE_PAR_TYPE).sort((a, b) => b.length - a.length);
  const p = prefixes.find((x) => code.toUpperCase().startsWith(x)) ?? /^[A-Z]{2,6}_/.exec(code)?.[0]; // known prefix, or in capitals (ACC_…)
  return slugifyCode(p ? code.slice(p.length) : code);
}


// --- concept-artist, affiche variant (presentation poster of a project or an episode) ---------------

/** Same output as `SortiePromptAsset` (`remarques` as `{type, message}`); a remark as a plain string (old format) is still read. */
export type SortiePromptAffiche = {
  methode: "generation" | "edition";
  affiche: CompositionAffiche;
  remarques: (string | { type: string; message: string })[];
};

/** A poster's prompt: a change to the poster asset. The title line follows the CURRENT poster setting (the
 * "écrire le titre dans l'image" checkbox may have changed since the request). The method is "édition" when character images
 * were there at request time. */
export function depuisPromptAffiche(
  sortie: SortiePromptAffiche,
  asset: { id: number; promptGeneration: string | null; methodeGeneration: string | null },
  demande: { titre: string; nbImages: number },
): ChangementBrut[] {
  const methode = demande.nbImages > 0 ? "edition" : "generation";
  const apres: Record<string, unknown> = {
    promptGeneration: assemblerAffiche(sortie.affiche, { titre: demande.titre, titreDansImage: titreDansPrompt(asset.promptGeneration ?? "") }),
  };
  if (methode !== (asset.methodeGeneration ?? "generation")) apres.methodeGeneration = methode;
  const avertissements: Avertissement[] = [
    ...avertissementsRemarques((sortie.remarques ?? []).filter((r): r is { type: string; message: string } => typeof r !== "string")),
    ...(sortie.remarques ?? []).filter((r): r is string => typeof r === "string").map((texte) => ({ type: "info" as const, texte })),
  ];
  if (methode === "edition") avertissements.unshift({ type: "info", texte: "Les images des personnages sont les sources ; l'affiche est peinte au format 2:3 à partir de leur visage et de leur tenue : la fenêtre s'ouvre en mode « images »." });
  return [
    {
      groupe: "assets",
      cibleType: "asset",
      cibleRef: String(asset.id),
      libelle: `Affiche · ${demande.titre} · prompt de génération`,
      operation: "modifier",
      apres,
      avertissements,
    },
  ];
}
