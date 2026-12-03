"use client";

import { useEffect, useState } from "react";
import { readImages } from "@/app/p/[projectId]/formulaire/actions";
import { imageSource } from "@/lib/form/image-source";
import { isOutdated } from "@/lib/form/images";
import type { ImageView } from "@/lib/form/images-db";
import { urlMiniature } from "@/lib/thumbnails";
import type { FormHandle } from "./useFormDraft";

const FOLLOW_MS = 3000;
const IDLE_FOLLOW_MS = 15000;

const underWay = (v: ImageView): boolean => v.state === "prompt" || v.state === "waiting" || v.state === "rendering";

/** Follow drawings and file replacements from the registry while the form is open. */
export function useCardImages(form: FormHandle): Record<string, ImageView> {
  const { projectId } = form;
  const [views, setViews] = useState<Record<string, ImageView>>({});
  // Read again when the screen's draft learns of another making (a validation, a button).
  const asked = Object.entries(form.draft.images)
    .map(([key, e]) => `${key} ${e.job?.runUuid ?? ""}`)
    .join("\n");
  useEffect(() => {
    if (projectId == null || !asked) return;
    let over = false;
    let timer: number | undefined;
    const read = async () => {
      const r = await readImages(projectId).catch(() => null); // the server is restarting: next round
      if (over) return;
      if (r?.ok) setViews(r.views);
      const active = !r?.ok || Object.values(r.views).some(underWay);
      timer = window.setTimeout(() => void read(), active ? FOLLOW_MS : IDLE_FOLLOW_MS);
    };
    void read();
    return () => {
      over = true;
      window.clearTimeout(timer);
    };
  }, [projectId, asked]);
  return views;
}

/** A card's image: what it shows, where its making stands, and the button that draws it again. Nothing is ever drawn again by itself. */
export function CardImage({ form, itemKey, title, view }: { form: FormHandle; itemKey: string; title: string; view: ImageView | undefined }) {
  const source = imageSource(form.draft, itemKey);
  if (!view || !source) return <p className="cn-image-etat">Son image se fait à la validation des cartes.</p>;
  const outdated = view.src !== null && (view.drawnFrom === null || isOutdated(view.drawnFrom, source));
  const busy = underWay(view);
  const label = view.state === "failed" ? "Réessayer l’image" : view.state === "none" ? "Faire l’image" : outdated ? "Refaire l’image" : "Une autre image";
  return (
    <figure className="cn-image">
      {view.src ? (
        <a href={view.src} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element -- media storage, resized by the route */}
          <img src={urlMiniature(view.src, 768)} alt={`Image de ${title}`} />
        </a>
      ) : (
        <div className="cn-image-vide" aria-hidden="true" />
      )}
      <figcaption>
        <span className="cn-image-etat" aria-live="polite">
          {outdated ? <span className="cn-carte-marque">À refaire</span> : null}
          {view.state === "failed" ? <span className="cn-erreur">Image en échec. {view.note}</span> : view.note}
        </span>
        {!busy || isOutdated(view.requestedFrom, source) ? (
          <button type="button" className={outdated || view.state === "failed" ? "btn btn-gold" : "btn btn-ghost"} disabled={form.busy} onClick={() => void form.redraw(itemKey)}>{label}</button>
        ) : null}
      </figcaption>
    </figure>
  );
}
