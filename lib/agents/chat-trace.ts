/** The messages a chat CARD sends in the user's name (2026-11-18, user feedback: « ça fait bizarre de voir des répliques écrites
 * automatiquement »): the models read their full text, the screen shows a discreet « ✓ » line instead of a bubble. Pure. */

/** Which card sent the message. */
export const VIAS = ["sequence", "questions", "choix", "autres", "suite", "arret", "synopsis", "fiche", "fiche-autres", "fiche-plus-tard"] as const;
export type ViaMessage = (typeof VIAS)[number];
export const estVia = (v: unknown): v is ViaMessage => (VIAS as readonly unknown[]).includes(v);

/** The discreet line shown instead of the bubble. `choisis`: the labels the user kept on a choice card (stored with the message); the
 * text then carries each option's description and colours in parentheses, which the line does not show. */
export function traceMessage(via: ViaMessage, contenu: string, choisis?: string[]): string {
  switch (via) {
    case "sequence": {
      const m = /temps fort\s*:\s*moment\s*(\d+)/i.exec(contenu);
      return `Séquence validée${m ? ` · temps fort : moment ${m[1]}` : ""}`;
    }
    case "questions": {
      // « La lettre — 1. Des plis marqués ? Des plis bien marqués » → « Des plis bien marqués »
      const reponses = contenu
        .split("\n")
        .map((l) => l.replace(/^.*?\?\s*/, "").trim())
        .filter(Boolean);
      return `Réponses envoyées : ${reponses.join(" · ")}`;
    }
    case "choix":
      if (choisis?.length) return `Choisi : ${choisis.join(", ")}`;
      return `Choisi : ${contenu.replace(/\s*\(couleurs\s*:[^)]*\)/gi, "")}`;
    case "autres":
      return "Autres propositions demandées";
    case "suite":
      return "Suite de la séquence demandée";
    case "synopsis":
      return "Synopsis validé";
    case "arret":
      return "Entretien terminé : le scénariste complète ce qui manque";
    case "fiche": {
      const m = /fiche de (.+?)\.?$/i.exec(contenu);
      return m ? `Fiche validée : ${m[1]}` : "Fiche validée";
    }
    case "fiche-autres":
      return "Autres variantes demandées";
    case "fiche-plus-tard":
      return /plus tard, pour tous\.$/.test(contenu) ? "Fiches remises à plus tard : tous les éléments nommés" : "Fiche remise à plus tard";
  }
}
