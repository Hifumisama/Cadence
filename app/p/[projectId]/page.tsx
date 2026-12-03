import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { readForm } from "@/lib/form/draft-db";
import { getFirstEpisodeId } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** A project is a film: its identity card (the brief: title, poster, summary, style) is its home page, once its form (if it was
 * created through one) is finished. */
export default async function ProjetPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const id = Number(projectId);
  const episodeId = await getFirstEpisodeId(id);
  if (episodeId == null) notFound();
  if ((await readForm(db, id))?.status === "en_cours") redirect(`/p/${id}/formulaire`);
  redirect(`/p/${id}/brief`);
}
