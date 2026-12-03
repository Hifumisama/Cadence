import assert from "node:assert/strict";
import { test } from "node:test";
import { applyOp, emptyDraft, readDraft, type DraftOp } from "./draft";
import { applyEditBatch, DraftEditConflict, editBatchBase } from "./edit-batch";

const draft = () => readDraft({
  ...emptyDraft(),
  documents: { sequence: { current: { scenes: [{
    id: "scene", title: "Quai", pieces: [{
      id: "piece", title: "Départ", actions: [{
        id: "action", text: "Mina regarde le train.",
        lines: ["Une.", "Deux.", "Trois."].map((text) => ({ name: "Mina", text })),
      }],
    }],
  }] } } },
});
const remove: DraftOp = { type: "sequenceEdit", edit: { kind: "lineRemove", action: "action", index: 0 } };

test("a retried save does not remove a second line, including after reload", () => {
  const before = draft();
  const ops = [remove];
  const batch = { id: "batch001", ops, base: editBatchBase(before, ops) };
  const after = readDraft(applyEditBatch(before, batch));
  assert.deepEqual(after.documents.sequence.current?.scenes[0]?.pieces[0]?.actions[0]?.lines.map((l) => l.text), ["Deux.", "Trois."]);
  assert.equal(applyEditBatch(after, batch), after);
});

test("a stale index and an edit to a disappeared action are rejected", () => {
  const before = draft();
  const edit: DraftOp = { type: "sequenceEdit", edit: { kind: "line", action: "action", index: 1, patch: { text: "Le train repart." } } };
  const ops = [edit];
  const batch = { id: "batch002", ops, base: editBatchBase(before, ops) };
  assert.throws(() => applyEditBatch(applyOp(before, remove), batch), DraftEditConflict);
  const rewritten = structuredClone(before);
  rewritten.documents.sequence.current!.scenes[0]!.pieces[0]!.actions[0]!.id = "new-action";
  assert.throws(() => applyEditBatch(rewritten, batch), DraftEditConflict);
});

test("an unrelated draft edit does not prevent the batch", () => {
  const before = draft();
  const ops = [remove];
  const otherEdit = applyOp(before, { type: "pitchEdit", patch: { title: "Dernier quai" } });
  const result = applyEditBatch(otherEdit, { id: "batch003", ops, base: editBatchBase(before, ops) });
  assert.equal(result.documents.pitch.current?.title, "Dernier quai");
  assert.equal(result.documents.sequence.current!.scenes[0]!.pieces[0]!.actions[0]!.lines.length, 2);
});
