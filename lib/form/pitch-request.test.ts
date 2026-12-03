import { test } from "node:test";
import assert from "node:assert/strict";
import { applyOp, emptyDraft } from "./draft";
import { SKILL_FORM_PITCH, SKILL_PITCH_IDEA, buildPitchRequest } from "./pitch-request";

const context = { randomGenre: "Western" };
const ask = (...args: Parameters<typeof buildPitchRequest>) => {
  const r = buildPitchRequest(...args);
  assert.ok(r.ok);
  return r;
};

test("idea: the typed genre leads, otherwise the drawn one; no style, no music before they are chosen", () => {
  const r = ask(emptyDraft(), { kind: "idea" }, context);
  assert.equal(r.skill, SKILL_PITCH_IDEA);
  assert.equal(r.thinking, false);
  assert.match(r.input, /^Genre et ton : Western\nDurée cible : 2 min/);
  assert.doesNotMatch(r.input, /Style visuel|Musique/);
  assert.match(ask(applyOp(emptyDraft(), { type: "inputs", patch: { genre: "Duel" } }), { kind: "idea" }, context).input, /^Genre et ton : Duel/);
});

test("pitch: needs an idea; hand-typed tone and title are imposed; reasoning follows the choice", () => {
  assert.equal(buildPitchRequest(emptyDraft(), { kind: "pitch" }, context).ok, false);
  let d = applyOp(emptyDraft(), { type: "inputs", patch: { idea: "Un duel sur un toit." } });
  assert.doesNotMatch(ask(d, { kind: "pitch" }, context).input, /imposé|Genre/);
  d = applyOp(d, { type: "pitchEdit", patch: { tone: "sec" } });
  const r = ask(d, { kind: "pitch" }, { ...context, visualStyle: "Encre" });
  assert.equal(r.skill, SKILL_FORM_PITCH);
  assert.equal(r.thinking, true);
  assert.match(r.input, /Ton imposé : sec/);
  assert.match(r.input, /Style visuel : Encre/);
  assert.doesNotMatch(r.input, /Titre imposé/);
});

test("revision: sends the current pitch, tone and title, never reasons, works without an idea", () => {
  assert.equal(buildPitchRequest(emptyDraft(), { kind: "revision", change: "De nuit." }, context).ok, false);
  const d = applyOp(emptyDraft(), { type: "pitchEdit", patch: { text: "Un duel sur un toit gelé à l'aube.", title: "Le toit" } });
  assert.equal(buildPitchRequest(d, { kind: "revision", change: " " }, context).ok, false);
  const r = ask(d, { kind: "revision", change: "De nuit." }, context);
  assert.equal(r.thinking, false);
  assert.match(r.input, /Pitch actuel : Un duel/);
  assert.match(r.input, /Titre actuel : Le toit/);
  assert.match(r.input, /Retouche demandée : De nuit\./);
});
