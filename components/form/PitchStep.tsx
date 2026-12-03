"use client";

import "../design/pitch.css";
import "./form.css";
import { useEffect, useState, type KeyboardEvent } from "react";
import { EnteteScene } from "@/components/design/Scenes";
import { CHANGE_MAX, FORM_MAX_SECONDS, GENRE_MAX, IDEA_MAX, TITLE_MAX, TONE_MAX, canRevertPitch } from "@/lib/form/draft";
import { PITCH_MAX_LENGTH } from "@/lib/pitch/pitch";
import { DUREE_MIN_SECONDES, LANGUAGE_CHOICES, PAS_SECONDES_CADRAN } from "@/lib/projects/design";
import { minutesSecondes } from "@/lib/projects/design-ui";
import type { FormHandle } from "./useFormDraft";

const DURATION_PRESETS = [30, 60, 90, 120, 150, 180];

/** The pitch step: the format (duration, dialogue), then the genre and an idea (typed, or proposed by the model) become a short story
 * with its tone and its title, which the user changes by hand or by asking. */
export function PitchStep({ form }: { form: FormHandle }) {
  const { draft, change, ask, cancel } = form;
  const followUp = form.followUps.pitch;
  const revisionsDone = form.revisionsDone.pitch ?? 0;
  const { idea, proposedIdeas, genre, thinking, durationSeconds, language } = draft.inputs;
  const doc = draft.documents.pitch;
  const pitch = doc.current;
  const text = pitch?.text ?? "";
  const task = draft.tasks.pitch;
  const locked = form.busy || task != null;
  const [instruction, setInstruction] = useState("");
  const [now, setNow] = useState(() => Date.now());
  // Only while the field is empty or holds a proposed idea: the user's own words are never overwritten.
  const ideaProposable = !idea.trim() || proposedIdeas.includes(idea);

  useEffect(() => {
    if (revisionsDone) setInstruction("");
  }, [revisionsDone]);
  useEffect(() => {
    if (!task) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [task]);

  const inputs = (patch: Partial<typeof draft.inputs>) => change({ type: "inputs", patch });
  const edit = (patch: { text?: string; tone?: string; title?: string }) => change({ type: "pitchEdit", patch });
  const iterate = () => {
    if (!locked && instruction.trim() && text.trim()) void ask({ kind: "revision", change: instruction.trim() });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    iterate();
  };

  const seconds = task ? Math.max(0, Math.round((now - task.since) / 1000)) : 0;
  const progress = !task
    ? ""
    : followUp?.statut === "en_attente"
      ? `En attente dans la file${followUp.rang ? ` (rang ${followUp.rang})` : ""}…`
      : task.kind === "idea"
        ? "Le scénariste cherche une idée…"
        : thinking && task.kind === "pitch"
          ? "Le scénariste réfléchit…"
          : "Le scénariste écrit…";
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <>
      <EnteteScene acte="Acte 01" titre={<>Ton <em>pitch</em> ?</>} sous="Le format, le genre et une idée en une phrase suffisent : tu obtiens une courte histoire, son ton et un titre, que tu retouches à la main ou en le demandant." />
      <div className="cn-pitch">
        <fieldset className="cn-form-format" disabled={locked}>
          <legend>Format</legend>
          <div className="cn-pitch-champ">
            <span>Durée : <b>{minutesSecondes(durationSeconds)}</b></span>
            <div className="cn-presets">
              {DURATION_PRESETS.map((s) => (
                <button key={s} type="button" aria-pressed={durationSeconds === s} onClick={() => inputs({ durationSeconds: s })}>{minutesSecondes(s)}</button>
              ))}
            </div>
            <input type="range" aria-label="Durée du film, en secondes" aria-valuetext={minutesSecondes(durationSeconds)} min={DUREE_MIN_SECONDES} max={FORM_MAX_SECONDS} step={PAS_SECONDES_CADRAN} value={durationSeconds} onChange={(e) => inputs({ durationSeconds: Number(e.target.value) })} />
          </div>
          <label className="cn-pitch-champ">
            <span>Dialogues</span>
            <select className="field" value={language} onChange={(e) => inputs({ language: e.target.value })}>
              {LANGUAGE_CHOICES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </label>
        </fieldset>

        <div className="cn-form-deux">
          <label className="cn-pitch-champ">
            <span>Genre (quel type d’histoire)</span>
            <input className="field" maxLength={GENRE_MAX} value={genre} disabled={locked} onChange={(e) => inputs({ genre: e.target.value })} placeholder="Au choix du scénariste" />
          </label>
          <label className="cn-pitch-champ">
            <span>Ton (comment on la raconte)</span>
            <input className="field" maxLength={TONE_MAX} value={pitch?.tone ?? ""} disabled={locked} onChange={(e) => edit({ tone: e.target.value })} placeholder="Proposé par le scénariste" />
          </label>
        </div>

        <label className="cn-pitch-champ">
          <span>Ton idée</span>
          <textarea className="field" rows={2} maxLength={IDEA_MAX} value={idea} disabled={locked} onChange={(e) => inputs({ idea: e.target.value })} placeholder="Un duel au sommet, entre une magicienne élémentaliste, et un artiste martial." />
        </label>
        {ideaProposable ? (
          <div className="cn-pitch-pied">
            <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => void ask({ kind: "idea" })}>{idea.trim() ? "Une autre idée" : "Pas d’idée ? Propose-m’en une"}</button>
          </div>
        ) : null}
        <div className="cn-pitch-reglages">
          <label className="cn-pitch-champ">
            <span>Réflexion pour la création</span>
            <select className="field" value={thinking ? "oui" : "non"} disabled={locked} onChange={(e) => inputs({ thinking: e.target.value === "oui" })}>
              <option value="oui">Avec (environ une minute)</option>
              <option value="non">Sans (quelques secondes)</option>
            </select>
          </label>
          <button type="button" className="btn btn-gold" disabled={locked || idea.trim().length < 3} onClick={() => void ask({ kind: "pitch" })}>{text.trim() ? "Une autre proposition" : "Proposer un pitch"}</button>
        </div>

        <p className="cn-pitch-suivi" aria-live="polite">
          {progress}
          {task ? <span aria-hidden="true"> {seconds} s</span> : null}
          {task ? <button type="button" className="btn btn-ghost" onClick={() => cancel("pitch")}>Annuler</button> : null}
        </p>

        <label className="cn-pitch-champ">
          <span>Titre</span>
          <input className="field" maxLength={TITLE_MAX} value={pitch?.title ?? ""} disabled={locked} onChange={(e) => edit({ title: e.target.value })} placeholder="Proposé avec le pitch" />
        </label>
        <label className="cn-pitch-champ">
          <span>Le pitch {text.trim() ? "(tu peux écrire directement dedans)" : "(ou écris-le toi-même)"}</span>
          <textarea className="cn-pitch-texte" rows={4} maxLength={PITCH_MAX_LENGTH} value={text} disabled={locked} onChange={(e) => edit({ text: e.target.value })} />
        </label>
        <div className="cn-pitch-pied">
          {canRevertPitch(draft) ? <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => change({ type: "pitchRevert" })}>Revenir à la version précédente</button> : null}
          {words ? <span>{words} mots</span> : null}
        </div>

        {pitch?.additions.length ? (
          <details className="cn-pitch-ajouts">
            <summary>Ajouts de l’IA ({pitch.additions.length}){pitch.byHand ? " · liste d’avant tes retouches à la main" : ""}</summary>
            <dl>
              {pitch.additions.map((a, i) => (
                <div key={i}>
                  <dt>{a.ingredient}</dt>
                  <dd>{a.added}</dd>
                </div>
              ))}
            </dl>
          </details>
        ) : null}

        {text.trim() ? (
          <section className="cn-pitch-retouche">
            <label htmlFor="cn-form-change" className="tm-intention-titre">
              Qu’est-ce qu’on change ? <small>Dis-le avec tes mots.</small>
            </label>
            <textarea id="cn-form-change" className="tm-consigne" rows={2} maxLength={CHANGE_MAX} value={instruction} disabled={locked} onChange={(e) => setInstruction(e.target.value)} onKeyDown={onKey} placeholder="Ex. Ça se passe de nuit, et à la fin ils s’allient." />
            <div className="cn-pitch-pied">
              <button type="button" className="btn btn-gold" disabled={locked || !instruction.trim()} onClick={iterate}>Itérer</button>
              <span>Ctrl + Entrée</span>
            </div>
          </section>
        ) : null}
      </div>
    </>
  );
}
