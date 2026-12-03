import { test } from "node:test";
import assert from "node:assert/strict";
import { SCHEMA_BRIEF } from "../agents/brief";
import { descriptionLieu } from "../agents/registry";
import { avecGabarit } from "../assets/sheet-templates";
import { chargerSkill } from "../llm/skills";
import { compilerSchema, valider } from "../llm/validation";
import { applyOp, applyTask, cardSource, cardStepProblem, emptyDraft, isReachable, isValidated, readDraft, sequenceSource, startTask, taskBase, validateDocument, type DraftOp, type FormDraft } from "./draft";
import { imageSource } from "./image-source";
import { briefExtract, registryItems } from "./registry-items";
import { renameInDraft } from "./rename";
import { findSet, matchingSets, readSequence, readSetCards } from "./sequence";
import { SETS_SPEC, cardToPlaceBrief, firstLandmark } from "./sets";
import { SKILL_FORM_SETS, buildSetsRequest } from "./sets-request";

const FIELDS = { name: "Le toit gelé", appearance: "Ardoises noires couvertes de givre.", light: "Aube bleue.", landmarks: "la cheminée de briques ; la lucarne ronde" };

const ops = (d: FormDraft, ...list: DraftOp[]) => list.reduce(applyOp, d);

function withCast(): FormDraft {
  let d = ops(emptyDraft(), { type: "pitchEdit", patch: { text: "Maya défie Bruno sur un toit gelé, à l'aube." } });
  d = validateDocument(d, "pitch");
  d = validateDocument(ops(d, { type: "style", style: { source: "bibliotheque", styleId: "encre" } }), "style");
  d = ops(d, { type: "cardAdd", document: "cast", id: "c1" }, { type: "cardEdit", document: "cast", id: "c1", patch: { name: "Maya", role: "héroïne", size: "1 m 70", appearance: "manteau", voice: "grave" } });
  return validateDocument(d, "cast");
}

const withSet = (fields: Record<string, string> = FIELDS): FormDraft => validateDocument(ops(withCast(), { type: "cardAdd", document: "sets", id: "d1" }, { type: "cardEdit", document: "sets", id: "d1", patch: fields }), "sets");

const answer = { cards: [{ number: 0, ...FIELDS }], changes: [] };
const asked = (d: FormDraft) => startTask(d, "sets", { runUuid: "run-0001", kind: "cards", since: 0, base: taskBase(d, "sets", "cards"), source: cardSource(d, "sets") });

test("sets: a card becomes the brief's place, valid against the brief schema; empty optional fields left out", () => {
  const place = cardToPlaceBrief(FIELDS);
  assert.deepEqual(place, { nom: "Le toit gelé", description: FIELDS.appearance, aspect: { lumiere: "Aube bleue." }, reperes: FIELDS.landmarks });
  assert.deepEqual(cardToPlaceBrief({ name: "Cour", appearance: "pavés", light: " ", landmarks: "" }), { nom: "Cour", description: "pavés" });
  const brief = { titre: "T", source: "pitch", arc: "A", style: { nom: "n", clause: "c" }, langueDialogues: "Français", dureeEpisodeSecondes: 60, rythme: "variable", episodes: [{ titre: "E", resume: "R" }], personnages: [], lieux: [place], inventions: [], questionsOuvertes: [] };
  assert.ok(compilerSchema(SCHEMA_BRIEF)(brief));
});

test("sets: the description gains the landmarks, and is unchanged without any", () => {
  assert.equal(descriptionLieu(cardToPlaceBrief(FIELDS)), "Ardoises noires couvertes de givre. Aube bleue. Repères fixes : la cheminée de briques ; la lucarne ronde");
  assert.equal(descriptionLieu({ nom: "x", description: "Tour blanche." }), "Tour blanche.");
  assert.equal(descriptionLieu({ nom: "x", description: "Tour blanche.", reperes: " " }), "Tour blanche.");
  assert.equal(descriptionLieu({ nom: "x", description: "Tour.", aspect: { lumiere: "aube" } }), "Tour. aube");
  assert.equal(descriptionLieu({ nom: "x", description: "", reperes: "un puits" }), "Repères fixes : un puits");
});

test("sets: the first landmark is the close-up of the sheet when the written prompt names none", () => {
  assert.equal(firstLandmark(FIELDS.landmarks), "la cheminée de briques");
  assert.equal(firstLandmark("une arche de 3,5 m, un puits"), "une arche de 3,5 m");
  assert.equal(firstLandmark(" ; "), "");
  assert.match(avecGabarit("A frozen roof.", "decor", "generation", "la cheminée de briques"), /close-up detail of la cheminée de briques\.$/);
  assert.match(avecGabarit("A frozen roof. Close-up detail of the brick chimney.", "decor", "generation", "la cheminée"), /close-up detail of the brick chimney\.$/);
  assert.match(avecGabarit("A frozen roof.", "decor", "generation"), /close-up detail of one architectural or natural landmark of the place\.$/);
});

test("sets: the step opens after the characters, is written, validated and read back", () => {
  assert.equal(isReachable(validateDocument(withCast(), "pitch"), "sets"), true);
  assert.equal(isReachable(ops(withCast(), { type: "cardEdit", document: "cast", id: "c1", patch: { size: "2 m" } }), "sets"), false);
  let d = applyTask(asked(withCast()), "run-0001", answer);
  assert.equal(d.documents.sets.current!.cards[0]!.fields.name, "Le toit gelé");
  assert.equal(cardStepProblem(d, "sets"), null);
  d = validateDocument(d, "sets");
  assert.deepEqual(readDraft(JSON.parse(JSON.stringify(d))), d);
  assert.match(cardStepProblem(ops(d, { type: "cardEdit", document: "sets", id: d.documents.sets.current!.cards[0]!.id, patch: { appearance: "" } }), "sets")!, /Décor 1/);
});

test("sets: a writing asked before the characters changed is not taken; their voice does not matter", () => {
  const waiting = asked(withCast());
  const taller = ops(waiting, { type: "cardEdit", document: "cast", id: "c1", patch: { size: "3 m" } });
  assert.deepEqual(applyTask(taller, "run-0001", answer).discarded, ["run-0001"]);
  const voiced = ops(waiting, { type: "cardEdit", document: "cast", id: "c1", patch: { voice: "aiguë" } });
  assert.deepEqual(applyTask(voiced, "run-0001", answer).discarded, []);
});

test("sets: the request gives the pitch, the style and the cast; reasoning for creation only", () => {
  const d = withSet();
  const created = buildSetsRequest(d, { kind: "cards", document: "sets" }, { visualStyle: "Encre" });
  assert.ok(created.ok && created.thinking);
  assert.match(created.input, /Pitch : Maya défie[\s\S]*Style visuel : Encre[\s\S]*\* Maya ; héroïne ; taille : 1 m 70[\s\S]*Mode : création des décors/);
  const one = buildSetsRequest(d, { kind: "cardRevision", document: "sets", card: "d1", change: "de nuit" }, {});
  assert.ok(one.ok && !one.thinking);
  assert.match(one.input, /Carte 1\n- name : Le toit gelé[\s\S]*Carte à modifier : 1/);
  assert.equal(buildSetsRequest(d, { kind: "cardsRevision", document: "sets", change: " " }, {}).ok, false);
});

test("sets: the skill's answer shape is the card's", async () => {
  const skill = await chargerSkill(SKILL_FORM_SETS);
  assert.equal(valider(skill.schema!, answer).ok, true);
  assert.deepEqual(Object.keys((skill.schema as { properties: { cards: { items: { properties: object } } } }).properties.cards.items.properties), ["number", ...SETS_SPEC.fields.map((f) => f.key)]);
});

test("sets: registry item, brief extract, and what marks the image « à refaire »", () => {
  const d = withSet();
  const [item] = registryItems(d, "sets");
  assert.equal(item!.assetType, "decor");
  assert.equal(item!.key, "sets:d1");
  assert.equal(item!.landmark, "la cheminée de briques");
  assert.deepEqual(item!.details, { section: "lieux", entree: cardToPlaceBrief(FIELDS) });
  assert.deepEqual(briefExtract(d).lieux, [cardToPlaceBrief(FIELDS)]);
  const source = (patch: Record<string, string>) => imageSource(ops(d, { type: "cardEdit", document: "sets", id: "d1", patch }), "sets:d1");
  assert.equal(source({ name: "La cour" }), item!.source);
  for (const patch of [{ appearance: "x" }, { light: "nuit" }, { landmarks: "un puits" }] as Record<string, string>[]) assert.notEqual(source(patch), item!.source);
});

test("sets: the sequence's fingerprint follows which sets there are and their landmarks, not their names or looks", () => {
  const d = withSet();
  const edited = (patch: Record<string, string>) => sequenceSource(ops(d, { type: "cardEdit", document: "sets", id: "d1", patch }));
  assert.equal(edited({ name: "La cour", appearance: "x", light: "nuit" }), sequenceSource(d));
  assert.notEqual(edited({ landmarks: "un puits" }), sequenceSource(d));
  assert.notEqual(sequenceSource(ops(d, { type: "cardRemove", document: "sets", id: "d1" })), sequenceSource(d));
  assert.equal(sequenceSource(ops(d, { type: "cardAdd", document: "sets", id: "d2" })), sequenceSource(d), "an empty card is not yet a set");
});

test("sets: a set named after a renamed character follows, with the scenes placed in it", () => {
  let d = withSet({ ...FIELDS, name: "La chambre de Maya", appearance: "Le lit de Maya." });
  d = applyTask(startTask(d, "sequence", { runUuid: "run-0003", kind: "sequence", since: 0, source: sequenceSource(d) }), "run-0003", {
    scenes: [{ title: "Nuit", set: "La chambre de Maya", ambiance: "", actions: [{ id: "A1", text: "Maya se lève.", lines: [] }] }],
    pieces: [{ title: "Réveil", number: 0, scene: 1, fromAction: "A1", toAction: "A1", seconds: 5, link: "coupe", start: "Maya dort.", cast: ["Maya"] }],
    changes: [],
  });
  const renamed = renameInDraft(d, [{ from: "Maya", to: "Nora" }]);
  assert.equal(renamed.documents.sets.current!.cards[0]!.fields.name, "La chambre de Nora");
  assert.ok(findSet(renamed.documents.sequence.current!.scenes[0]!.set, readSetCards(renamed.documents.sets.current)));
  assert.ok(isValidated(renamed.documents.sets));
});

test("sets: exact names win over articles and an ambiguous loose name does not move on rename", () => {
  let draft = withSet({ ...FIELDS, name: "Le Toit" });
  draft = ops(draft, { type: "cardAdd", document: "sets", id: "d2" }, { type: "cardEdit", document: "sets", id: "d2", patch: { ...FIELDS, name: "Toit" } });
  const sets = readSetCards(draft.documents.sets.current);
  assert.equal(findSet("Toit", sets)?.name, "Toit");
  assert.equal(findSet("Le Toit", sets)?.name, "Le Toit");
  assert.equal(findSet("Un toit", sets), undefined);
  assert.equal(matchingSets("Un toit", sets).length, 2);

  draft.documents.sequence.current = readSequence({ scenes: ["Le Toit", "Toit", "Un toit"].map((set, index) => ({ id: `s${index}`, set })) });
  const renamed = renameInDraft(ops(draft, { type: "cardEdit", document: "sets", id: "d1", patch: { name: "Terrasse" } }), [{ from: "Le Toit", to: "Terrasse", set: true }]);
  assert.deepEqual(renamed.documents.sequence.current?.scenes.map(({ set }) => set), ["Terrasse", "Toit", "Un toit"]);
});

test("sets: renaming a set keeps its scenes in it, however they wrote its name, and nothing becomes stale", () => {
  let d = withSet();
  const writing = startTask(d, "sequence", { runUuid: "run-0002", kind: "sequence", since: 0, source: sequenceSource(d) });
  d = applyTask(writing, "run-0002", {
    scenes: [{ title: "Duel", set: "toit gelé", ambiance: "vent", actions: [{ id: "A1", text: "Maya court sur Le toit gelé.", lines: [] }] }],
    pieces: [{ title: "Course", number: 0, scene: 1, fromAction: "A1", toAction: "A1", seconds: 6, link: "coupe", start: "Maya est près de la cheminée.", cast: ["Maya"] }],
    changes: [],
  });
  d = validateDocument(d, "sequence");
  const renamed = renameInDraft(ops(d, { type: "cardEdit", document: "sets", id: "d1", patch: { name: "La terrasse" } }), [{ from: "Le toit gelé", to: "La terrasse", set: true }]);
  const scene = renamed.documents.sequence.current!.scenes[0]!;
  assert.equal(scene.set, "La terrasse");
  assert.ok(findSet(scene.set, readSetCards(renamed.documents.sets.current)));
  assert.equal(scene.pieces[0]!.actions[0]!.text, "Maya court sur La terrasse.");
  assert.ok(isValidated(renamed.documents.sequence));
  assert.equal(renamed.documents.sequence.current!.source, sequenceSource(renamed));
});
