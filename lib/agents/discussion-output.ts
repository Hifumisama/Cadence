import { z } from "zod";
import { CREATIVITE_PAR_DEFAUT, CREATIVITE_TEMPS_FORT } from "../h3ir/settings";
import { contexteDepuisEntree, controlerSortieIterationPlan, decisionsEffectives, type DecisionsSortie } from "./iteration-clip";
import type { ContexteUtilise, DecisionsIteration } from "./types";

const texte = z.string().trim().min(1);
const champ = <T extends z.ZodType>(valeur: T) => z.strictObject({ valeur, raison: texte });
const carteSchema = z.strictObject({
  intention: champ(texte).optional(),
  dureeSecondes: champ(z.number()).optional(),
  references: champ(z.strictObject({ ajouter: z.array(texte), retirer: z.array(texte) })).optional(),
  tempsFort: champ(z.boolean()).optional(),
});

export type PropositionDiscussion = {
  decisions: Omit<DecisionsIteration, "manquants">;
  raisons: Partial<Record<keyof z.infer<typeof carteSchema>, string>>;
};

export type ContexteTourDiscussion = {
  sources: ContexteUtilise[];
  omissions: string[];
  essaiNumero: number | null;
  vignettes?: number;
};

/** Card validation is separate from the reply so a malformed card can be dropped on its own. */
export function traiterSortieDiscussion(sortie: unknown, entree: unknown): { reponse: string; carte?: PropositionDiscussion } {
  const brute = sortie as { reponse?: unknown; carte?: unknown } | null;
  const reponse = texte.safeParse(brute?.reponse);
  if (!reponse.success) throw new Error("La discussion a reçu une réponse vide.");
  const lue = carteSchema.safeParse(brute?.carte);
  if (!lue.success) return { reponse: reponse.data };
  const { intention, dureeSecondes, references, tempsFort } = lue.data;
  const refs = references?.valeur ?? { ajouter: [], retirer: [] };
  if (new Set(refs.retirer).size !== refs.retirer.length || refs.ajouter.some((code) => refs.retirer.includes(code))) return { reponse: reponse.data };
  const decisions: DecisionsSortie = {
    nouvelleDescription: intention?.valeur ?? "",
    dureeSecondes: dureeSecondes?.valeur ?? null,
    references: refs,
    manquants: [],
    reglages: { creativite: tempsFort ? (tempsFort.valeur ? CREATIVITE_TEMPS_FORT : CREATIVITE_PAR_DEFAUT) : null },
  };
  const ctx = contexteDepuisEntree(entree);
  const problemes = controlerSortieIterationPlan({ decisions, dureeCoherente: true, symptome: "", cause: "", confiance: "haute", abandon: { propose: false, raison: "" } }, ctx);
  if (problemes.some((p) => p.niveau === "erreur")) return { reponse: reponse.data };
  const effectives = decisionsEffectives({ decisions }, ctx);
  if (!effectives) return { reponse: reponse.data };
  return {
    reponse: reponse.data,
    carte: {
      decisions: effectives,
      raisons: {
        ...(effectives.description && intention ? { intention: intention.raison } : {}),
        ...(effectives.dureeSecondes != null && dureeSecondes ? { dureeSecondes: dureeSecondes.raison } : {}),
        ...(effectives.references && references ? { references: references.raison } : {}),
        ...(effectives.reglages && tempsFort ? { tempsFort: tempsFort.raison } : {}),
      },
    },
  };
}
