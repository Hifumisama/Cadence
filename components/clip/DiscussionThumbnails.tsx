"use client";

import { useEffect, useRef, useState } from "react";
import type { EssaiMontreDiscussion } from "@/lib/agents/discussion-plan";
import type { Planche } from "@/lib/renders/contact-sheet";

export function VignettesDiscussion({ uuid, essai, retire }: { uuid: string; essai: EssaiMontreDiscussion; retire?: boolean }) {
  const element = useRef<HTMLElement>(null);
  const [vignettes, setVignettes] = useState<Planche["vignettes"] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const renduId = essai.renduId;
  useEffect(() => {
    if (retire || !element.current) return;
    const arret = new AbortController();
    async function charger() {
      try {
        const r = await fetch(`/api/discussions/${uuid}/vignettes/${renduId}`, { signal: arret.signal });
        if (arret.signal.aborted) return;
        if (!r.ok) {
          setErreur(r.status === 404 ? "Essai retiré" : "Vignettes indisponibles");
          return;
        }
        const planche: Planche = await r.json();
        if (!arret.signal.aborted) setVignettes(planche.vignettes);
      } catch {
        if (!arret.signal.aborted) setErreur("Vignettes indisponibles");
      }
    }

    // Load only the sheets reached in the scrollable thread, including after reopening it.
    const visible = new IntersectionObserver(([entree]) => {
      if (!entree?.isIntersecting) return;
      visible.disconnect();
      void charger();
    });
    visible.observe(element.current);
    return () => { visible.disconnect(); arret.abort(); };
  }, [uuid, renduId, retire]);

  return (
    <figure className="discussion-plan-vignettes" ref={element}>
      <figcaption>Essai n°{essai.numero}</figcaption>
      {retire || erreur ? <p role="status">{retire ? "Essai retiré" : erreur}</p> : vignettes ? (
        <ol>
          {vignettes.map((v) => {
            const instant = `${String(v.instantSecondes).replace(".", ",")} s`;
            return (
              <li key={v.instantSecondes}>
                <img src={`data:image/jpeg;base64,${v.imageBase64}`} alt={`Vignette à ${instant}`} />
                <span aria-hidden="true">{instant}</span>
              </li>
            );
          })}
        </ol>
      ) : <p role="status">Chargement des vignettes…</p>}
    </figure>
  );
}
