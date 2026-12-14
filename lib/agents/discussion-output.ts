import { z } from "zod";
import { MAX_REFS } from "../clips/clip-checks";
import { memeDescription, sansEtatDeFin } from "../clips/intent";
import { CREATIVITE_PAR_DEFAUT, CREATIVITE_TEMPS_FORT } from "../h3ir/settings";
import { contexteDepuisEntree, controlerSortieIterationPlan, decisionsEffectives, type DecisionsSortie } from "./iteration-clip";
import type { ContexteUtilise, DecisionsIteration } from "./types";
import { problemesReferencesPlan } from "./references-clip";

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

function referencesValides(entree: unknown, ctx: ReturnType<typeof contexteDepuisEntree>, ops: NonNullable<DecisionsIteration["references"]>): boolean {
  const { registre, references } = (entree ?? {}) as {
    registre?: { code: string; type: string; parent?: string | null }[];
    references?: { asset: string | null; typeAsset: string | null; parent?: string | null }[];
  };
  const candidats = [
    ...(references ?? []).flatMap((r) => r.asset && r.typeAsset ? [{ code: r.asset, type: r.typeAsset, parent: r.parent ?? null }] : []),
    ...(registre ?? []).map((r) => ({ code: r.code, type: r.type, parent: r.parent ?? null })),
  ];
  const finales = [
    ...ctx.refs.flatMap((r) => r.type === "picture" && r.asset && !ops.retirer.includes(r.asset) ? [r.asset] : []),
    ...ops.ajouter,
  ];
  return problemesReferencesPlan(
    { references: finales.map((code) => ({ code, pourquoi: "" })), manquants: [], notes: "" },
    { candidats, assetsProposesParLeLot: [], limiteImages: MAX_REFS.picture },
  ).length === 0;
}

/** Card validation is separate from the reply so a malformed card can be dropped on its own. */
export function traiterSortieDiscussion(sortie: unknown, entree: unknown): { reponse: string; carte?: PropositionDiscussion } {
  const brute = sortie as { reponse?: unknown; carte?: unknown } | null;
  const reponse = texte.safeParse(brute?.reponse);
  if (!reponse.success) throw new Error("La discussion a reçu une réponse vide.");
  const lue = carteSchema.safeParse(brute?.carte);
  if (!lue.success) return { reponse: reponse.data };
  const { intention, dureeSecondes, references, tempsFort } = lue.data;
  const ctx = contexteDepuisEntree(entree);
  const { ajouter, retirer } = references?.valeur ?? { ajouter: [], retirer: [] };
  const ajouts = new Set(ajouter);
  const retraits = new Set(retirer);
  const presentes = new Set(ctx.refs.map((r) => r.asset));
  const imagesConnues = new Set(ctx.registre?.filter((a) => a.type !== "voix").map((a) => a.code));
  // Cancel opposing operations and filter out changes that would leave the observed references as they are.
  const refs = {
    ajouter: ajouter.filter((code) => !retraits.has(code) && !presentes.has(code)),
    retirer: retirer.filter((code) => !ajouts.has(code) && (presentes.has(code) || !imagesConnues.has(code))),
  };
  if (new Set(refs.retirer).size !== refs.retirer.length) return { reponse: reponse.data };
  const creativite = tempsFort ? (tempsFort.valeur ? CREATIVITE_TEMPS_FORT : CREATIVITE_PAR_DEFAUT) : null;
  const decisions: DecisionsSortie = {
    nouvelleDescription: intention && !memeDescription(sansEtatDeFin(intention.valeur), sansEtatDeFin(ctx.description)) ? intention.valeur : "",
    dureeSecondes: dureeSecondes && dureeSecondes.valeur !== ctx.dureeGenerationSecondes ? dureeSecondes.valeur : null,
    references: refs,
    manquants: [],
    reglages: { creativite: creativite === ctx.reglages?.creativite ? null : creativite },
  };
  const problemes = controlerSortieIterationPlan({ decisions, dureeCoherente: true, symptome: "", cause: "", confiance: "haute", abandon: { propose: false, raison: "" } }, ctx);
  if (problemes.some((p) => p.niveau === "erreur")) return { reponse: reponse.data };
  const effectives = decisionsEffectives({ decisions }, ctx);
  if (!effectives) return { reponse: reponse.data };
  if (effectives.references && !referencesValides(entree, ctx, effectives.references)) return { reponse: reponse.data };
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
