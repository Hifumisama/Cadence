"use client";

import { isWriting } from "@/lib/form/draft";
import type { ImpactFlag } from "@/lib/form/impact";
import type { FormHandle } from "./useFormDraft";

export function ImpactNotice({ form, flag }: { form: FormHandle; flag?: ImpactFlag }) {
  if (!flag) return null;
  const disabled = form.busy || isWriting(form.draft, flag.document);
  const target = { document: flag.document, key: flag.key, token: flag.token };
  return (
    <aside className="cn-cartes-bilan">
      <b>À revoir</b>
      <p>{flag.reasons.join(" ")}</p>
      <div className="cn-pitch-reglages">
        <button type="button" className="btn btn-ghost" disabled={disabled}
          onClick={() => form.change({ type: "keepImpact", ...target })}>Garder tel quel</button>
        <button type="button" className="btn" disabled={disabled}
          onClick={() => void form.ask(flag.kind === "elements" ? { kind: "cards", document: "elements" } : { kind: "impactUpdate", ...target })}>
          {flag.kind === "elements" ? "Rechercher dans la séquence" : "Mettre à jour"}
        </button>
      </div>
    </aside>
  );
}
