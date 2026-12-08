"use client";

import { useState } from "react";
import { formatTime, timeLabel, type SceneView, type SequenceView } from "@/lib/agents/sequence-display";

/** The « Séquence » tab of the film sheet: the whole sequence of numbered moments with their approximate position in the film, or, once
 * the treatment has cut the film, one card per scene (same number, same moment). Data shaping: sequence-display.ts. */
export function FilmSequence({ sequence, scenes }: { sequence: SequenceView; scenes: SceneView[] }) {
  const [view, setView] = useState<"full" | "scenes">("full");
  const { moments, missing } = sequence;
  const byScene = view === "scenes" && scenes.length > 0;

  return (
    <div className="ff-sequence">
      <div className="ff-sequence-tete">
        {scenes.length ? (
          <div className="ff-bascule" role="group" aria-label="Affichage de la séquence">
            <button type="button" className="ff-btn" aria-pressed={!byScene} onClick={() => setView("full")}>Séquence complète</button>
            <button type="button" className="ff-btn" aria-pressed={byScene} onClick={() => setView("scenes")}>Par scènes</button>
          </div>
        ) : null}
        <p className="ff-discret">
          {moments.length} moment{moments.length > 1 ? "s" : ""}
          {sequence.durationSeconds !== null ? ` · ${formatTime(sequence.durationSeconds)}` : ""}
          {sequence.statusLabel ? <span className={`ff-statut is-${sequence.status}`}> · {sequence.statusLabel}</span> : null}
          {missing > 0 ? ` · ${missing} de plus attendu${missing > 1 ? "s" : ""} pour la durée` : ""}
        </p>
      </div>
      {byScene ? (
        <div className="ff-scenes">
          {scenes.map((s, k) => (
            <section key={k} className="ff-carte">
              <p className="ff-surtitre">Scène {k + 1} · {formatTime(s.dureeSecondes)}</p>
              <h3>{s.titre}</h3>
              <p className="ff-discret">{s.intention}</p>
              <ol>
                {s.moments.map((m, i) => (
                  <li key={i}>
                    <span className="ff-rang">{m.number}</span>
                    <span className="ff-moment">{m.text}{m.strong ? <span className="ff-fort"> · temps fort</span> : null}</span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <>
          <ol className="ff-moments">
            {moments.map((m) => (
              <li key={m.number} value={m.number} className={m.strong ? "is-fort" : undefined}>
                <span className="ff-num" aria-hidden="true">{m.number}</span>
                <span className="ff-moment">
                  {timeLabel(m) ? <span className="ff-temps">{timeLabel(m)}</span> : null}
                  {m.text}
                  {m.strong ? <span className="ff-fort"> · temps fort</span> : null}
                </span>
              </li>
            ))}
          </ol>
          {sequence.durationSeconds !== null ? <p className="ff-discret">Les repères de temps sont approximatifs : la durée partagée à parts égales.</p> : null}
        </>
      )}
    </div>
  );
}
