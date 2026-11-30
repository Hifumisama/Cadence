import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { StubComfyUIClient } from "../../worker/comfyui/stubClient";
import { NODE_IDS_GENERATION } from "../../worker/comfyui/mappingThreeSteps";
import { remoteRefName, renderSession, submissionOf } from "./render";

/** The stub answers like ComfyUI; this one also writes the video and keeps what was sent. */
class RecordingStub extends StubComfyUIClient {
  graphs: Record<string, unknown>[] = [];
  uploads: string[] = [];
  override async uploadRef(...args: unknown[]): Promise<void> {
    const remote = String(args[1]);
    this.uploads.push(remote);
  }
  override async submitGraph(graph?: Record<string, unknown>): Promise<string> {
    this.graphs.push(graph!);
    return super.submitGraph(graph);
  }
  override async fetchOutput(_remote?: string, target?: string): Promise<void> {
    await writeFile(target!, "video");
  }
}

test("submission : 0,4 MP, aperçu sans upscale, références nommées labo_ et empreintées", () => {
  const input = submissionOf({ id: "p1", prompt: "texte", refs: [{ slot: 1, path: "a/hero.png" }, { slot: 2, path: "b/hero.png" }], seed: "42", dureeSecondes: 8 }, "labo_s_p1");
  assert.equal(input.megapixels, 0.4);
  assert.equal(input.activerUpscale, false);
  assert.match(input.refsImage[0]!.nomDistant!, /^labo_[0-9a-f]{10}_hero\.png$/);
  assert.notEqual(input.refsImage[0]!.nomDistant, input.refsImage[1]!.nomDistant, "deux images du même nom ne s'écrasent pas");
  assert.equal(remoteRefName("a/hero.png"), input.refsImage[0]!.nomDistant);
  assert.throws(() => submissionOf({ id: "a b", prompt: "", refs: [], seed: "1", dureeSecondes: 8 }, "x"), /invalide/);
  assert.throws(() => submissionOf({ id: "p", prompt: "", refs: [], seed: "1", dureeSecondes: 30 }, "x"), /durée|Durée|4/);
});

test("session de rendu sur le client factice : graphe de production câblé, fichier écrit, résultats enregistrés, référence absente signalée", async () => {
  const dir = mkdtempSync(join(tmpdir(), "labo-rendu-"));
  try {
    const ref = join(dir, "hero.png");
    writeFileSync(ref, "png");
    const client = new RecordingStub();
    const results = await renderSession(
      client,
      [
        { id: "p1", prompt: "Un plan.", refs: [{ slot: 1, path: ref }], seed: "123", dureeSecondes: 6 },
        { id: "p2", prompt: "Un autre.", refs: [{ slot: 1, path: join(dir, "absente.png") }], seed: "1", dureeSecondes: 6 },
      ],
      join(dir, "sortie"),
      "essai",
      () => {},
    );
    assert.equal(results[0]!.error, null);
    assert.equal(readFileSync(results[0]!.file!, "utf8"), "video");
    assert.match(results[1]!.error!, /introuvable/);
    const graph = client.graphs[0] as Record<string, { inputs: Record<string, unknown> }>;
    assert.equal(graph[NODE_IDS_GENERATION.seed]!.inputs.seed ?? graph[NODE_IDS_GENERATION.seed]!.inputs.noise_seed, 123);
    assert.match(String(graph[NODE_IDS_GENERATION.apercu]!.inputs.filename_prefix), /^labo_essai_p1/);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, "sortie", "renders.json"), "utf8")).length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
