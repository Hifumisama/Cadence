import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { serveDuels } from "./duel-server";
import { buildVideoDuels, videoDuelCount, writeVideoDuels, type VideoDuelSpec } from "./video-duel";

const spec = (dir: string): VideoDuelSpec => ({
  name: "duels-p1",
  question: "Laquelle gardes-tu ?",
  pair: ["A", "B"],
  items: ["c1", "c2", "c3", "c4"].map((caseId) => ({ caseId, title: caseId, versions: { A: join(dir, `${caseId}-A.mp4`), B: join(dir, `${caseId}-B.mp4`) } })),
});

test("duels vidéo : côtés équilibrés, noms de fichiers muets, la clé seule dit quel bras est où", () => {
  const { data, key, copies } = buildVideoDuels(spec("x"), () => 0, "lecture");
  const left = Object.values(key.duels).map((d) => d.sides[0]);
  assert.equal(left.filter((a) => a === "A").length, 2, "chaque bras à gauche aussi souvent qu'à droite");
  assert.deepEqual(data.duels[0]!.videos, ["media/d1-1.mp4", "media/d1-2.mp4"]);
  assert.ok(!JSON.stringify(data).includes("-A.mp4") && !JSON.stringify(data).includes("-B.mp4"), "la page ne trahit pas les bras");
  assert.equal(copies.length, 8);
  assert.throws(() => buildVideoDuels({ ...spec("x"), pair: ["A", "A"] }), /deux bras différents/);
});

test("décompte : victoires par bras, égalités, aucune", () => {
  const { key } = buildVideoDuels(spec("x"), () => 0, "lecture");
  const votes = { readingId: "lecture", duels: { d1: { choice: "1" as const }, d2: { choice: "2" as const }, d3: { choice: "equal" as const }, d4: { choice: "none" as const } } };
  const { wins, rows } = videoDuelCount(key, votes, ["A", "B"]);
  assert.equal(rows[0]!.winner, key.duels.d1!.sides[0], "« vidéo 1 » désigne le bras de gauche");
  assert.equal(rows[1]!.winner, key.duels.d2!.sides[1], "« vidéo 2 » désigne le bras de droite");
  assert.equal(wins.A! + wins.B!, 2);
  assert.equal(wins.equal, 1);
  assert.equal(wins.none, 1);
});

test("le serveur sert les copies de la lecture (avec plages d'octets), rien d'autre, puis enregistre les votes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "labo-duel-video-"));
  try {
    for (const c of ["c1", "c2", "c3", "c4"]) for (const a of ["A", "B"]) writeFileSync(join(dir, `${c}-${a}.mp4`), `${c}${a}-0123456789`);
    writeVideoDuels(dir, spec(dir));
    assert.ok(existsSync(join(dir, "duels-p1", "media", "d4-2.mp4")));
    const server = await serveDuels(dir, 0, "duels-p1");
    try {
      const full = await fetch(`${server.url}media/d1-1.mp4`);
      assert.equal(full.status, 200);
      const part = await fetch(`${server.url}media/d1-1.mp4`, { headers: { range: "bytes=0-3" } });
      assert.equal(part.status, 206);
      assert.equal((await part.text()).length, 4);
      assert.equal((await fetch(`${server.url}media/../key.json`)).status, 404);
      const key = JSON.parse(readFileSync(join(dir, "duels-p1", "key.json"), "utf8"));
      const votes = { readingId: key.readingId, duels: Object.fromEntries(Object.keys(key.duels).map((id) => [id, { choice: "equal" }])) };
      const saved = await fetch(`${server.url}votes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(votes) });
      assert.equal(saved.status, 200);
      assert.ok(existsSync(await server.saved));
    } finally {
      server.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
