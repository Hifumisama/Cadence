import assert from "node:assert/strict";
import { test } from "node:test";
import { groupByMoment, momentNumber, newSceneReason, sceneHeading, sceneMoments, writingMoments } from "./moments";

const BRIEF = ["Elle sème la graine.", "La graine luit (temps fort).", "Elle découvre le jardin."];
const plan = (id: number, moment: string | null) => ({ id, moment });

test("momentNumber : la position dans le brief, sans la marque de temps fort ni la ponctuation finale", () => {
  assert.equal(momentNumber("La graine luit", BRIEF), 2);
  assert.equal(momentNumber("Un moment disparu.", BRIEF), null);
});

test("writingMoments : ceux de la scène (réécrits comme au brief), sinon ceux du brief", () => {
  const briefExtrait = { moments: BRIEF };
  assert.deepEqual(writingMoments({ briefExtrait }), ["Elle sème la graine.", "La graine luit.", "Elle découvre le jardin."]);
  assert.deepEqual(writingMoments({ briefExtrait, scene: { moments: ["la graine luit (temps fort)"] } }), ["La graine luit."]);
  assert.deepEqual(writingMoments({ briefExtrait, scene: {} }), []);
  assert.deepEqual(writingMoments(null), []);
});

test("groupByMoment : moment, ajouté à la main, puis le même moment « suite »", () => {
  const plans = [plan(1, "Elle sème la graine."), plan(2, "Elle sème la graine."), plan(3, null), plan(4, "Elle sème la graine."), plan(5, "Un moment disparu.")];
  const groups = groupByMoment(plans, BRIEF, true);
  assert.deepEqual(
    groups.map((g) => [g.kind, g.plans.map((p) => p.id), g.kind === "moment" ? [g.number, g.continued] : null]),
    [
      ["moment", [1, 2], [1, false]],
      ["added", [3], null],
      ["moment", [4], [1, true]],
      ["moment", [5], [null, false]],
    ],
  );
});

test("groupByMoment : un film sans moments reste à plat", () => {
  assert.deepEqual(groupByMoment([plan(1, null), plan(2, null)], BRIEF, false), [{ kind: "flat", plans: [plan(1, null), plan(2, null)] }]);
  assert.deepEqual(groupByMoment([], BRIEF, false), []);
});

test("sceneMoments : les moments déjà montrés par la scène, dans l'ordre du brief", () => {
  assert.deepEqual(sceneMoments([plan(1, "Elle découvre le jardin."), plan(2, null), plan(3, "Elle sème la graine."), plan(4, "Disparu")], BRIEF), [
    { number: 1, text: "Elle sème la graine." },
    { number: 3, text: "Elle découvre le jardin." },
  ]);
});

test("sceneHeading et newSceneReason", () => {
  const dusk = { lieu: "EXT. Potager", momentJournee: "Crépuscule" };
  const night = { lieu: "EXT. Potager", momentJournee: "Nuit" };
  const door = { lieu: "EXT. Seuil", momentJournee: "Aube" };
  assert.equal(sceneHeading(night), "EXT. POTAGER, NUIT");
  assert.equal(sceneHeading({ lieu: null, momentJournee: null }), null);
  assert.equal(newSceneReason(dusk, night), "le moment de la journée change (nuit), au même endroit.");
  assert.equal(newSceneReason(night, door), "on change de lieu (EXT. Seuil) et de moment de la journée (aube).");
  assert.equal(newSceneReason(night, { ...door, momentJournee: "Nuit" }), "on change de lieu (EXT. Seuil).");
  assert.equal(newSceneReason(night, night), null);
  assert.equal(newSceneReason(null, night), null);
  assert.equal(newSceneReason({ lieu: null, momentJournee: null }, night), null);
});
