import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { DemandeLlm, FournisseurLlm } from "../../lib/llm/types";
import { launchMission, missionSummary, planMission, readMissionRun, registerMission, writeMissionDataset, type MissionDataset } from "./mission";

const SKILL = "mission-essai";
const schema = { type: "object", additionalProperties: false, required: ["texte"], properties: { texte: { type: "string" } } };

/** A lab root with one proposal folder, laid out like a production skill. */
function labRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "labo-mission-"));
  const folder = join(root, "proposals", SKILL);
  mkdirSync(join(folder, "assets"), { recursive: true });
  writeFileSync(join(folder, "SKILL.md"), `---\nname: ${SKILL}\ndescription: Mission d'essai.\n---\n\nRends un texte.\n`);
  writeFileSync(join(folder, "assets", "sortie.schema.json"), JSON.stringify(schema));
  return root;
}

const dataset: MissionDataset = { name: "jeu-essai", mission: SKILL, createdAt: "", commit: "abc", source: "test", cases: [{ id: "c1", input: { consigne: "x" } }] };

registerMission({
  skill: SKILL,
  label: "Essai",
  // Blocking when the text is empty (a resend), a signal when it is shouted (recorded only).
  check: (output) => {
    const texte = (output as { texte: string }).texte;
    return { blocking: texte.trim() ? [] : ["texte vide"], signals: texte === texte.toUpperCase() ? ["texte en capitales"] : [] };
  },
});

test("une mission inconnue ou un jeu d'une autre mission sont refusés", () => {
  assert.throws(() => planMission({ mission: "inconnue", dataset: "x", arms: [], repetitions: 1 }, new Date(), () => dataset), /Mission inconnue/);
  assert.throws(() => planMission({ mission: SKILL, dataset: "x", arms: [{ id: "A", label: "A", thinking: false }], repetitions: 1 }, new Date(), () => ({ ...dataset, mission: "autre" })), /fait pour la mission/);
  assert.throws(() => planMission({ mission: SKILL, dataset: "x", arms: [{ id: "A", label: "A", thinking: false }, { id: "A", label: "B", thinking: true }], repetitions: 1 }, new Date(), () => dataset), /même identifiant/);
});

test("un essai de mission : bras alternés, réflexion explicite, renvoi sur bloquant seulement, signaux enregistrés, rien en base", async () => {
  const root = labRoot();
  const runs = join(root, "runs");
  try {
    // Arm A: empty text (blocking) then a shouted text (signal). Arm B: a clean text at once.
    const answers = [JSON.stringify({ texte: "" }), JSON.stringify({ texte: "BONJOUR" }), JSON.stringify({ texte: "Bonjour" })];
    const requests: DemandeLlm[] = [];
    const provider: FournisseurLlm = {
      nom: "factice",
      async generer(request) {
        requests.push(request);
        return { texte: answers.shift()!, usage: { entree: 10, sortie: 5 }, dureeMs: 1000, modele: "m", brut: null };
      },
    };
    const plan = planMission(
      { mission: SKILL, dataset: "jeu-essai", arms: [{ id: "A", label: "sans", thinking: false, temperature: 0.3 }, { id: "B", label: "avec", thinking: true }], repetitions: 1, model: "m" },
      new Date("2026-12-01T10:00:00Z"),
      () => dataset,
    );
    assert.equal(plan.calls, 2);
    const folder = await launchMission(plan, () => {}, provider, runs, root);

    assert.deepEqual(requests[0]!.corps, { chat_template_kwargs: { enable_thinking: false } });
    assert.equal(requests[0]!.temperature, 0.3);
    assert.deepEqual(requests[2]!.corps, { chat_template_kwargs: { enable_thinking: true } });

    const { manifest, records } = readMissionRun(folder);
    assert.match(manifest.arms[0]!.systemHash, /^[0-9a-f]{64}$/);
    assert.deepEqual(readdirSync(join(folder, "calls")).sort(), ["c1__A__r1.json", "c1__B__r1.json"]);
    const a = records.find((r) => r.arm === "A")!;
    assert.equal(a.attempts.length, 2);
    assert.equal(a.resends, 1);
    assert.deepEqual(a.findings, { blocking: [], signals: ["texte en capitales"] });
    const summary = missionSummary(manifest, records);
    assert.equal(summary.find((s) => s.arm === "A")!.signals, 1);
    assert.equal(summary.find((s) => s.arm === "B")!.resends, 0);
    assert.match(readFileSync(join(folder, "arms", "B", "agents", "skills", SKILL, "SKILL.md"), "utf8"), /Rends un texte/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("un jeu de mission ne s'écrase jamais", () => {
  const root = mkdtempSync(join(tmpdir(), "labo-jeu-"));
  try {
    const path = join(root, "jeu.json");
    writeMissionDataset(dataset, path);
    assert.throws(() => writeMissionDataset(dataset, path), /EEXIST/);
    assert.throws(() => writeMissionDataset({ ...dataset, cases: [dataset.cases[0]!, dataset.cases[0]!] }, join(root, "autre.json")), /même identifiant/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
