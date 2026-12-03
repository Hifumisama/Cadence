import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { styleViews } from "@/components/design/style-views";
import { FormAssistant } from "@/components/form/FormAssistant";
import { Topbar } from "@/components/ui/Topbar";
import { db } from "@/db";
import { settleTasks } from "@/lib/form/draft-db";
import { getProject } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** The form of a project being created: reopened at the step where it was left. A project without a form, or whose form is finished,
 * has nothing to do here. */
export default async function FormulairePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const pid = Number(projectId);
  const projet = Number.isInteger(pid) ? await getProject(pid) : null;
  if (!projet) notFound();
  const form = await settleTasks(db, pid);
  if (!form || form.status !== "en_cours") redirect(`/p/${pid}`);

  return (
    <>
      <Topbar
        trail={
          <>
            <Link href="/">Projets</Link>
            <span className="sep">›</span>
            <span className="here">{projet.nom}</span>
            <span className="sep">›</span>
            <span className="here">Formulaire</span>
          </>
        }
      />
      <main>
        <FormAssistant key={pid} projectId={pid} initial={form.draft} styles={await styleViews()} />
      </main>
    </>
  );
}
