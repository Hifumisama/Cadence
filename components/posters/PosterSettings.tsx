"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { reglerTitreAffiche } from "@/app/affiches/actions";
import type { CibleAffiche } from "@/lib/posters/posters";

/** The poster setting before launching an attempt: write the title into the image (title line of the prompt). The prompt itself is written by
 * the agent from the workshop's directive (components/assets/AssetWorkshop.tsx). */
export function ReglagesAffiche({
  cible,
  id,
  titreDansImage,
  personnages,
}: {
  cible: CibleAffiche;
  id: number;
  titreDansImage: boolean;
  /** The characters retained, and whether their image serves as a source. */
  personnages: { nom: string; aImage: boolean }[];
}) {
  const avecImage = personnages.filter((p) => p.aImage).map((p) => p.nom);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);

  const basculer = (actif: boolean) =>
    startTransition(async () => {
      const r = await reglerTitreAffiche(cible, id, actif);
      setErreur(r.ok ? null : r.erreur);
      router.refresh();
    });

  return (
    <div className="aff-reglages">
      <label className="aff-case">
        <input type="checkbox" checked={titreDansImage} disabled={pending} onChange={(e) => basculer(e.target.checked)} />
        <span>
          Écrire le titre dans l&rsquo;image
          <small>
            {titreDansImage
              ? "Le modèle dessine le titre : il n'est pas superposé une seconde fois. Un titre renommé demande une nouvelle image."
              : "Sinon le titre se superpose à l'affichage, net et toujours à jour."}
          </small>
        </span>
      </label>

      <p className="tiny-note">
        {avecImage.length
          ? `Les images des personnages (${avecImage.join(", ")}) sont jointes d'office à la consigne : l'affiche, au format 2:3, en reprend le visage et la tenue. Retire-les pour une création de zéro.`
          : personnages.length
            ? "Les personnages sont décrits dans le prompt, mais n'ont pas encore d'image : la cohérence sera moindre."
            : "Aucun personnage repéré dans le registre : l'agent compose à partir du résumé."}
      </p>

      {erreur ? (
        <p className="aff-retour is-erreur" role="status">
          {erreur}
        </p>
      ) : null}
    </div>
  );
}
