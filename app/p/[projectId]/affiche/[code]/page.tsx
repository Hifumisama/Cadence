import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { assets, episodes, projects } from "@/db/schema";
import { AtelierAsset } from "@/components/assets/AssetWorkshop";
import { AfficheZoom } from "@/components/posters/PosterZoom";
import { ReglagesAffiche } from "@/components/posters/PosterSettings";
import { RetirerAfficheButton } from "@/components/posters/RemovePosterButton";
import { Poster } from "@/components/ui/Poster";
import { Topbar } from "@/components/ui/Topbar";
import { lirePersonnagesAffiche } from "@/lib/agents/poster";
import { TYPE_AFFICHE, cibleDeCodeAffiche, titreDansPrompt } from "@/lib/posters/posters";
import { posterSrc } from "@/lib/media";
import { getAssetsAvecImage, getGenerationsAsset, imageActuelle } from "@/lib/assets/queries-generations";
import "./affiche.css";

export const dynamic = "force-dynamic";

/** Generation of the presentation image of a project or an episode. The same workshop as an asset's sheet (instruction in French,
 * attempt log, « Utiliser cet essai »: the poster relies on an asset of its own type, invisible in the registry — lib/posters/posters.ts). The page
 * only exists if the asset was created by the « Générer une image » button: never writes on a plain read. */
export default async function AffichePage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string; code: string }>;
  searchParams: Promise<{ generation?: string }>;
}) {
  const { projectId, code } = await params;
  const { generation } = await searchParams;
  const pid = Number(projectId);
  const cible = cibleDeCodeAffiche(code);
  if (!cible) notFound();

  const [[asset], [projet]] = await Promise.all([
    db.select().from(assets).where(and(eq(assets.projectId, pid), eq(assets.code, code), eq(assets.type, TYPE_AFFICHE))),
    db.select().from(projects).where(eq(projects.id, pid)),
  ]);
  if (!asset || !projet) notFound();

  let titre: string;
  let posterFichier: string | null;
  let retour: string;
  if (cible.cible === "projects") {
    if (cible.id !== pid) notFound();
    titre = projet.nom;
    posterFichier = projet.posterFichier;
    retour = `/p/${pid}`;
  } else {
    const [ligne] = await db
      .select({ titre: episodes.titre, poster: episodes.posterFichier })
      .from(episodes)
      .where(and(eq(episodes.id, cible.id), eq(episodes.projectId, pid)));
    if (!ligne) notFound();
    titre = ligne.titre;
    posterFichier = ligne.poster;
    retour = `/p/${pid}/e/${cible.id}/tournage?vue=scenario`;
  }

  const [generations, registre, personnages] = await Promise.all([
    getGenerationsAsset(asset.id),
    getAssetsAvecImage(pid, asset.id),
    lirePersonnagesAffiche(db, pid),
  ]);
  const essais = generations.filter((g) => g.methode === "generation" || g.methode === "edition");
  const joignables = registre.map((a) => ({ id: a.id, libelle: a.code, src: a.src }));
  // The characters that have an image are attached by default to the first instruction: this keeps the poster consistent with the registry.
  const jointesInitiales = personnages.flatMap((p) => {
    const perso = p.aImage ? registre.find((r) => r.code === p.code) : undefined;
    return perso ? [{ origine: "asset" as const, assetId: perso.id, cle: `perso-${perso.id}`, src: perso.src, libelle: perso.code }] : [];
  });
  const src = posterSrc(cible.cible, cible.id, posterFichier);
  const sujet = cible.cible === "projects" ? "du projet" : "de l'épisode";
  const cleRepli = cible.cible === "projects" ? `projet:${pid}` : `episode:${cible.id}`;

  return (
    <>
      <Topbar
        trail={
          <>
            <Link href="/">Projets</Link>
            <span className="sep">›</span>
            <Link href={retour}>{projet.nom}</Link>
            <span className="sep">›</span>
            <span className="here">Image de présentation</span>
          </>
        }
      />
      <main className="page">
        <div className="screen-hd">
          <div>
            <h1>Image de présentation</h1>
            <p>
              {sujet} « {titre} »
            </p>
          </div>
          <div className="actions" style={{ marginLeft: "auto" }}>
            <Link className="btn btn-ghost" href={retour}>
              Retour
            </Link>
          </div>
        </div>

        <div className="aff-corps">
          <div className="aff-apercus">
            <div className="aff-apercu">
              <span className="eyebrow">Aperçu{src ? " · clique pour agrandir" : ""}</span>
              <AfficheZoom src={src} titre={titre}>
                <Poster src={src} titre={titre} cleRepli={cleRepli} taille="card" />
              </AfficheZoom>
              {asset.promptGeneration ? (
                <details className="aff-prompt">
                  <summary>Prompt de cette affiche</summary>
                  <pre>{asset.promptGeneration}</pre>
                </details>
              ) : null}
            </div>
          </div>

          <div className="aff-actions">
            <p>
              L&rsquo;IA compose l&rsquo;image à partir du titre, du résumé et de la clause de style du projet. Par défaut le titre n&rsquo;est pas dans l&rsquo;image : il se superpose à l&rsquo;affichage, comme ci-contre.
            </p>
            <ReglagesAffiche
              cible={cible.cible}
              id={cible.id}
              titreDansImage={titreDansPrompt(asset.promptGeneration ?? "")}
              personnages={personnages.map((p) => ({ nom: p.nom, aImage: p.aImage }))}
            />
            {src ? (
              <div className="aff-boutons">
                <RetirerAfficheButton cible={cible.cible} id={cible.id} />
              </div>
            ) : null}
          </div>
        </div>

        <div className="fa">
          <AtelierAsset
            key={asset.promptGeneration ?? ""}
            assetId={asset.id}
            code={asset.code}
            libelle={`Affiche · ${titre}`}
            imageSrc={imageActuelle(asset)?.src ?? null}
            fichierAt={asset.fichierAt ? asset.fichierAt.getTime() : null}
            valide={false}
            essais={essais}
            essaiInitial={generation ?? null}
            description={asset.description ?? ""}
            plansRendus={0}
            registre={joignables}
            affiche
            jointesInitiales={jointesInitiales}
          />
        </div>
      </main>
    </>
  );
}
