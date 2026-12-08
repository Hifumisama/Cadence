import { redirect } from "next/navigation";

/** The former « Scénario » page: the screenplay is now read on the Tournage page. Old links and bookmarks land there. */
export default async function ScenarioPage({ params, searchParams }: { params: Promise<{ projectId: string; episodeId: string }>; searchParams: Promise<{ scene?: string }> }) {
  const { projectId, episodeId } = await params;
  const { scene } = await searchParams;
  redirect(`/p/${Number(projectId)}/e/${Number(episodeId)}/tournage?vue=scenario${scene ? `&scene=${encodeURIComponent(scene)}` : ""}`);
}
