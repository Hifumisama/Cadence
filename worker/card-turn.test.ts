import { test } from "node:test";
import assert from "node:assert/strict";
import { newCardState, takeCard, type Turn } from "./card-turn";
import { VerrouGpu } from "./gpu-lock";

/** A card with its lock; releases and works are written down in order. */
function card(state = { ...newCardState(), mayBeLoaded: { comfyui: false, llm: false } }) {
  let now = 0;
  const lock = new VerrouGpu();
  const steps: string[] = [];
  const release = {
    comfyui: async () => (steps.push("free ComfyUI"), true),
    llm: async () => (steps.push("unload LLM"), { ok: true, detail: "200" }),
  };
  const down = new Set<string>();
  const run = (kind: Turn["kind"], writing: Turn["writing"], name: string, work: () => Promise<void> = async () => {}, upscale = false) =>
    takeCard({ lock, state, kind, id: 1, writing, upscale, release, reachable: async (domain) => !down.has(domain), log: () => {}, record: () => {}, now: () => now }, async () => {
      steps.push(`${name} starts`);
      await work();
      steps.push(`${name} ends`);
    });
  return { state, steps, run, release, down, advance: (ms: number) => { now += ms; } };
}

const gate = () => {
  let open!: () => void;
  const wait = new Promise<void>((r) => (open = r));
  return { open, wait };
};
const tick = () => new Promise((r) => setImmediate(r));

test("card: ordinary writing and images also take separate turns", async () => {
  const { steps, run } = card();
  const first = gate();
  const a = run("llm", null, "llm", () => first.wait);
  const b = run("image", null, "image");
  await tick();
  assert.deepEqual(steps, ["llm starts"]);
  first.open();
  await Promise.all([a, b]);
  assert.deepEqual(steps, ["llm starts", "llm ends", "unload LLM", "image starts", "image ends"]);
});

test("card: while the form's model writes, an image waits; then the text model is unloaded for it", async () => {
  const { steps, run, state } = card({ ...newCardState(), mayBeLoaded: { comfyui: true, llm: false } });
  const writing = gate();
  const a = run("llm", "form", "writing", () => writing.wait);
  const b = run("image", null, "image");
  await tick();
  assert.deepEqual(steps, ["free ComfyUI", "writing starts"]);
  writing.open();
  await Promise.all([a, b]);
  assert.deepEqual(steps, ["free ComfyUI", "writing starts", "writing ends", "unload LLM", "image starts", "image ends"]);
  assert.deepEqual(state.mayBeLoaded, { comfyui: true, llm: false });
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

test("card: an image waits for the earlier form request and swaps before starting", async () => {
  const { steps, run } = card();
  const writing = gate();
  const ordinary = gate();
  const a = run("llm", null, "ordinary", () => ordinary.wait);
  const b = run("llm", "form", "writing", () => writing.wait); // waits for the ordinary call
  const c = run("image", null, "image"); // queued behind the writing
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
  assert.deepEqual(steps, ["free ComfyUI", "installer starts", "installer ends", "unload LLM", "after starts", "after ends"]);
  steps.length = 0;
  await run("video", null, "upscale", async () => {}, true);
  assert.equal(steps[0], "upscale starts");
  await run("llm", null, "next");
  assert.ok(steps.includes("free ComfyUI"));
});

test("card: a compatible form request cannot overtake production waiting on the same GPU", async () => {
  const { steps, run } = card();
  const active = gate();
  const first = run("llm", "form", "first", () => active.wait);
  await tick();
  const video = run("video", null, "video");
  const third = run("llm", "form", "third");
  await tick();
  assert.deepEqual(steps, ["first starts"]);
  active.open();
  await Promise.all([first, video, third]);
  assert.deepEqual(steps, ["first starts", "first ends", "unload LLM", "video starts", "video ends", "free ComfyUI", "third starts", "third ends"]);
});

test("card: failed unload blocks the other domain and can be retried after a delay", async () => {
  const { steps, run, release, state, advance } = card();
  await run("llm", "form", "writing");
  let attempts = 0;
  release.llm = async () => ({ ok: ++attempts > 1, detail: "Déchargement" });
  await assert.rejects(run("image", null, "blocked"), /refusé/);
  assert.equal(state.mayBeLoaded.llm, true);
  await assert.rejects(run("image", null, "early"), /relance/);
  assert.equal(attempts, 1);
  advance(5_001);
  await run("image", null, "retry");
  assert.equal(attempts, 2);
  assert.deepEqual(steps, ["writing starts", "writing ends", "retry starts", "retry ends"]);

  release.comfyui = async () => false;
  await assert.rejects(run("llm", "form", "blocked"), /refusé/);
  assert.equal(state.mayBeLoaded.comfyui, true);
});

test("card: simultaneous writers wait for one required unload", async () => {
  const { steps, run, release } = card(newCardState());
  const pending = gate();
  let requests = 0;
  release.comfyui = async () => {
    requests += 1;
    await pending.wait;
    return true;
  };
  const writes = [run("llm", "form", "first"), run("llm", "form", "second")];
  await tick();
  assert.deepEqual(steps, []);
  assert.equal(requests, 1);
  pending.open();
  await Promise.all(writes);
  assert.equal(steps.length, 4);
});

test("card: a service that does not answer blocks nothing, and is asked again once back", async () => {
  const { steps, run, down, state } = card(newCardState());
  down.add("comfyui");
  await run("llm", "form", "writing");
  assert.deepEqual(steps, ["writing starts", "writing ends"]);
  assert.equal(state.mayBeLoaded.comfyui, true);
  down.clear();
  steps.length = 0;
  await run("llm", "form", "next");
  assert.equal(steps[0], "free ComfyUI");
});

test("card: repeated refusals say for how long, so that the task can fail visibly", async () => {
  const { run, release, advance } = card(newCardState());
  release.llm = async () => ({ ok: false, detail: "404" });
  const blocked = () => run("image", null, "blocked").then(() => -1, (e: { blockedMs: number }) => e.blockedMs);
  assert.equal(await blocked(), 0);
  advance(100_000);
  assert.equal(await blocked(), 100_000);
  advance(100_000);
  assert.equal(await blocked(), 200_000);
  advance(500_000);
  assert.equal(await blocked(), 0);
});
