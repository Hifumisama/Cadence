import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { lireSourcePlancheDiscussion } from "@/lib/agents/discussion-plan";
import { MEDIA_ROOT } from "@/lib/media";
import { extrairePlanche } from "@/lib/renders/contact-sheet";
import { uuidSchema } from "@/lib/validation/args";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function GET(_requete: Request, { params }: { params: Promise<{ uuid: string; renduId: string }> }) {
  const { uuid, renduId } = await params;
  const id = Number(renduId);
  if (!uuidSchema.safeParse(uuid).success || !/^\d+$/.test(renduId) || !Number.isInteger(id) || id < 1 || id > 2_147_483_647) {
    return Response.json({ erreur: "Essai introuvable." }, { status: 400, headers });
  }
  const retire = () => Response.json({ erreur: "Essai retiré." }, { status: 404, headers });
  const source = await lireSourcePlancheDiscussion(uuid, id);
  if (!source) return retire();
  const chemin = resolve(MEDIA_ROOT, source.cheminSortie);
  if (!existsSync(chemin)) return retire();
  try {
    const planche = await extrairePlanche(chemin, { max: source.maxVignettes });
    return Response.json(planche, { headers });
  } catch {
    if (!existsSync(chemin)) return retire();
    return Response.json({ erreur: "Vignettes indisponibles." }, { status: 503, headers });
  }
}
