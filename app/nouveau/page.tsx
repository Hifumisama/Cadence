import Link from "next/link";
import { styleViews } from "@/components/design/style-views";
import { FormAssistant } from "@/components/form/FormAssistant";
import { Topbar } from "@/components/ui/Topbar";

export const dynamic = "force-dynamic";

/** A new film, through the form. Nothing is created before the pitch is validated: until then the draft lives in the browser session;
 * the project then continues on `/p/<id>/formulaire`. */
export default async function NouveauProjetPage() {
  return (
    <>
      <Topbar
        trail={
          <>
            <Link href="/">Projets</Link>
            <span className="sep">›</span>
            <span className="here">Nouveau projet</span>
          </>
        }
      />
      <main>
        <FormAssistant projectId={null} initial={null} styles={await styleViews()} />
      </main>
    </>
  );
}
