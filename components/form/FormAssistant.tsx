"use client";

import "../conception/conception.css";
import "./form.css";
import { useCallback, useEffect, useRef, type CSSProperties } from "react";
import Link from "next/link";
import { SceneStyle } from "@/components/design/SceneStyle";
import { Glissiere } from "@/components/design/Slider";
import type { MajEtat, StyleVue } from "@/components/design/types";
import { AVAILABLE_STEPS, DOCUMENT_KEYS, STEP_LABELS, isReachable, isValidated, pitchProblem, resumeStep, styleProblem, type DocumentKey, type FormDraft } from "@/lib/form/draft";
import { luminositeAmbiance } from "@/lib/projects/design";
import { etatInitial, teinteAmbiance } from "@/lib/projects/design-ui";
import { PitchStep } from "./PitchStep";
import { useFormDraft, type FormHandle } from "./useFormDraft";

/** The film form: one screen per step, a ribbon of the eight steps. Pitch and Style work; the others are announced. The project is
 * created at the first validation of the pitch; its draft is then kept on the server, step included. */
export function FormAssistant({ projectId, initial, styles }: { projectId: number | null; initial: FormDraft | null; styles: StyleVue[] }) {
  const form = useFormDraft(projectId, initial);
  const { draft, change } = form;
  const step = resumeStep(draft);
  const scene = useRef<HTMLDivElement>(null);
  const usable = useCallback((id: string) => styles.some((s) => s.id === id), [styles]);

  useEffect(() => {
    scene.current?.scrollIntoView({ block: "nearest" });
  }, [step]);

  const problem = step === "style" ? styleProblem(draft, usable) : pitchProblem(draft);
  const validated = isValidated(draft.documents[step]);
  const styleDone = step === "style" && validated;

  const summary = (key: DocumentKey): string => {
    if (!AVAILABLE_STEPS.includes(key)) return "à venir";
    const doc = draft.documents[key];
    if (key === "pitch" && draft.tasks.pitch) return "en cours";
    if (!doc.current) return "—";
    if (doc.validatedRevision != null && !isValidated(doc)) return "à revalider";
    if (key === "pitch") {
      const pitch = draft.documents.pitch.current;
      return pitch?.text.trim() ? pitch.title.trim() || "Écrit" : "—";
    }
    const style = draft.documents.style.current;
    if (!style) return "—";
    return style.source === "libre" ? style.nom.trim() || "Style libre" : (styles.find((s) => s.id === style.styleId)?.nom ?? "—");
  };

  const ambiance = { "--cn-hue": teinteAmbiance([]), "--cn-lum": luminositeAmbiance([]) } as CSSProperties;
  const index = DOCUMENT_KEYS.indexOf(step);

  return (
    <div className="cn-salle" style={ambiance} onBlur={() => void form.flush()}>
      <div className="cn-ambiance" aria-hidden="true"><i /><i /></div>
      <nav className="cn-ruban" aria-label="Étapes du formulaire">
        {DOCUMENT_KEYS.map((key, i) => (
          <button
            key={key}
            type="button"
            className={`cn-cadre${isValidated(draft.documents[key]) && key !== step ? " is-fait" : ""}${AVAILABLE_STEPS.includes(key) ? "" : " is-futur"}`}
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
        {!form.restored ? null : step === "style" ? <StyleStep form={form} styles={styles} /> : <PitchStep form={form} />}
        {projectId == null ? (
          <p className="cn-form-ailleurs">
            Le projet se crée à la validation du pitch. <Link href="/nouveau/entretien">Passer plutôt par l’entretien</Link>
          </p>
        ) : null}
      </div>

      <div className="cn-barre" role="group" aria-label="Avancer dans le formulaire">
        <button type="button" className="btn" disabled={index === 0 || form.busy} onClick={() => change({ type: "step", step: DOCUMENT_KEYS[index - 1]! })}>← Retour</button>
        <span className="cn-barre-texte" aria-live="polite">
          {styleDone ? (
            <>Pitch et style sont enregistrés. <b>La suite ({STEP_LABELS.cast.toLowerCase()}) arrive bientôt.</b></>
          ) : (
            (problem ?? <>Ensuite : <b>{STEP_LABELS[DOCUMENT_KEYS[index + 1]!]}</b>{AVAILABLE_STEPS.includes(DOCUMENT_KEYS[index + 1]!) ? "" : " (à venir)"}</>)
          )}
        </span>
        {form.error ? <span className="cn-erreur" role="alert">{form.error}</span> : null}
        {styleDone ? (
          <Link href="/" className="btn btn-gold">Retour aux projets</Link>
        ) : (
          <Glissiere
            libelle={step === "pitch" ? (projectId == null ? "Valider le pitch et créer le projet" : "Valider le pitch") : "Valider le style"}
            desactive={problem != null || !form.restored}
            occupe={form.busy}
            onValider={() => (step === "pitch" && validated ? change({ type: "step", step: "style" }) : void form.validate(step === "style" ? "style" : "pitch"))}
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
  return <SceneStyle acte="Acte 02" etat={{ ...etatInitial(), style: draft.documents.style.current }} maj={update} styles={styles} />;
}
