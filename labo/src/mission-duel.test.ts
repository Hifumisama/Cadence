import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMissionDuels, shownOutput } from "./mission-duel";
import type { MissionManifest, MissionRecord } from "./mission";

const dramaturgie = (propos: string) => ({
  propos,
  enjeux: "Perdre son père une seconde fois.",
  personnages: [{ nom: "Lise", desir: "le revoir", obstacle: "le deuil", arc: "elle accepte" }],
  sequences: [{ titre: "Rencontre", fonction: "f", scenes: [{ titre: "La clairière", lieu: "forêt", resume: "Elle voit le dragon.", dureeSecondes: 60, evenements: ["e"] }] }],
  faitsAReveler: [{ fait: "le dragon est son père", connuDe: ["Lise"], revelation: "La clairière" }],
  inventions: [],
  questions: [],
});

const manifest = { kind: "mission", id: "essai", mission: "dramaturgie", cases: ["c1", "c2"], arms: [] } as unknown as MissionManifest;
const record = (caseId: string, arm: string, output: unknown): MissionRecord =>
  ({ caseId, arm, repetition: 1, startedAt: "", input: { vision: { pitch: "Une petite fille rencontre un dragon." } }, attempts: [], output, findings: null, resends: 0, error: null });

test("une dramaturgie se montre en structure courte : propos, enjeux, personnages, une ligne par scène, révélations", () => {
  const shown = shownOutput("dramaturgie", dramaturgie("Le deuil."));
  assert.deepEqual(shown.map((s) => s.title), ["Propos", "Enjeux", "Personnages", "Rencontre · La clairière (60 s)", "Révélations"]);
  assert.equal(shown.at(-1)!.description, "le dragon est son père → La clairière");
});

test("duels de mission : la page ne dit pas quel bras est où, la clé si ; un cas sans sortie des deux bras est écarté", () => {
  const records = [record("c1", "sans", dramaturgie("A")), record("c1", "avec", dramaturgie("B")), record("c2", "sans", dramaturgie("C"))];
  const { data, key } = buildMissionDuels(manifest, records, ["sans", "avec"], 1, () => 0, "lecture");
  assert.equal(data.duels.length, 1);
  assert.ok(!JSON.stringify(data).includes("sans") && !JSON.stringify(data).includes("avec"));
  assert.deepEqual(new Set(key.duels.d1!.sides), new Set(["sans", "avec"]));
  assert.equal(data.duels[0]!.intention, "Une petite fille rencontre un dragon.");
});
