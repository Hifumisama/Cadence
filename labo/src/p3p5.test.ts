import assert from "node:assert/strict";
import { test } from "node:test";
import type { PlansDataset } from "./export-plans";
import { checkVision } from "./missions/vision";
import { parseChoice, renderRequests } from "./p3p5";

test("vision : une entrée par scène, aux mêmes titres et dans l'ordre", () => {
  const input = { scenes: [{ titre: "La plage" }, { titre: "La falaise" }] };
  const scene = (titre: string) => ({ titre, rythme: "lent", camera: "fixe", son: "vent" });
  const ok = { partiPris: "p", fils: ["f"], scenes: [scene("La plage"), scene("La falaise")] };
  assert.deepEqual(checkVision(ok, input).blocking, []);
  assert.match(checkVision({ ...ok, scenes: [scene("La falaise"), scene("La plage")] }, input).blocking[0]!, /une-entree-par-scene/);
});

test("choix entre répétitions : chaque scène a la sienne", () => {
  assert.deepEqual(parseChoice("264-s1=1,264-s2=2,264-s3=1"), { "264-s1": 1, "264-s2": 2, "264-s3": 1 });
  assert.throws(() => parseChoice("264-s1=1"), /264-s2/);
});

test("rendus du duel final : A suit les « suite » de l'app, B reprend les seeds par rang", () => {
  const plan = (planId: number) => ({
    planId,
    prompt: `prompt ${planId}`,
    seconds: 10,
    link: planId === 1382 || planId === 1383 ? "suite" : "coupe",
    refs: [{ slot: 1, code: "CHAR_x", file: "assets/x.png" }],
    renders: [{ final: false, seed: String(planId), file: `plans/${planId}/r.mp4` }],
  });
  const plans = Array.from({ length: 12 }, (_, k) => plan(1379 + k)) as unknown as PlansDataset["plans"];
  const sections = { subject_definitions: "s", summary: "r", retention_analysis: "k", detailed_description: "d", overall_soundscape: "o", non_diegetic_music: "m" };
  const b = [1, 2, 3].map(() => ({ scene: "264-s1", codes: ["CHAR_x"], dureeSecondes: 5, sections }));
  const requests = renderRequests(plans, "/m", b);
  assert.equal(requests.find((r) => r.id === "264-s2-A-c2")!.previous, "264-s2-A-c1");
  assert.equal(requests.find((r) => r.id === "264-s2-A-c1")!.previous, undefined);
  assert.deepEqual(requests.filter((r) => r.id.startsWith("264-s1-B")).map((r) => r.seed), ["1379", "1380", "1380"]);
  assert.ok(requests.filter((r) => r.id.includes("-B-")).every((r) => r.previous === undefined));
});
