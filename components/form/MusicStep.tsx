"use client";

import { useEffect, useRef } from "react";
import { EnteteScene } from "@/components/design/Scenes";
import { DOCUMENT_KEYS } from "@/lib/form/draft";
import { MUSIC_TEXT_MAX, hasMusicDraft } from "@/lib/form/music";
import { INTENTIONS_MUSIQUE, LIBELLES_INTENTION_MUSIQUE, type IntentionMusique } from "@/lib/projects/design";
import { ChangeBox, Progress } from "./CardsStep";
import { ImpactNotice } from "./ImpactNotice";
import type { FormHandle } from "./useFormDraft";

export function MusicStep({ form }: { form: FormHandle }) {
  const { ask, change, draft } = form;
  const { current, previous } = draft.documents.music;
  const writing = draft.tasks.music != null;
  const locked = form.busy || writing;
  const withScore = current != null && current.intention !== "aucune";
  const hasText = withScore && hasMusicDraft(current);
  const needsInitialWriting = withScore && !hasText && !current.byHand;

  // The initial choice comes before any request. A failed or cancelled automatic request is retried by hand.
  const tried = useRef(writing);
  useEffect(() => {
    if (tried.current || !form.synced || locked || !needsInitialWriting) return;
    tried.current = true;
    void ask({ kind: "music", document: "music", auto: true });
  }, [ask, form.synced, locked, needsInitialWriting]);

  const act = `Acte ${String(DOCUMENT_KEYS.indexOf("music") + 1).padStart(2, "0")}`;
  return (
    <>
      <EnteteScene acte={act} titre={<>Ta <em>musique</em></>} sous="Une direction musicale pour tout le film." />
      <div className="cn-pitch cn-cartes">
        <div className="cn-pitch-reglages">
          <label className="cn-pitch-champ">
            <span>Place de la musique</span>
            <select className="field" disabled={locked} value={current?.intention ?? ""} onChange={(e) => change({ type: "musicChoice", intention: e.target.value as IntentionMusique })}>
              <option value="" disabled>Choisir</option>
              {INTENTIONS_MUSIQUE.map((choice) => <option key={choice} value={choice}>{LIBELLES_INTENTION_MUSIQUE[choice]}</option>)}
            </select>
          </label>
          {withScore ? (
            <button type="button" className={hasText ? "btn btn-ghost" : "btn btn-gold"} disabled={locked} onClick={() => void ask({ kind: "music", document: "music" })}>
              {hasText ? "Une autre direction" : "Écrire la direction"}
            </button>
          ) : null}
          {previous ? (
            <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => change({ type: "musicRevert" })}>Version précédente</button>
          ) : null}
        </div>

        <Progress form={form} taskKey="music" writing={draft.tasks.music?.kind === "musicRevision" ? "La direction musicale est retouchée…" : "La direction musicale est en cours de rédaction…"} />
        <ImpactNotice form={form} flag={form.impacts.find((flag) => flag.key === "music")} />

        {withScore ? (
          <>
            <label className="cn-pitch-champ">
              <span>Direction musicale</span>
              <textarea className="field" rows={4} maxLength={MUSIC_TEXT_MAX} value={current.fr} disabled={locked}
                onChange={(e) => change({ type: "musicEdit", patch: { fr: e.target.value } })} />
            </label>
            <details className="cn-cartes-bilan">
              <summary>Version anglaise{current.en.trim() ? "" : " à renseigner"}</summary>
              <textarea className="field" rows={4} maxLength={MUSIC_TEXT_MAX} value={current.en} disabled={locked}
                lang="en" aria-label="Direction musicale en anglais"
                onChange={(e) => change({ type: "musicEdit", patch: { en: e.target.value } })} />
            </details>
            {hasText ? <ChangeBox
              form={form}
              taskKey="music"
              label="Qu’est-ce qu’on change ?"
              placeholder="Par exemple : garde le tempo, remplace le piano par un violoncelle."
              locked={locked}
              onAsk={(instruction) => void ask({ kind: "musicRevision", document: "music", change: instruction })}
            /> : null}
          </>
        ) : null}
      </div>
    </>
  );
}
