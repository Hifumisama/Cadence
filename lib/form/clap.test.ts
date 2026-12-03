import { test } from "node:test";
import assert from "node:assert/strict";
import { SCHEMA_BRIEF } from "../agents/brief";
import { SECTIONS_BRIEF } from "../agents/types";
import { compilerSchema } from "../llm/validation";
import { briefFromDraft, clapProblem, clapWarnings, reviewSteps } from "./clap";
import { chooseReferences, planSubjects } from "./clap-references";
import { applyOp, emptyDraft, isReachable, nextAvailableStep, validateDocument, type FormDraft } from "./draft";
import type { Images } from "./images";
import { applySequence } from "./sequence";
import { sequenceToScreenplay } from "./sequence-plans";

const STYLE = { nom: "Encre", clause: "ink wash", promptImage: "ink wash, paper grain" };

const answer = {
  scenes: [{ title: "Le défi", set: "le toit gelé", ambiance: "aube", actions: [{ id: "A1", text: "Ysolde frappe le givre.", lines: [] }] }],
  pieces: [{ title: "Le bâton", number: 1, scene: 1, fromAction: "A1", toAction: "A1", seconds: 8, link: "coupe", start: "Ysolde est près de la cheminée.", cast: ["Ysolde"] }],
  changes: [],
};

/** Pitch, style, cast, sets, sequence and an empty element list validated. */
function ready(): FormDraft {
  const base = emptyDraft();
  const card = (id: string, name: string) => ({ id, fields: { name, role: "l'héroïne", appearance: "manteau rouge", recognisable: "un bâton", voice: "grave", size: "1 m 70" } });
  let draft: FormDraft = {
    ...base,
    inputs: { ...base.inputs, durationSeconds: 30, genre: "Fantastique" },
    documents: {
      ...base.documents,
      pitch: { ...base.documents.pitch, current: { text: "Une magicienne défie le givre.", additions: [{ ingredient: "lieu", added: "un toit" }], tone: "âpre", title: "Givre", byHand: false, toneByHand: false, titleByHand: false } },
      style: { ...base.documents.style, current: { source: "bibliotheque", styleId: "encre" } },
      cast: { ...base.documents.cast, current: { cards: [card("c1", "Ysolde")], report: null } as never },
      sets: { ...base.documents.sets, current: { cards: [{ id: "d1", fields: { name: "Toit gelé", appearance: "Ardoises prises dans le givre", landmarks: "La cheminée" }, source: "", byHand: true, previous: null }], source: "", report: null } },
      sequence: { ...base.documents.sequence, current: applySequence({ current: null, previous: null }, answer, { source: "s", idPrefix: "w" }).current },
    },
  };
  for (const key of ["pitch", "style", "cast", "sets", "sequence", "elements"] as const) draft = validateDocument(draft, key);
  return validateDocument(applyOp(draft, { type: "musicChoice", intention: "aucune" }), "music");
}

test("review: it follows the elements, and opens once the pitch and the style are validated", () => {
  assert.equal(nextAvailableStep("sequence"), "elements");
  assert.equal(nextAvailableStep("elements"), "music");
  assert.equal(nextAvailableStep("music"), "review");
  assert.equal(isReachable(emptyDraft(), "review"), false);
  assert.equal(isReachable(ready(), "review"), true);
});

test("review: what is validated and missing, and what holds the clap back", () => {
  const draft = ready();
  assert.equal(clapProblem(draft), null);
  assert.deepEqual(reviewSteps(draft).filter((s) => s.state === "validated").map((s) => s.key), ["pitch", "style", "cast", "sets", "sequence", "elements", "music"]);
  const changedMusic = applyOp(draft, { type: "musicChoice", intention: "presente" });
  assert.match(clapProblem(changedMusic)!, /Musique/);
  const touched = applyOp(draft, { type: "cardEdit", document: "cast", id: "c1", patch: { voice: "claire" } });
  assert.equal(reviewSteps(touched).find((s) => s.key === "cast")!.state, "stale");
  assert.match(clapProblem(touched)!, /Personnages/);
  assert.match(clapProblem({ ...draft, tasks: { cast: { runUuid: "r", kind: "cards", since: 0 } } })!, /écrit/);
});

test("review: images never block; a missing set is said", () => {
  const draft = ready();
  draft.documents.sets.validatedRevision = null;
  const warnings = clapWarnings(draft);
  assert.ok(warnings.some((w) => w.startsWith("Aucun décor validé")));
});

test("brief: the union of the validated documents, in the brief's own shape", () => {
  const { contenu, statuts } = briefFromDraft(ready(), STYLE);
  assert.deepEqual([contenu.titre, contenu.genreTon, contenu.dureeEpisodeSecondes], ["Givre", "Fantastique · âpre", 30]);
  assert.equal(contenu.musique, "N/A");
  assert.equal(statuts.musique, "fourni");
  assert.deepEqual(contenu.episodes, [{ titre: "Givre", resume: "Une magicienne défie le givre." }]);
  assert.equal(contenu.personnages[0]!.taille, "1 m 70");
  assert.equal(contenu.lieux[0]!.reperes, "La cheminée");
  assert.deepEqual(contenu.inventions, ["lieu : un toit"]);
  assert.ok(Object.keys(statuts).every((k) => SECTIONS_BRIEF.some((s) => s.cle === k) || k === "source"));
  const check = compilerSchema(SCHEMA_BRIEF);
  assert.ok(check(JSON.parse(JSON.stringify(contenu))), JSON.stringify(check.errors));
});

test("brief: a document not validated says nothing", () => {
  const draft = applyOp(ready(), { type: "cardEdit", document: "cast", id: "c1", patch: { voice: "claire" } });
  assert.deepEqual(briefFromDraft(draft, STYLE).contenu.personnages, []);
});

const asset = (id: number, type: string, label: string, code = `${type}_${id}`) => ({ id, type, label, code });

test("references: the characters present then the set, by the card's asset or by name", () => {
  const draft = ready();
  const { plans } = sequenceToScreenplay(draft.documents.sequence.current!, { title: "Givre", summary: "", characters: ["Ysolde", "Bran"], sets: [{ name: "Toit gelé", appearance: "", light: "", landmarks: "" }] });
  const images: Images = { "cast:c1": { assetId: 2, name: "Ysolde", made: null, job: null } };
  const registry = [asset(1, "decor", "Toit gelé"), asset(2, "personnage", "Autre libellé", "CHAR_ysolde")];
  assert.deepEqual(chooseReferences(planSubjects(plans[0]!), images, registry), { codes: ["CHAR_ysolde", "decor_1"], missing: [] });
  assert.deepEqual(chooseReferences(planSubjects(plans[0]!), {}, [registry[0]!]), { codes: ["decor_1"], missing: ["Ysolde"] });
});

test("references: six at most, the characters and the set kept before the objects", () => {
  const names = ["A", "B", "C", "D", "E"];
  const subjects = [
    { type: "vfx" as const, document: "elements" as const, name: "Éclair" },
    { type: "prop" as const, document: "elements" as const, name: "Bâton" },
    ...names.map((name) => ({ type: "personnage" as const, document: "cast" as const, name })),
    { type: "decor" as const, document: "sets" as const, name: "Toit" },
  ];
  const registry = [...names.map((n, i) => asset(i + 1, "personnage", n)), asset(10, "decor", "Toit"), asset(11, "prop", "Bâton"), asset(12, "vfx", "Éclair")];
  assert.deepEqual(chooseReferences(subjects, {}, registry).codes, ["personnage_1", "personnage_2", "personnage_3", "personnage_4", "personnage_5", "decor_10"]);
});
