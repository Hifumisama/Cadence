import { test } from "node:test";
import assert from "node:assert/strict";
import { cardSource, applyOp, emptyDraft, readDraft, validateDocument, isValidated, type FormDraft } from "./draft";
import { canRemoveCardAsset, displayedImageSource, isOutdated, planImages, readImageEntries, type Drawing, type ImageEntry, type PromptRun } from "./images";
import { briefExtract, registryAssetForCard, registryItem, registryItems } from "./registry-items";
import { renameInDraft, renamer } from "./rename";

function withCast(): FormDraft {
  let d = applyOp(emptyDraft(), { type: "pitchEdit", patch: { text: "Maya défie Bruno sur un toit. Mayas et mayonnaise n'y sont pour rien.", title: "Maya" } });
  d = validateDocument(d, "pitch");
  d = validateDocument(applyOp(d, { type: "style", style: { source: "bibliotheque", styleId: "encre" } }), "style");
  for (const [id, name] of [["c1", "Maya"], ["c2", "Bruno"]] as const) {
    d = applyOp(d, { type: "cardAdd", document: "cast", id });
    d = applyOp(d, { type: "cardEdit", document: "cast", id, patch: { name, appearance: `Manteau rouge de ${name}`, size: "1 m 70", powers: "gèle l'air", voice: "grave", role: id === "c2" ? "ami de Maya" : "héroïne" } });
  }
  return validateDocument(d, "cast");
}

const done = (prompt: string): PromptRun => ({ statut: "termine", resultat: { promptGeneration: prompt }, erreur: null });
const waiting: PromptRun = { statut: "en_attente", resultat: null, erreur: null };
const entry = (runUuid: string): ImageEntry => ({ assetId: 1, name: "x", made: null, job: { phase: "prompt", source: "s", runUuid } });
const drawing = (statut: string, adopted = false, finishedAt = new Date(0)): Drawing => ({ statut, erreur: null, adoptedAt: adopted ? new Date(123) : null, finishedAt });

test("images: no image is queued before every prompt of its document is written", () => {
  const images = { "cast:a": entry("r1"), "cast:b": entry("r2"), "sets:a": entry("r3") };
  const first = planImages(images, new Map([["r1", done("P1")], ["r2", waiting], ["r3", done("P3")]]), new Map(), 0);
  assert.deepEqual(first.prompts.map((p) => p.key), ["cast:a", "sets:a"]);
  assert.deepEqual(first.queue, ["sets:a"], "another document does not wait");
  assert.equal(first.images["cast:a"]!.job?.phase, "ready");
  const second = planImages(first.images, new Map([["r2", done("P2")]]), new Map(), 0);
  assert.deepEqual(second.queue.sort(), ["cast:a", "cast:b", "sets:a"]);
});

test("images: a failed prompt is said and lets the others be drawn", () => {
  const images = { "cast:a": entry("r1"), "cast:b": entry("r2"), "cast:c": entry("r3") };
  const plan = planImages(images, new Map([["r1", done("P1")], ["r2", { statut: "echoue", resultat: null, erreur: "serveur coupé" }], ["r3", done("  ")]]), new Map(), 0);
  assert.deepEqual(plan.queue, ["cast:a"]);
  const b = plan.images["cast:b"]!.job;
  assert.ok(b?.phase === "failed" && b.error.includes("serveur coupé"));
  assert.equal(plan.images["cast:c"]!.job?.phase, "failed");
});

test("images: a drawing ends adopted or failed; nothing moves while it waits", () => {
  const images = { "cast:a": { assetId: 1, name: "x", made: "old", job: { phase: "image" as const, source: "new", runUuid: "r", generationId: 7 } } };
  const step = (d: Drawing | undefined, now = 1000) => planImages(images, new Map(), new Map(d ? [[7, d]] : []), now);
  assert.equal(step(drawing("en_cours")).images, images);
  assert.equal(step(drawing("termine")).images, images, "the adoption is given time");
  assert.deepEqual(step(drawing("termine", true)).images["cast:a"], { assetId: 1, name: "x", made: "new", madeAt: 123, job: null });
  for (const failed of [step(drawing("termine"), 10 * 60_000), step(drawing("echoue")), step(drawing("annulee")), step(undefined)]) {
    const job = failed.images["cast:a"]!.job;
    assert.equal(job?.phase, "failed");
    assert.equal(job?.phase === "failed" && job.generationId, 7);
    assert.equal(failed.images["cast:a"]!.made, "old", "the image before stays");
  }
});

test("images: stored entries survive the draft's reading; an unreadable job is dropped, not the asset", () => {
  const entries = { "cast:a": { assetId: 3, name: "Maya", made: "m", job: { phase: "image", source: "s", runUuid: "r", generationId: 2 } } };
  assert.deepEqual(readDraft({ images: entries }).images, entries);
  assert.deepEqual(readImageEntries({ "cast:a": { assetId: 3, name: "Maya", job: { phase: "image", source: "s", runUuid: "r" } }, junk: {} }), { "cast:a": { assetId: 3, name: "Maya", made: null, job: null } });
});

test("registry: the card gives a visible description with its size; only appearance, size and style make an image « à refaire » (P9)", () => {
  const d = withCast();
  const [maya] = registryItems(d, "cast");
  assert.match(maya!.description, /Taille : 1 m 70/);
  assert.doesNotMatch(JSON.stringify([maya!.description, maya!.details, briefExtract(d)]), /gèle|grave/);
  const source = (patch: Record<string, string>) => registryItem(applyOp(d, { type: "cardEdit", document: "cast", id: "c1", patch }), "cast:c1")!.source;
  const touched: Record<string, string>[] = [{ voice: "aiguë" }, { name: "Nora" }, { movement: "vive" }];
  const redrawn: Record<string, string>[] = [{ appearance: "Manteau bleu" }, { size: "2 m" }];
  for (const unchanged of touched) assert.equal(isOutdated(maya!.source, source(unchanged)), false);
  for (const changed of redrawn) assert.ok(isOutdated(maya!.source, source(changed)));
  const restyled = applyOp(d, { type: "style", style: { source: "bibliotheque", styleId: "huile" } });
  assert.ok(isOutdated(maya!.source, registryItem(restyled, "cast:c1")!.source));
  assert.equal(isOutdated(null, maya!.source), false);
});

test("registry: a code with a different label belongs to another character", () => {
  const [maya] = registryItems(withCast(), "cast");
  const renamed = { code: "CHAR_maya", type: "personnage", label: "Lyra" };
  assert.equal(registryAssetForCard(maya!, [renamed]), null);
  const legacy = { ...renamed, label: null };
  assert.equal(registryAssetForCard(maya!, [legacy]), legacy);
  const labelled = { ...renamed, code: "CHAR_other", label: "Maya" };
  assert.equal(registryAssetForCard(maya!, [renamed, labelled]), labelled);
});

test("registry: only an empty asset known to be created by the form is removable", () => {
  const empty = { fichier: null, fichierAt: null };
  const existing = entry("r");
  const own = readImageEntries({ own: { ...existing, owned: true } }).own!;
  assert.equal(canRemoveCardAsset(existing, empty), false);
  assert.equal(canRemoveCardAsset(own, empty), true);
  assert.equal(canRemoveCardAsset(own, { ...empty, fichier: "1/CHAR_maya.png" }), false);
  assert.equal(canRemoveCardAsset(own, { ...empty, fichierAt: new Date(123) }), false);
});

test("images: the displayed source follows the adopted file and detects manual replacements", () => {
  const current: ImageEntry = { assetId: 1, name: "Maya", made: "old", madeAt: 100, job: { phase: "image", source: "new", runUuid: "r", generationId: 7 } };
  assert.equal(displayedImageSource(current, 100, drawing("en_cours")), "old");
  assert.equal(displayedImageSource(current, 123, drawing("termine", true)), "new");
  assert.equal(displayedImageSource(current, 200, drawing("termine", true)), null);
  // Written before `madeAt` existed.
  assert.equal(displayedImageSource({ assetId: 1, name: "Maya", made: "old", job: null }, 200), "old");
});

test("rename: whole words only, all at once", () => {
  const swap = renamer([{ from: "Maya", to: "Bruno" }, { from: "Bruno", to: "Maya" }]);
  assert.equal(swap("Maya, Bruno et les Mayas. maya"), "Bruno, Maya et les Mayas. maya");
  assert.equal(renamer([{ from: "Jo", to: "$&" }])("L'ami de Jo."), "L'ami de $&.");
  assert.equal(renamer([{ from: "", to: "x" }])("abc"), "abc");
  assert.equal(renamer([{ from: "Chloé", to: "Inès" }])("Alors que Chloé s’éloigne de Chloé."), "Alors qu’Inès s’éloigne d’Inès.");
  assert.equal(renamer([{ from: "Inès", to: "Chloé" }])("Alors qu’Inès parle d'Inès."), "Alors que Chloé parle de Chloé.");
});

test("rename: the code replaces the name in the texts, and nothing validated becomes stale", () => {
  const before = applyOp(withCast(), { type: "cardEdit", document: "cast", id: "c1", patch: { name: "Nora" } });
  const d = renameInDraft(validateDocument(before, "cast"), [{ from: "Maya", to: "Nora" }]);
  assert.match(d.documents.pitch.current!.text, /^Nora défie Bruno sur un toit\. Mayas et mayonnaise/);
  assert.equal(d.documents.pitch.current!.title, "Nora");
  const [nora, bruno] = d.documents.cast.current!.cards;
  assert.equal(nora!.fields.appearance, "Manteau rouge de Nora");
  assert.equal(bruno!.fields.role, "ami de Nora");
  assert.ok(isValidated(d.documents.pitch));
  assert.ok(isValidated(d.documents.cast));
  assert.equal(bruno!.source, cardSource(d, "cast"));
});
