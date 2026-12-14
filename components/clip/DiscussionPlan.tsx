"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { MessagesSquare, X } from "lucide-react";
import { appliquerCarte, envoyerDiscussion, ouvrirDiscussion, reprendreDiscussion, suivreCarteDiscussion, viderDiscussion } from "@/app/plans/discussion-actions";
import type { SuiviCarteDiscussion, VueDiscussionPlan } from "@/lib/agents/discussion-plan";
import type { ContexteTourDiscussion } from "@/lib/agents/discussion-output";
import type { Resultat } from "@/lib/agents/types";
import { estTempsFort, LIBELLE_TEMPS_FORT } from "@/lib/h3ir/settings";
import { libelleAsset } from "@/lib/assets/assetCode";
import { useTaches } from "@/components/tasks/TasksProvider";
import { VignettesDiscussion } from "./DiscussionThumbnails";
import "./discussion-plan.css";

type Props = {
  planId: number;
  cible: string;
  baseHref: string;
  registreHref: string;
  essais: { id: number; numero: number }[];
  essaiInitial?: number;
  nomsReferences: Record<string, string>;
};
type Carte = VueDiscussionPlan["cartes"][number];
const ETATS: Record<Carte["etat"], string> = {
  proposee: "Proposée",
  acceptee: "Acceptée · en attente de son tour",
  en_reecriture: "En réécriture",
  rendu_en_file: "Rendu en file",
  appliquee: "Appliquée",
  echec: "Échec",
  perimee: "Périmée",
  remplacee: "Remplacée",
};

const Discussion = createContext<{
  ouvrir: (bouton: HTMLButtonElement) => void; ouverte: boolean; id: string;
  suivi: SuiviCarteDiscussion | null; href: string; reprendre: () => void; repriseEnCours: boolean; erreurReprise: string | null;
} | null>(null);

export function BoutonDiscussionPlan() {
  const discussion = useContext(Discussion);
  if (!discussion) return null;
  const { suivi } = discussion;
  return (
    <div className="discussion-plan-actions">
      <button className="btn btn-ghost discussion-plan-bouton" type="button" aria-haspopup="dialog" aria-expanded={discussion.ouverte}
        aria-controls={discussion.ouverte ? discussion.id : undefined} onClick={(e) => discussion.ouvrir(e.currentTarget)}>
        <MessagesSquare size={16} aria-hidden="true" /> Discuter du plan
      </button>
      {suivi && (
        <div className="discussion-plan-suivi" data-etat={suivi.etat}>
          <span role="status">Carte · {ETATS[suivi.etat]}</span>
          {suivi.renduId != null && <Link href={`${discussion.href}?rendu=${suivi.renduId}`}>Essai n°{suivi.numeroRendu}</Link>}
          {suivi.etat === "echec" && <button className="btn btn-ghost" type="button" disabled={discussion.repriseEnCours} onClick={discussion.reprendre}>Reprendre</button>}
          {suivi.erreur && <small>{suivi.erreur}</small>}
          {discussion.erreurReprise && <small role="alert">{discussion.erreurReprise}</small>}
        </div>
      )}
    </div>
  );
}

export function DiscussionPlanProvider({ children, suiviInitial, ...props }: Props & { children: ReactNode; suiviInitial: SuiviCarteDiscussion | null }) {
  const router = useRouter();
  const { rafraichir } = useTaches();
  const [ouverte, setOuverte] = useState(false);
  const [suiviLocal, setSuiviLocal] = useState<SuiviCarteDiscussion | null>(null);
  const [erreurReprise, setErreurReprise] = useState<string | null>(null);
  const [repriseEnCours, reprendreTransition] = useTransition();
  const declencheur = useRef<HTMLButtonElement>(null);
  const planId = props.planId;
  const id = useId();
  const suivi = suiviLocal && (!suiviInitial || suiviLocal.demandeId >= suiviInitial.demandeId) ? suiviLocal : suiviInitial;
  const suiviActif = suivi?.etat === "acceptee" || suivi?.etat === "en_reecriture" || suivi?.etat === "rendu_en_file";
  const cleSuivi = suivi ? `${suivi.demandeId}:${suivi.etat}:${suivi.renduId ?? ""}` : null;
  const dernierSuivi = useRef(cleSuivi);

  useEffect(() => {
    if (!suiviActif) return;
    let ferme = false;
    let minuteur = setTimeout(actualiser, 3000);
    async function actualiser() {
      try {
        const prochain = await suivreCarteDiscussion(planId);
        if (!ferme && prochain) setSuiviLocal(prochain);
      } catch {
        // Keep the last known state while the next poll is pending.
      } finally {
        if (!ferme) minuteur = setTimeout(actualiser, 3000);
      }
    }
    return () => { ferme = true; clearTimeout(minuteur); };
  }, [planId, suiviActif]);

  useEffect(() => {
    if (cleSuivi !== dernierSuivi.current) {
      dernierSuivi.current = cleSuivi;
      router.refresh();
    }
  }, [cleSuivi, router]);

  function fermer() {
    setOuverte(false);
    requestAnimationFrame(() => declencheur.current?.focus({ preventScroll: true }));
  }
  function suivre(uuidDiscussion: string, carte: Carte) {
    if (carte.demandeId == null) return;
    setErreurReprise(null);
    setSuiviLocal({
      uuidDiscussion, demandeId: carte.demandeId, id: carte.id, etat: carte.etat,
      erreur: carte.erreur, renduId: carte.renduId, numeroRendu: carte.numeroRendu,
    });
  }
  function reprendre() {
    if (!suivi || repriseEnCours) return;
    setErreurReprise(null);
    reprendreTransition(async () => {
      try {
        const r = await appliquerCarte(suivi.uuidDiscussion, suivi.id);
        if (r.ok) {
          suivre(suivi.uuidDiscussion, r.carte);
          void rafraichir();
        } else {
          setErreurReprise(r.erreur);
          setSuiviLocal(await suivreCarteDiscussion(planId));
        }
      } catch {
        setErreurReprise("Impossible de reprendre cette carte.");
      }
    });
  }
  return (
    <Discussion.Provider value={{ id, ouverte, suivi, href: props.baseHref, reprendre, repriseEnCours, erreurReprise, ouvrir: (bouton) => { declencheur.current = bouton; setOuverte(true); } }}>
      <div className={ouverte ? "discussion-plan-layout is-open" : undefined}>
        {children}
        {ouverte && <PanneauDiscussionPlan {...props} id={id} fermer={fermer} suivre={suivre} />}
      </div>
    </Discussion.Provider>
  );
}

function PanneauDiscussionPlan({ planId, cible, baseHref, registreHref, essais, essaiInitial, nomsReferences, id, fermer, suivre }: Props & { id: string; fermer: () => void; suivre: (uuid: string, carte: Carte) => void }) {
  const { rafraichir } = useTaches();
  const dialog = useRef<HTMLDialogElement>(null);
  const flux = useRef<HTMLDivElement>(null);
  const presDuBas = useRef(true);
  const [vue, setVue] = useState<VueDiscussionPlan | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const [message, setMessage] = useState("");
  const [essai, setEssai] = useState(essaiInitial);
  const [montrer, setMontrer] = useState(false);
  const [pending, transition] = useTransition();
  const [contexteOuvert, setContexteOuvert] = useState(false);
  const uuid = vue?.uuid;
  const actif = vue?.tour?.statut === "en_cours" || vue?.tour?.statut === "en_attente";
  const numeroEssai = essais.find((e) => e.numero === essai)?.numero ?? essais[0]?.numero;
  const bloque = !uuid || actif || pending;
  const contexte = vue?.messages.slice().reverse().find((m) => m.discussion)?.discussion?.contexte;
  const carteActionnable = vue?.cartes.find((c) => c.etat === "proposee");

  useLayoutEffect(() => {
    const panneau = dialog.current;
    if (!panneau) return;
    const mobile = window.matchMedia("(max-width: 760px)");
    function adapter() {
      if (!panneau) return;
      if (panneau.open) panneau.close();
      if (mobile.matches) panneau.showModal();
      else panneau.show();
      setContexteOuvert(!mobile.matches);
    }
    const viewport = window.visualViewport;
    const barre = document.querySelector<HTMLElement>(".topbar");
    const ajusterBarre = () => panneau.style.setProperty("--discussion-barre", `${(barre?.offsetHeight ?? 0) + 10}px`);
    const tailleBarre = new ResizeObserver(ajusterBarre);
    function ajusterClavier() {
      if (!panneau || !viewport) return;
      panneau.style.setProperty("--discussion-hauteur", `${viewport.height}px`);
      panneau.style.setProperty("--discussion-haut", `${viewport.offsetTop}px`);
      if (presDuBas.current && flux.current) flux.current.scrollTop = flux.current.scrollHeight;
    }
    adapter();
    ajusterClavier();
    ajusterBarre();
    if (barre) tailleBarre.observe(barre);
    mobile.addEventListener("change", adapter);
    viewport?.addEventListener("resize", ajusterClavier);
    viewport?.addEventListener("scroll", ajusterClavier);
    return () => {
      panneau.close();
      tailleBarre.disconnect();
      mobile.removeEventListener("change", adapter);
      viewport?.removeEventListener("resize", ajusterClavier);
      viewport?.removeEventListener("scroll", ajusterClavier);
    };
  }, []);

  useEffect(() => {
    let ferme = false;
    void (async () => {
      const ouverture = await ouvrirDiscussion(planId);
      if (ferme) return;
      if (!ouverture.ok) { setErreur(ouverture.erreur); return; }
      const fil = await reprendreDiscussion(ouverture.conversationUuid);
      if (!ferme) {
        setVue(fil);
        if (!fil) setErreur("Discussion introuvable.");
      }
    })().catch(() => { if (!ferme) setErreur("Impossible d’ouvrir la discussion."); })
      .finally(() => { if (!ferme) setChargement(false); });
    return () => { ferme = true; };
  }, [planId]);

  useEffect(() => {
    if (!uuid || pending) return;
    let ferme = false;
    let minuteur: ReturnType<typeof setTimeout>;
    async function actualiser() {
      try {
        const fil = await reprendreDiscussion(uuid!);
        if (!ferme && fil) setVue(fil);
      } catch {
        // A temporary read error should not discard the open thread.
      } finally {
        if (!ferme) minuteur = setTimeout(actualiser, 3000);
      }
    }
    minuteur = setTimeout(actualiser, 3000);
    return () => { ferme = true; clearTimeout(minuteur); };
  }, [uuid, pending]);

  useLayoutEffect(() => {
    if (presDuBas.current && flux.current) flux.current.scrollTop = flux.current.scrollHeight;
  }, [vue?.messages.length, vue?.tour?.statut]);

  function agir<T extends object>(action: () => Promise<Resultat<T>>, succes?: (r: T) => void, fermerApres = false) {
    if (!uuid) return;
    setErreur(null);
    transition(async () => {
      try {
        const r = await action();
        if (r.ok) {
          succes?.(r);
          void rafraichir();
          if (fermerApres) { fermer(); return; }
        } else setErreur(r.erreur);
        setVue(await reprendreDiscussion(uuid));
      } catch {
        setErreur("La discussion est momentanément indisponible.");
      }
    });
  }

  function envoyer() {
    if (!uuid || bloque || !message.trim()) return;
    agir(() => envoyerDiscussion(uuid, message, numeroEssai, montrer && numeroEssai != null), () => {
      presDuBas.current = true;
      setMessage("");
    });
  }

  return (
    <dialog ref={dialog} id={id} className="discussion-plan" aria-labelledby={`${id}-titre`}
      onCancel={(e) => { e.preventDefault(); fermer(); }}
      onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); fermer(); } }}>
      <header className="discussion-plan-entete">
        <div>
          <h2 id={`${id}-titre`}>Assistant réalisateur</h2>
          <p>{cible}</p>
        </div>
        <button type="button" className="btn btn-ghost" disabled={bloque} onClick={() => agir(() => viderDiscussion(planId), () => setMessage(""))}>
          Nouvelle discussion
        </button>
        <button type="button" autoFocus className="btn btn-ghost discussion-plan-fermer" onClick={fermer} aria-label="Fermer la discussion">
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      {contexte && <ContexteDiscussion contexte={contexte} baseHref={baseHref} registreHref={registreHref} ouvert={contexteOuvert}
        changer={setContexteOuvert} fermer={fermer} />}
      <div ref={flux} className="discussion-plan-flux" role="log" aria-label="Messages de la discussion" onScroll={(e) => {
        const zone = e.currentTarget;
        presDuBas.current = zone.scrollHeight - zone.clientHeight - zone.scrollTop < 70;
      }}>
        {chargement && <p className="discussion-plan-note">Ouverture de la discussion…</p>}
        {!chargement && vue?.messages.length === 0 && <p className="discussion-plan-note">Pose une question sur ce que ce plan doit raconter ou sur l’essai que tu regardes.</p>}
        {vue?.messages.map((m, index) => {
          const carte = vue.cartes.find((c) => c.id === m.discussion?.carteId);
          return (
            <div className={`discussion-plan-tour is-${m.role}`} key={`${m.at}-${index}`}>
              <p>{m.content}</p>
              {m.essaiMontre && <VignettesDiscussion key={m.essaiMontre.renduId} uuid={vue.uuid} essai={m.essaiMontre} retire={m.essaiRetire} />}
              {carte && <CarteIntention carte={carte} noms={nomsReferences} baseHref={baseHref} fermer={fermer}
                appliquer={carte.id === carteActionnable?.id && uuid ? () => agir(() => appliquerCarte(uuid, carte.id), (r) => suivre(uuid, r.carte), true) : undefined}
                desactiver={bloque} />}
            </div>
          );
        })}
      </div>
      <form className="discussion-plan-saisie" onSubmit={(e) => { e.preventDefault(); envoyer(); }}>
        {actif && <p role="status" className="discussion-plan-note">{vue?.tour?.statut === "en_attente" ? "Réponse en file" : "Réponse en cours"}</p>}
        {erreur && <p role="alert" className="discussion-plan-erreur">{erreur}</p>}
        {vue?.tour?.statut === "echoue" && <p role="alert" className="discussion-plan-erreur">{vue.tour.erreur ?? "La réponse a échoué. Tu peux renvoyer ton message."}</p>}
        {vue?.tour?.statut === "annulee" && <p role="status" className="discussion-plan-note">Tour annulé.</p>}
        <div className="discussion-plan-essai">
          <label>
            Essai discuté
            <select value={numeroEssai ?? ""} disabled={bloque || !essais.length} onChange={(e) => setEssai(Number(e.target.value))}>
              {!essais.length && <option value="">Aucun essai terminé</option>}
              {essais.map((e) => <option key={e.id} value={e.numero}>Essai n°{e.numero}</option>)}
            </select>
          </label>
          <label><input type="checkbox" checked={montrer && numeroEssai != null} disabled={bloque || numeroEssai == null}
            onChange={(e) => setMontrer(e.target.checked)} /> Montrer l’essai</label>
        </div>
        <div className="discussion-plan-envoi">
          <textarea aria-label="Message pour l’assistant réalisateur" placeholder="Pose une question ou propose une idée…" rows={2}
            maxLength={4000} value={message} disabled={bloque} onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); envoyer(); } }} />
          <button type="submit" className="btn btn-ghost" disabled={bloque || !message.trim()}>Envoyer</button>
        </div>
      </form>
    </dialog>
  );
}

function ContexteDiscussion({ contexte, baseHref, registreHref, ouvert, changer, fermer }: {
  contexte: ContexteTourDiscussion; baseHref: string; registreHref: string; ouvert: boolean; changer: (v: boolean) => void; fermer: () => void;
}) {
  const montage = baseHref.slice(0, baseHref.lastIndexOf("/"));
  return (
    <details className="discussion-plan-contexte" open={ouvert} onToggle={(e) => changer(e.currentTarget.open)}>
      <summary>Contexte de la dernière réponse</summary>
      <ul>
        {contexte.sources.map((s, index) => {
          const href = s.renduId != null ? `${baseHref}?rendu=${s.renduId}`
            : s.type === "episode" && s.ref === "montage" ? montage
            : s.type === "registre" ? registreHref : s.type === "plan" && s.ref ? `${montage}/${s.ref}` : baseHref;
          return <li key={index}><Link href={href} onClick={fermer}>{s.libelle}</Link>
            {s.renduId != null && contexte.vignettes ? ` · ${contexte.vignettes} vignette${contexte.vignettes > 1 ? "s" : ""} transmise${contexte.vignettes > 1 ? "s" : ""}` : null}</li>;
        })}
        {contexte.omissions.map((texte) => <li className="discussion-plan-note" key={texte}>{texte}</li>)}
      </ul>
    </details>
  );
}

function CarteIntention({ carte, noms, baseHref, fermer, appliquer, desactiver }: {
  carte: Carte; noms: Props["nomsReferences"]; baseHref: string; fermer: () => void; appliquer?: () => void; desactiver: boolean;
}) {
  const { observe, decisions, raisons } = carte;
  const refsAvant = observe.references.flatMap((r) => r.code ? [r.code] : []);
  const refsApres = [
    ...observe.references.flatMap((r) => r.code && !(r.type === "picture" && decisions.references?.retirer.includes(r.code)) ? [r.code] : []),
    ...(decisions.references?.ajouter ?? []),
  ];
  const references = (codes: string[]) => codes.map((code) => noms[code] ?? libelleAsset({ code })).join(", ") || "Aucune";
  const reglage = (valeur: string) => estTempsFort(valeur) ? LIBELLE_TEMPS_FORT : "Normal";
  const lignes = [
    { champ: "Intention", raison: raisons.intention, avant: observe.intention, apres: decisions.description },
    { champ: "Durée", raison: raisons.dureeSecondes, avant: `${observe.duree} s`, apres: decisions.dureeSecondes != null ? `${decisions.dureeSecondes} s` : undefined },
    { champ: "Références", raison: raisons.references, avant: references(refsAvant), apres: decisions.references ? references(refsApres) : undefined },
    { champ: "Mise en scène", raison: raisons.tempsFort, avant: reglage(observe.creativite), apres: decisions.reglages?.creativite ? reglage(decisions.reglages.creativite) : undefined },
  ];
  return (
    <article className="discussion-plan-carte" data-etat={carte.etat}>
      <header><h3>Carte d’intention</h3><span>{ETATS[carte.etat]}</span></header>
      <dl>
        {lignes.filter((l) => l.apres !== undefined).map((l) => (
          <div key={l.champ}>
            <dt>{l.champ}</dt>
            <dd><b>Avant</b> {l.avant || "Non renseigné"}</dd>
            <dd><b>Après</b> {l.apres}</dd>
            <dd className="discussion-plan-note">{l.raison}</dd>
          </div>
        ))}
      </dl>
      {carte.erreur && <p className="discussion-plan-erreur">{carte.erreur}</p>}
      {appliquer && (
        <footer>
          {carte.etat === "proposee" && <p className="discussion-plan-note">Cette carte réécrit la fiche et lance un nouvel aperçu. Les essais précédents restent disponibles.</p>}
          <button className="btn tm-btn-ligne" type="button" disabled={desactiver} onClick={appliquer}>
            Appliquer et relancer
          </button>
        </footer>
      )}
      {carte.renduId != null && <Link href={`${baseHref}?rendu=${carte.renduId}`} onClick={fermer}>Voir l’essai n°{carte.numeroRendu}</Link>}
    </article>
  );
}
