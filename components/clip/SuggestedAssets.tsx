"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { creerAssetSuggereAction } from "@/app/plans/actions";
import type { AssetSuggere } from "@/lib/h3ir/preparation";

/** The assets the `accessoiriste` suggested for this clip (lib/h3ir/suggestions-db.ts), under its references: nothing is created on its own. A click
 * creates the asset alone (no prompt, no image, not put in the references); the link then opens its sheet. */
export function AssetsSuggeres({ planId, projectId, suggestions }: { planId: number; projectId: number; suggestions: AssetSuggere[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [crees, setCrees] = useState<string[]>([]);
  if (suggestions.length === 0 && crees.length === 0) return null;

  const creer = (code: string) =>
    startTransition(async () => {
      setErreur(null);
      const r = await creerAssetSuggereAction(planId, code);
      if (!r.ok) setErreur(r.erreur);
      else {
        setCrees((c) => [...c, r.code]);
        router.refresh();
      }
    });

  return (
    <section className="fp-refs" aria-label="Assets suggérés">
      <span className="eyebrow">Assets suggérés par l&rsquo;accessoiriste</span>
      <p className="tiny-note">Non créés : la fiche a été écrite avec les références existantes. Crée celui que tu veux, puis ajoute-le aux références et régénère la fiche.</p>
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
        {suggestions.map((s) => (
          <li key={s.code}>
            <span className="asset-code">{s.code}</span>
            {s.description ? <p className="tiny-note">{s.description}</p> : null}
            {s.raison && s.raison !== s.description ? <p className="tiny-note">Pourquoi : {s.raison}</p> : null}
            <button type="button" className="btn btn-ghost btn-mini" disabled={pending} onClick={() => creer(s.code)}>
              Créer cet asset
            </button>
          </li>
        ))}
        {crees.map((code) => (
          <li key={code} className="tiny-note">
            <Link href={`/p/${projectId}/assets/${code}`} className="asset-code">
              {code}
            </Link>{" "}
            créé : ouvre sa fiche pour écrire son prompt et générer son image.
          </li>
        ))}
      </ul>
      {erreur ? <p className="tiny-note" role="alert">{erreur}</p> : null}
    </section>
  );
}
