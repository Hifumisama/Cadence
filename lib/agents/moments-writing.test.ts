import assert from "node:assert/strict";
import { test } from "node:test";
import { depuisScenarioEpisode, depuisScenarioScene } from "./conversion";
import { controlerMoments } from "./screenplay-checks";

const MOMENTS = ["Elle sème.", "La graine luit."];
const plan = (titre: string, moment?: number) => ({ titre, description: "Elle marche.", dureeSecondes: 8, ...(moment ? { moment } : {}) });

test("controlerMoments : chaque moment a un plan, dans l'ordre", () => {
  assert.deepEqual(controlerMoments([plan("a", 1), plan("b", 1), plan("c", 2)], 2), []);
  assert.deepEqual(controlerMoments([plan("a")], 0), []);
  assert.match(controlerMoments([plan("a", 1)], 2).join(" "), /moment 2 : chaque moment/);
  assert.match(controlerMoments([plan("a", 2), plan("b", 1)], 2).join(" "), /suivent l'ordre/);
  assert.match(controlerMoments([plan("a", 3), plan("b")], 2).join(" "), /donne `moment`/);
});

test("scénario d'épisode : le numéro devient le texte du moment, la scène porte son lieu et son moment de la journée", () => {
  const changes = depuisScenarioEpisode(
    {
      episode: { titre: "Film", resume: "" },
      scenes: [{ titre: "Le semis", fonction: "f", lieu: "EXT. POTAGER", momentJournee: "Nuit", plans: [plan("a", 2), plan("b", 9)] }],
      inventions: [],
      notes: "",
    },
    { id: 1, titre: "Film", resume: "", scenes: [], plans: [] },
    { moments: MOMENTS },
  );
  const [scene, a, b] = changes.map((c) => c.apres as Record<string, unknown>);
  assert.deepEqual([scene!.lieu, scene!.momentJournee], ["EXT. POTAGER", "Nuit"]);
  assert.equal(a!.moment, "La graine luit.");
  assert.equal("moment" in b!, false);
});

test("scénario d'une scène déjà créée : elle reçoit son en-tête par une modification qui ne touche à rien d'autre", () => {
  const changes = depuisScenarioScene(
    { lieu: "EXT. SEUIL", momentJournee: "Aube", plans: [plan("a", 1)], inventions: [], notes: "" },
    { id: 1, titre: "Film", resume: "", scenes: [{ id: 7, titre: "Le matin" }], plans: [] },
    { id: 7, titre: "Le matin", fonction: "f", dureeCibleSecondes: 8 },
    { moments: MOMENTS },
  );
  const scene = changes.find((c) => c.cibleType === "scene")!;
  assert.equal(scene.operation, "modifier");
  assert.equal(scene.cibleRef, "7");
  assert.deepEqual(scene.apres, { titre: "Le matin", lieu: "EXT. SEUIL", momentJournee: "Aube" });
  assert.equal((changes.find((c) => c.cibleType === "plan")!.apres as { moment?: string }).moment, "Elle sème.");
});
