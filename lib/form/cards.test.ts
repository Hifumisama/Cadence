import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyOp,
  applyPitchTask,
  applyTask,
  cardSource,
  cardStepProblem,
  emptyDraft,
  isReachable,
  isValidated,
  readDraft,
  startTask,
  taskBase,
  validateDocument,
  type DraftOp,
  type FormDraft,
  type TaskKind,
} from "./draft";
import { canRevertCard, canRevertCards, fingerprint } from "./cards";

const PITCH = "Une magicienne défie un boxeur sur un toit gelé, à l'aube.";

const card = (name: string, number = 0, extra: Record<string, string> = {}) => ({ number, name, role: "r", age: "", size: "grand", appearance: `manteau de ${name}`, recognisable: "s", movement: "m", weapons: "", powers: "", voice: "grave", ...extra });

const ops = (d: FormDraft, ...list: DraftOp[]) => list.reduce(applyOp, d);

function ready(): FormDraft {
  let d = ops(emptyDraft(), { type: "pitchEdit", patch: { text: PITCH } });
  d = validateDocument(d, "pitch");
  return validateDocument(ops(d, { type: "style", style: { source: "bibliotheque", styleId: "x" } }), "style");
}

/** Asks for a writing, as the server records it. */
function asked(d: FormDraft, key: string, kind: TaskKind, uuid: string): FormDraft {
  return startTask(d, key, { runUuid: uuid, kind, since: 0, base: taskBase(d, key, kind), source: cardSource(d, "cast") });
}

const write = (d: FormDraft, result: unknown, key = "cast", kind: TaskKind = "cards", uuid = "11111111-x") => applyTask(asked(d, key, kind, uuid), uuid, result);

const cards = (d: FormDraft) => d.documents.cast.current?.cards ?? [];
const names = (d: FormDraft) => cards(d).map((c) => c.fields.name);

const two = () => write(ready(), { cards: [card("Ysolde"), card("Bran")], changes: [] });

test("cards: the cast opens once pitch and style are validated", () => {
  assert.equal(isReachable(ready(), "cast"), true);
  assert.equal(isReachable(validateDocument(ops(emptyDraft(), { type: "pitchEdit", patch: { text: PITCH } }), "pitch"), "cast"), false);
});

test("cards: a creation fills the list, with its sources mirrored, and survives serialisation", () => {
  const d = two();
  assert.deepEqual(names(d), ["Ysolde", "Bran"]);
  assert.deepEqual(d.tasks, {});
  assert.equal(d.documents.cast.current!.report, null);
  const source = fingerprint(PITCH);
  assert.deepEqual(d.documents.cast.sources, { _: source, "11111111-1": source, "11111111-2": source });
  assert.deepEqual(readDraft(JSON.parse(JSON.stringify(d))), d);
});

test("cards: typing opens one hand-made version of a card; going back swaps", () => {
  const start = two();
  const id = cards(start)[0]!.id;
  const typed = ops(start, { type: "cardEdit", document: "cast", id, patch: { size: "petite" } }, { type: "cardEdit", document: "cast", id, patch: { size: "petite et vive" } });
  assert.equal(cards(typed)[0]!.previous!.fields.size, "grand");
  const back = ops(typed, { type: "cardRevert", document: "cast", id });
  assert.equal(cards(back)[0]!.fields.size, "grand");
  assert.equal(cards(ops(back, { type: "cardRevert", document: "cast", id }))[0]!.fields.size, "petite et vive");
  assert.equal(applyOp(start, { type: "cardEdit", document: "cast", id, patch: { size: "grand" } }), start, "nothing changed");
});

test("cards: add up to four, remove, go back to the list before the removal, choose the hero", () => {
  let d = two();
  d = ops(d, { type: "cardAdd", document: "cast", id: "a" }, { type: "cardAdd", document: "cast", id: "b" });
  assert.equal(applyOp(d, { type: "cardAdd", document: "cast", id: "c" }), d);
  assert.match(cardStepProblem(d, "cast")!, /remplis « Nom »/);
  d = ops(d, { type: "cardRemove", document: "cast", id: "a" }, { type: "cardRemove", document: "cast", id: "b" });
  assert.equal(canRevertCards(d.documents.cast), false, "removing empty cards leaves nothing to go back to");
  d = ops(d, { type: "cardRemove", document: "cast", id: cards(d)[1]!.id });
  assert.deepEqual(names(d), ["Ysolde"]);
  d = ops(d, { type: "cardsRevert", document: "cast" });
  assert.deepEqual(names(d), ["Ysolde", "Bran"]);
  assert.deepEqual(names(ops(d, { type: "cardFirst", document: "cast", id: cards(d)[1]!.id })), ["Bran", "Ysolde"]);
});

test("cards: a change of the whole list keeps ids by name then number, says what changed, and goes back with its fingerprints", () => {
  const start = two();
  const [ysolde, bran] = cards(start).map((c) => c.id);
  const pitched = validateDocument(ops(start, { type: "pitchEdit", patch: { text: `${PITCH} Un loup les observe.` } }), "pitch");
  const d = write(pitched, { cards: [card("Loup"), card("Ysolde", 1), card("Brannoc", 2)], changes: ["Un loup."] }, "cast", "cardsRevision", "22222222-x");
  assert.deepEqual(names(d), ["Loup", "Ysolde", "Brannoc"]);
  assert.deepEqual(cards(d).map((c) => c.id), ["22222222-1", ysolde, bran]);
  const report = d.documents.cast.current!.report!;
  assert.deepEqual([report.added, report.changed, report.removed, report.notes], [["22222222-1"], [bran], [], ["Un loup."]]);
  const old = fingerprint(PITCH);
  const now = cardSource(pitched, "cast");
  assert.notEqual(old, now);
  assert.equal(d.documents.cast.sources[ysolde!], old, "an untouched card keeps what it was written from");
  assert.equal(d.documents.cast.sources[bran!], now);
  const back = ops(d, { type: "cardsRevert", document: "cast" });
  assert.deepEqual(names(back), ["Ysolde", "Bran"]);
  assert.deepEqual(back.documents.cast.sources, { _: old, [ysolde!]: old, [bran!]: old });
});

test("cards: a change of one card touches that card only, and reverting it restores its fingerprint", () => {
  const start = two();
  const [first, second] = cards(start);
  const pitched = validateDocument(ops(start, { type: "pitchEdit", patch: { text: `${PITCH} Il neige.` } }), "pitch");
  const d = write(pitched, { cards: [card("Bran", 2, { size: "colossal" })], changes: ["Plus grand."] }, `cast:${second!.id}`, "cardRevision", "33333333-x");
  assert.equal(cards(d)[0], pitched.documents.cast.current!.cards[0]);
  assert.equal(cards(d)[1]!.fields.size, "colossal");
  assert.equal(d.documents.cast.sources[second!.id], cardSource(pitched, "cast"));
  assert.equal(canRevertCard(cards(d)[1]!), true);
  const back = ops(d, { type: "cardRevert", document: "cast", id: second!.id });
  assert.equal(cards(back)[1]!.fields.size, "grand");
  assert.equal(back.documents.cast.sources[second!.id], second!.source);
  assert.equal(back.documents.cast.sources[first!.id], first!.source);
});

test("cards: a result asked from a draft that changed since is not taken, and it is said", () => {
  const start = two();
  const [first, second] = cards(start).map((c) => c.id);
  const result = { cards: [card("Bran", 2, { size: "colossal" })], changes: [] };

  const one = asked(start, `cast:${second}`, "cardRevision", "u1");
  const typed = ops(one, { type: "cardEdit", document: "cast", id: second!, patch: { size: "minuscule" } });
  const late = applyTask(typed, "u1", result);
  assert.equal(cards(late)[1]!.fields.size, "minuscule");
  assert.deepEqual([late.tasks, late.discarded], [{}, ["u1"]]);

  const elsewhere = ops(one, { type: "cardEdit", document: "cast", id: first!, patch: { size: "minuscule" } });
  assert.equal(cards(applyTask(elsewhere, "u1", result))[1]!.fields.size, "colossal", "another card may change meanwhile");

  const whole = asked(start, "cast", "cardsRevision", "u2");
  const repitched = ops(whole, { type: "pitchEdit", patch: { text: `${PITCH} Autre histoire.` } });
  assert.deepEqual(names(applyTask(repitched, "u2", { cards: [card("Zed")], changes: [] })), ["Ysolde", "Bran"]);
});

test("pitch: a rewriting asked before a hand correction does not replace it", () => {
  const d = ready();
  const waiting = startTask(d, "pitch", { runUuid: "p", kind: "revision", since: 0, base: taskBase(d, "pitch", "revision") });
  const corrected = ops(waiting, { type: "pitchEdit", patch: { text: "Ma version corrigée à la main, bien plus juste." } });
  const result = { pitch: "La version du modèle, fondée sur l'ancien texte.", additions: [], tone: "t", title: "T" };
  assert.equal(applyTask(corrected, "p", result).documents.pitch.current!.text, corrected.documents.pitch.current!.text);
  assert.equal(applyTask(waiting, "p", result).documents.pitch.current!.text, result.pitch);
  assert.deepEqual(applyTask(waiting, "p", result), applyPitchTask(waiting, "p", result));
  const idea = startTask(d, "pitch", { runUuid: "i", kind: "idea", since: 0, base: taskBase(d, "pitch", "idea") });
  assert.equal(applyTask(ops(idea, { type: "inputs", patch: { idea: "la mienne" } }), "i", { idea: "une autre" }).inputs.idea, "la mienne");
});

test("cards: validation asks for name, appearance and voice, and refuses twin names", () => {
  const d = two();
  assert.equal(cardStepProblem(d, "cast"), null);
  assert.equal(isValidated(validateDocument(d, "cast").documents.cast), true);
  const id = cards(d)[1]!.id;
  assert.match(cardStepProblem(ops(d, { type: "cardEdit", document: "cast", id, patch: { voice: " " } }), "cast")!, /Voix/);
  assert.match(cardStepProblem(ops(d, { type: "cardEdit", document: "cast", id, patch: { name: "ysolde" } }), "cast")!, /même nom/);
  assert.match(cardStepProblem(ready(), "cast")!, /au moins un/);
  assert.equal(isValidated(ops(validateDocument(d, "cast"), { type: "cardEdit", document: "cast", id, patch: { size: "x" } }).documents.cast), false);
});
