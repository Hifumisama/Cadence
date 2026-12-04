"use client";

import { useId, useState, type ReactNode } from "react";
import {
  advisedIndex,
  cleanVariant,
  paletteRoles,
  colorOf,
  pickedVariant,
  sameVariant,
  sheetTitle,
  shownSeries,
  variantId,
  variantMeta,
  type SheetCardView,
  type SheetDraft,
  type SheetSeries,
} from "@/lib/agents/sheet-card-view";
import type { SheetVariant } from "@/lib/agents/visual-sheet";
import { SheetBody, Swatch } from "./SheetBody";
import { SheetMarker } from "./SheetMarker";

const LETTERS = "ABC";
const CHECK = <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="cs-coche"><path d="M5 12l5 5L19 8" /></svg>;

/** The mini sheet card of a main character or of the main set (mock-up v7): three variants, the author picks one, retouches it field by
 * field and validates. Same history rules as lib/agents/sheet-card-view.ts, which says its state; what is edited and not sent yet lives in
 * `draft`, kept by the thread. */
export function ChatSheet({
  view,
  draft,
  setDraft,
  isLast,
  busy,
  waiting,
  validate,
  skip,
  others,
}: {
  view: SheetCardView;
  draft: SheetDraft;
  setDraft: (d: SheetDraft) => void;
  /** The card sits under the last message: its buttons work. */
  isLast: boolean;
  /** A turn or a send is running. */
  busy: boolean;
  /** Other variants were asked for and are being written. */
  waiting: boolean;
  validate: (values: SheetVariant) => void;
  skip: () => void;
  others: () => void;
}) {
  const [open, setOpen] = useState(false);
  const body = useId();
  const actions = isLast && !busy;
  const kind = view.cible === "lieu" ? "Décor" : "Personnage";
  const modifying = draft.modifying && draft.modifying.at === view.at && (view.etat === "validee" || view.etat === "modification") ? draft.modifying.value : null;
  const setModifying = (value: SheetVariant | undefined) => setDraft({ ...draft, modifying: value ? { at: view.at, value } : undefined });
  const validateButton = (label: string, values: SheetVariant, enabled: boolean) => (
    <button type="button" className="btn mf-valider" disabled={!enabled || !values.nom.trim()} onClick={() => validate(cleanVariant(values))}>{label}</button>
  );
  const head = (badge: string, name?: string) => (
    <div className="cs-tete mf-tete">
      <span className="mf-genre">{kind}</span>
      <b>{view.nom}{name && name !== view.nom ? ` · ${name}` : ""}</b>
      <span className="cs-espace" />
      <span className="cs-pastille">{badge}</span>
    </div>
  );

  // --- Validated: folded, can be reopened and modified -------------------------
  if (view.etat === "validee" && view.validated) {
    const saved = view.validated;
    if (modifying) {
      return (
        <section className="mf" aria-label={`Fiche de ${view.nom}`}>
          {head("modification en cours", modifying.nom)}
          <div className="mf-contenu">
            <SheetBody variant={modifying} reference={saved} editable change={setModifying} />
          </div>
          <div className="mf-pied">
            {validateButton("Revalider la fiche", modifying, !busy)}
            <button type="button" className="btn" onClick={() => setModifying(undefined)}>Annuler la modification</button>
            <span className="cs-meta mf-note-pied">La fiche validée reste en place tant que tu ne revalides pas.</span>
          </div>
        </section>
      );
    }
    return (
      <section className="mf is-validee" aria-label={`Fiche de ${view.nom}, validée`}>
        <button type="button" className="cs-tete is-bouton" aria-expanded={open} aria-controls={body} onClick={() => setOpen((o) => !o)}>
          {CHECK}
          <span className="mf-resume">
            <b>{sheetTitle(view.nom, saved)}</b>
            <span className="cs-meta">Fiche {kind.toLowerCase()} validée · écrite dans la fiche du film</span>
          </span>
          <span className="cs-espace" />
          <span className="mf-nuancier" aria-hidden="true">{paletteRoles(saved).map((r) => <Swatch key={r} hex={colorOf(saved, r)?.hex} />)}</span>
          <span className="cs-meta">{open ? "Replier" : "Revoir"}</span>
        </button>
        {view.lapsed ? <p className="mf-avis">La modification proposée n’a pas été validée : la fiche reste telle quelle.</p> : null}
        {open ? (
          <div id={body}>
            <div className="mf-contenu is-sous-tete">
              <SheetBody variant={saved} editable={false} change={() => {}} />
            </div>
            <div className="mf-pied">
              <button type="button" className="btn" disabled={busy} onClick={() => setModifying(saved)}>Modifier</button>
              <span className="cs-meta mf-note-pied">Écrite dans la fiche du film.</span>
            </div>
          </div>
        ) : null}
      </section>
    );
  }

  // --- « Plus tard » -------------------------------------------------------------
  if (view.etat === "passee") {
    return (
      <section className="mf is-passee" aria-label={`Fiche de ${view.nom}, remise à plus tard`}>
        <button type="button" className="cs-tete is-bouton" aria-expanded={open} aria-controls={body} onClick={() => setOpen((o) => !o)}>
          <b>Fiche de {view.nom} : plus tard</b>
          <span className="cs-espace" />
          <span className="cs-meta">{open ? "Replier" : "Revoir"}</span>
        </button>
        {open ? (
          <div id={body} className="mf-contenu">
            <Variants view={view} draft={draft} setDraft={setDraft} />
          </div>
        ) : null}
      </section>
    );
  }

  // --- A change asked in the chat on a validated sheet --------------------------
  if (view.etat === "modification" && view.validated) {
    const series = view.series.at(-1)!;
    const proposed = series.card.variantes[0]!;
    const values = modifying ?? proposed;
    return (
      <section className="mf is-modification" aria-label={`Fiche de ${view.nom}, modification proposée`}>
        {head(modifying ? "modification en cours" : "modification proposée", values.nom)}
        <div className="mf-contenu">
          <p className="mf-bandeau"><b>Modification demandée dans le chat.</b> Les champs surlignés changent ; rien n’est écrit avant ta validation.</p>
          <SheetBody key={series.at} variant={values} before={view.validated} reference={proposed} editable={!!modifying && actions} change={setModifying} />
        </div>
        <div className="mf-pied">
          {validateButton("Valider la modification", values, actions)}
          {modifying ? (
            <button type="button" className="btn" disabled={!actions || sameVariant(modifying, proposed)} onClick={() => setModifying(proposed)}>Revenir à la proposition</button>
          ) : (
            <button type="button" className="btn" disabled={!actions} onClick={() => setModifying(proposed)}>Retoucher</button>
          )}
          <button type="button" className="btn" disabled={!actions} onClick={skip}>Garder l’ancienne</button>
        </div>
      </section>
    );
  }

  // --- Proposed: choose, then retouch -------------------------------------------
  const picked = pickedVariant(view, draft);
  const skipButton = <button type="button" className="btn btn-ghost" disabled={!actions} onClick={skip}>Plus tard</button>;
  const stale = !isLast && !busy ? <p className="mf-avis">La conversation a continué : demande la fiche au scénariste pour pouvoir la valider.</p> : null;

  if (picked) {
    return (
      <section className="mf" aria-label={`Fiche de ${view.nom}`}>
        {head("à valider", picked.value.nom)}
        <div className="mf-contenu">
          {picked.advised ? <p className="mf-bandeau"><b>Choisie par le scénariste.</b> {picked.series.card.raison} À toi de valider.</p> : null}
          <SheetBody key={picked.id} variant={picked.value} reference={picked.original} editable={!busy} change={(v) => setDraft({ ...draft, edits: { ...draft.edits, [picked.id]: v } })} />
        </div>
        {stale}
        <div className="mf-pied">
          {validateButton("Valider la fiche", picked.value, actions)}
          <button type="button" className="btn" onClick={() => setDraft({ ...draft, chosen: undefined, tab: { series: view.series.indexOf(picked.series), seriesCount: view.series.length } })}>Revenir aux variantes</button>
          {skipButton}
          <span className="cs-meta mf-note-pied">{sameVariant(picked.value, picked.original) ? "Écrite telle quelle dans la fiche du film." : "Tes retouches restent attachées à cette variante."}</span>
        </div>
      </section>
    );
  }

  const tab = shownSeries(view, draft);
  const series: SheetSeries = view.series[tab]!;
  const advise = () => setDraft({ ...draft, chosen: { id: variantId(series.at, advisedIndex(series.card)), seriesCount: view.series.length, advised: true } });
  return (
    <section className="mf" aria-label={`Fiche de ${view.nom}, à choisir`}>
      {head("à choisir")}
      <div className="mf-contenu">
        <div className="mf-intro">
          <span>{series.card.variantes.length > 1 ? "Des versions complètes : choisis-en une, tu retoucheras ensuite." : "Une version complète : choisis-la pour la retoucher."}</span>
          {view.series.length > 1 ? (
            <div className="mf-series" role="group" aria-label="Séries de variantes">
              {view.series.map((s, i) => (
                <button key={s.at} type="button" className="mf-puce" aria-pressed={i === tab} onClick={() => setDraft({ ...draft, tab: { series: i, seriesCount: view.series.length } })}>Série {i + 1}</button>
              ))}
            </div>
          ) : null}
        </div>
        <Variants view={view} draft={draft} setDraft={setDraft} choose={busy ? undefined : (id) => setDraft({ ...draft, chosen: { id, seriesCount: view.series.length, advised: false } })} />
        {waiting ? <p className="mf-attente" role="status">Le scénariste écrit d’autres versions…</p> : null}
      </div>
      {waiting ? null : stale}
      <div className="mf-pied">
        <button type="button" className="btn" disabled={!actions} onClick={others}>Proposer d’autres variantes</button>
        <button type="button" className="btn" disabled={!actions} onClick={advise}>Je te laisse décider</button>
        {skipButton}
      </div>
    </section>
  );
}

/** The thumbnails of the tab shown; without `choose`, they are only read. */
function Variants({ view, draft, setDraft, choose }: { view: SheetCardView; draft: SheetDraft; setDraft: (d: SheetDraft) => void; choose?: (id: string) => void }): ReactNode {
  const series = view.series[shownSeries(view, draft)]!;
  return (
    <ul className="mf-variantes">
      {series.card.variantes.map((original, i) => {
        const id = variantId(series.at, i);
        const v = draft.edits[id] ?? original;
        return (
          <li key={id}>
            <button type="button" className={`mf-var${v.nature === "lieu" ? " is-decor" : ""}`} disabled={!choose} onClick={() => choose?.(id)}>
              <SheetMarker variant={v} size="thumb" />
              <span className="mf-var-texte">
                <span className="mf-var-nom"><small>{LETTERS[i]}</small><b>{v.nom}</b></span>
                <span className="cs-meta">{variantMeta(v)}</span>
                <span className="mf-var-resume">{v.resume}</span>
                {choose ? <span className="mf-var-choisir">Choisir{sameVariant(v, original) ? null : <small> · tes retouches gardées</small>}</span> : null}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Where a sheet was validated before being reopened further down. */
export function SheetTrace({ name }: { name: string }) {
  return <p className="mf-ancienne">Fiche de {name} : rouverte plus bas.</p>;
}
