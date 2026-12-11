import type { ChangementBrut } from "../agents/changes";
import type { ApresFiche, RefFiche } from "../agents/sheets";
import type { Avertissement } from "../agents/types";
import { ORDRE_SECTIONS } from "../clips/prompt";
import type { ResultatH3ir } from "./result";
import type { ResultatRetouche } from "./retouch";
import type { ResultatChefOperateur } from "./chef-operateur";

/** From the result of the Open H3 IR task (`agent_runs.resultat`) to the `fiche` change of a proposal (same shape as `depuisFichePlan`,
 * lib/agents/conversion.ts). Pure, tested. Step 4 of the project (docs/PLAN_INTEGRATION_OPEN_H3_IR.md).
 *
 * - `sections`: the compiler's, which already carry the six names of the H3 format; a prompt without a summary or detailed description is BLOCKED.
 * - `refs`: the manifest (label `<Picture N>` / `<Audio N>` → slot; fingerprint → path → asset). A voice becomes an audio reference whose asset
 *   is the CHARACTER (its master). A reference video is not written into a sheet: it is flagged.
 * - neither duration nor description: the clip keeps its own (the compiler's effective duration is only the render's image grid: 8 s stay 8,000 s, 6 s give 6,583 s; lib/renders/image-grid.ts).
 * - `moteur: "h3ir"`: the sheet applier then keeps the old prompt in the history and records the new one as « compilation ». */

const SECTIONS_OBLIGATOIRES = ["summary", "detailed_description"] as const;
const LABEL = /(Picture|Audio|Video)\s*(\d+)/i;

/** Opens the detailed description with the style signature (lib/styles/signature.ts): Open H3 IR receives no style clause. Never twice. */
export function avecSignature(description: string, phrase: string | undefined): string {
  if (!phrase || !description || description.includes(phrase)) return description;
  return `${phrase}\n${description}`;
}

export function depuisCompilationH3ir(
  res: ResultatH3ir,
  plan: { uuid: string; titre: string },
  options: { groupe?: string; sousGroupe?: string | null; signature?: string } = {},
): ChangementBrut[] {
  const avertissements: Avertissement[] = [];
  const ajouter = (type: Avertissement["type"], texte: string) => avertissements.push({ type, texte });

  const c = res.compilation;
  const essais = res.tentatives.length;
  ajouter(
    "info",
    `Compilée par Open H3 IR (${c.source ?? "source inconnue"}, essai ${essais}, seed ${res.seedUtilisee}) à partir d'un intent traduit en anglais. L'ancien prompt reste dans l'historique du prompt.`,
  );
  for (const a of res.avertissements) ajouter("alerte_controle", a);

  // --- sections ---
  const sections: Record<string, string> = {};
  for (const nom of ORDRE_SECTIONS) sections[nom] = (c.sections[nom] ?? "").trim();
  for (const nom of SECTIONS_OBLIGATOIRES) {
    if (!sections[nom]) ajouter("bloque_controle", `Le prompt compilé n'a pas de section « ${nom} » : la fiche n'est pas écrite.`);
  }
  const manquantes = ORDRE_SECTIONS.filter((nom) => !(nom in c.sections));
  if (manquantes.length > 0) ajouter("alerte_controle", `Sections absentes de la compilation (laissées vides) : ${manquantes.join(", ")}.`);

  sections.detailed_description = avecSignature(sections.detailed_description ?? "", options.signature);

  // --- references ---
  const refs: RefFiche[] = [];
  for (const m of [...c.manifest].sort((a, b) => a.slot - b.slot)) {
    const chemin = res.fichiers[m.sha256];
    const lien = chemin == null ? undefined : res.liens.find((l) => l.path === chemin);
    if (!lien) {
      ajouter("alerte_controle", `Une référence du manifeste (${m.label}) ne correspond à aucun fichier envoyé : elle n'est pas écrite dans la fiche.`);
      continue;
    }
    const numero = LABEL.exec(m.label);
    const slot = numero ? Number(numero[2]) : m.slot;
    if (m.kind === "video" || lien.type === "video") {
      ajouter("alerte_controle", `${lien.code} est une vidéo de référence : une fiche n'écrit que des images, elle n'est pas reportée (les vidéos déjà liées au plan restent).`);
      continue;
    }
    if (m.kind === "audio") {
      ajouter("alerte_controle", `${lien.code} est un audio de référence : une fiche n'écrit que des images, il n'est pas reporté.`);
      continue;
    }
    refs.push({ type: "picture", slot, asset: lien.code, role: m.role ?? null, retention: null });
  }
  refs.sort((a, b) => a.slot - b.slot);
  if (!refs.some((r) => r.type === "picture")) ajouter("bloque_controle", "La compilation ne cite aucune image de référence : la fiche n'est pas écrite.");

  // --- compiler diagnostics ---
  const diagnostics = c.diagnostics.slice(0, 20);
  for (const d of diagnostics) {
    const grave = /^(error|warn)/i.test(d.severity);
    ajouter(grave ? "alerte_controle" : "info", `Open H3 IR · ${d.rule} : ${d.message}`);
  }
  if (c.diagnostics.length > diagnostics.length) ajouter("info", `… et ${c.diagnostics.length - diagnostics.length} autres diagnostics d'Open H3 IR (voir le résultat de la tâche).`);

  const fiche: ApresFiche = { sections, refs, moteur: "h3ir" };
  return [
    {
      groupe: options.groupe ?? "fiches",
      cibleType: "fiche",
      cibleRef: plan.uuid,
      libelle: `Fiche de plan · ${plan.titre} (Open H3 IR)`,
      operation: "modifier",
      sousGroupe: options.sousGroupe ?? null,
      apres: fiche,
      avertissements,
    },
  ];
}

/** From the result of a prompt RETOUCH (« partir de cet essai », skill `retouche-prompt`) to the `fiche` change: the six sections of the retouched attempt, nothing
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
