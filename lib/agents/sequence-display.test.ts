import { test } from "node:test";
import assert from "node:assert/strict";
import { buildScenes, buildSequence, formatTime, timeLabel } from "./sequence-display";

const moments = (n: number) => Array.from({ length: n }, (_, i) => `Moment ${i + 1}.`);

test("numérotés dans l'ordre, repères de temps à parts égales de la durée", () => {
  const s = buildSequence({ moments: moments(4), dureeEpisodeSecondes: 40 }, "fourni");
  assert.deepEqual(s.moments.map((m) => [m.number, m.startSeconds, m.endSeconds]), [[1, 0, 10], [2, 10, 20], [3, 20, 30], [4, 30, 40]]);
  assert.equal(timeLabel(s.moments[2]!), "≈ 0:20 – 0:30");
  assert.deepEqual([s.durationSeconds, s.expected, s.missing], [40, 4, 0]);
  assert.deepEqual([s.status, s.statusLabel], ["fourni", "dits par toi"]);
});

test("sans durée connue : pas de repère de temps, rien d'attendu", () => {
  const s = buildSequence({ moments: moments(3) }, "deduit");
  assert.ok(s.moments.every((m) => m.startSeconds === null && m.endSeconds === null && timeLabel(m) === ""));
  assert.deepEqual([s.durationSeconds, s.expected, s.missing], [null, 0, 0]);
  assert.equal(s.statusLabel, "proposés par le scénariste, à valider");
});

test("moins de moments que la durée n'en demande : le manque est compté", () => {
  const s = buildSequence({ moments: moments(5), dureeEpisodeSecondes: 120 }, "delegue");
  assert.deepEqual([s.expected, s.missing, s.statusLabel], [12, 7, "laissés au scénariste"]);
});

test("vide ou malformé : aucun moment, statut absent", () => {
  for (const v of [undefined, "texte", ["", "  ", 3]]) {
    const s = buildSequence({ moments: v }, "fourni");
    assert.deepEqual([s.moments, s.status, s.statusLabel], [[], "absent", ""]);
  }
});

test("formatTime : minutes et secondes", () => {
  assert.equal(formatTime(0), "0:00");
  assert.equal(formatTime(65), "1:05");
  assert.equal(formatTime(599.6), "10:00");
});

test("par scènes : les moments d'une scène portent le numéro de la séquence, un inconnu reste sans numéro", () => {
  const { moments: seq } = buildSequence({ moments: ["Bit saute dans le vide.", "Le dragon apparaît. (temps fort)", "La cage s'ouvre."] }, "fourni");
  const traitement = (moments: string[]) => ({ intention: "i", dureeCibleSecondes: 40, moments });
  const scenes = buildScenes(
    [
      { titre: "L'ascension", traitement: traitement(["bit saute dans le vide", "Le dragon apparait."]) },
      { titre: "Sans traitement", traitement: null },
      { titre: "La sortie", traitement: traitement(["La cage s'ouvre.", "Un moment ajouté. (temps fort)"]) },
    ],
    seq,
  );
  assert.deepEqual(scenes.map((s) => [s.titre, s.intention, s.dureeSecondes]), [["L'ascension", "i", 40], ["La sortie", "i", 40]]);
  assert.deepEqual(scenes.map((s) => s.moments.map((m) => [m.number, m.text, m.strong])), [
    [[1, "Bit saute dans le vide.", false], [2, "Le dragon apparaît.", true]],
    [[3, "La cage s'ouvre.", false], [null, "Un moment ajouté.", true]],
  ]);
  assert.deepEqual(buildScenes([{ titre: "t", traitement: null }], seq), []);
});
