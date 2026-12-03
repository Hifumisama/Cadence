import assert from "node:assert/strict";
import { test } from "node:test";
import { planifierReferences, RETENTION_VFX } from "../h3ir/references-write";
import { briefFromDraft, clapProblem, clapWarnings } from "./clap";
import { chooseReferences, pieceElementSubjects, planSubjects } from "./clap-references";
import { applyOp, applyTask, cardSource, cardStepProblem, elementsValidated, emptyDraft, isReachable, readDraft, startTask, taskBase, validateDocument, type FormDraft } from "./draft";
import { openImpact } from "./impact";
import { buildElementsRequest } from "./elements-request";
import { elementCards, elementPieceIds, EXTRAS_ID, extrasCard } from "./elements";
import { imageSource } from "./image-source";
import { registryItems } from "./registry-items";
import { placedPieces, type SequencePiece } from "./sequence";
import { sequenceToScreenplay } from "./sequence-plans";

const style = { nom: "Encre", clause: "ink wash" };
const prop = { kind: "prop", name: "Lanterne", appearance: "Cuivre cabossé", size: "20 cm", number: 0, pieces: [1] };
const vfx = { kind: "vfx", name: "Lueur", appearance: "Filaments verts", extent: "Toute la voûte", behaviour: "Rampe puis se dissipe", number: 0, pieces: [2] };

const piece = (id: string, title: string, text: string): SequencePiece => ({
  id, title, source: "", seconds: 6, link: "coupe", start: "", directive: "", cast: ["Maya"],
  actions: [{ id: id + "-action", text, lines: [] }],
});

function film(): FormDraft {
  let draft = emptyDraft();
  draft.documents.pitch.current = { text: "Maya traverse la halle.", additions: [], tone: "étrange", title: "La halle", byHand: true, toneByHand: true, titleByHand: true };
  draft.documents.style.current = { source: "bibliotheque", styleId: "encre" };
  draft.documents.cast.current = { cards: [{ id: "maya", fields: { name: "Maya", weapons: "Un sabre toujours au fourreau" }, source: "", byHand: true, previous: null }], source: "", report: null };
  draft.documents.sets.current = { cards: [{ id: "halle", fields: { name: "Halle", appearance: "Arcades", landmarks: "La voûte" }, source: "", byHand: true, previous: null }], source: "", report: null };
  draft.documents.sequence.current = {
    scenes: [{ id: "s1", title: "La halle", set: "Halle", ambiance: "", pieces: [
      piece("part-a", "La chute", "Maya laisse tomber la lanterne et les passants se retournent."),
      piece("part-b", "La voûte", "Une lueur court le long de la voûte."),
    ] }],
    byHand: true, source: "", report: null,
  };
  for (const key of ["pitch", "style", "cast", "sets", "sequence"] as const) draft = validateDocument(draft, key);
  return draft;
}

function extract(draft: FormDraft, result: unknown, runUuid = "first-run") {
  const started = startTask(draft, "elements", {
    runUuid, kind: "cards", since: 0, base: taskBase(draft, "elements", "cards"), source: cardSource(draft, "elements"),
  });
  return applyTask(started, runUuid, result);
}

test("elements use the validated sequence, cast and style without reasoning", () => {
  const draft = film();
  assert.equal(isReachable(draft, "elements"), true);
  const request = buildElementsRequest(draft, { kind: "cards", document: "elements" }, "Encre");
  assert.ok(request.ok);
  assert.equal(request.thinking, false);
  assert.equal(request.skill, "form-elements");
  const input = JSON.parse(request.input);
  assert.equal(input.pitch, "Maya traverse la halle.");
  assert.equal(input.styleVisuel, "Encre");
  assert.equal(input.personnages[0].armes, "Un sabre toujours au fourreau");
  assert.equal(input.morceaux[1].number, 2);
  assert.match(input.morceaux[0].actions[0].texte, /passants/);
  const edited = applyOp(draft, { type: "sequenceEdit", edit: { kind: "piece", piece: "part-b", patch: { title: "Nouveau titre" } } });
  assert.equal(isReachable(edited, "elements"), false);
  assert.equal(buildElementsRequest(edited, { kind: "cards", document: "elements" }).ok, false);
});

test("refresh appends proposals and preserves previously edited items, even when unused", () => {
  let draft = extract(film(), { cards: [prop], extras: [1, 1, 99], changes: [] });
  const original = elementCards(draft.documents.elements.current)[0]!;
  assert.deepEqual(elementPieceIds(original.fields), ["part-a"]);
  assert.deepEqual(elementPieceIds(extrasCard(draft.documents.elements.current)!.fields), ["part-a"]);
  draft = applyOp(draft, { type: "cardEdit", document: "elements", id: original.id, patch: { appearance: "Peinte à la main" } });
  draft = validateDocument(draft, "elements");
  const before = draft.documents.elements.current;
  const edited = validateDocument(applyOp(draft, {
    type: "sequenceEdit", edit: { kind: "action", action: "part-a-action", text: "Maya traverse seule la halle." },
  }), "sequence");
  assert.ok(openImpact(edited).some((flag) => flag.kind === "card" && flag.id === original.id));
  assert.doesNotMatch(clapProblem(edited) ?? "", /Objets et effets/);

  const revised = extract(edited, { cards: [vfx], extras: [], changes: [] }, "second-run");
  const cards = elementCards(revised.documents.elements.current);
  assert.equal(cards[0]!.id, original.id);
  assert.equal(cards[0]!.fields.appearance, "Peinte à la main");
  assert.deepEqual(elementPieceIds(cards[0]!.fields), []);
  assert.equal(cards[1]!.fields.name, "Lueur");
  assert.deepEqual(elementPieceIds(cards[1]!.fields), ["part-b"]);
  assert.equal(extrasCard(revised.documents.elements.current), undefined);
  assert.equal(openImpact(revised).some(({ document }) => document === "elements"), false);
  assert.equal(revised.documents.elements.previous, before);
  assert.match(clapWarnings(validateDocument(revised, "elements")).join("\n"), /Lanterne.*aucun morceau/);
});

test("a stale run is discarded and a round trip preserves stable piece ids", () => {
  const draft = extract(film(), { cards: [prop], extras: [], changes: [] });
  const started = startTask(draft, "elements", { runUuid: "stale", kind: "cards", since: 0, base: taskBase(draft, "elements", "cards") });
  const changed = applyOp(started, { type: "sequenceEdit", edit: { kind: "piece", piece: "part-a", patch: { title: "La chute, renommée" } } });
  const after = applyTask(changed, "stale", { cards: [vfx], extras: [2], changes: [] });
  assert.deepEqual(after.discarded, ["stale"]);
  const stored = readDraft(JSON.parse(JSON.stringify(after)));
  assert.equal(pieceElementSubjects("part-a", stored.documents.elements.current)[0]!.name, "Lanterne");
  assert.deepEqual(pieceElementSubjects("part-b", stored.documents.elements.current), []);
});

test("six element cards plus one shared extras asset; an empty sequence inventory is valid", () => {
  const original = film();
  assert.equal(cardStepProblem(original, "elements"), null);
  const empty = validateDocument(original, "elements");
  assert.deepEqual(briefFromDraft(empty, style).contenu.elements, []);
  assert.equal(elementsValidated(empty), true);
  const six = Array.from({ length: 6 }, (_, index) => ({ ...prop, name: "Objet " + index }));
  const withExtras = extract(film(), { cards: six, extras: [1, 2], changes: [] });
  const over = extract(withExtras, { cards: [{ ...vfx, name: "Effet supplémentaire" }], extras: [1, 2], changes: [] }, "over-limit");
  const value = over.documents.elements.current!;
  assert.equal(elementCards(value).length, 6);
  assert.match(value.report!.notes.join("\n"), /Effet supplémentaire/);
  assert.equal(registryItems(over, "elements").filter((item) => item.assetType === "oth").length, 1);
  assert.equal(pieceElementSubjects("part-a", value).at(-1)?.cardId, EXTRAS_ID);
  assert.equal(pieceElementSubjects("part-b", value).at(-1)?.cardId, EXTRAS_ID);

  const moved = applyOp(over, { type: "extrasPieces", pieces: ["part-b"] });
  assert.equal(imageSource(moved, "elements:" + EXTRAS_ID), imageSource(over, "elements:" + EXTRAS_ID));
  const alone = applyOp(moved, { type: "extrasPieces", pieces: [] });
  assert.equal(registryItems(alone, "elements").filter((item) => item.assetType === "oth").length, 0);
});

test("the clap writes the brief and selects ordered, capped references with weak VFX retention", () => {
  const draft = validateDocument(extract(film(), { cards: [prop, vfx], extras: [1, 2], changes: [] }), "elements");
  const value = draft.documents.elements.current!;
  const pieces = placedPieces(draft.documents.sequence.current);
  const plans = sequenceToScreenplay(draft.documents.sequence.current!, { title: "La halle", summary: "", characters: ["Maya"], sets: [{ name: "Halle", appearance: "", light: "", landmarks: "" }] }).plans;
  assert.deepEqual(plans.map((p) => p.pieceId), pieces.map(({ piece }) => piece.id));
  const brief = briefFromDraft(draft, style).contenu;
  assert.deepEqual(brief.elements, [
    { nom: "Lanterne", nature: "prop", description: "Cuivre cabossé. Taille : 20 cm" },
    { nom: "Lueur", nature: "vfx", description: "Filaments verts", ampleur: "Toute la voûte", comportement: "Rampe puis se dissipe" },
  ]);
  assert.equal(registryItems(draft, "elements")[1]!.details?.section, "elements");

  const registry = [
    { id: 1, code: "VFX_old", label: "Ancienne lueur", type: "vfx" },
    { id: 2, code: "OTH_figurants", label: "Figurants", type: "oth" },
    { id: 3, code: "DEC_halle", label: "Halle", type: "decor" },
    { id: 4, code: "PROP_lanterne", label: "Lanterne", type: "prop" },
    { id: 5, code: "CHAR_maya", label: "Maya", type: "personnage" },
  ];
  const image = { ["elements:" + elementCards(value)[1]!.id]: { assetId: 1, name: "Ancienne lueur", made: null, job: null } };
  const first = chooseReferences(planSubjects(plans[0]!, value), image, registry);
  const second = chooseReferences(planSubjects(plans[1]!, value), image, registry);
  assert.deepEqual(first, { codes: ["CHAR_maya", "DEC_halle", "PROP_lanterne", "OTH_figurants"], missing: [] });
  assert.deepEqual(second, { codes: ["CHAR_maya", "DEC_halle", "OTH_figurants", "VFX_old"], missing: [] });

  const other = Array.from({ length: 3 }, (_, i) => ({ id: i + 6, code: "CHAR_" + i, label: "Personne " + i, type: "personnage" }));
  const crowdedPlan = { ...plans[1]!, characters: ["Maya", ...other.map((a) => a.label)] };
  assert.deepEqual(chooseReferences(planSubjects(crowdedPlan, value), image, [...registry, ...other]).codes,
    ["CHAR_maya", "CHAR_0", "CHAR_1", "CHAR_2", "DEC_halle", "OTH_figurants"]);
  const written = planifierReferences(second.codes, new Map(registry.map((asset) => [asset.code, asset])), 0);
  assert.ok(written.ok);
  assert.equal(written.lignes[3]!.retention, RETENTION_VFX);
});
