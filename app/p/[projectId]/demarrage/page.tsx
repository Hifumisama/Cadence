import { existsSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DemarrageAssistant } from "@/components/design/StartupAssistant";
import { Topbar } from "@/components/ui/Topbar";
import { db } from "@/db";
import { lireEstimationPreparation, lireVueCreation } from "@/lib/agents/creation-view";
import { ouvrirConversation } from "@/lib/agents/service-conversation";
import { readForm } from "@/lib/form/draft-db";
import { lireConception } from "@/lib/projects/design-db";
import { MEDIA_ROOT, posterSrc } from "@/lib/media";
import { getProject } from "@/lib/queries";
import { lireBrief, lireConversation, trouverConversation } from "@/lib/agents/queries-agents";

export const dynamic = "force-dynamic";

/** The continuation of a project's design: the screenplay (interview with the screenwriter) then the clap. A project without a design (created before
 * this page) has nothing to do here; a project whose preparation has been launched goes to the installer page. */
export default async function DemarragePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const pid = Number(projectId);
  const projet = Number.isInteger(pid) ? await getProject(pid) : null;
  if (!projet) notFound();
  // A project created through the form never goes to the interview.
  const form = await readForm(db, pid);
  if (form) redirect(form.status === "en_cours" ? `/p/${pid}/formulaire` : `/p/${pid}`);

  const conception = await lireConception(db, pid);
  if (!conception) redirect(`/p/${pid}`);
  if (await lireVueCreation(pid)) redirect(`/p/${pid}/creation`);

  let conv = await trouverConversation(pid, "projet", null);
  if (!conv) {
    const o = await ouvrirConversation(pid, "projet", null, "complete");
    conv = o.ok ? await lireConversation(o.conversationUuid) : null;
  }
  if (!conv) notFound();

  const estimation = await lireEstimationPreparation();
  const brief = await lireBrief(pid);
  const styleBrief = brief?.contenu.style;
  const image = styleBrief?.image && existsSync(join(MEDIA_ROOT, "styles", styleBrief.image)) ? styleBrief.image : null;

  return (
    <>
      <Topbar
        trail={
          <>
            <Link href="/">Projets</Link>
            <span className="sep">›</span>
            <span className="here">{projet.nom}</span>
            <span className="sep">›</span>
            <span className="here">Conception</span>
          </>
        }
      />
      <main>
        <DemarrageAssistant projectId={pid} nomProjet={projet.nom} convInitiale={conv} conception={conception} style={{ nom: styleBrief?.nom || "Style libre", image, poster: posterSrc("projects", pid, projet.posterFichier ?? null) }} estimation={estimation} />
      </main>
    </>
  );
}
