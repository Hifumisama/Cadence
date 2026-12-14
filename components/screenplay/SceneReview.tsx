"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { relireScene } from "@/app/scenario/actions";
import { useTaches } from "@/components/tasks/TasksProvider";
import type { RemarqueScene } from "@/lib/agents/scene-review";
import type { SceneVue } from "@/lib/clips/screenplay-view";
import { cleLlm } from "@/lib/tasks/tasks";

const LIBELLES: Record<RemarqueScene["sorte"], string> = {
  redondant: "Plan redondant",
  trou: "Trou de récit",
  contradiction: "Contradiction",
};

const tacheActive = (statut?: string) => statut === "en_attente" || statut === "en_cours";

export function RelectureDeScene({ scene, children }: { scene: SceneVue; children: ReactNode }) {
  const router = useRouter();
  const { taches, pret, rafraichir } = useTaches();
  const [pending, transition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [lancee, setLancee] = useState<{ runUuid: string; precedente: string | null } | null>(null);
  const initiale = scene.relecture?.tache ?? null;
  const nouveauRun = lancee?.precedente === (initiale?.uuid ?? null) ? lancee.runUuid : null;
  const uuid = nouveauRun ?? initiale?.uuid;
  const tache = uuid ? taches.find((t) => t.cle === cleLlm(uuid)) : undefined;
  const statut = nouveauRun ? "en_attente" : initiale?.statut;
  const active = tacheActive(statut);
  const enCours = active && (tache?.statut ?? statut) === "en_cours";

  // The shared task queue updates the live badge. Fetch the screenplay again when the task ends to read the saved review.
  useEffect(() => {
    if (!active || !pret || pending || tacheActive(tache?.statut)) return;
    router.refresh();
  }, [active, pret, pending, tache, taches, router]);

  if (scene.id == null) return children;
  const sceneId = scene.id;
  const lancer = () => {
    setErreur(null);
    transition(async () => {
      try {
        const r = await relireScene(sceneId);
        if (r.ok) {
          setLancee({ runUuid: r.runUuid, precedente: initiale?.uuid ?? null });
          void rafraichir();
        } else {
          setErreur(r.erreur);
        }
        router.refresh();
      } catch {
        setErreur("Impossible de lancer la relecture.");
      }
    });
  };

  const remarques = scene.relecture?.remarques;
  const plans = new Map(scene.plans.map((p) => [p.uuid, p]));
  const visibles = remarques?.filter((r) => r.plans.every((uuid) => plans.has(uuid))) ?? [];
  const aEchoue = statut === "echoue" || statut === "annulee";

  return (
    <>
      <div className="sl-ligne">
        <div className="sl-relecture-outils">
          <button type="button" className="btn btn-ghost" onClick={lancer} disabled={pending || active || scene.plans.length === 0}
            aria-label={`Relire la scène « ${scene.titre} »`} title={scene.plans.length === 0 ? "Ajoute un plan pour relire la scène." : undefined}>
            Relire la scène
          </button>
          {(pending || active) && <span className="sl-relecture-etat" data-statut={enCours ? "en_cours" : "en_attente"} role="status">
            {enCours ? "Relecture en cours" : "Relecture en file"}
          </span>}
          {erreur && <p className="sl-relecture-erreur" role="alert">{erreur}</p>}
          {!erreur && aEchoue && <p className="sl-relecture-erreur" role="status">
            {statut === "annulee" ? "Relecture annulée." : initiale?.erreur ?? "La relecture a échoué."}
          </p>}
        </div>
      </div>
      {children}
      {remarques != null && (
        <div className="sl-ligne">
          <section className="sl-relecture" aria-label="Remarques de relecture">
            <h4>{active || aEchoue ? "Relecture précédente" : "Relecture de la scène"}</h4>
            {remarques.length === 0 ? <p>Rien à signaler</p> : visibles.length === 0 ? (
              <p>Relis la scène pour actualiser les remarques.</p>
            ) : (
              <ul>
                {visibles.map((r, i) => (
                  <li key={i}>
                    <b>{LIBELLES[r.sorte]}</b>
                    <blockquote>{r.cite}</blockquote>
                    <p>{r.consequence}</p>
                    <div className="sl-relecture-liens">
                      {r.plans.map((uuid) => {
                        const plan = plans.get(uuid)!;
                        return <Link key={uuid} href={plan.href}>Plan {plan.position} · {plan.titre}</Link>;
                      })}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
