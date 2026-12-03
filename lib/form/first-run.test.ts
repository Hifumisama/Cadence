import { test } from "node:test";
import assert from "node:assert/strict";
import { controleurPourSkill } from "../llm/checks";
import { keptAdditions } from "./additions";
import { cardFindings, heightOf } from "./cast-checks";
import { SKILL_FORM_CAST, buildCastRequest } from "./cast-request";
import { applyOp, applyPitchTask, emptyDraft, startTask, validateDocument, type PitchResult } from "./draft";

/** The two code defects of the first real run (2026-12-03, .scratch/formulaire-test/test-gpu-01.md), with its own texts. */

const add = (ingredient: string, added: string) => ({ ingredient, added });

test("additions (57): what a rewrite drops but the pitch still says is kept; a rewritten subject is the model's", () => {
  const before = [add("Lieu", "sa forge"), add("Obstacle", "l'épée refuse de s'affûter"), add("Enjeu", "son cœur se fige"), add("Fin", "épée et corps indissociables")];
  const after = [add("Adversaire", "une chasseresse en chair et en os"), add("Deuxième lieu", "la cour de la forge"), add("Fin", "le forgeron est fusionné à l'arme")];
  const pitch = "Dans sa forge, un forgeron aveugle affronte une chasseresse en chair et en os venue lui ravir une épée vivante. L'arme refuse de s'affûter et se bat contre les deux corps. Chaque impact transforme la chair du forgeron en acier. Dans la cour de la forge, il tranch enfin la lame avant que son cœur ne se fige. Il s'effondre, fusionné à l'arme.";
  assert.deepEqual(keptAdditions(before, after, pitch).map((a) => a.ingredient), ["Adversaire", "Deuxième lieu", "Fin", "Lieu", "Obstacle", "Enjeu"]);
});

test("additions (58): conjugated words are recognised; what the pitch no longer says goes", () => {
  const before = [add("Lieu et moment", "un dîner dans une salle feutrée"), add("Enjeu", "renverser les verres sur la table"), add("Fin", "la salle applaudit")];
  const pitch = "Pendant le dîner, dans une salle feutrée, Chloé sert Hugo. Si elle rit aussi, elle renverse les verres sur la table. Le patron éclate soudain de rire.";
  assert.deepEqual(keptAdditions(before, [add("Fin modifiée", "le patron éclate de rire le premier")], pitch).map((a) => a.ingredient), ["Fin modifiée", "Lieu et moment", "Enjeu"]);
});

test("additions: kept through a requested change, not through a new proposal", () => {
  const result = (additions: PitchResult["additions"]): PitchResult => ({ pitch: "Dans sa forge, un forgeron aveugle affûte une épée.", additions, tone: "sec", title: "Lame" });
  let d = applyPitchTask(startTask(emptyDraft(), "pitch", { runUuid: "a", kind: "pitch", since: 0 }), "a", result([add("Lieu", "sa forge")]));
  const asked = (kind: "revision" | "pitch") => applyPitchTask(startTask(d, "pitch", { runUuid: "b", kind, since: 0 }), "b", result([])).documents.pitch.current!.additions;
  assert.deepEqual(asked("revision"), [add("Lieu", "sa forge")]);
  assert.deepEqual(asked("pitch"), []);
});

const CLAIRE = { name: "Claire", role: "la mère, une femme réservée", size: "1 m 68, de taille moyenne", appearance: "manteau beige" };
const ADAM = {
  name: "Adam",
  role: "le fils, un élève inquiet",
  size: "1 m 35, plus petit que sa mère",
  appearance: "t-shirt blanc froissé, veste bleue en coton, sac à dos noir",
  recognisable: "des cendres noires sur le col de sa veste",
};
const ADAM_AFTER = { ...ADAM, size: "1 m 65, une tête de moins que sa mère", appearance: "vieux pull de laine grise, t-shirt blanc froissé, sac à dos noir" };

test("cast (60): a removed garment still cited and a false head of difference are found", () => {
  const found = cardFindings(ADAM_AFTER, [CLAIRE], ADAM.appearance);
  assert.equal(found.length, 2);
  assert.match(found[0]!, /veste/);
  assert.match(found[1]!, /165 cm contre 168 cm pour Claire/);
  assert.deepEqual(cardFindings({ ...ADAM_AFTER, size: "1 m 45, une tête de moins que sa mère", recognisable: "des cendres sur le col de son pull" }, [CLAIRE], ADAM.appearance), []);
  assert.deepEqual(cardFindings(ADAM, [CLAIRE]), []);
});

test("cast: heights are read; a comparison with nobody known says nothing", () => {
  assert.deepEqual(["1 m 65", "1,7 m", "45 cm", "2 m", "haut comme un immeuble", "10 mètres"].map(heightOf), [165, 170, 45, 200, null, null]);
  assert.deepEqual(cardFindings({ name: "A", size: "1 m 65, une tête de moins que les autres" }, [CLAIRE]), []);
  assert.equal(cardFindings({ name: "A", size: "1 m 50, une tête de plus que Claire" }, [CLAIRE]).length, 1);
});

test("cast: the resend is wired, reading the request as it was sent", () => {
  let d = applyOp(emptyDraft(), { type: "pitchEdit", patch: { text: "Une mère dépose son fils à l'école le matin." } });
  d = validateDocument(d, "pitch");
  d = validateDocument(applyOp(d, { type: "style", style: { source: "bibliotheque", styleId: "x" } }), "style");
  for (const [id, fields] of [["c1", CLAIRE], ["c2", ADAM]] as const) {
    d = applyOp(applyOp(d, { type: "cardAdd", document: "cast", id }), { type: "cardEdit", document: "cast", id, patch: fields });
  }
  const request = buildCastRequest(d, { kind: "cardRevision", document: "cast", card: "c2", change: "Il porte le vieux pull de son père." }, {});
  assert.ok(request.ok);
  const control = controleurPourSkill(SKILL_FORM_CAST, [{ role: "user", content: request.input }])!;
  const found = control({ cards: [{ number: 2, ...ADAM_AFTER }], changes: [] });
  assert.equal(found.length, 2);
  assert.match(found[0]!, /^Adam : /);
  assert.deepEqual(control({ cards: [{ number: 2, ...ADAM }], changes: [] }), []);
});
