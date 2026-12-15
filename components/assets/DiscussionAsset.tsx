"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MessagesSquare, X } from "lucide-react";
import {
  accepterCarteDAsset, envoyerDiscussionDAsset, ouvrirDiscussionDAsset, refuserCarteDAsset, reprendreDiscussionDAsset, viderDiscussionDAsset,
} from "@/app/assets/discussion-actions";
import type { CarteAsset, VueDiscussionAsset } from "@/lib/agents/discussion-asset";
import type { Resultat } from "@/lib/agents/types";
import { useTaches } from "@/components/tasks/TasksProvider";
import "../clip/discussion-plan.css";
import "./discussion-asset.css";

/** The concept artist's discussion about one asset (2026-12-15), under the instruction field of the workshop. It follows the plan discussion's layout
 * (components/clip/DiscussionPlan.tsx) and its styles. The card is the agreement before the graphics card is spent: « Accepter » writes the prompt,
 * the ticked brief corrections, and queues the attempt. */

type Props = {
  assetId: number;
  /** What the author is looking at in the workshop: « actuelle », an attempt's uuid, or nothing. */
  regard: string | null;
  /** The attempts that have an image, numbered as in the log. */
  essais: { uuid: string; numero: number }[];
  aImageActuelle: boolean;
};

const ETATS: Record<CarteAsset["etat"], string> = {
  proposee: "Proposée",
  acceptee: "Acceptée · essai lancé",
  refusee: "Refusée",
  perimee: "Périmée",
  remplacee: "Remplacée",
};
const LIBELLES_CHAMPS: Record<string, string> = {
  age: "Âge", apparence: "Apparence", gestuelle: "Gestuelle", reconnaissable: "Signe reconnaissable",
  description: "Description", couleur: "Couleur", ampleur: "Ampleur", comportement: "Comportement",
};

/** Opens the drawer, from the image viewer of the workshop (test feedback 2026-12-15: under the instruction field the thread was cramped). */
export function BoutonDiscussionAsset({ ouverte, basculer }: { ouverte: boolean; basculer: () => void }) {
  return (
    <button type="button" className="btn btn-fant btn-sm" aria-haspopup="dialog" aria-expanded={ouverte} onClick={basculer}>
      <MessagesSquare size={14} aria-hidden="true" /> Discuter de l&rsquo;image
    </button>
  );
}

/** The discussion in a drawer on the right, like the plan's prompt drawer: the image stays visible on the left. Esc or the cross closes it. */
export function DiscussionAsset({ fermer, ...props }: Props & { fermer: () => void }) {
  const router = useRouter();
  const { rafraichir } = useTaches();
  useEffect(() => {
    const echap = (e: KeyboardEvent) => e.key === "Escape" && fermer();
    document.addEventListener("keydown", echap);
    return () => document.removeEventListener("keydown", echap);
  }, [fermer]);
  return (
    <aside className="tm-tiroir is-large discussion-asset-tiroir" aria-label="Discussion avec le concept artist">
      <div className="tm-tiroir-hd">
        <span className="tm-tiroir-etiquette">Concept artist</span>
        <button type="button" className="tm-tiroir-fermer" aria-label="Fermer la discussion" onClick={fermer}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <Panneau {...props} apresAcceptation={() => { void rafraichir(); router.refresh(); }} />
    </aside>
  );
}

function Panneau({ assetId, regard, essais, aImageActuelle, apresAcceptation }: Props & { apresAcceptation: () => void }) {
  const flux = useRef<HTMLDivElement>(null);
  const presDuBas = useRef(true);
  const [vue, setVue] = useState<VueDiscussionAsset | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const [message, setMessage] = useState("");
  const [choix, setChoix] = useState<string | null>(regard);
  const [pending, transition] = useTransition();
  const uuid = vue?.uuid;
  const actif = vue?.tour?.statut === "en_cours" || vue?.tour?.statut === "en_attente";
  const bloque = !uuid || actif || pending;
  const carteActionnable = vue?.cartes.find((c) => c.etat === "proposee");

  // The panel follows what the workshop shows, until the author picks another image here.
  useEffect(() => setChoix(regard), [regard]);

  useEffect(() => {
    let ferme = false;
    void (async () => {
      const ouverture = await ouvrirDiscussionDAsset(assetId);
      if (ferme) return;
      if (!ouverture.ok) { setErreur(ouverture.erreur); return; }
      const fil = await reprendreDiscussionDAsset(ouverture.conversationUuid);
      if (!ferme) {
        setVue(fil);
        if (!fil) setErreur("Discussion introuvable.");
      }
    })().catch(() => { if (!ferme) setErreur("Impossible d’ouvrir la discussion."); })
      .finally(() => { if (!ferme) setChargement(false); });
    return () => { ferme = true; };
  }, [assetId]);

  useEffect(() => {
    if (!uuid || pending) return;
    let ferme = false;
    let minuteur: ReturnType<typeof setTimeout>;
    async function actualiser() {
      try {
        const fil = await reprendreDiscussionDAsset(uuid!);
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

  function agir<T extends object>(action: () => Promise<Resultat<T>>, succes?: (r: T) => void) {
    if (!uuid) return;
    setErreur(null);
    transition(async () => {
      try {
        const r = await action();
        if (r.ok) succes?.(r);
        else setErreur(r.erreur);
        setVue(await reprendreDiscussionDAsset(uuid));
      } catch {
        setErreur("La discussion est momentanément indisponible.");
      }
    });
  }

  function envoyer() {
    if (!uuid || bloque || !message.trim()) return;
    agir(() => envoyerDiscussionDAsset(uuid, message, choix), () => {
      presDuBas.current = true;
      setMessage("");
    });
  }

  const valeurSelect = choix === "actuelle" && aImageActuelle ? "actuelle" : essais.find((e) => e.uuid === choix)?.uuid ?? "";
  return (
    <div className="discussion-asset-panneau">
      <header className="discussion-asset-entete">
        <p className="discussion-plan-note">Dis ce qui cloche sur l’image : le concept artist cherche la cause et propose un prompt corrigé. Rien ne part au GPU avant ton « Accepter ».</p>
        <button type="button" className="btn btn-ghost" disabled={bloque} onClick={() => agir(() => viderDiscussionDAsset(assetId), () => setMessage(""))}>
          Nouvelle discussion
        </button>
      </header>
      <div ref={flux} className="discussion-plan-flux discussion-asset-flux" role="log" aria-label="Messages de la discussion" onScroll={(e) => {
        const zone = e.currentTarget;
        presDuBas.current = zone.scrollHeight - zone.clientHeight - zone.scrollTop < 70;
      }}>
        {chargement && <p className="discussion-plan-note">Ouverture de la discussion…</p>}
        {!chargement && vue?.messages.length === 0 && <p className="discussion-plan-note">Par exemple : « pourquoi ressort-elle en dessin animé ? »</p>}
        {vue?.messages.map((m, index) => {
          const carte = vue.cartes.find((c) => c.id === m.discussion?.carteId);
          return (
            <div className={`discussion-plan-tour is-${m.role}`} key={`${m.at}-${index}`}>
              <p>{m.content}</p>
              {carte && <CarteProposition carte={carte} desactiver={bloque}
                actionnable={carte.id === carteActionnable?.id && !!uuid}
                accepter={(champs) => agir(() => accepterCarteDAsset(uuid!, carte.id, champs), apresAcceptation)}
                refuser={() => agir(() => refuserCarteDAsset(uuid!, carte.id))} />}
            </div>
          );
        })}
      </div>
      <form className="discussion-plan-saisie" onSubmit={(e) => { e.preventDefault(); envoyer(); }}>
        {actif && <p role="status" className="discussion-plan-note">{vue?.tour?.statut === "en_attente" ? "Réponse en file" : "Réponse en cours"}</p>}
        {erreur && <p role="alert" className="discussion-plan-erreur">{erreur}</p>}
        {vue?.tour?.statut === "echoue" && <p role="alert" className="discussion-plan-erreur">{vue.tour.erreur ?? "La réponse a échoué. Tu peux renvoyer ton message."}</p>}
        <div className="discussion-plan-essai">
          <label>
            Image montrée au concept artist
            <select value={valeurSelect} disabled={bloque} onChange={(e) => setChoix(e.target.value || null)}>
              <option value="">Aucune image</option>
              {aImageActuelle && <option value="actuelle">Image actuelle</option>}
              {essais.map((e) => <option key={e.uuid} value={e.uuid}>Essai n°{e.numero}</option>)}
            </select>
          </label>
        </div>
        <div className="discussion-plan-envoi">
          <textarea aria-label="Message pour le concept artist" placeholder="Pose une question ou décris ce qui ne va pas…" rows={2}
            maxLength={4000} value={message} disabled={bloque} onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); envoyer(); } }} />
          <button type="submit" className="btn btn-ghost" disabled={bloque || !message.trim()}>Envoyer</button>
        </div>
      </form>
    </div>
  );
}

function CarteProposition({ carte, actionnable, desactiver, accepter, refuser }: {
  carte: CarteAsset; actionnable: boolean; desactiver: boolean; accepter: (champs: string[]) => void; refuser: () => void;
}) {
  // The brief corrections are ticked by default: the author unticks the ones he does not want.
  const [coches, setCoches] = useState<Set<string>>(() => new Set(carte.brief.map((b) => b.champ)));
  const bascule = (champ: string) => setCoches((c) => { const n = new Set(c); if (n.has(champ)) n.delete(champ); else n.add(champ); return n; });
  return (
    <article className="discussion-plan-carte" data-etat={carte.etat}>
      <header><h3>Proposition du concept artist</h3><span>{ETATS[carte.etat]}</span></header>
      <dl>
        <div>
          <dt>Prompt · {carte.methode === "edition" ? "retouche de l’image regardée" : "nouvelle image sans base"}</dt>
          <dd className="discussion-plan-note">{carte.raisonPrompt}</dd>
          <dd><details><summary>Voir le prompt complet ({carte.prompt.length} caractères)</summary><p className="discussion-asset-prompt">{carte.prompt}</p></details></dd>
        </div>
        {carte.brief.map((b) => (
          <div key={b.champ}>
            <dt>
              <label>
                <input type="checkbox" checked={coches.has(b.champ)} disabled={!actionnable || desactiver} onChange={() => bascule(b.champ)} />{" "}
                Brief · {LIBELLES_CHAMPS[b.champ] ?? b.champ}
              </label>
            </dt>
            <dd><b>Avant</b> {carte.observe.brief?.[b.champ] || "Non renseigné"}</dd>
            <dd><b>Après</b> {b.valeur}</dd>
            <dd className="discussion-plan-note">{b.raison}</dd>
          </div>
        ))}
      </dl>
      {carte.erreur && <p className="discussion-plan-erreur">{carte.erreur}</p>}
      {actionnable && (
        <footer>
          <p className="discussion-plan-note">
            Accepter écrit {carte.methode === "generation" ? "ce prompt dans l’asset, " : ""}applique les corrections cochées du brief et lance un essai sur le GPU.
          </p>
          <button className="btn tm-btn-ligne" type="button" disabled={desactiver} onClick={() => accepter([...coches])}>Accepter et lancer l’essai</button>{" "}
          <button className="btn btn-ghost" type="button" disabled={desactiver} onClick={refuser}>Refuser</button>
        </footer>
      )}
    </article>
  );
}
