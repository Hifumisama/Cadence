"use client";

import "./pitch.css";
import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { annulerPitch, demanderIdee, demanderPitch, lirePitch, type SuiviPitch } from "@/app/nouveau/actions";
import { PITCH_MAX_LENGTH, addVersion, editByHand } from "@/lib/pitch/pitch";
import { IDEES_RETENUES, pitchCourant, type EtatPitch, type SorteTache } from "@/lib/projects/design-ui";
import { EnteteScene } from "./Scenes";
import type { PropsScene } from "./types";

const SUIVI_MS = 1500;

type Reponse = { ok: true; runUuid: string } | { ok: false; erreur: string };

/** The pitch with what the task brought: a new idea in the field, or one more version of the text. */
function avecResultat(pitch: EtatPitch, s: SuiviPitch | null): EtatPitch {
  const rendu = { ...pitch, tache: null };
  if (s?.statut !== "termine") return rendu;
  if ("idee" in s) return { ...rendu, idee: s.idee, idees: [...rendu.idees, s.idee].slice(-IDEES_RETENUES) };
  return { ...rendu, versions: addVersion(rendu.versions, s.texte) };
}

/** The pitch step: an idea (typed, or proposed by the model in the chosen genre) becomes a short story, then the user changes it,
 * by hand in the text or by asking. The writing goes through the worker's queue; its task is kept in the assistant's state, so
 * that leaving the step does not lose it. */
export function ScenePitch({ etat, maj }: PropsScene) {
  const { idee, idees, genreTon, reflexion, versions, tache } = etat.pitch;
  const courant = versions.at(-1);
  const texte = pitchCourant(etat);
  const [consigne, setConsigne] = useState("");
  const [suivi, setSuivi] = useState<SuiviPitch | null>(null);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const occupe = envoi || tache != null;
  // Only while the field is empty or holds a proposed idea: the user's own words are never overwritten.
  const ideeProposable = !idee.trim() || idees.includes(idee);

  const poser = useCallback((p: Partial<EtatPitch>) => maj((e) => ({ ...e, pitch: { ...e.pitch, ...p } })), [maj]);

  // Follows the task: its result joins the pitch, a failure is said; either way the task is dropped.
  const runUuid = tache?.runUuid;
  const sorte = tache?.sorte;
  useEffect(() => {
    if (!runUuid) return;
    let fini = false;
    const lire = async () => {
      setMaintenant(Date.now());
      const r = await lirePitch(runUuid).catch(() => null); // the server is restarting: next round
      if (fini || !r) return;
      const s = r.ok ? r.suivi : null;
      setSuivi(s);
      if (s && (s.statut === "en_attente" || s.statut === "en_cours")) return;
      fini = true;
      maj((e) => (e.pitch.tache?.runUuid !== runUuid ? e : { ...e, pitch: avecResultat(e.pitch, s) }));
      if (!r.ok) setErreur(r.erreur);
      else if (s?.statut === "echoue") setErreur(`Le scénariste n’a pas pu répondre. ${s.erreur}`);
      else if (s?.statut === "termine" && sorte === "retouche") setConsigne("");
    };
    void lire();
    const t = setInterval(() => void lire(), SUIVI_MS);
    return () => {
      fini = true;
      clearInterval(t);
    };
  }, [runUuid, sorte, maj]);

  /** Sends a request with the frame chosen in the previous steps, then keeps its task. */
  const lancer = async (nouvelle: SorteTache, envoyer: (cadre: Parameters<typeof demanderIdee>[0]) => Promise<Reponse>) => {
    const { style } = etat;
    if (occupe || !style) return;
    setEnvoi(true);
    setErreur(null);
    setSuivi(null);
    try {
      const r = await envoyer({
        genreTon,
        dureeSecondes: etat.duree,
        langue: etat.langue,
        musique: etat.musique,
        style: style.source === "libre" ? { source: "libre", nom: style.nom || "Style libre", clause: style.clause } : style,
        precedentes: idees,
      });
      if (!r.ok) setErreur(r.erreur);
      else poser({ tache: { runUuid: r.runUuid, depuis: Date.now(), sorte: nouvelle } });
    } catch {
      setErreur("La demande n’a pas pu partir. Réessaie.");
    } finally {
      setEnvoi(false);
    }
  };

  const proposerIdee = () => void lancer("idee", demanderIdee);
  const proposerPitch = () => void lancer("pitch", (cadre) => demanderPitch({ ...cadre, idee, reflexion }));
  // A retouch needs the idea too: the model reads it again.
  const iterer = () => {
    const changement = consigne.trim();
    if (!changement || !texte.trim() || idee.trim().length < 3) return;
    void lancer("retouche", (cadre) => demanderPitch({ ...cadre, idee, reflexion, retouche: { pitch: texte, additions: courant?.additions ?? [], consigne: changement } }));
  };
  const surTouche = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    iterer();
  };

  const secondes = tache ? Math.max(0, Math.round((maintenant - tache.depuis) / 1000)) : 0;
  const annonce = !tache
    ? ""
    : suivi?.statut === "en_attente"
      ? `En attente dans la file${suivi.rang ? ` (rang ${suivi.rang})` : ""}…`
      : tache.sorte === "idee"
        ? "Le scénariste cherche une idée…"
        : reflexion && tache.sorte === "pitch"
          ? "Le scénariste réfléchit…"
          : "Le scénariste écrit…";
  const mots = texte.trim() ? texte.trim().split(/\s+/).length : 0;

  return (
    <>
      <EnteteScene acte="Acte 06" titre={<>Ton <em>pitch</em> ?</>} sous="Une idée en une phrase suffit : tu obtiens une courte histoire, que tu retouches à la main ou en le demandant." />
      <div className="cn-pitch">
        <label className="cn-pitch-champ">
          <span>Ton idée</span>
          <textarea className="field" rows={2} maxLength={600} value={idee} disabled={occupe} onChange={(e) => poser({ idee: e.target.value })} placeholder="Un duel au sommet, entre une magicienne élémentaliste, et un artiste martial." />
        </label>
        <div className="cn-pitch-reglages">
          <label className="cn-pitch-champ cn-pitch-genre">
            <span>Genre et ton (facultatif)</span>
            <input className="field" maxLength={120} value={genreTon} disabled={occupe} onChange={(e) => poser({ genreTon: e.target.value })} placeholder="Au choix du scénariste" />
          </label>
          {ideeProposable ? (
            <button type="button" className="btn btn-ghost" disabled={occupe} onClick={proposerIdee}>
              {idee.trim() ? "Une autre idée" : "Pas d’idée ? Propose-m’en une"}
            </button>
          ) : null}
        </div>
        <div className="cn-pitch-reglages">
          <label className="cn-pitch-champ">
            <span>Réflexion pour le pitch</span>
            <select className="field" value={reflexion ? "oui" : "non"} disabled={occupe} onChange={(e) => poser({ reflexion: e.target.value === "oui" })}>
              <option value="oui">Avec (environ une minute)</option>
              <option value="non">Sans (quelques secondes)</option>
            </select>
          </label>
          <button type="button" className="btn btn-gold" disabled={occupe || idee.trim().length < 3} onClick={proposerPitch}>{texte.trim() ? "Une autre proposition" : "Proposer un pitch"}</button>
        </div>

        <p className="cn-pitch-suivi" aria-live="polite">
          {annonce}
          {tache ? <span aria-hidden="true"> {secondes} s</span> : null}
          {tache ? <button type="button" className="btn btn-ghost" onClick={() => void annulerPitch(tache.runUuid)}>Annuler</button> : null}
        </p>
        {erreur ? <p className="cn-erreur" role="alert">{erreur}</p> : null}

        <label className="cn-pitch-champ">
          <span>Le pitch {courant ? "(tu peux écrire directement dedans)" : "(ou écris-le toi-même)"}</span>
          <textarea className="cn-pitch-texte" rows={4} maxLength={PITCH_MAX_LENGTH} value={texte} disabled={occupe} onChange={(e) => poser({ versions: editByHand(versions, e.target.value) })} />
        </label>
        <div className="cn-pitch-pied">
          {versions.length > 1 ? <button type="button" className="btn btn-ghost" disabled={occupe} onClick={() => poser({ versions: versions.slice(0, -1) })}>Revenir à la version précédente</button> : null}
          {texte.trim() ? <span>{mots} mots</span> : null}
        </div>

        {courant?.additions.length ? (
          <details className="cn-pitch-ajouts">
            <summary>Ajouts de l’IA ({courant.additions.length}){courant.byHand ? " · liste d’avant tes retouches à la main" : ""}</summary>
            <dl>
              {courant.additions.map((a, i) => (
                <div key={i}>
                  <dt>{a.ingredient}</dt>
                  <dd>{a.added}</dd>
                </div>
              ))}
            </dl>
          </details>
        ) : null}

        {texte.trim() ? (
          <section className="cn-pitch-retouche">
            <label htmlFor="cn-pitch-consigne" className="tm-intention-titre">
              Qu’est-ce qu’on change ? <small>Dis-le avec tes mots.</small>
            </label>
            <textarea id="cn-pitch-consigne" className="tm-consigne" rows={2} maxLength={600} value={consigne} disabled={occupe} onChange={(e) => setConsigne(e.target.value)} onKeyDown={surTouche} placeholder="Ex. Ça se passe de nuit, et à la fin ils s’allient." />
            <div className="cn-pitch-pied">
              <button type="button" className="btn btn-gold" disabled={occupe || !consigne.trim() || idee.trim().length < 3} title={idee.trim().length < 3 ? "Écris aussi ton idée en haut." : undefined} onClick={iterer}>Itérer</button>
              <span>Ctrl + Entrée</span>
            </div>
          </section>
        ) : null}
      </div>
    </>
  );
}
