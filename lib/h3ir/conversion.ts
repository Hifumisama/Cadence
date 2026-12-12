import type { ChangementBrut } from "../agents/changes";
import type { ApresFiche, RefFiche } from "../agents/sheets";
import type { Avertissement } from "../agents/types";
import { ORDRE_SECTIONS } from "../clips/prompt";
import type { ResultatRetouche } from "./retouch";
import type { ResultatChefOperateur } from "./chef-operateur";

/** From the result of the clip sheet task (`agent_runs.resultat`: director of photography or retouch) to the `fiche` change of a proposal (same shape as
 * `depuisFichePlan`, lib/agents/conversion.ts). Pure, tested. A prompt without a summary or detailed description is BLOCKED. `moteur: "h3ir"` (historical
 * name of the flag): the sheet applier keeps the old prompt in the history. */

const SECTIONS_OBLIGATOIRES = ["summary", "detailed_description"] as const;

/** Opens the detailed description with the style signature (lib/styles/signature.ts). Never twice. */
export function avecSignature(description: string, phrase: string | undefined): string {
  if (!phrase || !description || description.includes(phrase)) return description;
  return `${phrase}\n${description}`;
}

/** From the result of a prompt RETOUCH (« partir de cet essai », skill `chef-operateur-retouche`) to the `fiche` change: the six sections of the retouched attempt, nothing
 * else. The clip's references do not move (no `refs`: « absent field = we do not touch it »), the sheet check verifies at application that the prompt
 * cites images that exist. `moteur: "h3ir"`: the old prompt stays in the history and the new one goes in. */
export function depuisRetouche(res: ResultatRetouche, plan: { uuid: string; titre: string }, options: { groupe?: string; sousGroupe?: string | null } = {}): ChangementBrut[] {
  const avertissements: Avertissement[] = [];
  avertissements.push({
    type: "info",
    texte: `Prompt de l'essai n°${res.depuisNumero} retouché, sans recompilation${res.modifications.length ? ` : ${res.modifications.join(" ; ")}` : ""}. L'ancien prompt reste dans l'historique du prompt.`,
  });
  const sections: Record<string, string> = {};
  for (const nom of ORDRE_SECTIONS) sections[nom] = (res.sections[nom] ?? "").trim();
  for (const nom of SECTIONS_OBLIGATOIRES) {
    if (!sections[nom]) avertissements.push({ type: "bloque_controle", texte: `Le prompt retouché n'a pas de section « ${nom} » : la fiche n'est pas écrite.` });
  }
  const fiche: ApresFiche = { sections, passages: res.passages, moteur: "h3ir" };
  return [
    {
      groupe: options.groupe ?? "fiches",
      cibleType: "fiche",
      cibleRef: plan.uuid,
      libelle: `Fiche de plan · ${plan.titre} (prompt de l'essai n°${res.depuisNumero} retouché)`,
      operation: "modifier",
      sousGroupe: options.sousGroupe ?? null,
      apres: fiche,
      avertissements,
    },
  ];
}

/** From the result of the director of photography (skill `chef-operateur`, ADR 0002) to the `fiche` change: its six sections, the style signature at the head
 * of the detailed description (as for a compilation), and the clip's references REWRITTEN in the `<Picture N>` order the skill was given (the brief's order:
 * those who speak first). `moteur: "h3ir"`, like a retouch: the old prompt stays in the history and the film's score replaces the music section. */
export function depuisChefOperateur(
  res: ResultatChefOperateur,
  plan: { uuid: string; titre: string },
  options: { groupe?: string; sousGroupe?: string | null; signature?: string } = {},
): ChangementBrut[] {
  const avertissements: Avertissement[] = [];
  avertissements.push({
    type: "info",
    texte: `Mise en scène écrite par le chef opérateur (${res.modeleChef}${res.essais > 1 ? `, ${res.essais} essais` : ""}). L'ancien prompt reste dans l'historique du prompt.`,
  });
  for (const a of res.avertissements) avertissements.push({ type: "alerte_controle", texte: a });
  for (const n of res.notes) avertissements.push({ type: "info", texte: `Chef opérateur : ${n}` });

  const sections: Record<string, string> = {};
  for (const nom of ORDRE_SECTIONS) sections[nom] = (res.sections[nom] ?? "").trim();
  for (const nom of SECTIONS_OBLIGATOIRES) {
    if (!sections[nom]) avertissements.push({ type: "bloque_controle", texte: `Le prompt du chef opérateur n'a pas de section « ${nom} » : la fiche n'est pas écrite.` });
  }
  sections.detailed_description = avecSignature(sections.detailed_description ?? "", options.signature);

  const refs: RefFiche[] = res.images.filter((i) => i.code).map((i) => ({ type: "picture", slot: i.slot, asset: i.code, role: i.role, retention: null }));
  if (refs.length === 0) avertissements.push({ type: "bloque_controle", texte: "Le plan n'a aucune image de référence : la fiche n'est pas écrite." });

  const fiche: ApresFiche = { sections, refs, moteur: "h3ir" };
  return [
    {
      groupe: options.groupe ?? "fiches",
      cibleType: "fiche",
      cibleRef: plan.uuid,
      libelle: `Fiche de plan · ${plan.titre} (chef opérateur)`,
      operation: "modifier",
      sousGroupe: options.sousGroupe ?? null,
      apres: fiche,
      avertissements,
    },
  ];
}
