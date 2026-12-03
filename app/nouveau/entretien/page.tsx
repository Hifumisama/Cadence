import Link from "next/link";
import { ConceptionAssistant } from "@/components/design/DesignAssistant";
import { styleViews } from "@/components/design/style-views";
import { Topbar } from "@/components/ui/Topbar";

export const dynamic = "force-dynamic";

/** The interview path to a new film (kept while the form is tried, `/nouveau`): the choices made before telling the story (duration,
 * language, style, music, pitch), then the meeting with the screenwriter. */
export default async function NouveauParEntretienPage() {
  return (
    <>
      <Topbar
        trail={
          <>
            <Link href="/">Projets</Link>
            <span className="sep">›</span>
            <span className="here">Nouveau projet (entretien)</span>
          </>
        }
      />
      <main>
        <ConceptionAssistant styles={await styleViews()} />
      </main>
    </>
  );
}
