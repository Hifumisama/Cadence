"use client";

import "../design/pitch.css";
import "./form.css";
import "./sequence.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { EnteteScene } from "@/components/design/Scenes";
import { bornesDuree } from "@/lib/agents/conversion";
import { DOCUMENT_KEYS } from "@/lib/form/draft";
import {
  ACTION_MAX,
  AMBIANCE_MAX,
  DIRECTIVE_MAX,
  LINE_NAME_MAX,
  LINE_TEXT_MAX,
  PIECE_MAX_SECONDS,
  PIECE_MIN_SECONDS,
  SET_MAX,
  START_MAX,
  TITLE_MAX_LENGTH,
  VOICE_OVER_NAME,
  canRevertSequence,
  findSet,
  pieceCharacters,
  placedPieces,
  readSetCards,
  totalSeconds,
  type SequenceAction,
  type SequenceEdit,
  type SequencePiece,
  type SequenceScene,
} from "@/lib/form/sequence";
import { sequenceFindings } from "@/lib/form/sequence-checks";
import { lineImpactKey, pieceImpactKey } from "@/lib/form/impact";
import { SANS_DIALOGUE } from "@/lib/projects/design";
import { minutesSecondes } from "@/lib/projects/design-ui";
import { ChangeBox, Progress } from "./CardsStep";
import { ImpactNotice } from "./ImpactNotice";
import type { FormHandle } from "./useFormDraft";

/** Not `crypto.randomUUID`: the application is also opened over plain HTTP on the local network. */
const newId = (): string => `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const SECONDS = Array.from({ length: PIECE_MAX_SECONDS - PIECE_MIN_SECONDS + 1 }, (_, i) => PIECE_MIN_SECONDS + i);

type Edit = (edit: SequenceEdit) => void;
type SceneChoice = { id: string; label: string };

/** The sequence step: the film read as a screenplay, cut into pieces with their durations. Everything is typed over by hand, or asked
 * to the model, for the whole sequence or for the ticked pieces. Arriving on it while it is empty starts the writing. */
export function SequenceStep({ form }: { form: FormHandle }) {
  const { draft, change, ask } = form;
  const doc = draft.documents.sequence;
  const value = doc.current;
  const placed = placedPieces(value);
  const writing = draft.tasks.sequence != null;
  const locked = form.busy || writing;
  const { durationSeconds, language, thinking } = draft.inputs;

  const castCards = draft.documents.cast.current?.cards;
  const characters = useMemo(() => (castCards ?? []).map((c) => c.fields.name?.trim() ?? "").filter(Boolean), [castCards]);
  const sets = useMemo(() => readSetCards(draft.documents.sets.current), [draft.documents.sets]);
  const findings = useMemo(() => sequenceFindings(value, { targetSeconds: durationSeconds, language, characters }), [value, durationSeconds, language, characters]);

  const [ticked, setTicked] = useState<string[]>([]);
  const chosen = placed.filter((p) => ticked.includes(p.piece.id));
  const tick = (id: string, on: boolean) => setTicked((t) => (on ? [...t, id] : t.filter((x) => x !== id)));

  // Once per arrival: a writing cancelled or failed here is not started again.
  const toWrite = useRef(value == null && !writing);
  useEffect(() => {
    if (!toWrite.current || !form.synced || form.busy) return;
    toWrite.current = false;
    if (value == null && !writing) void ask({ kind: "sequence", document: "sequence", auto: true });
  });

  const edit: Edit = (e) => change({ type: "sequenceEdit", edit: e });
  const total = totalSeconds(value);
  const { bas, haut } = bornesDuree(durationSeconds);
  const report = value?.report;
  const labels = (ids: string[]) => placed.filter((p) => ids.includes(p.piece.id)).map((p) => `${p.number} « ${p.piece.title} »`);
  const added = labels(report?.added ?? []);
  const changed = labels(report?.changed ?? []);
  const act = `Acte ${String(DOCUMENT_KEYS.indexOf("sequence") + 1).padStart(2, "0")}`;

  return (
    <>
      <EnteteScene
        acte={act}
        titre={<>Ta <em>séquence</em></>}
        sous="Ce qu’on voit et ce qu’on entend, scène par scène, coupé en morceaux de 4 à 10 secondes : chacun sera un plan à tourner. La caméra viendra plus tard. Retouche à la main, ou en le demandant."
      />
      <div className="cn-pitch cn-cartes cn-seq">
        <div className="cn-pitch-reglages">
          <label className="cn-pitch-champ">
            <span>Réflexion pour la création</span>
            <select className="field" value={thinking ? "oui" : "non"} disabled={locked} onChange={(e) => change({ type: "inputs", patch: { thinking: e.target.value === "oui" } })}>
              <option value="oui">Avec (plus lent)</option>
              <option value="non">Sans (plus rapide)</option>
            </select>
          </label>
          <button type="button" className={placed.length ? "btn btn-ghost" : "btn btn-gold"} disabled={locked} onClick={() => void ask({ kind: "sequence", document: "sequence" })}>
            {placed.length ? "Une autre séquence" : "Écrire la séquence"}
          </button>
          {canRevertSequence(doc) ? (
            <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => change({ type: "sequenceRevert" })}>Version précédente</button>
          ) : null}
        </div>

        <Progress form={form} taskKey="sequence" writing={draft.tasks.sequence?.kind === "sequence" ? "Le scénariste écrit la séquence…" : "Le scénariste retouche la séquence…"} />
        <ImpactNotice form={form} flag={form.impacts.find((flag) => flag.key === "sequence")} />

        {report && (report.notes.length || added.length || changed.length || report.removed.length) ? (
          <div className="cn-cartes-bilan" role="status">
            <b>Ce qui a changé</b>
            {added.length ? <p>Nouveaux morceaux : {added.join(", ")}</p> : null}
            {changed.length ? <p>Morceaux modifiés : {changed.join(", ")}</p> : null}
            {report.removed.length ? <p>Retirés : {report.removed.join(", ")}</p> : null}
            {report.notes.length ? <ul>{report.notes.map((n, i) => <li key={i}>{n}</li>)}</ul> : null}
          </div>
        ) : null}

        {placed.length ? (
          <p className={total >= bas && total <= haut ? "cn-seq-total" : "cn-seq-total is-off"}>
            <b>{minutesSecondes(total)}</b> en {placed.length} morceau{placed.length > 1 ? "x" : ""}, pour {minutesSecondes(durationSeconds)} visées ({minutesSecondes(haut)} au plus)
          </p>
        ) : null}

        {findings.length ? (
          <details className="cn-seq-controles">
            <summary>À vérifier ({findings.length})</summary>
            <p>Des repères, pas des refus : tu peux valider tel quel.</p>
            <ul>{findings.map((f, i) => <li key={i}>{f.message}</li>)}</ul>
          </details>
        ) : null}

        <datalist id="cn-seq-sets">{sets.map((s) => <option key={s.name} value={s.name} />)}</datalist>

        {value?.scenes.map((scene, i) => (
          <ScenePanel
            key={scene.id}
            scene={scene}
            rank={i}
            missingSet={!findSet(scene.set, sets)}
            edit={edit}
            locked={locked}
          >
            {scene.pieces.map((piece, k) => (
              <PiecePanel
                key={piece.id}
                form={form}
                piece={piece}
                number={placed.find((p) => p.piece.id === piece.id)!.number}
                opens={k === 0}
                next={scene.pieces[k + 1]}
                characters={characters}
                otherScenes={value.scenes.flatMap((s, n) => (s.id !== scene.id && s.pieces.length ? [{ id: s.id, label: `Scène ${n + 1}${s.title ? ` « ${s.title} »` : ""}` }] : []))}
                silent={language === SANS_DIALOGUE}
                warnings={findings.filter((f) => f.pieceId === piece.id).length}
                ticked={ticked.includes(piece.id)}
                onTick={(on) => tick(piece.id, on)}
                edit={edit}
                locked={locked}
              />
            ))}
          </ScenePanel>
        ))}

        <div className="cn-pitch-pied">
          <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => edit({ kind: "sceneAdd", id: newId() })}>+ Ajouter une scène</button>
        </div>

        {chosen.length ? (
          <ChangeBox
            form={form}
            taskKey="sequence"
            label={`Qu’est-ce qu’on change dans ${chosen.length > 1 ? "les morceaux" : "le morceau"} ${chosen.map((p) => p.number).join(", ")} ?`}
            placeholder="Ex. Fais durer la poursuite, et que le héros perde son arme."
            locked={locked}
            onAsk={(text) => void ask({ kind: "piecesRevision", document: "sequence", pieces: chosen.map((p) => p.piece.id), change: text })}
          />
        ) : placed.length ? (
          <ChangeBox
            form={form}
            taskKey="sequence"
            label="Qu’est-ce qu’on change dans toute la séquence ?"
            placeholder="Ex. La fin va trop vite : ajoute une scène où ils se réconcilient. (Coche des morceaux pour ne retoucher qu’eux.)"
            locked={locked}
            onAsk={(text) => void ask({ kind: "sequenceRevision", document: "sequence", change: text })}
          />
        ) : null}
        {chosen.length ? <button type="button" className="btn btn-ghost" onClick={() => setTicked([])}>Décocher, pour changer toute la séquence</button> : null}
      </div>
    </>
  );
}

function ScenePanel({ scene, rank, missingSet, edit, locked, children }: { scene: SequenceScene; rank: number; missingSet: boolean; edit: Edit; locked: boolean; children: React.ReactNode }) {
  const patch = (p: { title?: string; set?: string; ambiance?: string }) => edit({ kind: "scene", scene: scene.id, patch: p });
  return (
    <section className="cn-seq-scene" aria-label={scene.title || `Scène ${rank + 1}`}>
      <header className="cn-seq-scene-tete">
        <span className="cn-carte-marque">Scène {rank + 1}</span>
        <input className="field cn-seq-titre" aria-label="Titre de la scène" placeholder="Titre de la scène" maxLength={TITLE_MAX_LENGTH} value={scene.title} disabled={locked} onChange={(e) => patch({ title: e.target.value })} />
      </header>
      <div className="cn-carte-champs">
        <label className="cn-pitch-champ">
          <span>
            Décor {missingSet ? <em className="cn-seq-manquant">décor manquant</em> : null}
          </span>
          <input className="field" list="cn-seq-sets" placeholder="Le lieu, en quelques mots" maxLength={SET_MAX} value={scene.set} disabled={locked} onChange={(e) => patch({ set: e.target.value })} />
        </label>
        <label className="cn-pitch-champ">
          <span>Ambiance de toute la scène</span>
          <input className="field" placeholder="Moment, temps, lumière" maxLength={AMBIANCE_MAX} value={scene.ambiance} disabled={locked} onChange={(e) => patch({ ambiance: e.target.value })} />
        </label>
      </div>
      {children}
      <div className="cn-pitch-pied">
        <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => edit({ kind: "pieceAdd", scene: scene.id, id: newId() })}>+ Ajouter un morceau</button>
      </div>
    </section>
  );
}

type PieceProps = {
  form: FormHandle;
  piece: SequencePiece;
  number: number;
  /** The first piece of its scene: always a cut. */
  opens: boolean;
  /** The next piece of the same scene. */
  next: SequencePiece | undefined;
  characters: string[];
  otherScenes: SceneChoice[];
  silent: boolean;
  warnings: number;
  ticked: boolean;
  onTick: (on: boolean) => void;
  edit: Edit;
  locked: boolean;
};

function PiecePanel({ form, piece, number, opens, next, characters, otherScenes, silent, warnings, ticked, onTick, edit, locked }: PieceProps) {
  const patch = (p: Partial<Pick<SequencePiece, "title" | "seconds" | "link" | "start" | "directive">>) => edit({ kind: "piece", piece: piece.id, patch: p });
  const cut = opens || piece.link === "coupe";
  return (
    <>
      <article className={ticked ? "cn-seq-morceau is-coche" : "cn-seq-morceau"} aria-label={`Morceau ${number}`}>
        <header className="cn-seq-limite">
          <label className="cn-seq-coche" title="Cocher pour ne retoucher que ce morceau">
            <input type="checkbox" checked={ticked} disabled={locked} onChange={(e) => onTick(e.target.checked)} />
            <b>Morceau {number}</b>
          </label>
          <input className="field cn-seq-titre" aria-label="Titre du morceau" placeholder="Titre du morceau" maxLength={TITLE_MAX_LENGTH} value={piece.title} disabled={locked} onChange={(e) => patch({ title: e.target.value })} />
          <select className="field" aria-label="Durée" value={piece.seconds} disabled={locked} onChange={(e) => patch({ seconds: Number(e.target.value) })}>
            {SECONDS.map((s) => <option key={s} value={s}>{s} s</option>)}
          </select>
          <select className="field" aria-label="Liaison avec le morceau précédent" value={cut ? "coupe" : "suite"} disabled={locked || opens} onChange={(e) => patch({ link: e.target.value === "suite" ? "suite" : "coupe" })}>
            <option value="coupe">Coupe franche</option>
            <option value="suite">Suite, sans coupe</option>
          </select>
          {warnings ? <span className="cn-seq-manquant">à vérifier ({warnings})</span> : null}
          <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => edit({ kind: "pieceRemove", piece: piece.id })}>Retirer</button>
        </header>
        <ImpactNotice form={form} flag={form.impacts.find((flag) => flag.key === pieceImpactKey(piece.id))} />

        {cut ? (
          <label className="cn-seq-depart">
            <span>Au départ</span>
            <textarea className="field" rows={1} maxLength={START_MAX} placeholder="Où sont les personnages, par rapport aux repères du lieu" value={piece.start} disabled={locked} onChange={(e) => patch({ start: e.target.value })} />
          </label>
        ) : null}

        {piece.actions.map((action, i) => (
          <ActionRow key={action.id} form={form} action={action} first={i === 0} characters={characters} otherScenes={otherScenes} silent={silent} edit={edit} locked={locked} />
        ))}

        <div className="cn-seq-pied">
          <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => edit({ kind: "actionAdd", piece: piece.id, id: newId() })}>+ Action</button>
          {characters.length ? (
            <span className="cn-seq-presents" role="group" aria-label="Personnages présents">
              {pieceCharacters(piece, characters).map((c) => (
                <button
                  key={c.name}
                  type="button"
                  aria-pressed={c.present}
                  disabled={locked || c.implied}
                  title={c.implied ? "Nommé dans ce morceau" : c.present ? "Présent" : "Absent"}
                  onClick={() => edit({ kind: "pieceCast", piece: piece.id, name: c.name, present: !c.present })}
                >
                  {c.name}
                </button>
              ))}
            </span>
          ) : null}
        </div>

        <details className="cn-seq-consigne" open={piece.directive.trim() !== "" || undefined}>
          <summary>Consigne pour ce morceau (facultative)</summary>
          <textarea className="field" aria-label="Consigne pour ce morceau" rows={1} maxLength={DIRECTIVE_MAX} placeholder="Transmise telle quelle au plan. Ex. Caméra au ras du sol." value={piece.directive} disabled={locked} onChange={(e) => patch({ directive: e.target.value })} />
        </details>
      </article>

      {next ? (
        <div className="cn-seq-entre" role="group" aria-label={`Limite entre les morceaux ${number} et ${number + 1}`}>
          <span>Limite</span>
          <button type="button" className="btn btn-ghost" disabled={locked || piece.actions.length < 2} onClick={() => edit({ kind: "boundary", piece: piece.id, move: "give" })} title="La dernière action passe au morceau suivant">↑ Monter</button>
          <button type="button" className="btn btn-ghost" disabled={locked || next.actions.length < 2} onClick={() => edit({ kind: "boundary", piece: piece.id, move: "take" })} title="La première action du morceau suivant passe à celui-ci">↓ Descendre</button>
          <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => edit({ kind: "merge", piece: piece.id })}>Fusionner</button>
        </div>
      ) : null}
    </>
  );
}

function ActionRow({ form, action, first, characters, otherScenes, silent, edit, locked }: { form: FormHandle; action: SequenceAction; first: boolean; characters: string[]; otherScenes: SceneChoice[]; silent: boolean; edit: Edit; locked: boolean }) {
  const speakers = [...characters, VOICE_OVER_NAME];
  return (
    <div className="cn-seq-action">
      <textarea className="field" aria-label="Action" rows={1} maxLength={ACTION_MAX} placeholder="Ce qu’on voit ou entend, au présent" value={action.text} disabled={locked} onChange={(e) => edit({ kind: "action", action: action.id, text: e.target.value })} />
      <span className="cn-seq-outils">
        {silent ? null : <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => edit({ kind: "lineAdd", action: action.id, name: characters[0] ?? VOICE_OVER_NAME })}>+ Réplique</button>}
        {first ? null : <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => edit({ kind: "split", action: action.id, id: newId() })} title="Un nouveau morceau commence à cette action">Couper ici</button>}
        {otherScenes.length ? (
          <select className="field" aria-label="Déplacer l’action vers une autre scène" value="" disabled={locked} onChange={(e) => edit({ kind: "actionMove", action: action.id, scene: e.target.value })}>
            <option value="">Déplacer vers…</option>
            {otherScenes.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        ) : null}
        <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => edit({ kind: "actionRemove", action: action.id })} aria-label="Retirer l’action">✕</button>
      </span>
      {action.lines.map((line, index) => (
        <div key={index}>
          <div className="cn-seq-replique">
            <select className="field" aria-label="Qui parle" value={line.name} disabled={locked} onChange={(e) => edit({ kind: "line", action: action.id, index, patch: { name: e.target.value.slice(0, LINE_NAME_MAX) } })}>
              {speakers.includes(line.name) ? null : <option value={line.name}>{line.name || "?"} (inconnu)</option>}
              {speakers.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <span aria-hidden="true">«</span>
            <input className="field" aria-label="Réplique" maxLength={LINE_TEXT_MAX} value={line.text} disabled={locked} onChange={(e) => edit({ kind: "line", action: action.id, index, patch: { text: e.target.value } })} />
            <span aria-hidden="true">»</span>
            <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => edit({ kind: "lineRemove", action: action.id, index })} aria-label="Retirer la réplique">✕</button>
          </div>
          <ImpactNotice form={form} flag={form.impacts.find((flag) => flag.key === lineImpactKey(action.id, index))} />
        </div>
      ))}
    </div>
  );
}
