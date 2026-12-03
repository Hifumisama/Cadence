"use client";

import type { ImageView } from "@/lib/form/images-db";
import { elementPlacements, EXTRAS_ID, EXTRAS_NAME, extrasCard } from "@/lib/form/elements";
import { imageKey } from "@/lib/form/images";
import { placedPieces, type SequenceValue } from "@/lib/form/sequence";
import { CardImage } from "./CardImage";
import type { FormHandle } from "./useFormDraft";
import { ImpactNotice } from "./ImpactNotice";

export function ElementPieces({ sequence, fields, empty, locked, onChange }: {
  sequence: SequenceValue | null;
  fields: Record<string, string>;
  empty: string;
  locked: boolean;
  onChange: (pieces: string[]) => void;
}) {
  const placed = placedPieces(sequence);
  const selected = elementPlacements(sequence, fields);
  const ids = selected.map(({ piece }) => piece.id);
  return (
    <details className="cn-carte-morceaux">
      <summary>
        Morceaux · {selected.length ? selected.map(({ piece, number }) => `${number}. ${piece.title}`).join(" · ") : <span className="cn-carte-alerte">{empty}</span>}
      </summary>
      <div role="group" aria-label="Morceaux de la séquence">
        {placed.map(({ piece, number, scene }) => (
          <label key={piece.id} title={scene.title}>
            <input
              type="checkbox"
              checked={ids.includes(piece.id)}
              disabled={locked}
              onChange={(e) => onChange(e.target.checked ? [...ids, piece.id] : ids.filter((id) => id !== piece.id))}
            />
            {number}. {piece.title}
          </label>
        ))}
      </div>
    </details>
  );
}

export function ExtrasPanel({ form, locked, view }: { form: FormHandle; locked: boolean; view?: ImageView }) {
  const { draft, change } = form;
  const sequence = draft.documents.sequence.current;
  const fields = extrasCard(draft.documents.elements.current)?.fields ?? {};
  const used = elementPlacements(sequence, fields).length > 0;
  return (
    <section className="cn-carte" aria-label={EXTRAS_NAME}>
      <header className="cn-carte-tete"><h2>{EXTRAS_NAME}</h2></header>
      <ImpactNotice form={form} flag={form.impacts.find((flag) => flag.key === `elements:${EXTRAS_ID}`)} />
      <ElementPieces sequence={sequence} fields={fields} empty="Aucun figurant repéré" locked={locked} onChange={(pieces) => change({ type: "extrasPieces", pieces })} />
      {used ? <>
        <p className="cn-image-etat">Une image de groupe réunit des figurants différents et sert aux morceaux cochés.</p>
        <CardImage form={form} itemKey={imageKey("elements", EXTRAS_ID)} title={EXTRAS_NAME.toLowerCase()} view={view} />
      </> : null}
    </section>
  );
}
