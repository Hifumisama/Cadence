import { test } from "node:test";
import assert from "node:assert/strict";
import { newCardState, takeCard, type CardState, type Turn } from "./card-turn";
import { VerrouGpu } from "./gpu-lock";

/** A card with its lock; releases and works are written down in order. */
function card(state: CardState = { comfyMayBeLoaded: false, formModelMayBeLoaded: false }) {
  const lock = new VerrouGpu();
  const steps: string[] = [];
  const release = {
    comfyui: async () => (steps.push("free ComfyUI"), true),
    llm: async () => (steps.push("unload LLM"), { ok: true, detail: "200" }),
  };
  const run = (kind: Turn["kind"], writing: Turn["writing"], name: string, work: () => Promise<void> = async () => {}, upscale = false) =>
    takeCard({ lock, state, kind, id: 1, writing, upscale, release, log: () => {}, record: () => {} }, async () => {
      steps.push(`${name} starts`);
      await work();
      steps.push(`${name} ends`);
    });
  return { state, steps, run };
}

const gate = () => {
  let open!: () => void;
  const wait = new Promise<void>((r) => (open = r));
  return { open, wait };
};
const tick = () => new Promise((r) => setImmediate(r));

test("card: ordinary tasks share it, nothing is released", async () => {
  const { steps, run } = card();
  const first = gate();
  const a = run("llm", null, "llm", () => first.wait);
  await run("image", null, "image");
  first.open();
  await a;
  assert.deepEqual(steps, ["llm starts", "image starts", "image ends", "llm ends"]);
});

test("card: while the form's model writes, an image waits; then the text model is unloaded for it", async () => {
  const { steps, run, state } = card({ comfyMayBeLoaded: true, formModelMayBeLoaded: false });
  const writing = gate();
  const a = run("llm", "form", "writing", () => writing.wait);
  const b = run("image", null, "image");
  await tick();
  assert.deepEqual(steps, ["free ComfyUI", "writing starts"]);
  writing.open();
  await Promise.all([a, b]);
  assert.deepEqual(steps, ["free ComfyUI", "writing starts", "writing ends", "unload LLM", "image starts", "image ends"]);
  assert.deepEqual(state, { comfyMayBeLoaded: true, formModelMayBeLoaded: false });
});

test("card: two writings of the form run together; the next one after an image releases ComfyUI again", async () => {
  const { steps, run } = card();
  const first = gate();
  const a = run("llm", "form", "first", () => first.wait);
  await run("llm", "form", "second");
  assert.ok(!steps.includes("first ends"));
  first.open();
  await a;
  await run("image", null, "image");
  steps.length = 0;
  await run("llm", "form", "third");
  assert.deepEqual(steps, ["free ComfyUI", "third starts", "third ends"]);
});

test("card: an image that was waiting for a shared turn still swaps when a form writing went first", async () => {
  const { steps, run } = card();
  const writing = gate();
  const ordinary = gate();
  const a = run("llm", null, "ordinary", () => ordinary.wait);
  const b = run("llm", "form", "writing", () => writing.wait); // waits for the ordinary call
  const c = run("image", null, "image"); // asked to share, queued behind the writing
  await tick();
  ordinary.open();
  await tick();
  writing.open();
  await Promise.all([a, b, c]);
  assert.deepEqual(steps.slice(-3), ["unload LLM", "image starts", "image ends"]);
});

test("card: at startup what is loaded is unknown; the installer releases ComfyUI and keeps the card; the upscale unloads the LLM", async () => {
  const { steps, run } = card(newCardState());
  await run("image", null, "image");
  assert.deepEqual(steps.slice(0, 2), ["unload LLM", "image starts"]);
  steps.length = 0;
  await run("llm", "creation", "installer");
  await run("image", null, "after");
  assert.deepEqual(steps, ["free ComfyUI", "installer starts", "installer ends", "after starts", "after ends"]);
  steps.length = 0;
  await run("video", null, "upscale", async () => {}, true);
  assert.equal(steps[0], "unload LLM");
});
