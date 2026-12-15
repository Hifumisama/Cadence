"use client";

import { useId, useState, type ReactNode } from "react";
import {
  advisedIndex,
  cleanVariant,
  colorOf,
  editedValues,
  missingRequired,
  paletteRoles,
  pickedVariant,
  requiredLabels,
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
  busy,
  locked,
  waiting,
  validate,
  skip,
  skipAll,
  others,
}: {
  view: SheetCardView;
  draft: SheetDraft;
  setDraft: (d: SheetDraft) => void;
  /** A turn or a send is running: nothing is edited nor sent. */
  busy: boolean;
  /** The brief is validated: the interview no longer writes the sheet, the card is only read. */
  locked: boolean;
  /** Other variants were asked for and are being written. */
  waiting: boolean;
  validate: (values: SheetVariant) => void;
  skip: () => void;
  /** Present when other elements the author named wait behind this card: puts them all off in one gesture. */
  skipAll?: () => void;
  others: () => void;
}) {
  const [open, setOpen] = useState(false);
  const body = useId();
  const kind = view.cible === "lieu" ? "Décor" : "Personnage";
  const modifying = locked ? null : editedValues(view, draft);
  const setModifying = (value: SheetVariant | undefined) => setDraft({ ...draft, modifying: value ? { stamp: view.stamp, value } : undefined });
  const validateButton = (label: string, values: SheetVariant) => (
    <button type="button" className="btn mf-valider" disabled={busy || missingRequired(values).length > 0} onClick={() => validate(cleanVariant(values))}>{label}</button>
  );
  const missingNote = (values: SheetVariant) => {
    const missing = missingRequired(values);
    return missing.length ? <p className="mf-manque is-pied" role="status">À remplir avant de valider : {requiredLabels(missing)}.</p> : null;
  };
  const lockedNote = <p className="mf-avis">Le brief est validé : corrige le personnage ou le lieu dans le Brief.</p>;
  const othersButton = <button type="button" className="btn" disabled={busy} onClick={others}>Proposer d’autres variantes</button>;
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
            <SheetBody variant={modifying} reference={saved} editable={!busy} required change={setModifying} />
          </div>
          {missingNote(modifying)}
          <div className="mf-pied">
            {validateButton("Revalider la fiche", modifying)}
            <button type="button" className="btn" disabled={busy} onClick={() => setModifying(undefined)}>Annuler la modification</button>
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
        {open ? (
          <div id={body}>
            <div className="mf-contenu is-sous-tete">
              <SheetBody variant={saved} editable={false} change={() => {}} />
            </div>
            <div className="mf-pied">
              {locked ? null : <button type="button" className="btn" disabled={busy} onClick={() => setModifying(saved)}>Modifier</button>}
              <span className="cs-meta mf-note-pied">{locked ? "Le brief est validé : corrige-la dans le Brief." : "Écrite dans la fiche du film."}</span>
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
        {head(locked ? "non validée" : modifying ? "modification en cours" : "modification proposée", values.nom)}
        <div className="mf-contenu">
          <p className="mf-bandeau"><b>Modification demandée dans le chat.</b> Les champs surlignés changent ; rien n’est écrit avant ta validation.</p>
          <SheetBody key={series.at} variant={values} before={view.validated} reference={proposed} editable={!!modifying && !busy} required={!locked} change={setModifying} />
        </div>
        {locked ? (
          lockedNote
        ) : (
          <>
            {missingNote(values)}
            <div className="mf-pied">
              {validateButton("Valider la modification", values)}
              {modifying ? (
                <button type="button" className="btn" disabled={busy || sameVariant(modifying, proposed)} onClick={() => setModifying(proposed)}>Revenir à la proposition</button>
              ) : (
                <button type="button" className="btn" disabled={busy} onClick={() => setModifying(proposed)}>Retoucher</button>
              )}
              <button type="button" className="btn" disabled={busy} onClick={skip}>Garder l’ancienne</button>
              {othersButton}
            </div>
          </>
        )}
      </section>
    );
  }

  // --- Proposed: choose, then retouch -------------------------------------------
  const picked = locked ? null : pickedVariant(view, draft);
  const skipButton = (
    <>
      <button type="button" className="btn btn-ghost" disabled={busy} onClick={skip}>Plus tard</button>
      {skipAll ? <button type="button" className="btn btn-ghost" disabled={busy} onClick={skipAll}>Plus tard pour tous</button> : null}
    </>
  );

  if (picked) {
    return (
      <section className="mf" aria-label={`Fiche de ${view.nom}`}>
        {head("à valider", picked.value.nom)}
        <div className="mf-contenu">
          {picked.advised ? <p className="mf-bandeau"><b>Choisie par le scénariste.</b> {picked.series.card.raison} À toi de valider.</p> : null}
          <SheetBody key={picked.id} variant={picked.value} reference={picked.original} editable={!busy} required change={(v) => setDraft({ ...draft, edits: { ...draft.edits, [picked.id]: v } })} />
        </div>
        {missingNote(picked.value)}
        <div className="mf-pied">
          {validateButton("Valider la fiche", picked.value)}
          <button type="button" className="btn" disabled={busy} onClick={() => setDraft({ ...draft, chosen: undefined, tab: { series: view.series.indexOf(picked.series), seriesCount: view.series.length } })}>Revenir aux variantes</button>
          {othersButton}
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
      {head(locked ? "non validée" : "à choisir")}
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
        <Variants view={view} draft={draft} setDraft={setDraft} choose={busy || locked ? undefined : (id) => setDraft({ ...draft, chosen: { id, seriesCount: view.series.length, advised: false } })} />
        {waiting ? <p className="mf-attente" role="status">Le scénariste écrit d’autres versions…</p> : null}
      </div>
      {locked ? (
        lockedNote
      ) : (
        <div className="mf-pied">
          {othersButton}
          <button type="button" className="btn" disabled={busy} onClick={advise}>Je te laisse décider</button>
          {skipButton}
        </div>
      )}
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
