import { z } from "zod";
import type { BlocLecture } from "../clips/intent-reading";
import type { Liaison } from "../clips/clip-link";

export const SKILL_RELECTURE_SCENE = "relecture-scene";
export const BUT_RELECTURE_SCENE = "relecture";

const texte = z.string().trim().min(1);
const remarqueSchema = z.strictObject({
  sorte: z.enum(["redondant", "trou", "contradiction"]),
  plans: z.array(texte).min(1),
  cite: texte,
  consequence: texte,
});
export type RemarqueScene = z.infer<typeof remarqueSchema>;

/** The current attempt and the last completed result. Null remarks mean that the first review has yet to finish. */
export type RelectureScene = { runId: number; remarques: RemarqueScene[] | null };

type ResumeScene = {
  titre: string;
  fonction: string | null;
  etatEntree?: string;
  etatSortie?: string;
};

export type EntreeRelectureScene = {
  scene: ResumeScene & { moments?: string[] };
  plans: { uuid: string; titre: string; dureeSecondes: number; liaison: Liaison; deroulement: BlocLecture[] }[];
  scenePrecedente: (ResumeScene & { dernierPlan: string | null }) | null;
  sceneSuivante: (ResumeScene & { premierPlan: string | null }) | null;
};

const citation = (texte: string) => texte.normalize("NFC").replace(/\s+/g, " ").trim();

/** Compare to the text actually sent and keep only shots still attached to this scene. */
export function remarquesValides(sortie: unknown, plansRelus: EntreeRelectureScene["plans"], plansPresents: readonly string[]): RemarqueScene[] {
  const remarques = (sortie as { remarques?: unknown } | null)?.remarques;
  if (!Array.isArray(remarques)) return [];
  const presents = new Set(plansPresents);
  const sources = new Map(plansRelus.filter((p) => presents.has(p.uuid)).map((p) => [p.uuid, p.deroulement.map((b) => citation(b.texte))]));
  const resultat: RemarqueScene[] = [];
  for (const brute of remarques) {
    const lue = remarqueSchema.safeParse(brute);
    if (!lue.success) continue;
    const plans = [...new Set(lue.data.plans)];
    const cite = citation(lue.data.cite);
    if (!plans.every((uuid) => sources.has(uuid)) || !plans.some((uuid) => sources.get(uuid)?.some((ligne) => ligne.includes(cite)))) continue;
    resultat.push({ ...lue.data, plans });
    if (resultat.length === 5) break;
  }
  return resultat;
}
