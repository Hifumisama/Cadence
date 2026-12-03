import { test } from "node:test";
import assert from "node:assert/strict";
import { depuisScenarioEpisode } from "../agents/conversion";
import { consigneAuteur } from "../clips/intent";
import { separerDescription } from "../h3ir/brief";
import { controleurPourSkill } from "../llm/checks";
import { chargerSkill } from "../llm/skills";
import { valider } from "../llm/validation";
import {
  applyOp,
  applyTask,
  emptyDraft,
  isReachable,
  isValidated,
  nextAvailableStep,
  readDraft,
  sequenceSource,
  sequenceStepProblem,
  startTask,
  taskBase,
  validateDocument,
  type DraftOp,
  type FormDraft,
  type TaskKind,
} from "./draft";
import { renameInDraft } from "./rename";
import { applySequence, canRevertSequence, editSequence, pieceCharacters, placedPieces, readOutput, readSequence, totalSeconds, type SequenceEdit, type SequenceValue, type SequenceVersions } from "./sequence";
import { sequenceCast } from "./sequence-cast";
import { controlSequenceOutput, readSequenceInput, sequenceFindings, type SequenceInput } from "./sequence-checks";
import { pieceDescription, sequenceToScreenplay } from "./sequence-plans";
import { buildSequenceRequest, sequenceToOutput } from "./sequence-request";

const PITCH = "Une magicienne défie un boxeur sur un toit gelé, à l'aube.";
const CHARACTERS = ["Ysolde", "Bran"];

const action = (id: string, text: string, lines: { name: string; text: string }[] = []) => ({ id, text, lines });
const piece = (title: string, scene: number, fromAction: string, toAction: string, extra: Record<string, unknown> = {}) => ({
  title,
  number: 0,
  scene,
  fromAction,
  toAction,
  seconds: 8,
  link: "coupe",
  start: `Ysolde est près de la cheminée, face à Bran (${title}).`,
  cast: ["Ysolde"],
  ...extra,
});

/** Two scenes, three pieces, 24 s. */
const answer = () => ({
  scenes: [
    {
      title: "Le défi",
      set: "un toit gelé",
      ambiance: "aube pâle, givre",
      actions: [
        action("A1", "Ysolde frappe le givre de son bâton."),
        action("A2", "Bran enroule ses bandes autour de ses poings.", [{ name: "Bran", text: "Tu as froid ?" }]),
        action("A3", "Une ligne de glace file vers Bran, qui bondit, à mi-saut."),
      ],
    },
    { title: "La chute", set: "la ruelle", ambiance: "ombre bleue", actions: [action("A4", "Bran retombe dans la neige et roule sur le dos."), action("A5", "Ysolde dévale l'escalier de secours et se penche sur lui.")] },
  ],
  pieces: [
    piece("Le bâton", 1, "A1", "A2", { cast: ["Ysolde", "Bran"] }),
    piece("Le bond", 1, "A3", "A3", { link: "suite", start: "" }),
    piece("La neige", 2, "A4", "A5", { start: "La ruelle, une benne à gauche ; Bran est en l'air au-dessus d'elle." }),
  ],
  changes: [],
});

const input = (extra: Partial<SequenceInput> = {}): SequenceInput => ({
  mode: "creation",
  pitch: PITCH,
  dureeCibleSecondes: 24,
  dureeMaxSecondes: 28,
  langueDialogues: "Français",
  personnages: CHARACTERS.map((nom) => ({ nom, role: "", taille: "", facon_de_bouger: "", armes: "", pouvoirs: "" })),
  decors: [],
  ...extra,
});

const written = (result: unknown = answer()): SequenceValue => applySequence({ current: null, previous: null }, result, { source: "s", idPrefix: "w" }).current!;

const edits = (v: SequenceVersions, ...list: SequenceEdit[]) => list.reduce((x, e) => editSequence(x, e, "s"), v);

const titles = (v: SequenceValue) => placedPieces(v).map((p) => p.piece.title);
const texts = (v: SequenceValue) => placedPieces(v).flatMap((p) => p.piece.actions.map((a) => a.text));

// --- the skill ---------------------------------------------------------------

test("sequence skill: loads, and the sample answer fits its schema", () => {
  const skill = chargerSkill("form-sequence");
  assert.deepEqual(valider(skill.schema, answer()), { ok: true });
  assert.ok(!/temps fort|tempsFort/i.test(skill.systeme));
});

// --- assembly ----------------------------------------------------------------

test("sequence: the answer becomes scenes holding pieces holding actions", () => {
  const v = written();
  assert.deepEqual(v.scenes.map((s) => s.pieces.map((p) => p.actions.length)), [[2, 1], [2]]);
  assert.equal(totalSeconds(v), 24);
  assert.equal(v.report, null);
  assert.deepEqual(readSequence(JSON.parse(JSON.stringify(v))), v);
});

test("sequence: boundaries that do not fit lose no action and tell none twice", () => {
  const broken = answer();
  broken.pieces = [piece("Un", 1, "A2", "A2"), piece("Deux", 1, "A2", "A3"), piece("Trois", 9, "A4", "A5")];
  const v = written(broken);
  assert.deepEqual(texts(v), answer().scenes.flatMap((s) => s.actions.map((a) => a.text)));
  assert.equal(v.scenes[1]!.pieces.length, 1);
  assert.ok(v.report!.notes[0]!.includes("limites"));
});

test("sequence: a scene opens on a cut, and two pieces never share a title", () => {
  const odd = answer();
  odd.pieces[0] = piece("La neige", 1, "A1", "A2", { link: "suite" });
  const v = written(odd);
  assert.equal(v.scenes[0]!.pieces[0]!.link, "coupe");
  assert.deepEqual(titles(v), ["La neige", "Le bond", "La neige (2)"]);
});

test("sequence: an empty answer changes nothing", () => {
  const before = { current: written(), previous: null };
  assert.equal(applySequence(before, { scenes: [], pieces: [] }, { source: "", idPrefix: "x" }), before);
});

// --- checks ------------------------------------------------------------------

test("checks: a sound answer passes", () => {
  assert.deepEqual(controlSequenceOutput(answer(), input()), []);
});

test("checks: boundaries, durations, titles and first cuts send the model back", () => {
  const bad = answer();
  bad.pieces = [piece("Même", 1, "A1", "A1", { link: "suite" }), piece("Même", 1, "A3", "A3"), piece("La neige", 2, "A4", "A5", { seconds: 12 })];
  const errors = controlSequenceOutput(bad, input()).join("\n");
  assert.match(errors, /doit commencer à A2/);
  assert.match(errors, /12 s ; un morceau dure de 4 à 10 s/);
  assert.match(errors, /premier morceau d'une scène/);
  assert.match(errors, /Titres de morceaux répétés/);
});

test("checks: the total is held between the target and +20 %", () => {
  assert.match(controlSequenceOutput(answer(), input({ dureeCibleSecondes: 40 })).join(), /entre 40 et 48 s/);
  assert.match(controlSequenceOutput(answer(), input({ dureeCibleSecondes: 18 })).join(), /Trop long/);
  assert.deepEqual(controlSequenceOutput(answer(), input({ dureeCibleSecondes: 20 })), []);
});

test("checks: unknown names, lines without dialogue, stillness, repeats and a suite after a rest", () => {
  const bad = answer();
  bad.scenes[0]!.actions[1] = action("A2", "Bran attend, immobile. Il reste debout.", [{ name: "Gontran", text: "Oh." }]);
  bad.scenes[0]!.actions[2] = action("A3", "Une ligne de glace file vers la porte du grenier tandis que le vent tourne autour des cheminées.");
  bad.scenes[1]!.actions[0] = action("A4", bad.scenes[0]!.actions[2]!.text);
  bad.pieces[0]!.cast = ["Ysolde", "Le chat"];
  const errors = controlSequenceOutput(bad, input()).join("\n");
  assert.match(errors, /« Gontran » parle sans être un personnage/);
  assert.match(errors, /« Le chat » est listé/);
  assert.match(errors, /qui finit au repos/);
  assert.match(errors, /immobile/);
  assert.match(errors, /partagent des phrases entières/);
  assert.match(controlSequenceOutput(answer(), input({ langueDialogues: "Sans dialogue" })).join(), /sans dialogue/);
});

test("checks: voice-over speaks, and a line written inside an action is caught", () => {
  const v = answer();
  v.scenes[0]!.actions[1]!.lines = [{ name: "voix off", text: "Il fait froid." }];
  assert.deepEqual(controlSequenceOutput(v, input()), []);
  v.scenes[0]!.actions[1]!.text = "Bran : « Tu as froid ? »";
  assert.match(controlSequenceOutput(v, input()).join(), /écrite dans une action/);
});

test("checks: wired for the skill, reading the stored message", () => {
  const stored = [{ role: "user", content: JSON.stringify(input({ dureeCibleSecondes: 60 })) }];
  assert.equal(readSequenceInput(stored)!.dureeCibleSecondes, 60);
  assert.match(controleurPourSkill("form-sequence", stored)!(answer()).join(), /Durée totale/);
  assert.equal(controleurPourSkill("form-sequence", [{ role: "user", content: "?" }]), undefined);
});

const rewriteOfSecond = () => ({
  scenes: [{ title: "Le défi", set: "un toit gelé", ambiance: "aube pâle, givre", actions: [action("A1", "La glace s'élance vers Bran, qui saute par-dessus la cheminée, un pied encore en l'air.")] }],
  pieces: [piece("Le saut", 1, "A1", "A1", { number: 2, link: "suite", start: "" })],
  changes: ["Le bond passe par-dessus la cheminée."],
});

const selected = () => input({ mode: "retouche_morceaux", sequenceActuelle: sequenceToOutput(written()), retouche: "plus haut", morceauxARetoucher: [2] });

test("checks, chosen pieces: only what comes back is held, with the numbers asked", () => {
  assert.deepEqual(controlSequenceOutput(rewriteOfSecond(), selected()), []);
  const wrong = rewriteOfSecond();
  wrong.pieces[0]!.number = 3;
  wrong.pieces[0]!.title = "La neige";
  const errors = controlSequenceOutput(wrong, selected()).join("\n");
  assert.match(errors, /absents de la réponse : 2/);
  assert.match(errors, /Ne rends que les morceaux demandés/);
  assert.match(errors, /Titres déjà pris/);
  const long = rewriteOfSecond();
  long.pieces[0]!.seconds = 10;
  long.pieces.push(piece("Encore", 1, "A2", "A2", { number: 2, seconds: 10 }));
  long.scenes[0]!.actions.push(action("A2", "Bran frappe la glace du poing."));
  assert.match(controlSequenceOutput(long, selected()).join(), /Trop long/);
});

// --- rewritings --------------------------------------------------------------

test("rewriting everything keeps ids and directives, says what moved, and can be undone", () => {
  const first = edits({ current: written(), previous: null }, { kind: "piece", piece: "w-p2", patch: { directive: "Caméra au ras du sol." } });
  const next = answer();
  next.pieces[0] = piece("Le bâton", 1, "A1", "A2", { number: 1, cast: ["Ysolde", "Bran"] });
  next.pieces[1] = piece("Le grand bond", 1, "A3", "A3", { number: 2, link: "suite", start: "" });
  next.pieces.pop();
  next.scenes.pop();
  const v = applySequence(first, next, { source: "t", idPrefix: "x" });
  assert.deepEqual(v.current!.scenes[0]!.pieces.map((p) => p.id), ["w-p1", "w-p2"]);
  assert.equal(v.current!.scenes[0]!.pieces[1]!.directive, "Caméra au ras du sol.");
  assert.deepEqual(v.current!.report!.changed, ["w-p2"]);
  assert.deepEqual(v.current!.report!.removed, ["La neige"]);
  assert.equal(v.previous, first.current);

  const dropped = applySequence(first, { ...answer(), scenes: [answer().scenes[1]], pieces: [piece("La neige", 1, "A4", "A5", { number: 3 })] }, { source: "t", idPrefix: "y" });
  assert.ok(dropped.current!.report!.notes.some((n) => n.includes("Caméra au ras du sol.")));
});

test("rewriting chosen pieces touches nothing else", () => {
  const before = edits({ current: written(), previous: null }, { kind: "piece", piece: "w-p2", patch: { directive: "Au ralenti." } });
  const split = rewriteOfSecond();
  split.scenes[0]!.actions.push(action("A2", "Bran retombe sur le faîte."));
  split.pieces.push(piece("La retombée", 1, "A2", "A2", { number: 2, link: "suite", start: "" }));
  const v = applySequence(before, split, { targets: ["w-p2"], source: "t", idPrefix: "x" });
  assert.deepEqual(titles(v.current!), ["Le bâton", "Le saut", "La retombée", "La neige"]);
  assert.equal(v.current!.scenes[0]!.pieces[1]!.id, "w-p2");
  assert.equal(v.current!.scenes[0]!.pieces[1]!.directive, "Au ralenti.");
  assert.equal(v.current!.scenes[0]!.pieces[0], before.current!.scenes[0]!.pieces[0]);
  assert.deepEqual(v.current!.scenes[1], before.current!.scenes[1]);
  assert.equal(v.previous, before.current);
});

test("a chosen piece nothing comes back for stays, and is said", () => {
  const v = applySequence({ current: written(), previous: null }, rewriteOfSecond(), { targets: ["w-p2", "w-p3"], source: "t", idPrefix: "x" });
  assert.deepEqual(titles(v.current!), ["Le bâton", "Le saut", "La neige"]);
  assert.ok(v.current!.report!.notes.some((n) => n.includes("« La neige » n'a pas été réécrit")));
});

test("rewriting ignores pieces with a number outside the selection", () => {
  const before = { current: written(), previous: null };
  const wrong = rewriteOfSecond();
  wrong.pieces[0]!.number = 3;
  const writing = { targets: ["w-p2"], source: "t", idPrefix: "x" };
  assert.equal(applySequence(before, wrong, writing), before);

  const mixed = rewriteOfSecond();
  mixed.scenes[0]!.actions.push(action("A2", "Bran grimpe sur la cheminée."));
  mixed.pieces.push(piece("Autre morceau", 1, "A2", "A2", { number: 3 }));
  const next = applySequence(before, mixed, writing);
  assert.deepEqual(titles(next.current!), ["Le bâton", "Le saut", "La neige"]);
  assert.deepEqual(next.current!.report!.changed, ["w-p2"]);
  assert.deepEqual(next.current!.scenes[1], before.current.scenes[1]);
});

test("rewriting chosen pieces refuses boundaries that cannot identify their actions", () => {
  const before = { current: written(), previous: null };
  const output = rewriteOfSecond();
  output.pieces[0]!.fromAction = "inconnue";
  assert.equal(applySequence(before, output, { targets: ["w-p2"], source: "t", idPrefix: "x" }), before);
});

// --- hand edits --------------------------------------------------------------

test("typing opens one hand version; going back swaps", () => {
  const start = { current: written(), previous: null };
  const typed = edits(start, { kind: "action", action: "w-a1", text: "Ysolde lève son bâton." }, { kind: "action", action: "w-a1", text: "Ysolde brandit son bâton." });
  assert.equal(typed.previous, start.current);
  assert.equal(typed.current!.byHand, true);
  assert.equal(edits(typed, { kind: "action", action: "w-a1", text: "Ysolde brandit son bâton." }), typed);
  assert.ok(canRevertSequence(typed));
});

test("actions, lines and pieces are added and removed", () => {
  const v = edits(
    { current: written(), previous: null },
    { kind: "actionAdd", piece: "w-p2", id: "n1" },
    { kind: "action", action: "n1", text: "La glace éclate." },
    { kind: "lineAdd", action: "n1", name: "Ysolde" },
    { kind: "line", action: "n1", index: 0, patch: { text: "Raté." } },
  );
  assert.deepEqual(v.current!.scenes[0]!.pieces[1]!.actions.at(-1), { id: "n1", text: "La glace éclate.", lines: [{ name: "Ysolde", text: "Raté." }] });
  const removed = edits(v, { kind: "actionRemove", action: "w-a4" }, { kind: "actionRemove", action: "w-a5" });
  assert.equal(removed.current!.scenes.length, 1, "a scene without any piece goes");
  assert.equal(removed.previous!.scenes[1]!.pieces[0]!.actions.length, 1, "a removal can be undone");
});

test("a sequence can be written by hand from nothing", () => {
  const v = edits({ current: null, previous: null }, { kind: "sceneAdd", id: "s1" }, { kind: "pieceAdd", scene: "s1", id: "p2" });
  assert.equal(placedPieces(v.current).length, 2);
  assert.equal(v.previous, null);
});

test("boundaries move one action at a time, split and merge, without losing any", () => {
  const start = { current: written(), previous: null };
  const gave = edits(start, { kind: "boundary", piece: "w-p1", move: "give" });
  assert.deepEqual(gave.current!.scenes[0]!.pieces.map((p) => p.actions.length), [1, 2]);
  assert.deepEqual(texts(gave.current!), texts(start.current));
  assert.equal(edits(gave, { kind: "boundary", piece: "w-p1", move: "give" }), gave, "a piece keeps one action");
  const split = edits(start, { kind: "split", action: "w-a5", id: "p9" });
  assert.deepEqual(titles(split.current!), ["Le bâton", "Le bond", "La neige", "La neige (suite)"]);
  assert.equal(split.current!.scenes[1]!.pieces[1]!.link, "suite");
  const merged = edits(start, { kind: "merge", piece: "w-p1" });
  assert.deepEqual(merged.current!.scenes[0]!.pieces.map((p) => [p.actions.length, p.seconds]), [[3, 10]]);
  assert.equal(edits(start, { kind: "merge", piece: "w-p2" }), start, "never across scenes");
});

test("the cast of a piece: named or speaking characters are present whatever is ticked", () => {
  const p = written().scenes[0]!.pieces[1]!;
  assert.deepEqual(pieceCharacters(p, [...CHARACTERS, "Mo"]), [
    { name: "Ysolde", implied: false, present: true },
    { name: "Bran", implied: true, present: true },
    { name: "Mo", implied: false, present: false },
  ]);
});

test("warnings on the stored sequence point at their piece", () => {
  const v = edits({ current: written(), previous: null }, { kind: "piece", piece: "w-p3", patch: { start: "" } }).current!;
  const found = sequenceFindings(v, { targetSeconds: 24, language: "Français", characters: CHARACTERS });
  assert.deepEqual(found.map((f) => f.pieceId), ["w-p3"]);
  assert.match(found[0]!.message, /Au départ/);
});

// --- the draft ---------------------------------------------------------------

const ops = (d: FormDraft, ...list: DraftOp[]) => list.reduce(applyOp, d);
const card = (name: string) => ({ number: 0, name, role: "r", age: "", size: "grand", appearance: "manteau", recognisable: "s", movement: "m", weapons: "", powers: "", voice: "grave" });

function ready(): FormDraft {
  let d = ops(emptyDraft(), { type: "inputs", patch: { durationSeconds: 30 } }, { type: "pitchEdit", patch: { text: PITCH } });
  d = validateDocument(d, "pitch");
  d = validateDocument(ops(d, { type: "style", style: { source: "bibliotheque", styleId: "x" } }), "style");
  d = startTask(d, "cast", { runUuid: "c", kind: "cards", since: 0 });
  d = validateDocument(applyTask(d, "c", { cards: CHARACTERS.map(card), changes: [] }), "cast");
  d = ops(d, { type: "cardAdd", document: "sets", id: "d-1" }, { type: "cardEdit", document: "sets", id: "d-1", patch: { name: "Le toit", appearance: "ardoises", light: "aube", landmarks: "cheminée, lucarne" } });
  return validateDocument(d, "sets");
}

const asked = (d: FormDraft, kind: TaskKind, targets?: string[]): FormDraft =>
  startTask(d, "sequence", { runUuid: "11111111-y", kind, since: 0, base: taskBase(d, "sequence", kind), source: sequenceSource(d), ...(targets ? { targets } : {}) });

test("draft: the sequence opens once the characters and the sets are validated; the sets come first", () => {
  assert.equal(isReachable(ready(), "sequence"), true);
  for (const [document, id] of [["cast", "c-1"], ["sets", "d-1"]] as const) {
    assert.equal(isReachable(ops(ready(), { type: "cardEdit", document, id, patch: { name: "Autre" } }), "sequence"), false);
  }
  assert.equal(nextAvailableStep("cast"), "sets");
  assert.equal(nextAvailableStep("sets"), "sequence");
});

test("draft: a writing lands, is validated, survives serialisation; its targets too", () => {
  const waiting = asked(ready(), "piecesRevision", ["a"]);
  assert.deepEqual(readDraft(JSON.parse(JSON.stringify(waiting))).tasks, waiting.tasks);
  let d = applyTask(asked(ready(), "sequence"), "11111111-y", answer());
  assert.deepEqual(d.tasks, {});
  assert.equal(placedPieces(d.documents.sequence.current).length, 3);
  assert.deepEqual(Object.keys(d.documents.sequence.sources), ["_", "11111111-p1", "11111111-p2", "11111111-p3"]);
  assert.equal(sequenceStepProblem(d), null);
  d = validateDocument(d, "sequence");
  assert.deepEqual(readDraft(JSON.parse(JSON.stringify(d))), d);
  d = ops(d, { type: "sequenceEdit", edit: { kind: "action", action: "11111111-a1", text: "" } });
  assert.equal(isValidated(d.documents.sequence), false);
  assert.match(sequenceStepProblem(d)!, /action est vide/);
  assert.equal(sequenceStepProblem(ops(d, { type: "sequenceRevert" })), null);
});

test("draft: a result asked before the characters or the sequence changed is not taken", () => {
  const waiting = asked(ready(), "sequence");
  const renamed = ops(waiting, { type: "cardEdit", document: "cast", id: "c-1", patch: { movement: "vite" } });
  assert.deepEqual(applyTask(renamed, "11111111-y", answer()).discarded, ["11111111-y"]);
  const typed = ops(waiting, { type: "sequenceEdit", edit: { kind: "sceneAdd", id: "s" } });
  assert.deepEqual(applyTask(typed, "11111111-y", answer()).discarded, ["11111111-y"]);
});

// --- the request -------------------------------------------------------------

test("draft: a change to powers or a removed name is reported on the affected pieces", () => {
  let draft = ops(ready(), { type: "cardEdit", document: "cast", id: "c-1", patch: { powers: "gèle la serrure" } });
  const output = answer();
  output.pieces[0]!.cast = ["Bran"];
  output.pieces[2]!.cast = ["Bran"];
  output.scenes[1]!.actions[1] = action("A5", "Bran roule jusqu'au mur.");
  draft = applyTask(asked(validateDocument(draft, "cast"), "sequence"), "11111111-y", output);
  draft = validateDocument(draft, "sequence");
  const pieces = placedPieces(draft.documents.sequence.current);
  const findings = (d: FormDraft) => sequenceFindings(d.documents.sequence.current, {
    targetSeconds: 30, language: "French", characters: sequenceCast(d).map(({ name }) => name), cast: sequenceCast(d),
  });
  const changed = validateDocument(ops(draft, { type: "cardEdit", document: "cast", id: "c-1", patch: { powers: "" } }), "cast");
  assert.ok(isValidated(changed.documents.sequence));
  assert.ok(findings(changed).some((f) => f.pieceId === pieces[0]!.piece.id && /carte de « Ysolde » a changé/.test(f.message)));
  assert.equal(findings(changed).some((f) => f.pieceId === pieces[2]!.piece.id && /carte de « Ysolde » a changé/.test(f.message)), false);

  const removed = ops(draft, { type: "cardRemove", document: "cast", id: "c-1" });
  assert.ok(findings(readDraft(removed)).some((f) => f.pieceId === pieces[0]!.piece.id && /« Ysolde » a été retiré/.test(f.message)));
});

test("request: the cards the sequence is written from, the sets by name and landmarks, reasoning for creation only", () => {
  const d = ready();
  const r = buildSequenceRequest(d, { kind: "sequence", document: "sequence" }, {});
  assert.ok(r.ok && r.thinking && r.maxTokens);
  const sent = readSequenceInput([{ role: "user", content: r.input }])!;
  assert.deepEqual(sent.decors, [{ nom: "Le toit", reperes: "cheminée, lucarne" }]);
  assert.deepEqual(Object.keys(sent.personnages[0]!), ["nom", "role", "taille", "facon_de_bouger", "armes", "pouvoirs"]);
  assert.equal(sent.dureeMaxSecondes, 36);
});

test("request: chosen pieces travel as numbers, with the directive, without reasoning", () => {
  let d = applyTask(asked(ready(), "sequence"), "11111111-y", answer());
  d = ops(d, { type: "sequenceEdit", edit: { kind: "piece", piece: "11111111-p2", patch: { directive: "Au ralenti." } } });
  const r = buildSequenceRequest(d, { kind: "piecesRevision", document: "sequence", pieces: ["11111111-p2"], change: "plus haut" }, {});
  assert.ok(r.ok && !r.thinking);
  assert.deepEqual(r.targets, ["11111111-p2"]);
  const sent = readSequenceInput(JSON.parse(r.input))!;
  assert.deepEqual(sent.morceauxARetoucher, [2]);
  assert.match(JSON.stringify(sent.sequenceActuelle), /Au ralenti/);
  assert.equal(readOutput(sent.sequenceActuelle).pieces[2]!.fromAction, "A4");
  assert.equal(buildSequenceRequest(d, { kind: "piecesRevision", document: "sequence", pieces: ["gone"], change: "x" }, {}).ok, false);
});

// --- plans -------------------------------------------------------------------

test("plans: start without label, actions, lines, then the author's directive", () => {
  const v = edits({ current: written(), previous: null }, { kind: "piece", piece: "w-p1", patch: { directive: "Caméra au ras du sol", start: "Ysolde est près de la cheminée, face à Bran" } }).current!;
  const description = pieceDescription(v.scenes[0]!, v.scenes[0]!.pieces[0]!, true, CHARACTERS);
  assert.equal(
    description,
    [
      "Ysolde est près de la cheminée, face à Bran.",
      "Ysolde frappe le givre de son bâton. Bran enroule ses bandes autour de ses poings.",
      "Bran : « Tu as froid ? »",
      "Consigne de l'auteur : Caméra au ras du sol",
    ].join("\n\n"),
  );
  assert.deepEqual(separerDescription(description).repliques, [{ nom: "Bran", texte: "Tu as froid ?" }]);
  assert.equal(consigneAuteur(description), "Consigne de l'auteur : Caméra au ras du sol");
});

test("plans: a suite has no start; chevrons never turn the directive or a sign into a line", () => {
  const v = edits(
    { current: written(), previous: null },
    { kind: "piece", piece: "w-p2", patch: { start: "ignoré", directive: "« gros plan »" } },
    { kind: "action", action: "w-a3", text: "Bran lit l'affiche : « Fermé »" },
  ).current!;
  const description = pieceDescription(v.scenes[0]!, v.scenes[0]!.pieces[1]!, false, CHARACTERS);
  assert.ok(!description.includes("ignoré"));
  assert.deepEqual(separerDescription(description).repliques, []);
  assert.match(description, /Consigne de l'auteur : gros plan/);
});

test("plans: the screenplay goes straight into depuisScenarioEpisode, with the set and the people of each plan", () => {
  const v = written();
  v.scenes[1]!.title = "Le défi";
  v.scenes[1]!.pieces[0]!.title = "Le bâton";
  v.scenes[1]!.pieces[0]!.start = "";
  const { screenplay, plans } = sequenceToScreenplay(v, { title: "Givre", summary: PITCH, characters: CHARACTERS, sets: [{ name: "Toit gelé", appearance: "", light: "", landmarks: "" }] });
  assert.deepEqual(screenplay.scenes.map((s) => s.titre), ["Le défi", "Le défi (2)"]);
  assert.deepEqual(screenplay.scenes.flatMap((s) => s.plans.map((p) => [p.titre, p.liaison, p.dureeSecondes])), [["Le bâton", "coupe", 8], ["Le bond", "suite", 8], ["Le bâton (2)", "coupe", 8]]);
  assert.ok(screenplay.scenes[1]!.plans[0]!.description.startsWith("la ruelle.\n\n"), "a scene without start at least names its place");
  assert.ok(screenplay.scenes.every((s) => s.plans.every((p) => !("tempsFort" in p))));
  assert.deepEqual(plans.map((p) => p.setName), ["Toit gelé", "Toit gelé", null]);
  assert.deepEqual(plans[2]!.characters, ["Ysolde", "Bran"]);
  const changes = depuisScenarioEpisode(screenplay, { id: 1, titre: "", resume: "", scenes: [], plans: [] });
  assert.equal(changes.filter((c) => c.cibleType === "scene").length, 2);
  assert.equal(changes.filter((c) => c.cibleType === "plan").length, 3);
});

test("rename: the sequence takes the new name, keeps its links, stays validated and up to date", () => {
  let d = applyOp(emptyDraft(), { type: "pitchEdit", patch: { text: "Ysolde défie Bran sur un toit gelé, à l'aube." } });
  const value: SequenceValue = { ...written(), source: sequenceSource(d) };
  value.scenes = value.scenes.map((s) => ({ ...s, pieces: s.pieces.map((p) => ({ ...p, source: sequenceSource(d) })) }));
  d = validateDocument({ ...d, documents: { ...d.documents, sequence: { ...d.documents.sequence, current: value, revision: 1 } } }, "sequence");
  const renamed = renameInDraft(d, [{ from: "Ysolde", to: "Maud" }, { from: "coupe", to: "Nora" }]);
  const next = renamed.documents.sequence.current!;
  assert.match(texts(next)[0]!, /^Maud frappe/);
  assert.deepEqual(placedPieces(next)[0]!.piece.cast, ["Maud", "Bran"]);
  assert.deepEqual(placedPieces(next).map((p) => p.piece.link), placedPieces(value).map((p) => p.piece.link));
  assert.ok(isValidated(renamed.documents.sequence));
  assert.equal(next.source, sequenceSource(renamed));
  assert.ok(placedPieces(next).every((p) => p.piece.source === sequenceSource(renamed)));
  assert.equal(renamed.documents.sequence.sources._, sequenceSource(renamed));
});
