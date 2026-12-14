"use client";

import "../scenario/lecture.css";
import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { modifierTextePlan } from "@/app/scenario/actions";
import { retirerPlan } from "@/app/plans/actions";
import { Vignette } from "@/components/clip/Thumbnail";
import { Icone } from "@/components/ui/Icon";
import { intentAffichee } from "@/lib/clips/intent";
import { blocsDeLecture } from "@/lib/clips/intent-reading";
import { groupByMoment, sceneHeading } from "@/lib/clips/moments";
import { EnteteMoment } from "./MomentHeader";
import { RelectureDeScene } from "./SceneReview";
import { LIBELLE_INTENTION_CHANGEE, cleScene, minutage, romain, type AjoutEnCours, type PlanVue, type SceneVue } from "@/lib/clips/screenplay-view";

const pad = (n: number) => String(n).padStart(2, "0");
const CLE_REPERES = "cadence:scenario-reperes";
const CLE_MOMENTS = "cadence:scenario-moments";

/** The whole film as a screenplay, every scene in order: « Lire le scénario du film » on the Tournage page. The clip's number and duration sit in the margin
 * (hideable). A click selects a passage and shows its gestures (rewrite, open the clip, details, delete); a « + » between two clips opens the same popup as
 * the Plans view, and the clip being written keeps its place as a ghost block. */
export function VueLecture({
  titreFilm,
  momentsBrief,
  groupes,
  ajout,
  occupe,
  planSel,
  onSelection,
  onDetails,
  onChoisirScene,
  onInserer,
}: {
  titreFilm: string;
  momentsBrief: string[];
  groupes: SceneVue[];
  /** The clip being written (« Ajouter un plan »), or null. */
  ajout: AjoutEnCours | null;
  /** An addition (clip or scene) is already being written: only one at a time per film. */
  occupe: boolean;
  planSel: number | null;
  onSelection: (scene: SceneVue, plan: PlanVue) => void;
  /** Opens the clip's drawer. */
  onDetails: (scene: SceneVue, plan: PlanVue) => void;
  onChoisirScene: (cle: string) => void;
  /** A new clip right before clip `i` of the scene (i = number of clips: at the end). */
  onInserer: (scene: SceneVue, i: number) => void;
}) {
  const [reperes, setReperes] = useState(true);
  const [moments, setMoments] = useState(true);
  const racine = useRef<HTMLElement>(null);

  useEffect(() => {
    try {
      setReperes(window.localStorage.getItem(CLE_REPERES) !== "0");
      setMoments(window.localStorage.getItem(CLE_MOMENTS) !== "0");
    } catch {
      // storage unavailable: default setting
    }
  }, []);
  const basculer = (cle: string, poser: typeof setReperes) => () => {
    poser((r) => {
      try {
        window.localStorage.setItem(cle, r ? "0" : "1");
      } catch {
        // ignored
      }
      return !r;
    });
  };

  // The toolbar stays under the application's sticky header, whose height changes with the screen width.
  useEffect(() => {
    const barre = document.querySelector<HTMLElement>(".topbar");
    const el = racine.current;
    if (!barre || !el) return;
    const mesurer = () => el.style.setProperty("--sl-haut", `${Math.ceil(barre.getBoundingClientRect().height)}px`);
    mesurer();
    if (typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(mesurer);
    o.observe(barre);
    return () => o.disconnect();
  }, []);

  const nbScenes = groupes.filter((g) => g.id != null).length;
  const total = groupes.reduce((n, g) => n + g.duree, 0);
  const aDesMoments = groupes.some((g) => g.plans.some((p) => p.moment));

  const fantome = (
    <div className="sl-ligne">
      <div className="sl-fantome" role="status" aria-label="Plan en cours d'écriture">
        <span className="sl-pouls" aria-hidden="true" />
        <div>
          <b>Écriture du plan…</b>
          <p>{ajout?.consigne}</p>
          <small>suivi dans la file des tâches</small>
        </div>
      </div>
    </div>
  );
  // -1: the clip being written is not in this scene.
  const placeFantome = (g: SceneVue): number => {
    if (!ajout || ajout.sceneId !== g.id) return -1;
    const position = ajout.position;
    return "apresPlanUuid" in position ? g.plans.findIndex((p) => p.uuid === position.apresPlanUuid) + 1 : 0;
  };
  const inserer = (g: SceneVue, i: number, libelle: string) => (
    <div className="sl-ligne">
      <button type="button" className="sl-insere" disabled={occupe} onClick={() => onInserer(g, i)} title={occupe ? "Un ajout est déjà en cours d'écriture" : libelle} aria-label={libelle}>
        <Icone nom="ajouter" taille={14} />
        <span>Ajouter un plan ici</span>
      </button>
    </div>
  );

  return (
    <section id="sc-panneau" className={`sl${reperes ? "" : " sans-reperes"}`} aria-label="Scénario du film" ref={racine}>
      <div className="sl-barre">
        <h2>Scénario du film</h2>
        {aDesMoments ? (
          <button type="button" className="sl-coche" aria-pressed={moments} onClick={basculer(CLE_MOMENTS, setMoments)}>
            <span aria-hidden="true" /> Moments
          </button>
        ) : null}
        <button type="button" className="sl-coche" aria-pressed={reperes} onClick={basculer(CLE_REPERES, setReperes)}>
          <span aria-hidden="true" /> Numéros et durées
        </button>
      </div>
      <div className="sl-page">
        <div className="sl-ligne">
          <div className="sl-titre">
            <p>{titreFilm}</p>
            <small>
              Un film de {minutage(total)} · {nbScenes} scène{nbScenes > 1 ? "s" : ""}
            </small>
          </div>
        </div>
        {groupes.map((g, si) => {
          // The first clip of each block of the same moment carries its header.
          const entetes = new Map(groupByMoment(g.plans, momentsBrief, aDesMoments).map((b) => [b.plans[0]!.uuid, b]));
          return (
          <section key={cleScene(g.id)} id={`lecture-${cleScene(g.id)}`} className="sl-scene">
            <div className="sl-ligne sl-entete">
              <span className="sl-numero" aria-hidden="true">
                {g.id != null ? `${romain(si + 1)}.` : ""}
              </span>
              <h3>
                <button type="button" onClick={() => onChoisirScene(cleScene(g.id))}>
                  {sceneHeading(g) ?? g.titre}
                </button>
              </h3>
            </div>
            <RelectureDeScene scene={g}>
              {g.plans.length === 0 && placeFantome(g) < 0 ? (
                <div className="sl-ligne">
                  <p className="sl-vide">Aucun plan dans cette scène.</p>
                </div>
              ) : null}
              {g.plans.map((p, i) => (
                <Fragment key={p.uuid}>
                  {placeFantome(g) === i ? fantome : null}
                  {inserer(g, i, i === 0 ? "Ajouter un plan au début de la scène" : `Ajouter un plan avant le plan ${pad(p.position)}`)}
                  {moments && entetes.has(p.uuid) && entetes.get(p.uuid)!.kind !== "flat" ? (
                    <div className="sl-ligne">
                      <EnteteMoment groupe={entetes.get(p.uuid)!} script />
                    </div>
                  ) : null}
                  <PlanALire plan={p} selectionne={p.id === planSel} onSelection={() => onSelection(g, p)} onDetails={() => onDetails(g, p)} />
                </Fragment>
              ))}
              {placeFantome(g) === g.plans.length ? fantome : null}
              {inserer(g, g.plans.length, "Ajouter un plan à la fin de la scène")}
            </RelectureDeScene>
          </section>
          );
        })}
      </div>
    </section>
  );
}

function PlanALire({ plan, selectionne, onSelection, onDetails }: { plan: PlanVue; selectionne: boolean; onSelection: () => void; onDetails: () => void }) {
  const router = useRouter();
  const texte = intentAffichee(plan.description);
  const [edition, setEdition] = useState(false);
  const [brouillon, setBrouillon] = useState(texte);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [suppression, startSuppression] = useTransition();
  const [erreurSuppression, setErreurSuppression] = useState<string | null>(null);
  const champ = useRef<HTMLTextAreaElement>(null);

  // Deleting a clip also removes its sheet and all its attempts (cascade); a clip still cited as a reference only goes with « Forcer ».
  const supprimer = (force: boolean) => {
    const question = force
      ? `Forcer la suppression du plan ${pad(plan.position)} ? Ses références d'assets seront détachées (les assets eux-mêmes restent dans le registre). Irréversible.`
      : `Supprimer définitivement le plan ${pad(plan.position)} · ${plan.titre} ? Sa fiche et ses essais sont supprimés avec lui. Irréversible.`;
    if (!window.confirm(question)) return;
    setErreurSuppression(null);
    startSuppression(async () => {
      const r = await retirerPlan(plan.id, force);
      if (!r.ok) setErreurSuppression(r.erreur);
      else router.refresh();
    });
  };

  // The text comes from the server (after a save, an « Itérer » elsewhere): we restart from it outside edit mode.
  useEffect(() => {
    if (!edition) setBrouillon(texte);
  }, [texte, edition]);

  // The field opens at the height of its text and receives the cursor at the end.
  useEffect(() => {
    const c = champ.current;
    if (!edition || !c) return;
    c.style.height = "auto";
    c.style.height = `${c.scrollHeight}px`;
  }, [edition, brouillon]);
  useEffect(() => {
    if (edition) {
      const c = champ.current;
      c?.focus();
      c?.setSelectionRange(c.value.length, c.value.length);
    }
  }, [edition]);

  const enregistrer = () => {
    if (brouillon.trim() === texte.trim()) {
      setEdition(false);
      return;
    }
    setErreur(null);
    startTransition(async () => {
      const r = await modifierTextePlan(plan.uuid, brouillon);
      if (!r.ok) {
        setErreur(r.erreur);
        return;
      }
      setEdition(false);
      router.refresh();
    });
  };
  const annuler = () => {
    setBrouillon(texte);
    setErreur(null);
    setEdition(false);
  };

  const blocs = blocsDeLecture(texte);

  return (
    <div className={`sl-ligne sl-plan${selectionne ? " is-sel" : ""}`}>
      <div className="sl-marge num">
        <b>{pad(plan.position)}</b>
        <span>{plan.duree} s</span>
      </div>
      <div className="sl-corps">
        {edition ? (
          <div className="sl-edition">
            <textarea
              ref={champ}
              className="sl-champ"
              aria-label={`Texte du plan ${pad(plan.position)}`}
              value={brouillon}
              disabled={pending}
              onChange={(e) => setBrouillon(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  enregistrer();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  annuler();
                }
              }}
            />
            <div className="sl-actions">
              <button type="button" className="btn btn-gold btn-sm" disabled={pending} onClick={enregistrer}>
                {pending ? "Enregistrement…" : "Enregistrer"}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={annuler}>
                Annuler
              </button>
              <small>Une action par ligne. Pour une réplique : NOM : « ce qu&rsquo;il dit » · Ctrl+Entrée enregistre, Échap annule</small>
            </div>
            {erreur ? (
              <p className="sl-erreur" role="alert">
                {erreur}
              </p>
            ) : null}
          </div>
        ) : (
          <div
            className="sl-lisible"
            role="button"
            tabIndex={0}
            aria-pressed={selectionne}
            aria-label={`Plan ${pad(plan.position)} : ${plan.titre}`}
            onClick={onSelection}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelection();
              }
            }}
          >
            {blocs.length === 0 ? <p className="sl-action sl-vide">Pas encore de description.</p> : null}
            {blocs.map((b, i) =>
              b.type === "action" ? (
                <p key={i} className="sl-action">
                  {b.texte}
                </p>
              ) : (
                <div key={i} className="sl-replique">
                  <p className="sl-perso">{b.perso}</p>
                  <p className="sl-parole">{b.texte}</p>
                </div>
              ),
            )}
          </div>
        )}
        {plan.intentionChangee ? <span className="sl-intention">{LIBELLE_INTENTION_CHANGEE[plan.intentionChangee]}</span> : null}
        {selectionne && !edition ? (
          <div className="sl-actions">
            <button type="button" className="btn btn-gold btn-sm" onClick={() => setEdition(true)}>
              Modifier le texte
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => router.push(plan.href)}>
              Ouvrir le plan →
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onDetails}>
              Détails
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={() => supprimer(false)} disabled={suppression} aria-label={`Supprimer le plan ${pad(plan.position)}`}>
              <Icone nom={suppression ? "encours" : "supprimer"} taille={14} /> Supprimer
            </button>
          </div>
        ) : null}
        {erreurSuppression ? (
          <p className="sl-erreur" role="alert">
            {erreurSuppression}{" "}
            <button type="button" className="btn btn-danger btn-sm" onClick={() => supprimer(true)} disabled={suppression}>
              Forcer
            </button>
          </p>
        ) : null}
      </div>
      {/* The clip's image, when a render exists: the first frame of the video, without storing anything. Without a render, no empty frame. */}
      {plan.src ? (
        <a className="sl-image" href={plan.href} title="Ouvrir l'atelier du plan" tabIndex={-1}>
          <Vignette src={plan.src} />
        </a>
      ) : null}
    </div>
  );
}
