import assert from "node:assert/strict";
import test from "node:test";
import { confirmMemoryRelease } from "./release";

test("ComfyUI release waits for both text graphs to complete in order", async () => {
  const steps: string[] = [];
  const markers: string[] = [];
  let polls = 0;
  const request: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    steps.push(path);
    if (path === "/free") {
      assert.deepEqual(JSON.parse(String(init?.body)), { unload_models: true, free_memory: true });
      return Response.json({});
    }
    if (path === "/prompt") {
      const { prompt } = JSON.parse(String(init?.body));
      assert.equal(prompt["1"].class_type, "PrimitiveString");
      assert.deepEqual(prompt["2"], { class_type: "PreviewAny", inputs: { source: ["1", 0] } });
      markers.push(prompt["1"].inputs.value);
      return Response.json({ prompt_id: String(markers.length) });
    }
    const id = path.split("/").at(-1)!;
    if (++polls === 1) return Response.json({});
    return Response.json({ [id]: { status: { completed: true, status_str: "success" }, outputs: { "2": { text: [markers[Number(id) - 1]] } } } });
  };
  assert.equal(await confirmMemoryRelease("http://comfy.invalid", AbortSignal.timeout(1000), request, 0), true);
  assert.deepEqual(steps, ["/free", "/prompt", "/history/1", "/history/1", "/prompt", "/history/2"]);
  assert.notEqual(markers[0], markers[1]);
});

test("ComfyUI release rejects incomplete and aborted confirmations", async () => {
  const request: typeof fetch = async (input) => {
    const path = new URL(String(input)).pathname;
    if (path === "/prompt") return Response.json({ prompt_id: "1" });
    if (path === "/history/1") return Response.json({ "1": { status: { completed: false, status_str: "error" } } });
    return Response.json({});
  };
  assert.equal(await confirmMemoryRelease("http://comfy.invalid", AbortSignal.timeout(1000), request, 0), false);
  const controller = new AbortController();
  const aborting: typeof fetch = async () => {
    controller.abort();
    return Response.json({});
  };
  assert.equal(await confirmMemoryRelease("http://comfy.invalid", controller.signal, aborting, 0), false);
});

test("ComfyUI release removes its waiting marker when it gives up", async () => {
  const controller = new AbortController();
  let removed: unknown;
  const request: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    if (path === "/prompt") return Response.json({ prompt_id: "7" });
    if (path === "/queue") removed = JSON.parse(String(init?.body));
    if (path.startsWith("/history/")) controller.abort();
    return Response.json({});
  };
  assert.equal(await confirmMemoryRelease("http://comfy.invalid", controller.signal, request, 0), false);
  assert.deepEqual(removed, { delete: ["7"] });
});

test("ComfyUI release is not confirmed while a render left by a restarted worker still draws", async () => {
  // ComfyUI runs one prompt at a time, in order: the markers wait behind the render.
  let rendering = 3;
  const markers: string[] = [];
  const request: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    if (path === "/prompt") {
      markers.push(JSON.parse(String(init?.body)).prompt["1"].inputs.value);
      return Response.json({ prompt_id: String(markers.length) });
    }
    if (path === "/free") return Response.json({});
    if (rendering > 0) {
      rendering--;
      return Response.json({});
    }
    const id = path.split("/").at(-1)!;
    return Response.json({ [id]: { status: { completed: true, status_str: "success" }, outputs: { "2": { text: [markers[Number(id) - 1]] } } } });
  };
  assert.equal(await confirmMemoryRelease("http://comfy.invalid", AbortSignal.timeout(1000), request, 0), true);
  assert.equal(rendering, 0);
});
