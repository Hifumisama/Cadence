import { bornesDuree } from "./conversion";
import { aUnEtatDeFin, recitDe } from "../clips/intent";

/** Checks the total duration of an episode screenplay (skill `scenariste-episode`). The model does not add up reliably
 * (×2 discrepancies found in testing): it is the code that counts, and that sends back the exact total. A single re-prompt
 * (see lib/llm/checks.ts); if the gap persists, the review's duration warning takes over. */

type SortieScenario = { scenes?: { plans?: { dureeSecondes?: number }[] }[] };

export function dureeTotaleScenario(sortie: SortieScenario): { secondes: number; nbPlans: number } {
  let secondes = 0;
  let nbPlans = 0;
  for (const scene of sortie.scenes ?? []) {
    for (const plan of scene.plans ?? []) {
      secondes += Number(plan.dureeSecondes) || 0;
      nbPlans++;
    }
  }
  return { secondes, nbPlans };
}

/** Duration errors: empty if the total is within tolerance (or if there is no target). Pure. */
export function controlerDureeScenario(sortie: SortieScenario, cibleSecondes: number | null | undefined): string[] {
  if (!cibleSecondes || cibleSecondes <= 0) return [];
  const { secondes, nbPlans } = dureeTotaleScenario(sortie);
  if (nbPlans === 0) return [];
  const { bas, haut } = bornesDuree(cibleSecondes);
  if (secondes >= bas && secondes <= haut) return [];
  const moyenne = secondes / nbPlans;
  const consigne =
    secondes > haut
      ? `Trop long de ${secondes - haut} s au moins : fusionne les plans consécutifs d'une même unité d'action (même lieu, même moment) ou retire ce qui ne sert pas l'arc.`
      : `Trop court de ${bas - secondes} s au moins : ajoute les moments que l'arc réclame, ou donne plus de durée aux plans qui portent l'enjeu.`;
  return [
    `Durée totale : tes ${nbPlans} plans font ${secondes} s (${moyenne.toFixed(1)} s en moyenne), pour ${cibleSecondes} s visées au brief : le total doit tenir entre ${bas} et ${haut} s. ${consigne} Recompte avant de rendre.`,
  ];
}

/** Structure required by the skill: each description has a STORY (not only lines of dialogue) and no longer has an "État en fin de plan" line
 * (removed on 2026-11-08: a `suite` extends the previous render through its latent; the clip's end is read in its last moment). A gap is
 * an ERROR, hence a re-prompt to the model. No layout rule: it varies with each scene. Pure. */
export function controlerStructureScenario(sortie: { scenes?: { titre?: string; plans?: { titre?: string; description?: string }[] }[] }): string[] {
  const erreurs: string[] = [];
  for (const scene of sortie.scenes ?? []) {
    for (const plan of scene.plans ?? []) {
      const description = plan.description ?? "";
      const nom = `Le plan « ${plan.titre ?? "?"} »`;
      if (aUnEtatDeFin(description)) {
        erreurs.push(`${nom} : n'écris pas de ligne « État en fin de plan : … ». Raconte plutôt la fin du plan dans son dernier temps (qui est où, en train de faire quoi, par rapport aux repères du lieu), dans le récit.`);
      }
      if (!recitDe(description)) {
        erreurs.push(`${nom} : sa description n'a pas de récit. Dis ce qui se passe, dans l'ordre (le début, les gestes, ce qui change, la fin), puis les répliques.`);
      }
    }
  }
  return erreurs;
}

/** Each plan names the moment it shows (its number among the `count` moments given), every moment is shown, in order. Pure. */
export function controlerMoments(plans: { titre?: string; moment?: unknown }[], count: number): string[] {
  if (count === 0 || plans.length === 0) return [];
  const erreurs: string[] = [];
  const montres = new Set<number>();
  let dernier = 0;
  for (const plan of plans) {
    const n = plan.moment;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > count) {
      erreurs.push(`Le plan « ${plan.titre ?? "?"} » : donne \`moment\`, le numéro (de 1 à ${count}) du moment qu'il montre.`);
      continue;
    }
    if (n < dernier) erreurs.push(`Le plan « ${plan.titre ?? "?"} » montre le moment ${n} après le moment ${dernier} : les plans suivent l'ordre des moments.`);
    dernier = Math.max(dernier, n);
    montres.add(n);
  }
  const absents = Array.from({ length: count }, (_, i) => i + 1).filter((n) => !montres.has(n));
  if (absents.length) erreurs.push(`Aucun plan ne porte le${absents.length > 1 ? "s moments" : " moment"} ${absents.join(", ")} : chaque moment a au moins un plan à lui, dans l'ordre.`);
  return erreurs;
}

/** Comparable form of a treatment state: case, spaces and final punctuation ignored. */
const formeEtat = (s: string | null | undefined) =>
  (s ?? "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[\s.…;,!]+$/, "")
    .trim();

/** The first plan's `liaison` of a scene (skill `scenariste-scene`, bug S4 of project 259). The treatment COPIES the previous scene's `etatSortie`
 * into `etatEntree` when the story goes on without a break (traitement-episode, rule 4): only that exact copy (normalised) is taken as « same place,
 * same moment », never a resemblance. Then a first plan in `coupe` is an error; and without a previous scene, a `suite` is one. Pure. */
export function controlerLiaisonPremierPlan(
  entree: { scene?: { etatEntree?: string } | null; scenePrecedente?: { etatSortie?: string } | null },
  sortie: { plans?: { titre?: string; liaison?: string }[] },
): string[] {
  const premier = sortie.plans?.[0];
  if (!premier) return [];
  const nom = `Le premier plan « ${premier.titre ?? "?"} »`;
  if (!entree.scenePrecedente) {
    return premier.liaison === "suite" ? [`${nom} : il n'y a pas de scène précédente, sa liaison est donc « coupe ».`] : [];
  }
  const debut = formeEtat(entree.scene?.etatEntree);
  const enContinuite = debut !== "" && debut === formeEtat(entree.scenePrecedente.etatSortie);
  if (enContinuite && premier.liaison === "coupe") {
    return [
      `${nom} : la scène commence là où la précédente s'arrête (son état d'entrée est l'état de sortie de la scène précédente : même lieu, même moment), sa liaison est donc « suite », et sa description commence directement sur le premier temps, sans redonner les positions.`,
    ];
  }
  return [];
}

/** `scenariste-scene` writes a plan as a screenplay: actions and lines in order, each line in a box of its own (written inside a free text, the model
 * dropped lines in one draw out of three). They become the description, one per line, a line of speech as `NOM : « texte »`, the only form the rest
 * of the app reads. An output without the list is left as it is. Pure. */
export function mergeSceneLines<P extends { description?: string; deroulement?: { type?: string; locuteur?: string; texte?: string }[] }, S extends { plans?: P[] }>(sortie: S): S {
  return {
    ...sortie,
    plans: sortie.plans?.map(({ deroulement, ...plan }) => {
      if (!deroulement) return plan;
      const lines = deroulement.map((e) => {
        const text = (e.texte ?? "").replace(/\s*\n\s*/g, " ").trim();
        if (e.type !== "replique" || !text) return text;
        // Quotes the model may have added around the text, and colons or quotes in the name, would break the line's pattern.
        const raw = (e.locuteur ?? "").replace(/[:«»\n]/g, " ").trim() || "voix off";
        // The model sometimes gives a registry code (`le_maitre`): read as a name, it still matches its character.
        const name = raw.includes("_") ? raw.replace(/^CHAR_/, "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : raw;
        return `${name} : « ${text.replace(/^[\s«"“]+|[\s»"”]+$/g, "")} »`;
      });
      return { ...plan, description: lines.filter(Boolean).join("\n") };
    }),
  } as S;
}

/** `mergeSceneLines` over the scenes of a `scenariste-episode` output. Pure. */
export function mergeEpisodeLines<S>(sortie: S): S {
  const s = sortie as { scenes?: { plans?: { description?: string }[] }[] };
  return { ...s, scenes: s.scenes?.map((scene) => mergeSceneLines(scene)) } as S;
}

/** Comparable form of a spoken line: apostrophes and spaces unified (the model retypes both). */
const lineForm = (s: string) => s.normalize("NFC").replace(/’/g, "'").replace(/\s+/g, " ").trim();

/** Lines the author quoted for this scene that no plan carries (the short skill drops them in some draws). A quote counts as a line when it is a
 * sentence (several words, ending in . ! ? …), so that a quoted name or sound is left alone. `parolesDeLAuteur` covers the whole film: it is
 * read only when the episode has a single scene. Pure. */
export function controlerRepliquesDeLAuteur(
  entree: { parolesDeLAuteur?: string[]; traitementEpisode?: unknown[]; scene?: { momentsDeLAuteur?: string } | null },
  sortie: { plans?: { description?: string }[] },
): string[] {
  const sources = [entree.scene?.momentsDeLAuteur ?? "", ...(entree.traitementEpisode?.length === 1 ? (entree.parolesDeLAuteur ?? []) : [])];
  const quoted = sources.flatMap((s) => [...s.matchAll(/[«“"]([^«»“”"]+)[»”"]/g)].map((m) => lineForm(m[1]!)));
  const written = lineForm((sortie.plans ?? []).map((p) => p.description ?? "").join(" "));
  return [...new Set(quoted)]
    .filter((q) => q.includes(" ") && /[.!?…]$/.test(q) && !written.includes(q))
    .map((q) => `La réplique de l'auteur « ${q} » ne figure dans aucun plan : ajoute-la mot pour mot, avec son locuteur, dans le plan où elle est dite.`);
}
