"use client";

import "./review.css";
import { useCallback, useEffect, useState } from "react";
import { lireAfficheClap, preparerAfficheClap, type VueAfficheClap } from "@/app/affiches/clap-actions";
import { openReviewStep, renameFilmTitle } from "@/app/p/[projectId]/formulaire/review-actions";
import { AfficheProjet } from "@/components/design/ClapScene";
import { EnteteScene } from "@/components/design/Scenes";
import type { StyleVue } from "@/components/design/types";
import { reviewSteps, type ReviewedStep } from "@/lib/form/clap";
import { CARD_DOCUMENTS, CARD_SPECS, DOCUMENT_KEYS, TITLE_MAX, isReachable, type FormDraft } from "@/lib/form/draft";
import { imageSource } from "@/lib/form/image-source";
import { imageKey, isOutdated } from "@/lib/form/images";
import type { ImageView } from "@/lib/form/images-db";
import { placedPieces, totalSeconds } from "@/lib/form/sequence";
import { minutesSecondes } from "@/lib/projects/design-ui";
import { useCardImages } from "./CardImage";
import { ReviewPanel } from "./ReviewPanel";
import type { FormHandle } from "./useFormDraft";

const POSTER_FOLLOW_MS = 2500;

const STATE_LABELS: Record<ReviewedStep["state"], string> = { validated: "Validé", stale: "À revalider", missing: "À valider", coming: "Pas encore dans le formulaire" };

/** The film's poster, prepared once the brief is written and again after a new title. It never holds the clap back. */
function usePoster(projectId: number | null, ready: number) {
  const [poster, setPoster] = useState<VueAfficheClap | null>(null);
  const prepare = useCallback(
    (force: boolean) => {
      if (projectId != null) preparerAfficheClap(projectId, force).then(setPoster).catch(() => setPoster({ etat: "echec", src: null }));
    },
    [projectId],
  );
  useEffect(() => {
    if (ready) prepare(false);
  }, [ready, prepare]);
  const underWay = poster?.etat === "en_cours" || poster?.etat === "attend_heros";
  useEffect(() => {
    if (!underWay || projectId == null) return;
    const timer = setInterval(() => lireAfficheClap(projectId).then(setPoster).catch(() => undefined), POSTER_FOLLOW_MS);
    return () => clearInterval(timer);
  }, [underWay, projectId]);
  return { poster, retry: () => prepare(true) };
}

function imageState(draft: FormDraft, key: string, view: ImageView | undefined): { label: string; ready: boolean } {
  if (!draft.images[key]) return { label: "pas demandée : revalide l’étape", ready: false };
  if (!view) return { label: "…", ready: false };
  if (view.state === "failed") return { label: "en échec", ready: false };
  if (view.state === "none") return { label: "manquante", ready: false };
  if (view.state !== "done") return { label: "en cours de fabrication", ready: false };
  const source = imageSource(draft, key);
  return source && (view.drawnFrom === null || isOutdated(view.drawnFrom, source)) ? { label: "à refaire (la carte a changé)", ready: false } : { label: "prête", ready: true };
}

/** « Relecture et clap »: what is validated and missing, the title and the poster, the images, and what is worth knowing. The clap
 * itself is the bar's slider. */
export function ReviewStep({ form, styles }: { form: FormHandle; styles: StyleVue[] }) {
  const { draft, change, projectId } = form;
  const [opened, setOpened] = useState(0);
  const { poster, retry } = usePoster(projectId, opened);
  const views = useCardImages(form);
  const saved = draft.documents.pitch.current?.title ?? "";
  const [title, setTitle] = useState(saved);
  useEffect(() => setTitle(saved), [saved]);

  // Arriving here writes the project's brief: the poster reads it.
  const { synced, save } = form;
  const reachable = isReachable(draft, "review");
  useEffect(() => {
    if (!synced || !reachable || projectId == null) return;
    void save(openReviewStep).then((ok) => ok && setOpened((n) => n + 1));
    // Once per arrival (`reachable` and `save` follow the draft).
  }, [synced]);

  const rename = async () => {
    if (!title.trim() || title.trim() === saved) return setTitle(saved);
    if (await save((id) => renameFilmTitle(id, title))) setOpened((n) => n + 1);
  };

  const chosen = draft.documents.style.current;
  const styleName = !chosen ? "à choisir" : chosen.source === "libre" ? chosen.nom.trim() || "Style libre" : (styles.find((s) => s.id === chosen.styleId)?.nom ?? chosen.styleId);
  const sequence = draft.documents.sequence.current;
  const count = placedPieces(sequence).length;
  const cards = CARD_DOCUMENTS.flatMap((document) =>
    (draft.documents[document].current?.cards ?? []).map((card) => {
      const key = imageKey(document, card.id);
      return { key, name: card.fields.name?.trim() || CARD_SPECS[document].text.card, ...imageState(draft, key, views[key]) };
    }),
  );
  const notReady = cards.filter((c) => !c.ready).length;

  return (
    <>
      <EnteteScene acte={`Acte ${String(DOCUMENT_KEYS.indexOf("review") + 1).padStart(2, "0")}`} titre={<>Clap, on <em>tourne</em>.</>} sous="Relis ce qui est validé, puis lance le clap : les scènes et les plans s’écrivent à partir de ta séquence, sans appel au modèle." />
      <div className="cn-clap-layout">
        <AfficheProjet
          conception={{ dureeSecondes: draft.inputs.durationSeconds, langue: draft.inputs.language }}
          genre={draft.inputs.genre.trim() || draft.documents.pitch.current?.tone.trim() || ""}
          style={{ nom: styleName, image: null }}
          titre={title}
          affiche={poster}
          reessayer={retry}
        />
        <div className="cn-relecture">
          <label className="cn-champ-titre">
            Titre
            <input type="text" value={title} maxLength={TITLE_MAX} placeholder="Un titre pour le film" onChange={(e) => setTitle(e.target.value)} onBlur={() => void rename()} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
          </label>

          <section>
            <h2>Les étapes</h2>
            <ul>
              {reviewSteps(draft).map((s) => (
                <li key={s.key} className={`is-${s.state}`}>
                  <b>{s.label}</b>
                  <span>{STATE_LABELS[s.state]}</span>
                  {s.state === "coming" ? null : <button type="button" className="cn-lien" disabled={!isReachable(draft, s.key)} onClick={() => change({ type: "step", step: s.key })}>Revoir</button>}
                </li>
              ))}
            </ul>
            {count ? <p>{count} plan{count > 1 ? "s" : ""} prévu{count > 1 ? "s" : ""}, {minutesSecondes(totalSeconds(sequence))} au total.</p> : null}
          </section>

          {form.impacts.length ? (
            <section aria-labelledby="clap-impact">
              <h2 id="clap-impact">Points à revoir ({form.impacts.length})</h2>
              <p>Tu peux clapper avec ces points ouverts.</p>
              <ul>
                {form.impacts.map(({ key, document, label, reasons }) => (
                  <li key={key} className="is-stale">
                    <b>{label}</b>
                    <span>{reasons.join(" ")}</span>
                    {document === "review" ? null : (
                      <button type="button" className="cn-lien" disabled={!isReachable(draft, document)}
                        onClick={() => change({ type: "step", step: document })}>Revoir</button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {cards.length ? (
            <section>
              <h2>Les images</h2>
              <ul>
                {cards.map((c) => (
                  <li key={c.key} className={c.ready ? "is-validated" : "is-stale"}>
                    <b>{c.name}</b>
                    <span>{c.label}</span>
                  </li>
                ))}
              </ul>
              {notReady ? <p>Tu peux lancer le clap sans les attendre : les plans citent déjà leurs références, les images en cours continuent, et les autres se font depuis la page Assets.</p> : null}
            </section>
          ) : null}

          <ReviewPanel form={form} />

          <p className="cn-relecture-note">Après le clap, le formulaire est terminé : tout se retouche sur les pages de production. Il restera à écrire les fiches des plans.</p>
        </div>
      </div>
    </>
  );
}
