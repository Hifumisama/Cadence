import { existsSync } from "node:fs";
import { join } from "node:path";
import { and, asc, eq, inArray, ne, or } from "drizzle-orm";
import { assets, planRefs, plans } from "../../db/schema";
import { horsAffiches } from "../assets/assets-visible";
import { libelleAsset } from "../assets/assetCode";
import { cheminAssetMedia, MEDIA_ROOT } from "../media";
import { TYPE_AFFICHE } from "../posters/posters";
import type { Db } from "./appliers/common";

const MAX_CANDIDATS = 60;
const MAX_USAGES = 4;
const MAX_DESCRIPTION = 240;

/** Details for the discussion: current references are always described; the registry excerpt
 * starts with them, their variants and the assets used closest in the screenplay. */
export async function contexteReferencesDiscussion(
  db: Db,
  plan: Pick<typeof plans.$inferSelect, "id" | "projectId" | "episodeId" | "ordre">,
  idsActuels: number[],
) {
  const [lignes, usages] = await Promise.all([
    db.select({
      id: assets.id, code: assets.code, label: assets.label, type: assets.type, description: assets.description,
      fichier: assets.fichier, deriveDeId: assets.deriveDeId,
    }).from(assets).where(and(eq(assets.projectId, plan.projectId), or(horsAffiches, inArray(assets.id, idsActuels)))).orderBy(asc(assets.code)),
    db.selectDistinct({ assetId: planRefs.assetId, uuid: plans.uuid, titre: plans.titre, ordre: plans.ordre })
      .from(planRefs).innerJoin(plans, eq(plans.id, planRefs.planId))
      .where(and(eq(plans.episodeId, plan.episodeId), eq(plans.projectId, plan.projectId), ne(plans.id, plan.id))),
  ]);
  const parId = new Map(lignes.map((a) => [a.id, a]));
  const actuels = new Set(idsActuels);
  const familles = new Set(idsActuels.map((id) => parId.get(id)?.deriveDeId ?? id));
  const parAsset = new Map<number, typeof usages>();
  const ordonnes = usages.sort((a, b) => Math.abs(a.ordre - plan.ordre) - Math.abs(b.ordre - plan.ordre) || a.ordre - b.ordre || a.uuid.localeCompare(b.uuid));
  for (const usage of ordonnes) {
    if (usage.assetId == null) continue;
    const liste = parAsset.get(usage.assetId) ?? [];
    liste.push(usage);
    parAsset.set(usage.assetId, liste);
  }
  const priorite = (a: (typeof lignes)[number]) => actuels.has(a.id) ? 0 : familles.has(a.deriveDeId ?? a.id) ? 1 : 2;
  const distanceUsage = (id: number) => Math.abs((parAsset.get(id)?.[0]?.ordre ?? Infinity) - plan.ordre);
  const candidats = lignes.filter((a) => a.type !== "voix" && a.type !== TYPE_AFFICHE).sort(
    (a, b) => priorite(a) - priorite(b) || distanceUsage(a.id) - distanceUsage(b.id) || a.code.localeCompare(b.code),
  );
  const extrait = candidats.slice(0, MAX_CANDIDATS);
  let usagesOmis = 0;
  let descriptionsCoupees = 0;
  const details = new Map([...new Set([...extrait.map((a) => a.id), ...idsActuels])].flatMap((id) => {
    const a = parId.get(id);
    if (!a) return [];
    const autres = parAsset.get(id) ?? [];
    usagesOmis += Math.max(0, autres.length - MAX_USAGES);
    const description = (a.description ?? "").replace(/\s+/g, " ").trim();
    if (description.length > MAX_DESCRIPTION) descriptionsCoupees++;
    return [[id, {
      code: a.code,
      nom: libelleAsset(a),
      type: a.type,
      parent: a.deriveDeId == null ? null : parId.get(a.deriveDeId)?.code ?? null,
      description: description.length <= MAX_DESCRIPTION ? description : `${description.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…`,
      autresUsages: autres.slice(0, MAX_USAGES).map(({ uuid, titre }) => ({ uuid, titre })),
      nbAutresUsages: autres.length,
    }] as const];
  }));
  const registre = extrait.map((a) => ({
    ...details.get(a.id)!,
    image: !!a.fichier && existsSync(join(MEDIA_ROOT, cheminAssetMedia(a.fichier))),
  }));
  const candidatsOmis = candidats.length - extrait.length;
  return {
    details,
    registre,
    omissions: [
      ...(candidatsOmis ? [`Registre limité à ${MAX_CANDIDATS} candidats · ${candidatsOmis} non transmis.`] : []),
      ...(usagesOmis ? [`Usages limités à ${MAX_USAGES} autres plans par asset · ${usagesOmis} non transmis.`] : []),
      ...(descriptionsCoupees ? [`${descriptionsCoupees} description(s) de référence abrégée(s).`] : []),
    ],
  };
}
