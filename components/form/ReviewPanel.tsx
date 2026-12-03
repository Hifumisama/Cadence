"use client";

import { useMemo } from "react";
import { canRequestReview } from "@/lib/form/draft";
import { reviewCodeFindings, reviewPieceLabels, reviewSource } from "@/lib/form/review";
import { Progress } from "./CardsStep";
import { ImpactNotice } from "./ImpactNotice";
import type { FormHandle } from "./useFormDraft";

export function ReviewPanel({ form }: { form: FormHandle }) {
  const { draft, ask } = form;
  const code = useMemo(() => reviewCodeFindings(draft), [draft]);
  const source = useMemo(() => reviewSource(draft), [draft]);
  const labels = useMemo(() => reviewPieceLabels(draft), [draft]);
  const review = draft.documents.review.current?.model;
  const stale = review != null && review.source !== source;
  const writing = draft.tasks.review != null;
  const ready = canRequestReview(draft);

  return (
    <section className="cn-pitch cn-cartes" aria-labelledby="form-review-heading">
      <h2 id="form-review-heading">Relecture de la séquence</h2>
      <p>Les signalements restent des repères. Tu peux clapper avec des points ouverts.</p>
      <div className="cn-cartes-bilan">
        <ImpactNotice form={form} flag={form.impacts.find((flag) => flag.key === "review")} />
        <b>Contrôles du formulaire</b>
        {code.length
          ? <ul>{code.map((message, index) => <li key={index}>{message}</li>)}</ul>
          : <p>{draft.documents.sequence.current ? "Aucun point signalé." : "Les contrôles seront disponibles avec la séquence."}</p>}
      </div>
      <div className="cn-cartes-bilan">
        <div className="cn-pitch-reglages">
          <b>Relecture par le modèle</b>
          <button type="button" className="btn" disabled={form.busy || writing || !ready}
            onClick={() => void ask({ kind: "review", document: "review" })}>
            {review ? "Relancer la relecture" : "Lancer la relecture"}
          </button>
          {draft.documents.review.previous?.model ? (
            <button type="button" className="btn btn-ghost" disabled={form.busy || writing}
              onClick={() => form.change({ type: "impactRevert", document: "review" })}>Version précédente</button>
          ) : null}
        </div>
        <Progress form={form} taskKey="review" writing="Le modèle relit la séquence…" />
        {!ready && !writing ? <p>Valide les étapes précédentes pour lancer la relecture.</p> : null}
        {stale ? <p>Le brouillon a changé depuis la dernière relecture.</p> : null}
        {review && !stale ? (
          review.flags.length ? <ul>{review.flags.map(({ handles, message }, index) => {
            const pieces = handles.flatMap((id) => labels[id] ? [labels[id]] : []);
            return <li key={index}>{pieces.length ? <b>{pieces.join(", ")} · </b> : null}{message}</li>;
          })}</ul> : <p>Aucun point signalé par le modèle.</p>
        ) : null}
      </div>
    </section>
  );
}
