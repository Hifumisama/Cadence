import { controlerDureeScenario, controlerLiaisonPremierPlan, controlerMoments, controlerRepliquesDeLAuteur, controlerStructureScenario, mergeEpisodeLines, mergeSceneLines } from "../agents/screenplay-checks";
import { writingMoments } from "../clips/moments";
import { controlerTraitement } from "../agents/treatment";
import { constatsImmobilite, nomsPersonnagesDeLEntree } from "../agents/stillness";
import { delegatedLooksLeftBlank, immobiliteDansNotes } from "../agents/sheet";
import { normaliseSheetCard } from "../agents/sheet-card";
import { readTurnCard, type SheetTurn } from "../agents/sheet-flow";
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

export function controleurPourSkill(skill: string, entree: unknown, options?: unknown): Controleur | undefined {
  if (skill === SKILL_REFERENCES_PLAN) {
    // Known codes (a misquoted linking word is matched first), no sound or voice, 6 images and 2 missing at most, a missing one that does not duplicate the existing one.
    const e = (entree ?? {}) as EntreeSkillReferencesPlan;
    if (!Array.isArray(e.candidats)) return undefined;
    const ctx: EntreeSkillReferencesPlan = { ...e, assetsProposesParLeLot: e.assetsProposesParLeLot ?? [] };
    const codes = [...ctx.candidats.map((c) => c.code), ...ctx.assetsProposesParLeLot.map((a) => a.code)];
    return (json) => problemesReferencesPlan(corrigerCodesReferencesPlan(json as SortieReferencesPlan, codes).sortie, ctx);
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
    const e = (entree ?? {}) as EntreeRelecture;
    if (!Array.isArray(e.plans)) return undefined;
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
  if (skill === "conversation-agent") {
    // The mini sheet card: missing when the turn calls for one, on another subject, or with nothing that could be validated: one resend.
    // `sheetTurn` travels with the task (worker/agents/postProcessing.ts); null under a change card, where any sheet card is dropped.
    const turn = (options as { sheetTurn?: SheetTurn | null } | null | undefined)?.sheetTurn;
    if (turn === null) return undefined;
    return (json) => {
      const card = (json as { carteFiche?: unknown }).carteFiche;
      if (!turn) return card && !normaliseSheetCard(card) ? ["La carte « carteFiche » est inexploitable : reprends-la avec tous ses champs."] : [];
      const { problem } = readTurnCard(card, turn);
      return problem ? [problem] : [];
    };
  }
  if (skill === "notes-entretien") {
    // Stillness written as a character's quality or as a moment (project 259): the screenplay obeys it and the film stands still.
    // And an outfit or a set left to the agent comes out with its colours and materials, else it is asked again.
    return (json) => [...immobiliteDansNotes(json), ...delegatedLooksLeftBlank(json, entree)];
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
      const sortie = mergeSceneLines(json as { plans?: { titre?: string; description?: string; liaison?: string; tempsFort?: boolean }[] });
      const plans = sortie.plans;
      const nbTempsFort = (plans ?? []).filter((p) => p.tempsFort === true).length;
      return [
        ...(nbTempsFort > 1 ? [`Un seul plan de la scène porte le temps fort (tempsFort: true), pas ${nbTempsFort} : le temps fort tient dans un seul plan.`] : []),
        ...controlerStructureScenario({ scenes: [{ plans }] }),
        ...controlerLiaisonPremierPlan(e, sortie),
        ...controlerMoments(plans ?? [], writingMoments(entree).length),
        ...controlerRepliquesDeLAuteur((entree ?? {}) as Parameters<typeof controlerRepliquesDeLAuteur>[0], sortie),
        ...constatsImmobilite((plans ?? []).map((p) => ({ plan: `Le plan « ${p.titre ?? "?"} »`, description: p.description ?? "" })), noms).map((c) => c.message),
      ];
    };
  }
  if (skill === "scenario-episode") {
    // Only a WHOLE episode screenplay is compared to the target duration (a clip to insert or correct is only a piece of it).
    const e = (entree ?? {}) as { portee?: { type?: string }; briefExtrait?: { dureeEpisodeSecondes?: number } | null; plansExistants?: unknown[] };
    if (e.portee?.type !== "episode" || (e.plansExistants?.length ?? 0) > 0) return undefined;
    const cible = e.briefExtrait?.dureeEpisodeSecondes;
    return (json) => {
      const sortie = mergeEpisodeLines(json as NonNullable<Parameters<typeof controlerStructureScenario>[0]> & { scenes?: { plans?: { description?: string }[] }[] });
      return [
        ...controlerStructureScenario(sortie),
        ...controlerDureeScenario(sortie as Parameters<typeof controlerDureeScenario>[0], cible),
        ...controlerMoments((sortie.scenes ?? []).flatMap((sc) => (sc.plans ?? []) as { titre?: string; moment?: unknown }[]), writingMoments(entree).length),
        // The whole film is this one call: every line the author quoted must be in it.
        ...controlerRepliquesDeLAuteur(
          { ...(entree as Parameters<typeof controlerRepliquesDeLAuteur>[0]), traitementEpisode: [null] },
          { plans: (sortie.scenes ?? []).flatMap((sc) => sc.plans ?? []) },
        ),
      ];
    };
  }
  return undefined;
}
