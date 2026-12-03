import assert from "node:assert/strict";
import { test } from "node:test";
import { controleurPourSkill } from "../llm/checks";
import { CONSIGNE_CONTINUITE_MUSIQUE, CONSIGNE_CONTINUITE_MUSIQUE_PRESENTE, sectionMusique } from "../h3ir/music";
import { applyOp, applyTask, canRequestReview, designFromDraft, emptyDraft, isReachable, musicStepProblem, readDraft, startTask, taskBase, validateDocument, type FormDraft } from "./draft";
import { briefFromDraft } from "./clap";
import { musicForProduction, musicRequestInput, musicSource } from "./music";
import { renameInDraft } from "./rename";
import { reviewCodeFindings, reviewContext, reviewPieceLabels, reviewSource } from "./review";
import { readSequence } from "./sequence";

const french = "À 84 BPM, un vibraphone étouffé ponctue les pizzicatos du violoncelle.";
const english = "At 84 BPM, a muted vibraphone punctuates pizzicato cello.";
const direction = { fr: french, en: english };

function film(): FormDraft {
  let draft = applyOp(emptyDraft(), { type: "pitchEdit", patch: { text: "Mina récupère un plan froissé avant que le train ne quitte le quai.", title: "Dernier quai", tone: "Tension retenue" } });
  draft = applyOp(draft, { type: "inputs", patch: { genre: "Suspense" } });
  draft = applyOp(draft, { type: "style", style: { source: "bibliotheque", styleId: "encre" } });
  draft = applyOp(draft, { type: "cardAdd", document: "cast", id: "mina" });
  draft = applyOp(draft, { type: "cardEdit", document: "cast", id: "mina", patch: { name: "Mina" } });
  draft = applyOp(draft, { type: "cardAdd", document: "sets", id: "station" });
  draft = applyOp(draft, { type: "cardEdit", document: "sets", id: "station", patch: { name: "Quai désert", appearance: "Un quai en béton" } });
  draft.documents.sequence.current = readSequence({
    scenes: [{
      id: "quai", title: "Le quai", set: "Gare", ambiance: "Nuit froide",
      pieces: [{
        id: "piece1", title: "Le plan", seconds: 6, link: "coupe", start: "Mina s'accroupit près du banc.",
        directive: "", cast: ["Mina"], source: "",
        actions: [{ id: "action1", text: "Mina ramasse le plan froissé.", lines: [] }],
      }],
    }],
  });
  for (const step of ["pitch", "style", "cast", "sets", "sequence"] as const) draft = validateDocument(draft, step);
  return validateDocument(applyOp(draft, { type: "extrasPieces", pieces: [] }), "elements");
}

function requestMusic(draft: FormDraft, kind: "music" | "musicRevision" = "music"): FormDraft {
  return startTask(draft, "music", { runUuid: "music-run", kind, since: 0, base: taskBase(draft, "music", kind), source: musicSource(draft) });
}

test("music choices open after the sequence, and none validates without a direction", () => {
  const draft = film();
  assert.equal(isReachable(draft, "music"), true);
  assert.equal(isReachable(draft, "review"), true);
  assert.equal(canRequestReview(draft), false);
  assert.ok(musicStepProblem(draft));
  const silent = applyOp(draft, { type: "musicChoice", intention: "aucune" });
  assert.equal(musicStepProblem(silent), null);
  const validated = validateDocument(silent, "music");
  assert.equal(canRequestReview(validated), true);
  assert.deepEqual(designFromDraft(validated).musique, { intention: "aucune" });
  assert.deepEqual(musicForProduction(validated.documents.music.current), { brief: { musique: "N/A" }, design: { musique: { intention: "aucune" } } });
  assert.equal(sectionMusique("Orchestral", undefined, "aucune"), "N/A");
  assert.deepEqual(musicForProduction(null), { brief: {}, design: {} });
});

test("music maps the English direction once per film, with mix and continuity delegated to H3 IR", () => {
  for (const [intention, continuity] of [["discrete", CONSIGNE_CONTINUITE_MUSIQUE], ["presente", CONSIGNE_CONTINUITE_MUSIQUE_PRESENTE]] as const) {
    const draft = applyOp(film(), { type: "musicChoice", intention });
    const waiting = requestMusic(draft);
    const input = JSON.parse(musicRequestInput(draft, { kind: "music", document: "music" }));
    assert.equal(input.genre, "Suspense");
    assert.equal(input.ton, "Tension retenue");
    assert.match(input.pitch, /Mina/);
    assert.deepEqual(input.resumeSequence, [{ titre: "Le plan", action: "Mina ramasse le plan froissé." }]);
    const written = applyTask(waiting, "music-run", { fr: `${french} La musique commence sur le quai.`, en: `${english} It fades out.` });
    assert.equal(written.documents.music.current?.fr, french);
    assert.equal(written.documents.music.current?.en, english);
    assert.equal(written.documents.music.sources._, musicSource(draft));
    assert.equal(musicStepProblem(written), null);
    const production = musicForProduction(written.documents.music.current);
    assert.deepEqual(production.brief, { musique: english });
    const brief = briefFromDraft(validateDocument(written, "music"), { nom: "Encre", clause: "ink wash" });
    assert.equal(brief.contenu.musique, english);
    assert.equal(brief.statuts.musique, "fourni");
    assert.deepEqual(production.design, { musique: { intention } });
    assert.equal(sectionMusique("N/A", production.brief.musique, intention), `${english} ${continuity}`);
  }
});

test("music edits, model revisions and swaps keep the score and its source together", () => {
  const chosen = applyOp(film(), { type: "musicChoice", intention: "presente" });
  const first = applyTask(requestMusic(chosen), "music-run", direction);
  const changed = applyOp(applyOp(first, { type: "musicEdit", patch: { fr: "Violoncelle sec à 100 BPM." } }), { type: "musicEdit", patch: { en: "Dry cello at 100 BPM." } });
  assert.deepEqual(changed.documents.music.previous, first.documents.music.current);
  const request = JSON.parse(musicRequestInput(changed, { kind: "musicRevision", document: "music", change: " Ralentis. " }));
  assert.equal(request.retouche, "Ralentis.");
  assert.equal(request.directionActuelle.en, "Dry cello at 100 BPM.");
  const revised = applyTask(requestMusic(changed, "musicRevision"), "music-run", { fr: "Violoncelle sec à 72 BPM.", en: "Dry cello at 72 BPM." });
  const reverted = applyOp(readDraft(revised), { type: "musicRevert" });
  assert.deepEqual(reverted.documents.music.current, changed.documents.music.current);
  assert.equal(reverted.documents.music.sources._, reverted.documents.music.current?.source);
  const silent = applyOp(reverted, { type: "musicChoice", intention: "aucune" });
  assert.equal(silent.documents.music.current?.fr, "");
  assert.equal(silent.documents.music.current?.en, "");
  assert.deepEqual(applyOp(silent, { type: "musicRevert" }).documents.music.current, reverted.documents.music.current);
});

test("renaming a character preserves an up-to-date music source", () => {
  const chosen = applyOp(film(), { type: "musicChoice", intention: "presente" });
  const written = applyTask(requestMusic(chosen), "music-run", direction);
  const renamed = renameInDraft(written, [{ from: "Mina", to: "Nina" }]);
  assert.notEqual(musicSource(renamed), musicSource(written));
  assert.equal(renamed.documents.music.current?.source, musicSource(renamed));
  assert.equal(renamed.documents.music.sources._, musicSource(renamed));
});

test("an arriving proposal cannot restore music after the author chooses none", () => {
  const waiting = requestMusic(applyOp(film(), { type: "musicChoice", intention: "discrete" }));
  const silent = applyOp(waiting, { type: "musicChoice", intention: "aucune" });
  const finished = applyTask(silent, "music-run", direction);
  assert.deepEqual(finished.documents.music.current, silent.documents.music.current);
  assert.deepEqual(finished.discarded, ["music-run"]);
  assert.deepEqual(finished.tasks, {});
});

test("manual music requires a direction in both languages and keeps compiler cues out", () => {
  const chosen = applyOp(film(), { type: "musicChoice", intention: "discrete" });
  const onlyFrench = applyOp(chosen, { type: "musicEdit", patch: { fr: french } });
  assert.match(musicStepProblem(onlyFrench) ?? "", /anglais/);
  const withCue = applyOp(onlyFrench, { type: "musicEdit", patch: { en: `${english} It fades out.` } });
  assert.match(musicStepProblem(withCue) ?? "", /commence/);
  const corrected = applyOp(withCue, { type: "musicEdit", patch: { en: english } });
  assert.equal(musicStepProblem(corrected), null);
});

test("draft review reuses the screenplay order and stores flags only, without modifying the sequence", () => {
  const draft = validateDocument(applyOp(film(), { type: "musicChoice", intention: "aucune" }), "music");
  const input = reviewContext(draft)!;
  assert.equal(input.mode, "signalements_seuls");
  assert.equal(input.episode.titre, "Dernier quai");
  assert.equal(input.plans[0]?.plan, "P01");
  assert.equal(input.plans[0]?.liaison, "coupe");
  assert.match(input.plans[0]!.description, /Mina ramasse le plan/);
  assert.equal(reviewPieceLabels(draft).P01, "Morceau 1 · Le plan");
  assert.match(reviewCodeFindings(draft).join(" "), /Durée totale/);
  assert.match(reviewCodeFindings(draft).join(" "), /Décor manquant/);
  const source = reviewSource(draft);
  const waiting = startTask(draft, "review", { runUuid: "review-run", kind: "review", since: 0, base: source });
  const result = {
    constats: [{ critere: "physique", plans: ["P01", "P01", "inconnu"], probleme: "La position de Mina est ambiguë." }],
    corrections: [{ type: "couper_plan", plan: "P01" }],
    notes: "Réécrire la scène.",
  };
  const check = controleurPourSkill("relecture-scenario", input)!;
  assert.equal(check(result).length, 2);
  assert.deepEqual(check({ constats: [{ plans: ["P01"] }], corrections: [] }), []);
  const reviewed = applyTask(waiting, "review-run", result);
  assert.equal(reviewed.documents.sequence, draft.documents.sequence);
  assert.deepEqual(readDraft(reviewed).documents.review.current?.model, { source, flags: [{ handles: ["P01"], message: "La position de Mina est ambiguë." }] });
  const changed = applyOp(waiting, { type: "sequenceEdit", edit: { kind: "action", action: "action1", text: "Mina froisse le plan qu'elle tenait." } });
  assert.notEqual(reviewSource(changed), source);
  const stale = applyTask(changed, "review-run", result);
  assert.deepEqual(stale.discarded, ["review-run"]);
  assert.equal(stale.documents.review.current, null);
});

test("a clapped form keeps the warnings stored before model review existed", () => {
  const draft = readDraft({ documents: { review: { current: { clappedAt: "2026-12-03T15:00:00.000Z", warnings: ["Décor manquant."] } } } });
  assert.deepEqual(draft.documents.review.current, { clappedAt: "2026-12-03T15:00:00.000Z", warnings: ["Décor manquant."] });
});
