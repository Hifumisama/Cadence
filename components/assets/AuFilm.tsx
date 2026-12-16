"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { delierRef } from "@/app/assets/actions";
import type { CasePlan, PresenceAuPlan } from "@/lib/assets/appearances";

const LIBELLE_PRESENCE: Record<PresenceAuPlan, string> = { ecran: "à l'écran", voix_off: "voix off", absente: "absente" };

const libellePresence = (c: CasePlan): string => (c.aussiVoixOff ? "à l'écran · voix off" : LIBELLE_PRESENCE[c.presence]);

/** « Au film » (ticket 05): one case per clip of the episode (on screen, voice-over, absent); a click shows the clip's title and the character's
 * lines, with the unlink action for a clip that cites the asset (what the « Apparaît dans » chips did). A stale clip keeps its « périmé » mark. */
export function AuFilm({ projectId, cases }: { projectId: number; cases: CasePlan[] }) {
  const router = useRouter();
  const [choisi, setChoisi] = useState<number | null>(null);
  const [envoi, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const courante = cases.find((c) => c.planId === choisi) ?? null;

  const delier = (c: CasePlan) =>
    startTransition(async () => {
      try {
        for (const refId of c.refIds) await delierRef(refId);
        router.refresh();
      } catch {
        setErreur("Impossible de délier ce plan pour le moment.");
      }
    });

  return (
    <div className="fi-film" id="au-film">
      <div className="fi-film-tete">
        <h2 className="fi-titre-petit">Au film</h2>
        <span className="aide">{cases.length > 0 ? "Clique un plan pour sa réplique" : "Cet épisode n'a pas encore de plan."}</span>
        <span className="fi-legende" aria-hidden="true">
          <span><i className="fi-puce ecran" />À l&rsquo;écran</span>
          <span><i className="fi-puce voix_off" />Voix off</span>
          <span><i className="fi-puce absente" />Absente</span>
        </span>
      </div>
      {cases.length > 0 ? (
        <div className="fi-frise">
          {cases.map((c) => (
            <button
              key={c.planId}
              type="button"
              className={`fi-case ${c.presence}${c.perime ? " perime" : ""}${c.planId === choisi ? " choisie" : ""}`}
              aria-pressed={c.planId === choisi}
              aria-label={`Plan ${c.position}, ${libellePresence(c)}${c.perime ? ", périmé" : ""}`}
              title={c.perime ? "Périmé : l'image a changé depuis le dernier rendu de ce plan" : undefined}
              onClick={() => setChoisi(c.planId === choisi ? null : c.planId)}
            >
              <span className="num">{c.position}</span>
            </button>
          ))}
        </div>
      ) : null}
      {courante ? (
        <div className="fi-detail" role="status">
          <span className="num fi-detail-n">P{courante.position}</span>
          <Link href={`/p/${projectId}/e/${courante.episodeId}/montage/${courante.uuid}`} className="fi-detail-titre">
            {courante.titre}
          </Link>
          <span className="aide">{libellePresence(courante)}</span>
          {courante.perime ? <span className="fi-perime">périmé : l&rsquo;image a changé depuis le dernier rendu</span> : null}
          {courante.refIds.length > 0 ? (
            <button type="button" className="btn btn-fant btn-sm fi-delier" onClick={() => delier(courante)} disabled={envoi} title="Le plan ne cite plus cet asset (pas de confirmation)">
              Délier de ce plan
            </button>
          ) : null}
          <span className="fi-replique">{courante.replique || "Pas de réplique."}</span>
        </div>
      ) : null}
      {erreur ? (
        <p className="bf-erreur" role="alert">
          {erreur}
        </p>
      ) : null}
    </div>
  );
}
