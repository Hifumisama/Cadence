"use client";

import "../design/pitch.css";
import "./form.css";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { EnteteScene } from "@/components/design/Scenes";
import type { ImageView } from "@/lib/form/images-db";
import { canRevertCard, canRevertCards, type Card, type CardSpec } from "@/lib/form/cards";
import { cardFindings } from "@/lib/form/cast-checks";
import { elementCards, elementKind, EXTRAS_ID } from "@/lib/form/elements";
import { imageKey } from "@/lib/form/images";
import { CARD_SPECS, CHANGE_MAX, DOCUMENT_KEYS, elementsNeedRefresh, elementsValidated, isValidated, type CardDocument } from "@/lib/form/draft";
import { CardImage, useCardImages } from "./CardImage";
import { ElementPieces, ExtrasPanel } from "./ElementPieces";
import type { FormHandle } from "./useFormDraft";

/** The heading of each card step (French). */
const HEADINGS: Record<CardDocument, { title: ReactNode; sub: string }> = {
  cast: {
    title: <>Tes <em>personnages</em></>,
    sub: "Quatre au plus, le premier est le héros. Chaque carte décrit ce qui se voit au début du film : retouche-la à la main ou en le demandant.",
  },
  sets: {
    title: <>Tes <em>décors</em></>,
    sub: "Quatre au plus. Chaque carte décrit un lieu vide, tel qu’on le voit : son image resservira à tous les plans qui s’y passent.",
  },
  elements: {
    title: <>Tes <em>objets et effets</em></>,
    sub: "Six cartes au plus pour les objets et effets visibles qui auront besoin d’une référence. Vérifie les morceaux associés à chaque carte.",
  },
};

/** Not `crypto.randomUUID`: the application is also opened over plain HTTP on the local network. */
const newCardId = (): string => `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** A step made of cards, each with its image. Arriving on it while it is empty starts the writing. */
export function CardsStep({ form, document }: { form: FormHandle; document: CardDocument }) {
  const { draft, change, ask } = form;
  const spec = CARD_SPECS[document];
  const doc = draft.documents[document];
  const elements = document === "elements";
  const cards = elements ? elementCards(doc.current) : (doc.current?.cards ?? []);
  const needsWriting = elements ? elementsNeedRefresh(draft) : cards.length === 0;
  const writings = Object.keys(draft.tasks).filter((k) => k === document || k.startsWith(`${document}:`));
  const locked = form.busy || writings.length > 0;
  const report = doc.current?.report;
  const images = useCardImages(form);
  /** Validated cards that never got their place in the registry: validating again gives them their image. */
  const validated = elements ? elementsValidated(draft) : isValidated(doc);
  const unregistered = validated && (doc.current?.cards ?? []).some((c) => !draft.images[imageKey(document, c.id)]);

  // Once per arrival: a writing cancelled or failed here is not started again.
  const toWrite = useRef(needsWriting && writings.length === 0);
  useEffect(() => {
    if (!toWrite.current || !form.synced || form.busy) return;
    toWrite.current = false;
    if (needsWriting && !writings.length) void ask({ kind: "cards", document, auto: true });
  });

  const names = (ids: string[]) => cards.filter((c) => ids.includes(c.id)).map((c) => c.fields.name || "Sans nom");
  const added = names(report?.added ?? []);
  const changed = names(report?.changed ?? []);
  const thinking = draft.inputs.thinking;
  const act = `Acte ${String(DOCUMENT_KEYS.indexOf(document) + 1).padStart(2, "0")}`;

  return (
    <>
      <EnteteScene acte={act} titre={HEADINGS[document].title} sous={HEADINGS[document].sub} />
      <div className="cn-pitch cn-cartes">
        <div className="cn-pitch-reglages">
          {elements ? null : <label className="cn-pitch-champ">
            <span>Réflexion pour la création</span>
            <select className="field" value={thinking ? "oui" : "non"} disabled={locked} onChange={(e) => change({ type: "inputs", patch: { thinking: e.target.value === "oui" } })}>
              <option value="oui">Avec (plus lent)</option>
              <option value="non">Sans (plus rapide)</option>
            </select>
          </label>}
          <button type="button" className={cards.length ? "btn btn-ghost" : "btn btn-gold"} disabled={locked} onClick={() => void ask({ kind: "cards", document })}>
            {cards.length ? spec.text.proposeAgain : spec.text.propose}
          </button>
          {canRevertCards(doc) ? (
            <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => change({ type: "cardsRevert", document })}>Revenir à la liste précédente</button>
          ) : null}
        </div>

        <Progress form={form} taskKey={document} writing={spec.text.writing} />
        {elements && needsWriting && doc.current && !locked ? (
          <p className="cn-carte-alerte">La séquence ou les documents de départ ont changé. Vérifie à quels morceaux les cartes sont associées.</p>
        ) : null}
        {unregistered ? (
          <div className="cn-pitch-pied">
            <button type="button" className="btn btn-gold" disabled={locked} onClick={() => void form.validate(document)}>Faire les images manquantes</button>
          </div>
        ) : null}

        {report && (added.length || changed.length || report.removed.length || report.notes.length) ? (
          <div className="cn-cartes-bilan" role="status">
            <b>Ce qui a changé</b>
            {added.length ? <p>Nouveau : {added.join(", ")}</p> : null}
            {changed.length ? <p>Modifié : {changed.join(", ")}</p> : null}
            {report.removed.length ? <p>Retiré : {report.removed.join(", ")}</p> : null}
            {report.notes.length ? <ul>{report.notes.map((n, i) => <li key={i}>{n}</li>)}</ul> : null}
          </div>
        ) : null}

        {cards.map((card, i) => (
          <CardPanel
            key={card.id}
            form={form}
            document={document}
            spec={spec}
            card={card}
            rank={i}
            locked={locked}
            image={images[imageKey(document, card.id)]}
            mark={report?.added.includes(card.id) ? "Nouveau" : report?.changed.includes(card.id) ? "Modifié" : ""}
          />
        ))}

        <div className="cn-pitch-pied">
          <button type="button" className="btn btn-ghost" disabled={locked || cards.length >= spec.maxCards} onClick={() => change({ type: "cardAdd", document, id: newCardId() })}>
            + {spec.text.add}
          </button>
          <span>{cards.length} sur {spec.maxCards}</span>
        </div>

        {elements ? <ExtrasPanel form={form} locked={locked} view={images[imageKey("elements", EXTRAS_ID)]} /> : null}

        {cards.length ? (
          <ChangeBox form={form} taskKey={document} label={spec.text.changeAll} placeholder={spec.text.changeAllPlaceholder} locked={locked} onAsk={(text) => void ask({ kind: "cardsRevision", document, change: text })} />
        ) : null}
      </div>
    </>
  );
}

function CardPanel({ form, document, spec, card, rank, locked, mark, image }: { form: FormHandle; document: CardDocument; spec: CardSpec; card: Card; rank: number; locked: boolean; mark: string; image: ImageView | undefined }) {
  const { change, ask } = form;
  const key = `${document}:${card.id}`;
  const title = card.fields.name?.trim() || `${spec.text.card} ${rank + 1}`;
  const others = (form.draft.documents[document].current?.cards ?? []).filter((c) => c.id !== card.id).map((c) => c.fields);
  const kind = elementKind(card.fields);
  const findings = document === "cast" ? cardFindings(card.fields, others, card.previous?.fields.appearance) : [];
  return (
    <section className="cn-carte" aria-label={title}>
      <header className="cn-carte-tete">
        <h2>{title}</h2>
        {rank === 0 && spec.text.first ? <span className="cn-carte-marque">{spec.text.first}</span> : null}
        {mark ? <span className="cn-carte-marque">{mark}</span> : null}
        <span className="cn-carte-actions">
          {rank > 0 && spec.text.makeFirst ? <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => change({ type: "cardFirst", document, id: card.id })}>{spec.text.makeFirst}</button> : null}
          {canRevertCard(card) ? <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => change({ type: "cardRevert", document, id: card.id })}>Version précédente</button> : null}
          <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => change({ type: "cardRemove", document, id: card.id })}>Retirer</button>
        </span>
      </header>
      <CardImage form={form} itemKey={key} title={title} view={image} />
      {findings.length ? (
        <ul className="cn-carte-alerte">
          {findings.map((f) => <li key={f}>{f}</li>)}
        </ul>
      ) : null}
      <div className="cn-carte-champs">
        {spec.fields.map((f) => {
          if (document === "elements") {
            if (f.key === "pieces" || (kind === "vfx" && f.key === "size") || (kind === "prop" && ["extent", "behaviour"].includes(f.key))) return null;
            if (f.key === "kind") return (
              <label key={f.key} className="cn-pitch-champ">
                <span>{f.label}</span>
                <select className="field" value={kind} disabled={locked} onChange={(e) => change({ type: "cardEdit", document, id: card.id, patch: { kind: e.target.value } })}>
                  <option value="prop">Objet</option>
                  <option value="vfx">Effet</option>
                </select>
              </label>
            );
          }
          const value = card.fields[f.key] ?? "";
          const warning = f.warning?.(value);
          const props = {
            className: "field",
            maxLength: f.max,
            value,
            disabled: locked,
            placeholder: f.placeholder,
            onChange: (e: { target: { value: string } }) => change({ type: "cardEdit", document, id: card.id, patch: { [f.key]: e.target.value } }),
          };
          return (
            <label key={f.key} className={f.multiline ? "cn-pitch-champ cn-carte-large" : "cn-pitch-champ"}>
              <span>{f.label}</span>
              {f.multiline ? <textarea rows={2} {...props} /> : <input {...props} />}
              {warning ? <small className="cn-carte-alerte">{warning}</small> : null}
            </label>
          );
        })}
      </div>
      {document === "elements" ? (
        <ElementPieces sequence={form.draft.documents.sequence.current} fields={card.fields} empty="Inutilisé · aucun morceau associé" locked={locked}
          onChange={(pieces) => change({ type: "cardEdit", document, id: card.id, patch: { pieces: JSON.stringify(pieces) } })} />
      ) : null}
      <Progress form={form} taskKey={key} writing="Le scénariste retouche cette carte…" />
      <ChangeBox form={form} taskKey={key} label={spec.text.changeOne} placeholder={spec.text.changeOnePlaceholder} locked={locked} onAsk={(text) => void ask({ kind: "cardRevision", document, card: card.id, change: text })} />
    </section>
  );
}

/** « What do we change? »: the field empties once the change has come back. */
export function ChangeBox({ form, taskKey, label, placeholder, locked, onAsk }: { form: FormHandle; taskKey: string; label: string; placeholder: string; locked: boolean; onAsk: (change: string) => void }) {
  const [instruction, setInstruction] = useState("");
  const done = form.revisionsDone[taskKey] ?? 0;
  const seen = useRef(done);
  useEffect(() => {
    if (done !== seen.current) setInstruction("");
    seen.current = done;
  }, [done]);
  const send = () => {
    if (!locked && instruction.trim()) onAsk(instruction.trim());
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    send();
  };
  const id = `cn-change-${taskKey}`;
  return (
    <div className="cn-carte-retouche">
      <label htmlFor={id} className="tm-intention-titre">{label}</label>
      <div>
        <textarea id={id} className="tm-consigne" rows={1} maxLength={CHANGE_MAX} value={instruction} disabled={locked} onChange={(e) => setInstruction(e.target.value)} onKeyDown={onKey} placeholder={placeholder} />
        <button type="button" className="btn btn-gold" disabled={locked || !instruction.trim()} onClick={send} title="Ctrl + Entrée">Itérer</button>
      </div>
    </div>
  );
}

/** The writing under way for one task key, with its time and a way to stop it. */
export function Progress({ form, taskKey, writing }: { form: FormHandle; taskKey: string; writing: string }) {
  const task = form.draft.tasks[taskKey];
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!task) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [task]);
  const followUp = form.followUps[taskKey];
  return (
    <p className={task ? "cn-pitch-suivi" : "cn-pitch-suivi is-vide"} aria-live="polite">
      {!task ? "" : followUp?.statut === "en_attente" ? `En attente dans la file${followUp.rang ? ` (rang ${followUp.rang})` : ""}…` : writing}
      {task ? <span aria-hidden="true"> {Math.max(0, Math.round((now - task.since) / 1000))} s</span> : null}
      {task ? <button type="button" className="btn btn-ghost" onClick={() => form.cancel(taskKey)}>Annuler</button> : null}
    </p>
  );
}
