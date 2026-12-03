import { controlerDureeScenario, controlerLiaisonPremierPlan, controlerStructureScenario } from "../agents/screenplay-checks";
import { controlSequenceOutput, readSequenceInput } from "../form/sequence-checks";
import { SKILL_FORM_SEQUENCE } from "../form/sequence-request";
import { SKILL_FORM_CAST, controlCastOutput } from "../form/cast-request";
import { controlerTraitement } from "../agents/treatment";
import { constatsImmobilite, nomsPersonnagesDeLEntree } from "../agents/stillness";
import { immobiliteDansNotes } from "../agents/sheet";
import { contexteDepuisEntree, controlerSortieIterationPlan, type SortieIterationPlan } from "../agents/iteration-clip";
import { problemesDeRelecture, type EntreeRelecture, type SortieRelecture } from "../agents/review";
import {
  contexteReferencesDepuisEntree,
  controlerDescriptionsImmobiles,
  controlerPersonnagesNommes,
  controlerReferences,
  nomsPersonnagesDuBrief,
  type SortieInventaire,
} from "../agents/inventory";
import { corrigerCodesReferencesPlan, problemesReferencesPlan, SKILL_REFERENCES_PLAN, type EntreeSkillReferencesPlan, type SortieReferencesPlan } from "../agents/references-clip";

/** SEMANTIC checks of a skill, applied to an output that already respects the schema: what the
 * schema cannot express (an asset code copied wrongly, a timecode going backwards…). If it finds some,
 * the executor sends the model back ONCE with the list; if the defect persists, the output is kept and
 * its problems will appear in the review (never silently repaired JSON). Only CONTRACT ERRORS trigger
 * a resend; warnings are read in the review. */
export type Controleur = (json: unknown) => string[];

export function controleurPourSkill(skill: string, entree: unknown): Controleur | undefined {
  if (skill === SKILL_REFERENCES_PLAN) {
    // Known codes (a misquoted linking word is matched first), no sound or voice, 6 images and 2 missing at most, a missing one that does not duplicate the existing one.
    const e = (entree ?? {}) as EntreeSkillReferencesPlan;
    if (!Array.isArray(e.candidats)) return undefined;
    const ctx: EntreeSkillReferencesPlan = { ...e, assetsProposesParLeLot: e.assetsProposesParLeLot ?? [] };
    const codes = [...ctx.candidats.map((c) => c.code), ...ctx.assetsProposesParLeLot.map((a) => a.code)];
    return (json) => problemesReferencesPlan(corrigerCodesReferencesPlan(json as SortieReferencesPlan, codes).sortie, ctx);
  }
  if (skill === SKILL_FORM_SEQUENCE) {
    // Boundaries, durations, known names, stillness and repeats (lib/form/sequence-checks.ts); the same are shown on the screen.
    const input = readSequenceInput(entree);
    return input ? (json) => controlSequenceOutput(json, input) : undefined;
  }
  if (skill === SKILL_FORM_CAST) {
    // A card whose fields contradict each other or another card (lib/form/cast-checks.ts); the same is said under the card.
    return controlCastOutput(entree);
  }
  if (skill === "iteration-plan") {
    // The input is the one the worker sends (text, actual duration included), never the contact sheet of images.
    const ctx = contexteDepuisEntree(entree);
    return (json) =>
      controlerSortieIterationPlan(json as SortieIterationPlan, ctx)
        .filter((p) => p.niveau === "erreur")
        .map((p) => p.message);
  }
  if (skill === "relecture-scenario") {
    // Minimal corrections, without a pointer to another clip, that keep the story, the author's words and the duration: one defect = one resend.
    const e = (entree ?? {}) as EntreeRelecture & { mode?: string };
    if (!Array.isArray(e.plans)) return undefined;
    if (e.mode === "signalements_seuls") {
      const handles = new Set(e.plans.map(({ plan }) => plan));
      return (json) => {
        const { constats, corrections } = json as SortieRelecture;
        const unknown = (constats ?? []).flatMap(({ plans }) => plans.filter((plan) => !handles.has(plan)));
        return [
          ...(corrections?.length ? ["La relecture du formulaire demande des constats seuls : renvoie corrections: []."] : []),
          ...(unknown.length ? [`Références inconnues dans les constats : ${[...new Set(unknown)].join(", ")}.`] : []),
        ];
      };
    }
    return (json) => problemesDeRelecture(json as SortieRelecture, e).map((x) => x.message);
  }
  if (skill === "inventaire-assets") {
    // Each clip's references (2026-11-09): known codes (registry, assets already proposed, assets of the answer), no sound, 6 images at most,
    // one entry per clip. What the code fixes alone (duplicate, second set, second face, uncited keyframe) is only a warning.
    // Also (2026-11-17, project 259): no stillness or pose word in a description, and a character named by a plan's intention is in its references.
    return (json) => {
      const sortie = json as SortieInventaire;
      const ctx = contexteReferencesDepuisEntree(entree, sortie);
      return [
        ...controlerReferences(sortie, ctx)
          .problemes.filter((p) => p.niveau === "erreur")
          .map((p) => p.message),
        ...controlerDescriptionsImmobiles(sortie),
        ...controlerPersonnagesNommes(sortie, { ...ctx, nomsDuBrief: nomsPersonnagesDuBrief(entree) }),
      ];
    };
  }
  if (skill === "notes-entretien") {
    // Stillness written as a character's quality or as a moment (project 259): the screenplay obeys it and the film stands still.
    return (json) => immobiliteDansNotes(json);
  }
  if (skill === "traitement-episode") {
    const e = (entree ?? {}) as { nombreDeScenes?: { min: number; max: number }; briefExtrait?: { moments?: unknown } | null };
    if (!e.nombreDeScenes) return undefined;
    const moments = Array.isArray(e.briefExtrait?.moments) ? e.briefExtrait.moments.length : 0;
    return (json) => controlerTraitement(json as Parameters<typeof controlerTraitement>[0], e.nombreDeScenes!, moments);
  }
  if (skill === "scenario-scene") {
    // Durations are brought back to the target by the code (ajusterDureesScene): only the structure of the descriptions is checked, as for an episode,
    // plus the plans where nothing moves (still character, empty set, duplicated sentences: lib/agents/stillness.ts, project 259). One resend only:
    // if they persist, the review receives the same findings as signals (`signalements`, context.ts).
    // And the first plan's liaison against the treatment (a scene whose entry state copies the previous exit state continues it).
    const noms = nomsPersonnagesDeLEntree(entree);
    const e = (entree ?? {}) as Parameters<typeof controlerLiaisonPremierPlan>[0];
    return (json) => {
      const sortie = json as { plans?: { titre?: string; description?: string; liaison?: string; tempsFort?: boolean }[] };
      const plans = sortie.plans;
      const nbTempsFort = (plans ?? []).filter((p) => p.tempsFort === true).length;
      return [
        ...(nbTempsFort > 1 ? [`Un seul plan de la scène porte le temps fort (tempsFort: true), pas ${nbTempsFort} : le temps fort tient dans un seul plan.`] : []),
        ...controlerStructureScenario({ scenes: [{ plans }] }),
        ...controlerLiaisonPremierPlan(e, sortie),
        ...constatsImmobilite((plans ?? []).map((p) => ({ plan: `Le plan « ${p.titre ?? "?"} »`, description: p.description ?? "" })), noms).map((c) => c.message),
      ];
    };
  }
  if (skill === "scenario-episode") {
    // Only a WHOLE episode screenplay is compared to the target duration (a clip to insert or correct is only a piece of it).
    const e = (entree ?? {}) as { portee?: { type?: string }; briefExtrait?: { dureeEpisodeSecondes?: number } | null; plansExistants?: unknown[] };
    if (e.portee?.type !== "episode" || (e.plansExistants?.length ?? 0) > 0) return undefined;
    const cible = e.briefExtrait?.dureeEpisodeSecondes;
    return (json) => [
      ...controlerStructureScenario(json as Parameters<typeof controlerStructureScenario>[0]),
      ...controlerDureeScenario(json as Parameters<typeof controlerDureeScenario>[0], cible),
    ];
  }
  return undefined;
}
