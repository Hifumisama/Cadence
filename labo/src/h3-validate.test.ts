import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { contextOfClip, countFindings, h3Python, measureH3 } from "./h3-validate";
import { REPO_ROOT } from "./files";

const golden = resolve(REPO_ROOT, ".venv-h3ir", "Lib", "site-packages", "h3ir", "golden", "official_ref2va_example.txt");
const skip = existsSync(h3Python()) && existsSync(golden) ? false : "Open H3 IR n'est pas installé (.venv-h3ir)";

test("contexte d'un clip : durée sur la grille, références, répliques attendues", () => {
  const ctx = contextOfClip({ dureeSecondes: 8, pictures: 3, dialogue: ["Viens."] });
  assert.equal(ctx.mode, "ref2va");
  assert.ok(ctx.duration_s! > 7.9 && ctx.duration_s! < 8.3, `durée effective ${ctx.duration_s}`);
  assert.equal(ctx.n_pictures, 3);
  assert.deepEqual(ctx.expected_dialogue, ["Viens."]);
});

test("l'instrument mesure l'exemple officiel de MiniMax sans erreur, et trouve des erreurs dans un texte vide de forme", { skip }, () => {
  // Context of evalloop/controls.py for the official example (4 pictures, 2 videos, 1 audio).
  const [official, broken] = measureH3([
    { id: "officiel", text: readFileSync(golden, "utf8"), ctx: { mode: "ref2va", n_pictures: 4, n_videos: 2, n_audios: 1 } },
    { id: "casse", text: "A woman walks.", ctx: { mode: "ref2va", n_pictures: 1 } },
  ]);
  const counts = countFindings([official!, broken!]);
  assert.ok(official!.tokens > 0);
  // The official example is only exempt from P5 in the package's own controls.
  assert.deepEqual(official!.findings.filter((f) => f.severity === "ERROR" && !f.rule.startsWith("P5")), []);
  assert.ok(counts[1]!.errors > 0, "un texte sans sections ni étiquettes doit être relevé");
});
