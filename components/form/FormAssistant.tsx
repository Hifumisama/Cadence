"use client";

import "../conception/conception.css";
import "./form.css";
import { useCallback, useEffect, useRef, type CSSProperties } from "react";
import Link from "next/link";
import { SceneStyle } from "@/components/design/SceneStyle";
import { Glissiere } from "@/components/design/Slider";
import type { MajEtat, StyleVue } from "@/components/design/types";
import { clapProblem } from "@/lib/form/clap";
import { AVAILABLE_STEPS, DOCUMENT_KEYS, STEP_LABELS, cardStepProblem, elementsValidated, isReachable, isValidated, nextAvailableStep, musicStepProblem, pitchProblem, resumeStep, sequenceStepProblem, styleProblem, type DocumentKey, type FormDraft } from "@/lib/form/draft";
import { elementCards } from "@/lib/form/elements";
import { LIBELLES_INTENTION_MUSIQUE, luminositeAmbiance } from "@/lib/projects/design";
import { reviewSource } from "@/lib/form/review";
import { placedPieces, totalSeconds } from "@/lib/form/sequence";
import { etatInitial, minutesSecondes, teinteAmbiance } from "@/lib/projects/design-ui";
import { CardsStep, Progress } from "./CardsStep";
import { ImpactNotice } from "./ImpactNotice";
import { PitchStep } from "./PitchStep";
import { MusicStep } from "./MusicStep";
import { ReviewStep } from "./ReviewStep";
import { SequenceStep } from "./SequenceStep";
import { useFormDraft, type FormHandle } from "./useFormDraft";

const VALIDATE_LABELS = { pitch: "Valider le pitch", style: "Valider le style", cast: "Valider les personnages", sets: "Valider les décors", sequence: "Valider la séquence", elements: "Valider les objets et effets", music: "Valider la musique" } as const;

/** The film form: one screen per step, a ribbon of the eight steps; those not written yet are announced. The project is created at the
 * first validation of the pitch; its draft is then kept on the server, step included. The clap, on the last step, ends the form. */
export function FormAssistant({ projectId, initial, styles }: { projectId: number | null; initial: FormDraft | null; styles: StyleVue[] }) {
  const form = useFormDraft(projectId, initial);
  const { draft, change } = form;
  const step = resumeStep(draft);
  const scene = useRef<HTMLDivElement>(null);
  const usable = useCallback((id: string) => styles.some((s) => s.id === id), [styles]);

  useEffect(() => {
    scene.current?.scrollIntoView({ block: "nearest" });
  }, [step]);

  const current = step === "style" || step === "cast" || step === "sets" || step === "sequence" || step === "elements" || step === "music" || step === "review" ? step : "pitch";
  const problem =
    current === "style" ? styleProblem(draft, usable) : current === "cast" || current === "sets" || current === "elements" ? cardStepProblem(draft, current) : current === "sequence" ? sequenceStepProblem(draft) : current === "music" ? musicStepProblem(draft) : current === "review" ? clapProblem(draft) : pitchProblem(draft);
  const stepValidated = (key: DocumentKey) => key === "elements" ? elementsValidated(draft) : isValidated(draft.documents[key]);
  const validated = stepValidated(step);
  const index = DOCUMENT_KEYS.indexOf(step);
  const following = DOCUMENT_KEYS[index + 1] ?? step;
  const next = nextAvailableStep(step);
  const previous = DOCUMENT_KEYS.slice(0, index).reverse().find((key) => isReachable(draft, key));
  /** The last step that works is validated: there is nothing further yet. */
  const done = validated && !next && following != null;

  const summary = (key: DocumentKey): string => {
    if (!AVAILABLE_STEPS.includes(key)) return "à venir";
    const doc = draft.documents[key];
    if (Object.keys(draft.tasks).some((k) => k.split(":")[0] === key)) return "en cours";
    if (!doc.current) return "—";
    if (doc.validatedRevision != null && !stepValidated(key)) return "à revalider";
    if (form.impacts.some((flag) => flag.document === key)) return "à revoir";
    if (key === "pitch") {
      const pitch = draft.documents.pitch.current;
      return pitch?.text.trim() ? pitch.title.trim() || "Écrit" : "—";
    }
    if (key === "cast") {
      const count = draft.documents.cast.current?.cards.length ?? 0;
      return count ? `${count} personnage${count > 1 ? "s" : ""}` : "—";
    }
    if (key === "sets") {
      const count = draft.documents.sets.current?.cards.length ?? 0;
      return count ? `${count} décor${count > 1 ? "s" : ""}` : "—";
    }
    if (key === "sequence") {
      const count = placedPieces(draft.documents.sequence.current).length;
      return count ? `${count} morceau${count > 1 ? "x" : ""} · ${minutesSecondes(totalSeconds(draft.documents.sequence.current))}` : "—";
    }
    if (key === "elements") {
      const count = elementCards(draft.documents.elements.current).length;
      return count ? `${count} carte${count > 1 ? "s" : ""}` : "Aucune carte";
    }
    if (key === "music") return draft.documents.music.current ? LIBELLES_INTENTION_MUSIQUE[draft.documents.music.current.intention] : "—";
    if (key === "review") return draft.documents.review.current?.model?.source === reviewSource(draft) ? "Relue" : "À relire";
    const style = draft.documents.style.current;
    if (!style) return "—";
    return style.source === "libre" ? style.nom.trim() || "Style libre" : (styles.find((s) => s.id === style.styleId)?.nom ?? "—");
  };

  const ambiance = { "--cn-hue": teinteAmbiance([]), "--cn-lum": luminositeAmbiance([]) } as CSSProperties;

  return (
    <div className="cn-salle" style={ambiance} onBlur={() => void form.flush()}>
      <div className="cn-ambiance" aria-hidden="true"><i /><i /></div>
      <nav className="cn-ruban" aria-label="Étapes du formulaire">
        {DOCUMENT_KEYS.map((key, i) => (
          <button
            key={key}
            type="button"
            className={`cn-cadre${stepValidated(key) && key !== step ? " is-fait" : ""}${AVAILABLE_STEPS.includes(key) ? "" : " is-futur"}`}
            aria-current={key === step ? "step" : undefined}
            disabled={!isReachable(draft, key)}
            title={`${STEP_LABELS[key]} : ${summary(key)}`}
            onClick={() => change({ type: "step", step: key })}
          >
            <b>{String(i + 1).padStart(2, "0")} · {STEP_LABELS[key]}</b>
            <span>{summary(key)}</span>
          </button>
        ))}
      </nav>

      <div className="cn-scene" data-scene={step === "style" ? "style" : undefined} key={step} ref={scene}>
        {!form.restored ? null : current === "style" ? <StyleStep form={form} styles={styles} /> : current === "cast" || current === "sets" || current === "elements" ? <CardsStep form={form} document={current} /> : current === "sequence" ? <SequenceStep form={form} /> : current === "music" ? <MusicStep form={form} /> : current === "review" ? <ReviewStep form={form} styles={styles} /> : <PitchStep form={form} />}
        {projectId == null ? (
          <p className="cn-form-ailleurs">
            Le projet se crée à la validation du pitch. <Link href="/nouveau/entretien">Passer plutôt par l’entretien</Link>
          </p>
        ) : null}
      </div>

      <div className="cn-barre" role="group" aria-label="Avancer dans le formulaire">
        <button type="button" className="btn" disabled={!previous || form.busy} onClick={() => previous && change({ type: "step", step: previous })}>← Retour</button>
        <span className="cn-barre-texte" aria-live="polite">
          {step === "review" ? null : done ? (
            <>Tout est enregistré. <b>La suite ({STEP_LABELS[following].toLowerCase()}) arrive bientôt.</b></>
          ) : (
            (problem ?? (current === "review" ? <>Tout est prêt pour le clap.</> : <>Ensuite : <b>{STEP_LABELS[next ?? following]}</b>{next ? "" : " (à venir)"}</>))
          )}
        </span>
        {form.error ? <span className="cn-erreur" role="alert">{form.error}</span> : null}
        {step === "review" ? null : done ? (
          <Link href="/" className="btn btn-gold">Retour aux projets</Link>
        ) : (
          <Glissiere
            libelle={current === "review" ? "Clap, on tourne" : current === "pitch" && projectId == null ? "Valider le pitch et créer le projet" : VALIDATE_LABELS[current]}
            desactive={problem != null || !form.restored}
            occupe={form.busy}
            onValider={() => (current === "review" ? void form.clap() : validated && next ? change({ type: "step", step: next }) : void form.validate(current))}
          />
        )}
      </div>
    </div>
  );
}

/** The existing style scene, on the form's draft. */
function StyleStep({ form, styles }: { form: FormHandle; styles: StyleVue[] }) {
  const { draft, change } = form;
  // The scene may write after an upload: it must read the style of that moment, not the one of the render.
  const style = useRef(draft.documents.style.current);
  style.current = draft.documents.style.current;
  const update: MajEtat = useCallback(
    (f) => {
      const next = f({ ...etatInitial(), style: style.current }).style;
      style.current = next;
      change({ type: "style", style: next });
    },
    [change],
  );
  return (
    <>
      <ImpactNotice form={form} flag={form.impacts.find((flag) => flag.key === "style")} />
      <Progress form={form} taskKey="style" writing="Le scénariste choisit un style pour le pitch actuel…" />
      {draft.documents.style.previous ? (
        <button type="button" className="btn btn-ghost" disabled={form.busy || Boolean(draft.tasks.style)}
          onClick={() => change({ type: "impactRevert", document: "style" })}>Version précédente</button>
      ) : null}
      <SceneStyle acte="Acte 02" etat={{ ...etatInitial(), style: draft.documents.style.current }} maj={update} styles={styles} />
    </>
  );
}
