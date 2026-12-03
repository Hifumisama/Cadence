import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";

/** Free flags are consumed by the ComfyUI executor after it writes a prompt's
 * history and before it takes the next prompt. Two completed text-only
 * prompts bracket that boundary, including when the first wakes an idle queue.
 * See ComfyUI v0.43.2 main.py, prompt_worker. */
export async function confirmMemoryRelease(
  baseUrl: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
  pollMs = 250,
): Promise<boolean> {
  const post = (path: string, body: unknown) => request(`${baseUrl}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  /** The marker prompt still waiting in the queue: removed if the confirmation is given up. */
  let queued: string | null = null;
  const giveUp = async () => {
    if (queued) {
      await request(`${baseUrl}/queue`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ delete: [queued] }), signal: AbortSignal.timeout(3_000) }).catch(() => undefined);
    }
    return false;
  };
  try {
    if (!(await post("free", { unload_models: true, free_memory: true })).ok) return false;
    for (let count = 0; count < 2; count++) {
      const marker = `Cadence ${randomUUID()}`;
      const submitted = await post("prompt", { prompt: {
        "1": { class_type: "PrimitiveString", inputs: { value: marker } },
        "2": { class_type: "PreviewAny", inputs: { source: ["1", 0] } },
      } });
      if (!submitted.ok) return false;
      const { prompt_id: id } = await submitted.json() as { prompt_id?: string };
      if (typeof id !== "string" || !id) return false;
      queued = id;
      while (!signal.aborted) {
        const history = await request(`${baseUrl}/history/${encodeURIComponent(id)}`, { signal });
        if (!history.ok) return giveUp();
        const result = (await history.json())[id];
        if (result) {
          queued = null;
          if (result.status?.completed !== true || result.status?.status_str !== "success" || result.outputs?.["2"]?.text?.[0] !== marker) return false;
          break;
        }
        await wait(pollMs, undefined, { signal });
      }
      if (signal.aborted) return giveUp();
    }
    return true;
  } catch {
    return giveUp();
  }
}
