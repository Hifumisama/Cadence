"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cancelWriting, createFormProject, loadDraft, readWriting, requestFirstWriting, requestImage, requestWriting, saveDraft, validateStep, type TaskFollowUp } from "@/app/p/[projectId]/formulaire/actions";
import { strikeClap } from "@/app/p/[projectId]/formulaire/review-actions";
import { applyOp, applyTask, documentOfTask, emptyDraft, isWriting, readDraft, startTask, type DocumentKey, type DraftOp, type FormDraft } from "@/lib/form/draft";
import { taskKeyOf, type FormAsk } from "@/lib/form/ask";
import { openImpact } from "@/lib/form/impact";
import { editBatchBase, type EditBatch } from "@/lib/form/edit-batch";
import type { SequenceEdit } from "@/lib/form/sequence";

/** The form's draft in the browser. With a project, every change is shown at once then saved on the server as an operation (never the
 * whole draft: the worker writes in it too). Without one (before the pitch is validated), the draft lives in the browser session. */

const SESSION_KEY = "cadence.form.v1";
const SAVE_DELAY_MS = 500;
const FOLLOW_MS = 1500;

/** Consecutive changes of the same kind travel as one. */
function queued(ops: DraftOp[], op: DraftOp): DraftOp[] {
  const last = ops.at(-1);
  if (last?.type === "inputs" && op.type === "inputs") return [...ops.slice(0, -1), { type: "inputs", patch: { ...last.patch, ...op.patch } }];
  if (last?.type === "pitchEdit" && op.type === "pitchEdit") return [...ops.slice(0, -1), { type: "pitchEdit", patch: { ...last.patch, ...op.patch } }];
  if (last?.type === "musicEdit" && op.type === "musicEdit") return [...ops.slice(0, -1), { type: "musicEdit", patch: { ...last.patch, ...op.patch } }];
  if (last?.type === "cardEdit" && op.type === "cardEdit" && last.document === op.document && last.id === op.id) return [...ops.slice(0, -1), { ...op, patch: { ...last.patch, ...op.patch } }];
  if (last?.type === "sequenceEdit" && op.type === "sequenceEdit") {
    const merged = mergedEdit(last.edit, op.edit);
    if (merged) return [...ops.slice(0, -1), { type: "sequenceEdit", edit: merged }];
  }
  if ((last?.type === "style" && op.type === "style") || (last?.type === "step" && op.type === "step")) return [...ops.slice(0, -1), op];
  return [...ops, op];
}

/** Not `crypto.randomUUID`: the application is also opened over plain HTTP on the local network. */
const newAttempt = (): string => `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

/** Two typings in the same field of the sequence, as one; null when they are two changes. */
function mergedEdit(last: SequenceEdit, next: SequenceEdit): SequenceEdit | null {
  if (last.kind === "action" && next.kind === "action") return last.action === next.action ? next : null;
  if (last.kind === "scene" && next.kind === "scene") return last.scene === next.scene ? { ...next, patch: { ...last.patch, ...next.patch } } : null;
  if (last.kind === "piece" && next.kind === "piece") return last.piece === next.piece ? { ...next, patch: { ...last.patch, ...next.patch } } : null;
  if (last.kind === "line" && next.kind === "line") return last.action === next.action && last.index === next.index ? { ...next, patch: { ...last.patch, ...next.patch } } : null;
  return null;
}

const SAVE_FAILED = "L’enregistrement a échoué : tes dernières modifications ne sont pas encore sauvées.";

export function useFormDraft(projectId: number | null, initial: FormDraft | null) {
  const router = useRouter();
  const [draft, setDraft] = useState<FormDraft>(() => initial ?? emptyDraft());
  const [restored, setRestored] = useState(projectId != null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Where each writing under way stands, by task key. */
  const [followUps, setFollowUps] = useState<Record<string, TaskFollowUp | null>>({});
  /** Counts, by task key, the changes asked to the model that came back: the screen then empties its field. */
  const [revisionsDone, setRevisionsDone] = useState<Record<string, number>>({});
  /** The saved draft has been read again since the screen opened: what it holds is current. */
  const [synced, setSynced] = useState(projectId == null);
  const latest = useRef(draft);
  const queue = useRef<DraftOp[]>([]);
  const queuedFrom = useRef<FormDraft | null>(null);
  const retry = useRef<EditBatch | null>(null);
  const saving = useRef<Promise<boolean>>(Promise.resolve(true));
  const timer = useRef<number | undefined>(undefined);
  const created = useRef(false);

  const show = useCallback((next: FormDraft) => {
    latest.current = next;
    setDraft(next);
  }, []);

  /** Sends what is waiting, one save at a time; false when it could not be saved (kept for the next try). */
  const flush = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current);
    if (projectId == null) return Promise.resolve(true);
    saving.current = saving.current.then(async () => {
      while (retry.current || queue.current.length) {
        if (!retry.current) {
          const base = queuedFrom.current!;
          const ops = queue.current.splice(0, 200);
          queuedFrom.current = queue.current.length ? ops.reduce(applyOp, base) : null;
          retry.current = { id: newAttempt(), base: editBatchBase(base, ops), ops };
        }
        const r = await saveDraft(projectId, retry.current).catch(() => ({ ok: false as const, erreur: SAVE_FAILED }));
        if (!r.ok) {
          setError(r.erreur);
          if ("refused" in r) {
            retry.current = null;
            const saved = await loadDraft(projectId).catch(() => null);
            if (saved?.ok && !queue.current.length) show(saved.snapshot.draft);
          }
          return false;
        }
        retry.current = null;
        if (!queue.current.length) show(r.snapshot.draft);
      }
      return true;
    });
    return saving.current;
  }, [projectId, show]);

  const change = useCallback(
    (op: DraftOp) => {
      const before = latest.current;
      const next = applyOp(before, op);
      if (next === before) return;
      show(next);
      if (projectId == null) return;
      queuedFrom.current ??= before;
      queue.current = queued(queue.current, op);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [projectId, show, flush],
  );

  const refresh = useCallback(async () => {
    if (projectId == null || !(await flush())) return;
    const r = await loadDraft(projectId).catch(() => null);
    if (r?.ok && !queue.current.length) show(r.snapshot.draft);
  }, [projectId, flush, show]);

  // Resume. Without a project: from the browser session. With one: read again (a page brought back by the history may be old).
  useEffect(() => {
    if (projectId != null) {
      void refresh().finally(() => setSynced(true));
      return;
    }
    try {
      const saved = window.sessionStorage.getItem(SESSION_KEY);
      if (saved) show(readDraft(JSON.parse(saved)));
    } catch {
      /* storage unavailable or unreadable: we start from zero */
    }
    setRestored(true);
  }, [projectId, refresh, show]);

  useEffect(() => {
    if (projectId != null || !restored || created.current) return;
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(draft));
    } catch {
      /* same */
    }
  }, [projectId, restored, draft]);

  // Leaving with unsaved typing: send it, and let the browser ask for confirmation.
  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => {
      if (!queue.current.length && !retry.current) return;
      void flush();
      e.preventDefault();
    };
    window.addEventListener("beforeunload", leaving);
    return () => {
      window.removeEventListener("beforeunload", leaving);
      void flush();
    };
  }, [flush]);

  // Follows the writings under way: their result joins the draft (written by the worker when there is a project), a failure is said.
  const pending = Object.entries(draft.tasks)
    .map(([key, t]) => `${key} ${t.runUuid}`)
    .join("\n");
  useEffect(() => {
    if (!pending) return;
    const stops = pending.split("\n").map((line) => {
      const [key, runUuid] = line.split(" ") as [string, string];
      const kind = latest.current.tasks[key]?.kind;
      setFollowUps((f) => ({ ...f, [key]: null }));
      let over = false;
      const read = async () => {
        const r = await readWriting(runUuid).catch(() => null); // the server is restarting: next round
        if (over || !r) return;
        const next = r.ok ? r.followUp : null;
        setFollowUps((f) => ({ ...f, [key]: next }));
        if (next && (next.statut === "en_attente" || next.statut === "en_cours")) return;
        over = true;
        clearInterval(interval);
        if (next?.statut === "termine") {
          const musicRevision = latest.current.documents.music.revision;
          const sequenceRevision = latest.current.documents.sequence.revision;
          if (projectId == null) show(applyTask(latest.current, runUuid, next.result));
          else await refresh();
          if (latest.current.discarded.includes(runUuid)) {
            setError("Le brouillon a changé pendant l’écriture : la proposition n’a pas été retenue. Relance la demande.");
            return;
          }
          if (key === "music" && latest.current.documents.music.revision === musicRevision) {
            setError("La direction musicale reçue est incomplète. Réessaie ou saisis-la à la main.");
            return;
          }
          if (kind === "piecesRevision" && latest.current.documents.sequence.revision === sequenceRevision) {
            setError("Le scénariste n’a renvoyé aucun morceau demandé avec des limites valides. Relance la retouche.");
            return;
          }
          if (kind === "musicRevision" || kind === "revision" || kind === "cardsRevision" || kind === "cardRevision" || kind === "sequenceRevision" || kind === "piecesRevision") setRevisionsDone((n) => ({ ...n, [key]: (n[key] ?? 0) + 1 }));
        } else if (!r.ok) setError(r.erreur);
        else if (next?.statut === "echoue") setError(`Le scénariste n’a pas pu répondre. ${next.erreur}`);
        // Whatever happened, a finished task leaves the draft.
        if (latest.current.tasks[key]?.runUuid === runUuid) change({ type: "dropTask", key, runUuid });
      };
      const interval = setInterval(() => void read(), FOLLOW_MS);
      void read();
      return () => {
        over = true;
        clearInterval(interval);
      };
    });
    return () => stops.forEach((stop) => stop());
  }, [pending, projectId, show, refresh, change]);

  /** Runs one server request at a time, saying its failure. */
  const attempt = async (request: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const refused = await request();
      if (refused) setError(refused);
    } catch {
      setError("La demande n’a pas pu partir. Réessaie.");
    } finally {
      setBusy(false);
    }
  };

  const ask = (request: FormAsk) =>
    attempt(async () => {
      const key = taskKeyOf(request);
      if (isWriting(latest.current, documentOfTask(key) as DocumentKey)) return null;
      if (projectId == null) {
        const r = await requestFirstWriting(latest.current, request);
        if (!r.ok) return r.erreur;
        show(startTask(latest.current, key, r.task));
        return null;
      }
      if (!(await flush())) return null;
      const r = await requestWriting(projectId, request);
      if (!r.ok) return r.erreur;
      show(r.snapshot.draft);
      return null;
    });

  /** Validates the step on screen. The first validation of the pitch creates the project. */
  const validate = (step: "pitch" | "style" | "cast" | "sets" | "sequence" | "elements" | "music") =>
    attempt(async () => {
      if (projectId == null) {
        // Kept in the session before asking: after a lost answer or a reload, asking again gives the same project.
        if (!latest.current.attempt) {
          show({ ...latest.current, attempt: newAttempt() });
          try {
            window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(latest.current));
          } catch {
            /* storage unavailable */
          }
        }
        const r = await createFormProject(latest.current);
        if (!r.ok) return r.erreur;
        created.current = true;
        try {
          window.sessionStorage.removeItem(SESSION_KEY);
        } catch {
          /* not important */
        }
        router.replace(`/p/${r.projectId}/formulaire`);
        return null;
      }
      if (!(await flush())) return null;
      const r = await validateStep(projectId, step);
      if (!r.ok) return r.erreur;
      show(r.snapshot.draft);
      return null;
    });

  /** A new image for one card, from the card as it is saved. */
  const redraw = (key: string) =>
    attempt(async () => {
      if (projectId == null) return null;
      if (!(await flush())) return null;
      const r = await requestImage(projectId, key);
      if (!r.ok) return r.erreur;
      show(r.snapshot.draft);
      return null;
    });

  /** A request of its own on the saved draft (the review step), once what was typed is saved. True when it was done. */
  const save = useCallback(
    async (request: (projectId: number) => Promise<{ ok: true; snapshot: { draft: FormDraft } } | { ok: false; erreur: string }>): Promise<boolean> => {
      if (projectId == null) return false;
      if (!(await flush())) return false;
      const r = await request(projectId).catch(() => ({ ok: false as const, erreur: SAVE_FAILED }));
      if (!r.ok) setError(r.erreur);
      else if (!queue.current.length) show(r.snapshot.draft);
      return r.ok;
    },
    [projectId, flush, show],
  );

  /** The clap: the form is over, the film goes on at the shooting page, loaded whole. */
  const clap = () =>
    attempt(async () => {
      if (projectId == null) return null;
      if (!(await flush())) return null;
      const r = await strikeClap(projectId);
      if (!r.ok) return r.erreur;
      window.location.assign(r.href);
      return null;
    });

  const cancel = (key: string) => {
    const runUuid = latest.current.tasks[key]?.runUuid;
    if (runUuid) void cancelWriting(runUuid);
  };

  return { projectId, draft, impacts: openImpact(draft), restored, synced, error, busy, followUps, revisionsDone, change, flush, ask, validate, save, clap, redraw, cancel };
}

export type FormHandle = ReturnType<typeof useFormDraft>;
