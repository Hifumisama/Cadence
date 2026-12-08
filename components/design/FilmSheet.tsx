"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { formatTime } from "@/lib/agents/sequence-display";
import type { EntreeSynopsis, SynopsisFilm } from "@/lib/agents/sheet-display";
import { FilmSequence } from "./FilmSequence";

const RYTHMES: Record<string, string> = { lent: "lent", mesure: "mesuré", soutenu: "soutenu", rapide: "rapide", variable: "variable" };

type Tab = "ensemble" | "personnages" | "decors" | "elements" | "sequence";

/** Starts the answer in the interview (« En parler au scénariste »); absent outside the interview. */
type Discuss = ((starter: string) => void) | undefined;

/** « Fiche du film » button and its full-screen view over the interview (mock-up « Opus 3 »), read-only, in tabs: overview, characters,
 * sets, effects and objects, sequence. Native modal <dialog>: focus kept inside, Escape closes it, and the interview underneath is left
 * as it was (half-typed message included). */
export function FilmSheet({ synopsis, onDiscuss }: { synopsis: SynopsisFilm; onDiscuss?: (starter: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  const discuss: Discuss = onDiscuss
    ? (starter) => {
        // Closed first: closing gives the focus back to the opening button, the callback then takes it to the answer field.
        ref.current?.close();
        setOpen(false);
        onDiscuss(starter);
      }
    : undefined;

  return (
    <>
      <button type="button" className="btn ff-ouvrir" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>
        Fiche du film
      </button>
      <dialog ref={ref} className="ff" aria-labelledby={titleId} onClose={() => setOpen(false)}>
        {open ? <Sheet s={synopsis} titleId={titleId} discuss={discuss} close={() => setOpen(false)} /> : null}
      </dialog>
    </>
  );
}

function Sheet({ s, titleId, discuss, close }: { s: SynopsisFilm; titleId: string; discuss: Discuss; close: () => void }) {
  const [chosen, setTab] = useState<Tab>("ensemble");
  const tabs: { id: Tab; label: string }[] = [
    { id: "ensemble", label: "Vue d’ensemble" },
    { id: "personnages", label: `Personnages (${s.personnages.length})` },
    { id: "decors", label: `Décors (${s.lieux.length})` },
    ...(s.elements.length ? [{ id: "elements" as const, label: `Effets et objets (${s.elements.length})` }] : []),
    { id: "sequence", label: `Séquence (${s.sequence.moments.length})` },
  ];
  const tab = tabs.some((t) => t.id === chosen) ? chosen : "ensemble";
  const panelId = `${titleId}-panneau`;

  const arrows = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = (tabs.findIndex((t) => t.id === tab) + step + tabs.length) % tabs.length;
    setTab(tabs[i]!.id);
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[i]?.focus();
  };

  const bare = (t: string) => t.trim().replace(/[\s.;,]+$/, "");
  const duration = [s.dureeSecondes !== null ? formatTime(s.dureeSecondes) : "", RYTHMES[s.rythme] ?? s.rythme].filter(Boolean).join(" · ");
  const language = s.langue ? `Dialogues en ${s.langue.toLowerCase()}` : "";
  const tags = [bare(s.genreTon), duration, bare(s.style), language].filter(Boolean);

  return (
    <>
      <header className="ff-tete">
        <div className="ff-tete-haut">
          <div className="ff-entete">
            <p className="ff-surtitre">Fiche du film</p>
            <h2 id={titleId} className="ff-titre">{s.titre || "Sans titre pour l’instant"}</h2>
            {tags.length ? <ul className="ff-etiquettes">{tags.map((t) => <li key={t}>{t}</li>)}</ul> : null}
          </div>
          <button type="button" className="ff-btn" onClick={close}>{discuss ? "Retour à l’entretien" : "Fermer la fiche"}</button>
        </div>
        <div className="ff-onglets" role="tablist" aria-label="Rubriques de la fiche" onKeyDown={arrows}>
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" id={`${titleId}-${t.id}`} aria-selected={t.id === tab} aria-controls={panelId} tabIndex={t.id === tab ? 0 : -1} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </header>
      <div className="ff-corps" role="tabpanel" id={panelId} aria-labelledby={`${titleId}-${tab}`} tabIndex={0}>
        {tab === "ensemble" ? <Overview s={s} rythm={[duration, language].filter(Boolean).join(" · ")} discuss={discuss} /> : null}
        {tab === "personnages" ? <Entries key={tab} list={s.personnages} empty="Aucun personnage pour l’instant." starter="Pour les personnages, " discuss={discuss} /> : null}
        {tab === "decors" ? <Entries key={tab} list={s.lieux} empty="Aucun décor pour l’instant." starter="Pour les décors, " discuss={discuss} /> : null}
        {tab === "elements" ? <Entries key={tab} list={s.elements} empty="Aucun effet ni objet pour l’instant." starter="Pour les effets et objets, " discuss={discuss} /> : null}
        {tab === "sequence" ? (
          s.sequence.moments.length || s.scenes.length ? (
            <FilmSequence sequence={s.sequence} scenes={s.scenes} />
          ) : (
            <Empty text="Aucun moment noté pour l’instant." starter="Pour la séquence, " discuss={discuss} />
          )
        ) : null}
      </div>
    </>
  );
}

function Overview({ s, rythm, discuss }: { s: SynopsisFilm; rythm: string; discuss: Discuss }) {
  const frame = [
    { label: "Genre et ton", text: s.genreTon },
    { label: "Style", text: s.style },
    { label: "Rythme", text: rythm },
    { label: "Musique", text: s.musique },
    { label: "Univers", text: s.univers },
  ].filter((r) => r.text);
  const count = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
  const content = [
    count(s.personnages.length, "personnage", "personnages"),
    count(s.lieux.length, "décor", "décors"),
    count(s.sequence.moments.length, "moment", "moments"),
    count(s.elements.length, "effet ou objet", "effets et objets"),
  ].join(" · ");
  return (
    <div className="ff-ensemble">
      <div>
        <h3 className="ff-surtitre">Synopsis</h3>
        {s.arc ? <p className="ff-pitch">{s.arc}</p> : <p className="ff-discret">Le synopsis n’est pas encore écrit.</p>}
        <dl className="ff-cadre">
          {frame.map((r) => (
            <Row key={r.label} label={r.label} text={r.text} />
          ))}
        </dl>
      </div>
      <div>
        <section className="ff-carte">
          <h3 className="ff-surtitre">La fin</h3>
          <p>{s.fin || "Pas encore abordée."}</p>
          {discuss ? <button type="button" className="ff-btn" onClick={() => discuss("Pour la fin, ")}>En parler au scénariste</button> : null}
        </section>
        {s.episodes.length > 1 ? (
          <section className="ff-carte">
            <h3 className="ff-surtitre">Épisodes</h3>
            <ol>
              {s.episodes.map((e, i) => (
                <li key={`${e.nom}-${i}`}><b>{e.nom}</b>{e.detail ? ` : ${e.detail}` : ""}</li>
              ))}
            </ol>
          </section>
        ) : null}
        <section className="ff-carte">
          <h3 className="ff-surtitre">Contenu de la fiche</h3>
          <p>{content}</p>
        </section>
      </div>
    </div>
  );
}

function Row({ label, text }: { label: string; text: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{text}</dd>
    </>
  );
}

function Entries({ list, empty, starter, discuss }: { list: EntreeSynopsis[]; empty: string; starter: string; discuss: Discuss }) {
  const [choice, setChoice] = useState(0);
  const entry = list[choice] ?? list[0];
  if (!entry) return <Empty text={empty} starter={starter} discuss={discuss} />;
  return (
    <div className="ff-fiches">
      <ul className="ff-liste">
        {list.map((e, i) => (
          <li key={`${e.nom}-${i}`}>
            <button type="button" aria-pressed={e === entry} onClick={() => setChoice(i)}>
              <span>{e.nom || "Sans nom"}</span>
              {e.role ? <small>{e.role}</small> : null}
            </button>
          </li>
        ))}
      </ul>
      <article className="ff-detail">
        <h3>{entry.nom || "Sans nom"}</h3>
        {entry.detail ? <p className="ff-resume">{entry.detail}</p> : null}
        {entry.champs?.length ? (
          <dl className="ff-champs">
            {entry.champs.map((c) => (
              <div key={c.libelle}>
                <dt className="ff-surtitre">{c.libelle}</dt>
                <dd>{c.texte}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {entry.nuancier?.length ? (
          <ul className="ff-nuancier" aria-label="Couleurs">
            {entry.nuancier.map((c) => (
              <li key={c.nom}><span aria-hidden="true" style={{ background: c.hex }} />{c.nom}</li>
            ))}
          </ul>
        ) : null}
      </article>
    </div>
  );
}

function Empty({ text, starter, discuss }: { text: string; starter: string; discuss: Discuss }) {
  return (
    <div className="ff-vide">
      <p>{text}</p>
      {discuss ? <button type="button" className="ff-btn" onClick={() => discuss(starter)}>En parler au scénariste</button> : null}
    </div>
  );
}
