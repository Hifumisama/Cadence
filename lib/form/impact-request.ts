import { EXTRAS_ID } from "./elements";
import type { FormAsk } from "./ask";
import type { ImpactFlag } from "./impact";

export const SKILL_FORM_IMPACT = "form-impact";
export type ImpactAsk = { kind: "impactUpdate"; document: ImpactFlag["document"]; key: string; token: string };
export type WritingAsk = Exclude<FormAsk, ImpactAsk>;

/** Reuse the regular targeted request wherever there is already one. */
export function standardImpactAsk(flag: ImpactFlag): WritingAsk | null {
  const reason = flag.reasons.join(" ");
  switch (flag.kind) {
    case "card":
      if (flag.id === EXTRAS_ID) return { kind: "cardsRevision", document: "elements", change: `${reason} Recompte uniquement les morceaux où des figurants anonymes sont effectivement visibles. Renvoie leurs numéros dans extras et aucune carte.` };
      return { kind: "cardRevision", document: flag.document, card: flag.id, change: `${reason} Mets uniquement cette carte à jour avec les sources actuelles. Conserve les détails et le nom quand ils restent cohérents. Réponds avec cette seule carte.` };
    case "piece":
      return { kind: "piecesRevision", document: "sequence", pieces: [flag.id], change: `${reason} Mets à jour ce seul morceau, sans le diviser. Conserve ce qui reste cohérent.` };
    case "sequence":
      return { kind: "sequenceRevision", document: "sequence", change: `${reason} Adapte la séquence à la durée et au ton actuels. Conserve ce qui reste cohérent.` };
    case "music":
      return { kind: "musicRevision", document: "music", change: `${reason} Adapte la direction musicale au film actuel. Conserve ce qui reste cohérent.` };
    case "review":
      return { kind: "review", document: "review" };
    default:
      return null;
  }
}
