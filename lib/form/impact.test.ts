import assert from "node:assert/strict";
import test from "node:test";
import { SANS_DIALOGUE } from "../projects/design";
import { fingerprint, type Card } from "./cards";
import { clapProblem, clapWarnings } from "./clap";
import { applyOp, applyTask, emptyDraft, readDraft, startTask, taskBase, validateDocument } from "./draft";
import { openImpact, seedImpact } from "./impact";
import { imageSource } from "./image-source";
import { renameInDraft } from "./rename";
import { reviewContext, reviewSource } from "./review";
import { placedPieces, type SequencePiece } from "./sequence";

const pitch = "Alors que Chloé traverse la halle, elle laisse une lanterne allumée.";
const card = (id: string, fields: Card["fields"]): Card => ({ id, fields, source: fingerprint(pitch), byHand: false, previous: null });
const piece = (id: string, text: string, name: string): SequencePiece => ({
  id, title: id, seconds: 6, link: "coupe", start: "", directive: "", cast: [name], source: "",
  actions: [{ id: `action-${id}`, text, lines: [{ name, text: "On part." }] }],
});

function film() {
  let draft = applyOp(emptyDraft(), { type: "inputs", patch: { durationSeconds: 30, language: "Français" } });
  draft = applyOp(draft, { type: "pitchEdit", patch: { text: pitch, title: "Lanterne", tone: "joie" } });
  draft = applyOp(draft, { type: "style", style: { source: "bibliotheque", styleId: "encre" } });
  draft.documents.cast.current = { source: "", report: null, cards: [
    card("hero", { name: "Chloé", appearance: "Un manteau bleu", size: "1,50 m", voice: "grave", movement: "court", powers: "vole" }),
    card("other", { name: "Basile", appearance: "Chemise verte" }),
  ] };
  draft.images["cast:hero"] = { name: "Chloé", assetId: 5, made: null, job: null };
  draft.documents.sets.current = { source: "", report: null, cards: [
    card("hall", { name: "Halle", appearance: "En bois" }),
    card("square", { name: "Place", appearance: "En pierre" }),
  ] };
  draft.documents.sequence.current = { source: "", byHand: false, report: null, scenes: [
    { id: "s1", title: "La halle", set: "Halle", ambiance: "", pieces: [piece("a", "Chloé pose la lanterne.", "Chloé")] },
    { id: "s2", title: "La place", set: "Place", ambiance: "", pieces: [piece("b", "Basile ramasse une pomme.", "Basile")] },
  ] };
  draft.documents.elements.current = { source: "", report: null, cards: [
    card("lamp", { name: "Lanterne", kind: "prop", appearance: "Un globe jaune", size: "D’une main", pieces: '["a"]' }),
    card("apple", { name: "Pomme", kind: "prop", appearance: "Verte", size: "D’une main", pieces: '["b"]' }),
  ] };
  draft.documents.music.current = { intention: "discrete", fr: "Un piano léger.", en: "A light piano.", byHand: false, source: "" };
  draft.documents.review.current = { model: { source: "", flags: [] } };
  for (const step of ["pitch", "style", "cast", "sets", "sequence", "elements", "music"] as const) draft = validateDocument(draft, step);
  return readDraft(seedImpact(draft));
}

const keys = (draft: ReturnType<typeof film>) => openImpact(draft).map(({ key }) => key).sort();

test("impact is local to the pieces and cards that use a changed or removed character", () => {
  const draft = film();
  for (const [field, value] of [["weapons", "arc"], ["powers", ""], ["movement", "rampe"]] as const) {
    const patch = { [field]: value };
    const changed = applyOp(draft, { type: "cardEdit", document: "cast", id: "hero", patch });
    assert.deepEqual(keys(changed), ["elements:lamp", "piece:a", "sets:hall"]);
  }
  const gone = applyOp(draft, { type: "cardRemove", document: "cast", id: "hero" });
  assert.deepEqual(keys(gone), ["elements:lamp", "piece:a", "sets:hall"]);
  const added = applyOp(applyOp(draft, { type: "cardAdd", document: "cast", id: "new" }),
    { type: "cardEdit", document: "cast", id: "new", patch: { name: "Sol", weapons: "un arc" } });
  assert.deepEqual(keys(added), []);
  const enters = applyOp(added, { type: "sequenceEdit", edit: { kind: "pieceCast", piece: "b", name: "Sol", present: true } });
  const changed = applyOp(enters, { type: "cardEdit", document: "cast", id: "new", patch: { weapons: "une lance" } });
  assert.ok(keys(changed).includes("piece:b"));
});

test("appearance, size, voice, style and a code rename have their specified impact", () => {
  const draft = film();
  for (const [field, value] of [["appearance", "Une veste rouge"], ["size", "1,70 m"], ["voice", "aiguë"]] as const) {
    const changed = applyOp(draft, { type: "cardEdit", document: "cast", id: "hero", patch: { [field]: value } });
    assert.deepEqual(keys(changed), []);
    assert.equal(imageSource(changed, "cast:hero") === imageSource(draft, "cast:hero"), field === "voice");
    assert.equal(reviewSource(changed), reviewSource(draft));
  }
  const restyled = applyOp(draft, { type: "style", style: { source: "bibliotheque", styleId: "huile" } });
  assert.deepEqual(keys(restyled), []);
  assert.notEqual(imageSource(restyled, "cast:hero"), imageSource(draft, "cast:hero"));
  const changed = applyOp(draft, { type: "cardEdit", document: "cast", id: "hero", patch: { name: "Inès" } });
  const renamed = renameInDraft(changed, [{ from: "Chloé", to: "Inès" }]);
  assert.match(renamed.documents.pitch.current!.text, /qu’Inès/);
  assert.deepEqual(keys(readDraft(renamed)), []);
  const stale = applyOp(draft, { type: "pitchEdit", patch: { text: `${pitch} Basile arrive.` } });
  assert.deepEqual(keys(renameInDraft(stale, [{ from: "Chloé", to: "Inès" }])), keys(stale));
});

test("duration, language, tone, pitch and a sequence edit use different scopes", () => {
  const draft = film();
  const duration = applyOp(draft, { type: "inputs", patch: { durationSeconds: 60 } });
  assert.deepEqual(keys(duration), ["sequence"]);
  assert.match(openImpact(duration)[0]!.reasons.join(" "), /48 s trop courte/);
  const language = applyOp(draft, { type: "inputs", patch: { language: SANS_DIALOGUE } });
  assert.deepEqual(keys(language), ["line:action-a:0", "line:action-b:0"]);
  const tone = applyOp(draft, { type: "pitchEdit", patch: { tone: "angoisse" } });
  assert.deepEqual(keys(tone), ["music", "sequence"]);
  const changedPitch = applyOp(draft, { type: "pitchEdit", patch: { text: "Un autre film." } });
  assert.deepEqual(keys(changedPitch), ["cast:hero", "cast:other", "elements:apple", "elements:lamp", "music", "piece:a", "piece:b", "review", "sets:hall", "sets:square", "style"]);
  const sequence = applyOp(draft, { type: "sequenceEdit", edit: { kind: "action", action: "action-a", text: "Chloé éteint la lanterne." } });
  assert.deepEqual(keys(sequence), ["elements", "elements:lamp", "sets:hall"]);
});

test("the clap lists flags without blocking, and keeping one item preserves its text and revision", () => {
  const changed = applyOp(film(), { type: "sequenceEdit", edit: { kind: "action", action: "action-a", text: "Chloé éteint la lanterne." } });
  const draft = validateDocument(changed, "sequence");
  assert.equal(clapProblem(draft), null);
  assert.match(clapWarnings(draft).join("\n"), /À revoir · Lanterne/);
  const flag = openImpact(draft).find(({ key }) => key === "elements:lamp")!;
  const op = { type: "keepImpact", document: flag.document, key: flag.key, token: flag.token } as const;
  assert.equal(applyOp(draft, { ...op, token: "12345678" }), draft);
  const next = readDraft(applyOp(draft, op));
  assert.deepEqual(keys(next), ["elements", "sets:hall"]);
  assert.equal(next.documents.elements.revision, draft.documents.elements.revision);
  assert.deepEqual(next.documents.elements.current?.cards[0]?.fields, draft.documents.elements.current?.cards[0]?.fields);
  assert.equal(clapProblem(next), null);
});

test("an explicit line update can remove just that line, and undo restores it with its open flag", () => {
  const draft = applyOp(film(), { type: "inputs", patch: { language: SANS_DIALOGUE } });
  const asked = startTask(draft, "sequence", { kind: "impactLine", since: 0, runUuid: "line", targets: ["action-a", "0"], base: taskBase(draft, "sequence", "impactLine") });
  assert.deepEqual(keys(applyTask(asked, "line", { text: "Unexpected answer." })), keys(draft));
  const written = applyTask(asked, "line", { text: null });
  assert.deepEqual(keys(readDraft(written)), ["line:action-b:0"]);
  assert.deepEqual(placedPieces(written.documents.sequence.current)[1]?.piece, placedPieces(draft.documents.sequence.current)[1]?.piece);
  const restored = applyOp(readDraft(written), { type: "sequenceRevert" });
  assert.deepEqual(keys(restored), keys(draft));
});

test("updating a card rejects a different card number and keeps the original as its previous version", () => {
  const draft = applyOp(film(), { type: "pitchEdit", patch: { text: "Un autre film." } });
  const asked = startTask(draft, "cast:hero", { kind: "cardRevision", since: 0, runUuid: "card", impactKey: "cast:hero",
    base: taskBase(draft, "cast:hero", "cardRevision"), source: fingerprint("Un autre film.") });
  const answer = { ...draft.documents.cast.current!.cards[0]!.fields, appearance: "Une veste rouge" };
  const wrong = applyTask(asked, "card", { cards: [{ ...answer, number: 2 }] });
  assert.deepEqual(keys(wrong), keys(draft));
  const revised = readDraft(applyTask(asked, "card", { cards: [{ ...answer, number: 1 }] }));
  assert.equal(revised.documents.cast.current?.cards[0]?.fields.appearance, "Une veste rouge");
  assert.deepEqual(revised.documents.cast.current?.cards[1], draft.documents.cast.current?.cards[1]);
  assert.deepEqual(keys(revised), keys(draft).filter((key) => key !== "cast:hero"));
  const restored = applyOp(revised, { type: "cardRevert", document: "cast", id: "hero" });
  assert.deepEqual(keys(restored), keys(draft));
});

test("rewriting an impacted piece updates only its slot and can be reverted", () => {
  const draft = applyOp(film(), { type: "cardEdit", document: "cast", id: "hero", patch: { powers: "" } });
  const asked = startTask(draft, "sequence", { kind: "piecesRevision", since: 0, runUuid: "piece", impactKey: "piece:a",
    targets: ["a"], base: taskBase(draft, "sequence", "piecesRevision") });
  const answer = {
    scenes: [{ title: "La halle", set: "Halle", actions: [{ id: "A1", text: "Chloé marche jusqu’à la lanterne.", lines: [] }] }],
    pieces: [{ title: "a", number: 1, scene: 1, fromAction: "A1", toAction: "A1", seconds: 6, link: "coupe", cast: ["Chloé"] }],
  };
  assert.deepEqual(keys(applyTask(asked, "piece", { ...answer, pieces: [...answer.pieces, ...answer.pieces] })), keys(draft));
  const written = applyTask(asked, "piece", answer);
  assert.ok(!keys(written).includes("piece:a"));
  assert.deepEqual(placedPieces(written.documents.sequence.current)[1]?.piece, placedPieces(draft.documents.sequence.current)[1]?.piece);
  assert.deepEqual(keys(applyOp(written, { type: "sequenceRevert" })), keys(draft));
});

test("style, music and whole-sequence updates close their own flag", () => {
  const draft = applyOp(film(), { type: "pitchEdit", patch: { text: "Un autre film.", tone: "angoisse" } });

  const style = startTask(draft, "style", { kind: "impactStyle", since: 0, runUuid: "style", targets: ["huile"], base: taskBase(draft, "style", "impactStyle") });
  assert.deepEqual(keys(applyTask(style, "style", { styleId: "inconnu" })), keys(draft));
  const restyled = applyTask(style, "style", { styleId: "huile" });
  assert.ok(!keys(restyled).includes("style"));
  assert.deepEqual(keys(applyOp(restyled, { type: "impactRevert", document: "style" })), keys(draft));

  const music = startTask(draft, "music", { kind: "musicRevision", since: 0, runUuid: "music", base: taskBase(draft, "music", "musicRevision") });
  const scored = applyTask(music, "music", { fr: "Des cordes tenues.", en: "Sustained strings." });
  assert.ok(!keys(scored).includes("music"));
  assert.deepEqual(keys(applyOp(scored, { type: "musicRevert" })), keys(draft));

  const sequence = startTask(draft, "sequence", { kind: "sequenceRevision", since: 0, runUuid: "whole", impactKey: "sequence",
    base: taskBase(draft, "sequence", "sequenceRevision") });
  const written = applyTask(sequence, "whole", {
    scenes: [{ title: "La halle", set: "Halle", actions: [{ id: "A1", text: "Chloé souffle la lanterne.", lines: [] }] }],
    pieces: [{ title: "a", number: 1, scene: 1, fromAction: "A1", toAction: "A1", seconds: 6, link: "coupe", cast: ["Chloé"] }],
  });
  assert.deepEqual(keys(written).filter((key) => key === "sequence" || key.startsWith("piece:")), []);
});

test("pieces associated by hand do not flag the card; a card already flagged stays so", () => {
  const draft = film();
  const ticked = applyOp(draft, { type: "cardEdit", document: "elements", id: "lamp", patch: { pieces: '["a","b"]' } });
  assert.deepEqual(keys(ticked), []);
  const added = applyOp(applyOp(draft, { type: "cardAdd", document: "elements", id: "new" }),
    { type: "cardEdit", document: "elements", id: "new", patch: { name: "Corde", pieces: '["a"]' } });
  assert.deepEqual(keys(added), []);
  const stale = applyOp(draft, { type: "sequenceEdit", edit: { kind: "action", action: "action-a", text: "Chloé casse la lanterne." } });
  const still = applyOp(stale, { type: "cardEdit", document: "elements", id: "lamp", patch: { pieces: '["a","b"]' } });
  assert.ok(keys(still).includes("elements:lamp"));
});

test("a changed sequence flags the list of objects and effects, even an empty one, until accepted", () => {
  const start = film();
  start.documents.elements.current = { source: "", report: null, cards: [] };
  delete start.documents.elements.impact;
  const draft = validateDocument(start, "elements");
  const changed = applyOp(draft, { type: "sequenceEdit", edit: { kind: "action", action: "action-b", text: "Une corde casse." } });
  const flag = openImpact(changed).find(({ key }) => key === "elements")!;
  assert.ok(flag);
  const kept = applyOp(changed, { type: "keepImpact", document: "elements", key: flag.key, token: flag.token });
  assert.ok(!keys(kept).includes("elements"));
  const asked = startTask(changed, "elements", { runUuid: "search", kind: "cards", since: 0, base: taskBase(changed, "elements", "cards"), source: "" });
  assert.ok(!keys(applyTask(asked, "search", { cards: [] })).includes("elements"));
});

test("the clap says when a plan has more subjects than reference places", () => {
  const draft = film();
  for (const n of [1, 2, 3, 4]) draft.documents.elements.current!.cards.push(card(`x${n}`, { name: `Objet ${n}`, kind: "prop", appearance: "Gris", size: "Petit", pieces: '["a"]' }));
  assert.match(clapWarnings(draft).join("\n"), /Morceau 1 : 7 références pour 6 places/);
});
