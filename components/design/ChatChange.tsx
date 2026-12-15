"use client";

import { useState } from "react";
import type { CarteChangementVue, ChoixChangement, ChoixLigne } from "@/lib/agents/chat-change";
import { fusionnerARevoir } from "@/lib/agents/chat-change-revoir";

const DECIDE: Record<ChoixChangement, string> = { garder: "Ancienne version gardée", nouveau: "Nouvelle idée prise", melange: "Choix fait ligne par ligne" };

/** The « changement de direction » card under the screenwriter's message (mock-up C1, 2026-11-18; one choice per line since 2026-12-15): each
 * line is a value the author had that is replaced or removed, before → now, « Prendre » ticked by default. The author unticks what they do
 * not want, then validates (or keeps everything at once). What must be revised follows the lines ticked. Read only once decided, or once the
 * conversation went on; it then says, line by line, what was taken and kept. */
export function ChatChange({
  carte,
  actions,
  valider,
}: {
  carte: CarteChangementVue;
  /** The buttons work (last message, nothing running, not chosen yet). */
  actions: boolean;
  /** One answer per line, in the card's order. */
  valider: (choix: ChoixLigne[]) => void;
}) {
  const [prises, setPrises] = useState<boolean[]>(() => carte.points.map(() => true));
  const sujets = [...new Set(carte.points.map((p) => p.sujet ?? p.libelle))].join(" · ");
  // The exact subject of each line (« Mia (personnage) · tenue ») is shown as soon as it says more than the title.
  const precis = (p: CarteChangementVue["points"][number]) => carte.points.length > 1 || (p.sujet !== undefined && p.libelle !== p.sujet);
  const decide = carte.choix ? DECIDE[carte.choix] : null;
  const ouverte = actions && !decide;
  // What the line ended up as, on a decided card (a card from before the lines: its single choice).
  const etat = (p: CarteChangementVue["points"][number]): ChoixLigne | null => p.choix ?? (carte.choix === "garder" || carte.choix === "nouveau" ? carte.choix : null);
  const parLigne = carte.points.some((p) => p.aRevoir);
  const revoir = parLigne
    ? fusionnerARevoir(carte.points.filter((_, i) => (ouverte ? prises[i] : etat(carte.points[i]!) === "nouveau")).map((p) => p.aRevoir ?? []))
    : !ouverte && carte.choix === "garder" ? [] : carte.aRevoir;
  const nombrePrises = prises.filter(Boolean).length;
  return (
    <section className={`cc${decide || !actions ? " is-tranche" : ""}`} aria-label="Changement de direction">
      <div className="cc-tete">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="cc-icone"><path d="M4 8h13l-3-3M20 16H7l3 3" /></svg>
        <b>Changement de direction</b>
        <span className="cc-meta">· {sujets}</span>
        {carte.points.some((p) => p.cadre) ? <span className="cc-pastille">cadre du film</span> : null}
      </div>
      <div className="cc-corps">
        {carte.points.map((p, i) => {
          const e = etat(p);
          return (
            <div key={`${p.cle}-${p.libelle}`} className="cc-item">
              {ouverte ? (
                <label className="cc-choix">
                  <input type="checkbox" checked={prises[i]} onChange={() => setPrises((c) => c.map((x, j) => (j === i ? !x : x)))} />
                  <span>{precis(p) ? p.libelle : "Prendre la nouvelle valeur"}</span>
                  <em>{prises[i] ? "Je prends" : "Je garde l’ancienne"}</em>
                </label>
              ) : e ? (
                <p className="cc-etat">{e === "nouveau" ? "Pris" : "Gardé"}{precis(p) ? ` · ${p.libelle}` : ""}</p>
              ) : null}
              <div className={`cc-ligne${e === "garder" || (ouverte && !prises[i]) ? " is-gardee" : ""}`}>
                <div className="cc-cote">
                  <span className="cc-etiquette">Avant{precis(p) && !ouverte && !e ? ` · ${p.libelle}` : ""}</span>
                  <span className="cc-valeur is-avant">{p.avant}</span>
                </div>
                <span className="cc-fleche" aria-hidden="true">→</span>
                <div className="cc-cote is-apres">
                  <span className="cc-etiquette">Maintenant{precis(p) && !ouverte && !e ? ` · ${p.libelle}` : ""}</span>
                  <span className="cc-valeur">{p.apres}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {revoir.length ? (
        <div className="cc-revoir">
          <p>{ouverte ? "Avec ce que tu prends :" : "Ce qui est pris entraîne :"}</p>
          <ul>{revoir.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      ) : null}
      <div className="cc-pied">
        {decide ? (
          <span className="cc-decide is-choisi">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12l5 5L19 8" /></svg>
            {decide}
          </span>
        ) : actions ? (
          <>
            <button type="button" className="btn" onClick={() => valider(carte.points.map(() => "garder"))}>Tout garder</button>
            <button type="button" className="btn cc-prendre" onClick={() => valider(prises.map((x) => (x ? "nouveau" : "garder")))}>
              {nombrePrises === carte.points.length ? "Valider" : `Valider (${nombrePrises} sur ${carte.points.length} pris)`}
            </button>
          </>
        ) : (
          <span className="cc-decide">Tranché dans la conversation.</span>
        )}
      </div>
    </section>
  );
}
