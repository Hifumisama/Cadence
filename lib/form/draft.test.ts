import { test } from "node:test";
import assert from "node:assert/strict";
import { SANS_DIALOGUE, validerConception } from "../projects/design";
import {
  DOCUMENT_KEYS,
  UNTITLED,
  applyOp,
  applyPitchTask,
  canRevertPitch,
  designFromDraft,
  emptyDraft,
  isReachable,
  isValidated,
  pitchProblem,
  projectDraft,
  projectName,
  readDraft,
  resumeStep,
  startTask,
  styleProblem,
  validateDocument,
  type FormDraft,
  type PitchResult,
  type TaskKind,
} from "./draft";

const RESULT: PitchResult = { pitch: "Une magicienne défie un boxeur sur un toit gelé, à l'aube.", additions: [{ ingredient: "Lieu", added: "un toit gelé" }], tone: "sec et tendu", title: "Le toit" };

const written = (draft: FormDraft, kind: TaskKind, result: unknown = RESULT, uuid = "u1") => applyPitchTask(startTask(draft, "pitch", { runUuid: uuid, kind, since: 0 }), uuid, result);
const anyStyle = () => true;

test("draft: empty, one document per step, survives its own serialisation", () => {
  const d = emptyDraft();
  assert.deepEqual(Object.keys(d.documents), [...DOCUMENT_KEYS]);
  assert.deepEqual(readDraft(JSON.parse(JSON.stringify(d))), d);
});

test("draft: unreadable values fall back to the start, incomplete element cards are normalised", () => {
  assert.deepEqual(readDraft(null), emptyDraft());
  const d = readDraft({
    step: "nowhere",
    inputs: { durationSeconds: 900, language: "Klingon", idea: 4, thinking: false },
    documents: { elements: { current: { cards: [{ id: "c1" }] }, revision: 3, validatedRevision: 3, sources: { c1: "abc", c2: 5 } } },
    tasks: { pitch: { runUuid: "u", since: 1, kind: "unknown" } },
  });
  assert.equal(d.step, "pitch");
  assert.equal(d.inputs.durationSeconds, 120);
  assert.equal(d.inputs.language, "Français");
  assert.equal(d.inputs.thinking, false);
  assert.equal(d.documents.elements.current?.cards[0]?.id, "c1");
  assert.equal(d.documents.elements.current?.cards[0]?.fields.name, "");
  assert.equal(d.documents.elements.current?.cards[0]?.previous, null);
  assert.deepEqual(d.documents.elements.sources, { c1: "abc" });
  assert.ok(isValidated(d.documents.elements));
  assert.deepEqual(d.tasks, {});
});

test("pitch: a writing becomes the current version, with its tone and title; the one before can be brought back", () => {
  let d = written(emptyDraft(), "pitch");
  assert.equal(d.documents.pitch.current?.text, RESULT.pitch);
  assert.equal(d.documents.pitch.current?.tone, "sec et tendu");
  assert.equal(projectName(d), "Le toit");
  assert.deepEqual(d.tasks, {});
  assert.equal(canRevertPitch(d), false);
  d = written(d, "revision", { ...RESULT, pitch: "La nuit, ils finissent par s'allier sur le toit gelé." });
  assert.ok(canRevertPitch(d));
  const back = applyOp(d, { type: "pitchRevert" });
  assert.equal(back.documents.pitch.current?.text, RESULT.pitch);
  assert.equal(applyOp(back, { type: "pitchRevert" }).documents.pitch.current?.text, d.documents.pitch.current?.text);
});

test("pitch: typing opens one hand-made version, then keeps writing in it", () => {
  let d = written(emptyDraft(), "pitch");
  d = applyOp(d, { type: "pitchEdit", patch: { text: "A" } });
  d = applyOp(d, { type: "pitchEdit", patch: { text: "AB" } });
  assert.equal(d.documents.pitch.current?.text, "AB");
  assert.equal(d.documents.pitch.previous?.text, RESULT.pitch);
});

test("pitch: a new proposal keeps the tone and title typed by hand; a requested change may move them", () => {
  let d = applyOp(emptyDraft(), { type: "pitchEdit", patch: { tone: "burlesque" } });
  d = written(d, "pitch");
  assert.equal(d.documents.pitch.current?.tone, "burlesque");
  assert.equal(d.documents.pitch.current?.title, "Le toit");
  assert.equal(canRevertPitch(d), false, "a version without text is not worth going back to");
  d = written(d, "revision", { ...RESULT, tone: "grave" });
  assert.equal(d.documents.pitch.current?.tone, "grave");
  // Emptying the field gives the tone back to the model.
  d = written(applyOp(applyOp(d, { type: "pitchEdit", patch: { tone: "x" } }), { type: "pitchEdit", patch: { tone: "" } }), "pitch");
  assert.equal(d.documents.pitch.current?.tone, "sec et tendu");
});

test("pitch: a proposed idea fills the field; the result of a task that is no longer pending is ignored", () => {
  const d = written(emptyDraft(), "idea", { idea: "Un chat vole une lune." });
  assert.equal(d.inputs.idea, "Un chat vole une lune.");
  assert.deepEqual(d.inputs.proposedIdeas, ["Un chat vole une lune."]);
  const pending = startTask(emptyDraft(), "pitch", { runUuid: "new", kind: "pitch", since: 0 });
  assert.equal(applyPitchTask(pending, "old", RESULT), pending);
  assert.equal(applyOp(pending, { type: "dropTask", key: "pitch", runUuid: "old" }), pending);
  assert.deepEqual(applyOp(pending, { type: "dropTask", key: "pitch", runUuid: "new" }).tasks, {});
});

test("validation: the style opens once the pitch is validated; changing the pitch or the format closes it again", () => {
  let d = written(emptyDraft(), "pitch");
  assert.equal(pitchProblem(d), null);
  assert.equal(isReachable(d, "style"), false);
  d = { ...validateDocument(d, "pitch"), step: "style" };
  assert.equal(resumeStep(d), "style");
  assert.equal(isReachable(d, "cast"), false, "the style comes first");
  assert.equal(applyOp(d, { type: "step", step: "cast" }), d);
  assert.equal(isReachable(d, "elements"), false, "the later steps are only announced");
  // The idea alone changes nothing that was validated.
  assert.ok(isValidated(applyOp(d, { type: "inputs", patch: { idea: "autre" } }).documents.pitch));
  const longer = applyOp(d, { type: "inputs", patch: { durationSeconds: 180 } });
  assert.equal(isValidated(longer.documents.pitch), false);
  assert.equal(resumeStep(longer), "pitch");
  assert.match(styleProblem(longer, anyStyle) ?? "", /pitch/);
});

test("validation: a pitch too short or being written is refused", () => {
  assert.ok(pitchProblem(emptyDraft()));
  assert.ok(pitchProblem(startTask(written(emptyDraft(), "pitch"), "pitch", { runUuid: "u", kind: "revision", since: 0 })));
  assert.equal(projectName(emptyDraft()), UNTITLED);
});

test("design: with a style, the draft states a design the application accepts", () => {
  let d = validateDocument(written(emptyDraft(), "pitch"), "pitch");
  assert.ok(styleProblem(d, anyStyle));
  d = applyOp(d, { type: "style", style: { source: "bibliotheque", styleId: "encre" } });
  d = applyOp(d, { type: "inputs", patch: { language: SANS_DIALOGUE } });
  d = validateDocument(applyOp(d, { type: "inputs", patch: { genre: "Duel" } }), "pitch");
  assert.equal(styleProblem(d, anyStyle), null);
  const r = validerConception(designFromDraft(d), [{ id: "encre" }]);
  assert.ok(r.ok);
  assert.equal(r.valeur.dureeSecondes, 120);
  assert.equal(r.valeur.langue, SANS_DIALOGUE);
  assert.deepEqual(r.valeur.pitch, { texte: RESULT.pitch, genreTon: "Duel · sec et tendu" });
});

test("creation: only the inputs and the pitch come from the browser; what is validated is decided here", () => {
  const forged = {
    ...applyOp(written(emptyDraft(), "pitch"), { type: "inputs", patch: { idea: "Un duel." } }),
    step: "cast",
    attempt: "a1",
    tasks: { pitch: { runUuid: "u", kind: "pitch", since: 0 } },
    documents: {
      ...written(emptyDraft(), "pitch").documents,
      style: { current: { source: "bibliotheque", styleId: "gone" }, revision: 2, validatedRevision: 2 },
      cast: { current: { cards: [{ id: "c1", fields: { name: "X" } }] }, revision: 1, validatedRevision: 1 },
    },
  };
  const d = projectDraft(forged);
  assert.equal(d.step, "style");
  assert.equal(d.attempt, "a1");
  assert.ok(isValidated(d.documents.pitch));
  assert.deepEqual(d.documents.style, emptyDraft().documents.style);
  assert.deepEqual(d.documents.cast, emptyDraft().documents.cast);
  assert.deepEqual(d.tasks, {});
});

test("style: a prompt over its ceiling is cut on the screen as on the server", () => {
  const d = applyOp(emptyDraft(), { type: "style", style: { source: "libre", nom: "", promptImage: "x".repeat(30_000), clause: "c" } });
  const style = d.documents.style.current;
  assert.ok(style?.source === "libre");
  assert.equal(style.promptImage.length, 20_000);
});
