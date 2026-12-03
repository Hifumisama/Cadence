import { fingerprint } from "./cards";
import { applyOp, isValidated, readDraft, SAVED_BATCHES_KEPT, type DocumentKey, type DraftOp, type FormDraft } from "./draft";

type EditScope = DocumentKey | "inputs" | "step";
type EditBase = Partial<Record<EditScope, string>>;

export type EditBatch = { id: string; base: EditBase; ops: DraftOp[] };

export class DraftEditConflict extends Error {
  constructor() {
    super("Cette partie du brouillon a changé depuis ton ouverture. Tes modifications n’ont pas été enregistrées. Reprends-les depuis la version enregistrée.");
  }
}

function editScope(op: DraftOp): EditScope | null {
  switch (op.type) {
    case "inputs":
    case "step":
    case "style":
      return op.type;
    case "pitchEdit":
    case "pitchRevert":
      return "pitch";
    case "cardEdit":
    case "cardAdd":
    case "cardRemove":
    case "cardFirst":
    case "cardRevert":
    case "cardsRevert":
    case "keepImpact":
    case "impactRevert":
      return op.document;
    case "extrasPieces":
      return "elements";
    case "sequenceEdit":
    case "sequenceRevert":
      return "sequence";
    case "musicChoice":
    case "musicEdit":
    case "musicRevert":
      return "music";
    case "dropTask":
      return null;
  }
}

/** JSONB may reorder object keys, and batched typing may combine several local revisions into one. */
function scopeSource(draft: FormDraft, scope: EditScope): string {
  const value = scope === "inputs" || scope === "step" ? draft[scope] : draft.documents[scope];
  const content = typeof value === "object" && "revision" in value
    ? [value.current, value.previous, isValidated(value)]
    : value;
  return fingerprint(JSON.stringify(content, (key, v: unknown) => {
    if (key === "impact") return undefined;
    return v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
      : v;
  }));
}

function scopes(ops: DraftOp[]): EditScope[] {
  return [...new Set(ops.map(editScope).filter((scope) => scope !== null))];
}

export function editBatchBase(draft: FormDraft, ops: DraftOp[]): EditBase {
  const normalized = readDraft(draft);
  return Object.fromEntries(scopes(ops).map((scope) => [scope, scopeSource(normalized, scope)]));
}

/** The edits and their receipt are committed by the same compare-and-set. Check receipt before the base on replay. */
export function applyEditBatch(draft: FormDraft, batch: EditBatch): FormDraft {
  if (draft.savedBatches.includes(batch.id)) return draft;
  const edits = batch.ops.filter((op) => op.type !== "dropTask");
  if (!edits.length) return draft;
  if (scopes(edits).some((scope) => batch.base[scope] !== scopeSource(draft, scope))) throw new DraftEditConflict();
  const next = edits.reduce(applyOp, draft);
  return { ...next, savedBatches: [...draft.savedBatches, batch.id].slice(-SAVED_BATCHES_KEPT) };
}
