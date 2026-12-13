import { chargerBriefPlan, type SurchargeBrief } from "../lib/h3ir/brief-clip";
import { guillemetsSaufTexteAffiche, type ResultatBrief } from "../lib/h3ir/brief";
import { SKILL_H3IR, type EntreeH3ir } from "../lib/h3ir/result";
import { executerSkill, type OptionsExecution } from "../lib/llm/execute";
import { defautsRetouche, messageRetouche, passagesChanges, SKILL_RETOUCHE, type DefautRetouche, type EntreeRetouche, type ResultatRetouche, type SortieRetouche } from "../lib/h3ir/retouch";
import { ORDRE_SECTIONS } from "../lib/clips/prompt";
import { CORPS_SANS_REFLEXION } from "../lib/llm/config";
import type { MessageLlm } from "../lib/llm/types";
import {
  defautsChefOperateur,
  entreeChefOperateur,
  messageChefOperateur,
  messageCorrection,
  sectionsPropres,
  SKILL_CHEF_OPERATEUR,
  type ContexteChefOperateur,
  type DefautChefOperateur,
  type ResultatChefOperateur,
  type SortieChefOperateur,
} from "../lib/h3ir/chef-operateur";
import { chargerContexteChefOperateur } from "../lib/h3ir/chef-operateur-db";

/** The « clip sheet » task (virtual skill `plan-h3ir`, historical name, no folder under agents/skills): launched by `traiterTacheLlm` in place of
 * `executerSkill`, under the same GPU lock as an ordinary LLM call:
 *  1. « partir de cet essai »: the attempt's prompt is retouched (skill `chef-operateur-retouche`); a « refonte » goes on to step 2;
 *  2. the clip's brief (lib/h3ir/brief-clip.ts): refused → the run fails with the reason, nothing is written;
 *  3. the director of photography (skill `chef-operateur`) writes the whole prompt.
 * The result is what is stored in `agent_runs.resultat`; the conversion into a sheet is done separately (worker/agents/postProcessing.ts,
 * lib/h3ir/conversion.ts). */

export { SKILL_H3IR };
export type { EntreeH3ir };

export type DepsH3ir = {
  executer?: typeof executerSkill;
  charger?: (
    projectId: number,
    planUuid: string,
    options: { shots?: number | null; creativity?: string | null },
    surcharge?: SurchargeBrief,
  ) => Promise<ResultatBrief | null>;
  /** The director of photography's context (lib/h3ir/chef-operateur-db.ts). */
  contexteChef?: (projectId: number, planUuid: string) => Promise<ContexteChefOperateur | null>;
};

export type OptionsH3ir = {
  modele: string;
  signal: AbortSignal;
  enregistrer?: OptionsExecution["enregistrer"];
  /** What the task is doing right now (« Traduction de l'intent… », « Compilation, essai 2/3… »), shown in place of the text stream. */
  surEtape?: (texte: string) => void;
};

export function lireEntreeH3ir(entree: unknown): EntreeH3ir {
  const e = entree as Partial<EntreeH3ir> | null;
  if (!e || typeof e.planUuid !== "string") throw new Error("Tâche de fiche de plan sans plan.");
  // « Itérer » decisions to compile in place of what is in the database (description, duration, references, clip settings): only when the task carries them.
  const description = typeof e.description === "string" && e.description.trim() ? e.description : null;
  const duree = typeof e.dureeSecondes === "number" && Number.isInteger(e.dureeSecondes) ? e.dureeSecondes : null;
  const codes = (v: unknown): string[] => (Array.isArray(v) ? v.filter((c): c is string => typeof c === "string" && !!c.trim()) : []);
  const references = e.references ? { ajouter: codes(e.references.ajouter), retirer: codes(e.references.retirer) } : null;
  const r = e.reglagesPlan;
  const reglagesPlan = r && typeof r.creativite === "string" ? { creativite: r.creativite } : null;
  const retouche = lireRetouche(e.retouche);
  return {
    planUuid: e.planUuid,
    shots: e.shots ?? null,
    creativity: e.creativity ?? null,
    ...(description ? { description } : {}),
    ...(duree != null ? { dureeSecondes: duree } : {}),
    ...(references && references.ajouter.length + references.retirer.length > 0 ? { references } : {}),
    ...(reglagesPlan ? { reglagesPlan } : {}),
    ...(retouche ? { retouche } : {}),
  };
}

function lireRetouche(v: unknown): EntreeRetouche | null {
  const r = v as Partial<EntreeRetouche> | null | undefined;
  if (!r || typeof r !== "object" || typeof r.consigne !== "string" || typeof r.numeroRendu !== "number" || !r.sections || typeof r.descriptionApres !== "string") return null;
  const sections = Object.fromEntries(ORDRE_SECTIONS.map((nom) => [nom, typeof r.sections![nom] === "string" ? r.sections![nom] : ""])) as EntreeRetouche["sections"];
  const repliques = Array.isArray(r.repliques) ? r.repliques.filter((x): x is { nom: string; texte: string } => !!x && typeof x.nom === "string" && typeof x.texte === "string") : [];
  return { numeroRendu: r.numeroRendu, consigne: r.consigne, sections, repliques, descriptionApres: r.descriptionApres, ...(typeof r.descriptionAvant === "string" && r.descriptionAvant.trim() ? { descriptionAvant: r.descriptionAvant } : {}) };
}

/** « Partir de cet essai »: the instruction is played on the attempt's prompt (skill `chef-operateur-retouche`). Two attempts (the second receives the defects of the first);
 * `refonte` when the skill judges that everything must be redone: the director of photography then takes over. A retouch that stays invalid fails with its defects: better to say so
 * than to rewrite silently and lose the render we start from. */
async function retoucherPrompt(
  e: EntreeRetouche,
  run: { projectId: number; planUuid: string },
  options: OptionsH3ir,
  executer: typeof executerSkill,
): Promise<{ resultat: ResultatRetouche; modele: string; usage: { entree: number; sortie: number } } | { refonte: string; usage: { entree: number; sortie: number } }> {
  let defauts: DefautRetouche[] = [];
  let precedente: string | null = null;
  const premier = messageRetouche(e);
  const usage = { entree: 0, sortie: 0 };
  for (let essai = 1; essai <= 2; essai++) {
    options.surEtape?.(essai === 1 ? `Retouche du prompt de l'essai n°${e.numeroRendu}…` : "Retouche du prompt : seconde tentative…");
    // The second attempt corrects its own answer (only the defects, in English), as for the director of photography.
    const message: MessageLlm[] = precedente == null
      ? [{ role: "user", content: premier }]
      : [{ role: "user", content: premier }, { role: "assistant", content: precedente }, { role: "user", content: messageCorrection(defauts) }];
    const r = await executer(SKILL_RETOUCHE, message, { projectId: run.projectId, modele: options.modele, temperature: 0.1, signal: options.signal, enregistrer: options.enregistrer });
    usage.entree += r.usage.entree;
    usage.sortie += r.usage.sortie;
    const sortie = r.json as SortieRetouche;
    if (sortie.refonte === true) return { refonte: String(sortie.raison ?? "").trim() || "la consigne demande de refaire le plan", usage };
    defauts = defautsRetouche(e.sections, sortie, e.repliques);
    precedente = JSON.stringify(r.json);
    if (defauts.length === 0) {
      // A straight quote is lettered on screen by H3: kept only for text shown on screen (the spoken lines `<d>` stay as checked).
      const sections = Object.fromEntries(ORDRE_SECTIONS.map((nom) => [nom, guillemetsSaufTexteAffiche(sortie.sections[nom])])) as SortieRetouche["sections"];
      return {
        resultat: {
          moteur: "retouche",
          planUuid: run.planUuid,
          depuisNumero: e.numeroRendu,
          sections,
          passages: passagesChanges(e.sections, sections),
          modifications: (sortie.modifications ?? []).filter((m) => typeof m === "string" && m.trim()),
          modeleRetouche: r.modele,
        },
        modele: r.modele,
        usage,
      };
    }
  }
  throw new Error(`La retouche du prompt de l'essai n°${e.numeroRendu} n'est pas valable : ${defauts.map((x) => x.fr).join(" ; ")}. Rien n'a été écrit.`);
}

export async function executerH3ir(
  run: { projectId: number | null; entree: unknown },
  options: OptionsH3ir,
  deps: DepsH3ir = {},
): Promise<{ json: ResultatRetouche | ResultatChefOperateur; modele: string; usage: { entree: number; sortie: number } }> {
  if (run.projectId == null) throw new Error("Tâche de fiche de plan sans projet.");
  const entree = lireEntreeH3ir(run.entree);
  const executer = deps.executer ?? executerSkill;
  const charger = deps.charger ?? chargerBriefPlan;

  // Starting from an attempt: we retouch its prompt. Only a « refonte » leaves room for the director of photography.
  let usageRetouche = { entree: 0, sortie: 0 };
  if (entree.retouche) {
    const r = await retoucherPrompt(entree.retouche, { projectId: run.projectId, planUuid: entree.planUuid }, options, executer);
    if ("resultat" in r) return { json: r.resultat, modele: r.modele, usage: r.usage };
    usageRetouche = r.usage;
    options.surEtape?.(`Le prompt de l'essai ne se retouche pas (${r.refonte}) : le chef opérateur reprend le plan.`);
  }

  options.surEtape?.("Préparation du brief…");
  const surcharge: SurchargeBrief | undefined =
    entree.description || entree.dureeSecondes != null || entree.references || entree.reglagesPlan
      ? {
          description: entree.description ?? null,
          dureeSecondes: entree.dureeSecondes ?? null,
          ...(entree.references ? { references: entree.references } : {}),
          ...(entree.reglagesPlan ? { reglages: entree.reglagesPlan } : {}),
        }
      : undefined;
  const r = await charger(run.projectId, entree.planUuid, { shots: entree.shots, creativity: entree.creativity }, surcharge);
  if (!r) throw new Error("Plan introuvable.");
  if (!r.brief) throw new Error(r.refus ?? "Le brief du plan est refusé.");
  const brief = r.brief;

  // The director of photography writes the whole prompt (ADR 0002; the Open H3 IR compiler was removed on 2026-12-12).
  const c = await ecrireAvecChefOperateur({ projectId: run.projectId, planUuid: entree.planUuid }, { ...r, brief }, options, executer, deps.contexteChef ?? chargerContexteChefOperateur);
  return { ...c, usage: { entree: c.usage.entree + usageRetouche.entree, sortie: c.usage.sortie + usageRetouche.sortie } };
}

/** The director of photography (skill `chef-operateur`): the whole prompt of the clip from its brief and context. Two attempts, the second receives the
 * defects of the first (facts only: sections, labels, lines, shot timing); still invalid, the task fails with them and nothing is written. */
async function ecrireAvecChefOperateur(
  run: { projectId: number; planUuid: string },
  r: ResultatBrief & { brief: NonNullable<ResultatBrief["brief"]> },
  options: OptionsH3ir,
  executer: typeof executerSkill,
  contexte: (projectId: number, planUuid: string) => Promise<ContexteChefOperateur | null>,
): Promise<{ json: ResultatChefOperateur; modele: string; usage: { entree: number; sortie: number } }> {
  const ctx = await contexte(run.projectId, run.planUuid);
  if (!ctx) throw new Error("Plan introuvable.");
  const { entree, images, ecartees } = entreeChefOperateur(r.brief, r.liens, ctx);
  if (images.length === 0) throw new Error("Le plan n'a aucune image de référence pour le chef opérateur.");
  const attendu = {
    nbImages: images.length,
    repliques: r.brief.dialogue.map((d) => ({ texte: d.text, locuteur: d.speaker ?? "voix off", langue: d.language })),
    dureeSecondes: r.brief.seconds,
    shots: r.brief.shots ?? null,
  };
  const usage = { entree: 0, sortie: 0 };
  const premier = messageChefOperateur(entree);
  let defauts: DefautChefOperateur[] = [];
  let precedente: string | null = null;
  for (let essai = 1; essai <= 2; essai++) {
    options.surEtape?.(essai === 1 ? "Le chef opérateur met le plan en scène…" : "Le chef opérateur corrige son prompt…");
    // The second attempt is a correction, not a rewrite: it reads its own answer then only the defects, and does not reason again (the staging
    // is done; a rewrite from scratch used to break what was right, 2026-12-13: pictures dropped while fixing a speaker ID).
    const message: MessageLlm[] = precedente == null
      ? [{ role: "user", content: premier }]
      : [{ role: "user", content: premier }, { role: "assistant", content: precedente }, { role: "user", content: messageCorrection(defauts) }];
    const res = await executer(SKILL_CHEF_OPERATEUR, message, {
      projectId: run.projectId,
      modele: options.modele,
      signal: options.signal,
      enregistrer: options.enregistrer,
      ...(precedente == null ? {} : { corps: CORPS_SANS_REFLEXION }),
    });
    usage.entree += res.usage.entree;
    usage.sortie += res.usage.sortie;
    const sortie = res.json as SortieChefOperateur;
    defauts = defautsChefOperateur(sortie, attendu);
    precedente = JSON.stringify(res.json);
    if (defauts.length === 0) {
      return {
        json: {
          moteur: "chef-operateur",
          planUuid: run.planUuid,
          sections: sectionsPropres(sortie.sections),
          notes: (sortie.notes ?? []).filter((n) => typeof n === "string" && n.trim()).slice(0, 3),
          images,
          avertissements: [...r.avertissements, ...ecartees],
          entree,
          essais: essai,
          modeleChef: res.modele,
        },
        modele: res.modele,
        usage,
      };
    }
  }
  throw new Error(`Le prompt du chef opérateur n'est pas valable : ${defauts.map((x) => x.fr).join(" ; ")}. Rien n'a été écrit.`);
}
