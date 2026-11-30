import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { creerBaseDeTest } from "../../lib/testing/test-db";
import type { PlansDataset } from "./export-plans";

const base = await creerBaseDeTest();
if (base) process.env.DATABASE_URL = base.url;
const skip = base ? false : "aucune base PostgreSQL joignable";
const { db } = base ? await import("../../db") : { db: null as never };
const schema = base ? await import("../../db/schema") : ({} as never);
const { exportPlans } = base ? await import("./export-plans") : ({} as never);

after(async () => {
  await base?.fermer();
  setTimeout(() => process.exit(process.exitCode ?? 0), 50).unref();
});

test("export des plans : fiche assemblée, références avec leur image, rendus avec seed et rendu retenu ; jamais d'écrasement", { skip }, async () => {
  const [p] = await db.insert(schema.projects).values({ nom: "Essai" }).returning();
  const [e] = await db.insert(schema.episodes).values({ projectId: p!.id, numero: 1, titre: "É" }).returning();
  const [s] = await db.insert(schema.scenes).values({ episodeId: e!.id, ordre: 0, titre: "La scène", ambiance: "nuit" }).returning();
  const [plan] = await db
    .insert(schema.plans)
    .values({ projectId: p!.id, episodeId: e!.id, sceneId: s!.id, titre: "Un", description: "Elle court.", dureeMontageSecondes: 8, dureeGenerationSecondes: 8, creativite: "extreme" })
    .returning();
  await db.insert(schema.planPromptSections).values([
    { planId: plan!.id, section: "summary", ordre: 1, contenu: "A run." },
    { planId: plan!.id, section: "subject_definitions", ordre: 0, contenu: "<Subject 1> is <Picture 1>." },
  ]);
  const [a] = await db.insert(schema.assets).values({ projectId: p!.id, code: "CHAR_lea", type: "personnage", description: "Léa", fichier: `${p!.id}/CHAR_lea.png` }).returning();
  await db.insert(schema.planRefs).values({ planId: plan!.id, type: "picture", slot: 1, assetId: a!.id, role: "héroïne" });
  const [job] = await db.insert(schema.jobs).values({ planId: plan!.id, statut: "termine", workflowFichier: "w", seedUtilisee: "42", dureeUtilisee: 8, cheminSortie: `plans/${plan!.id}/r1.mp4`, promptUtilise: "P" }).returning();
  await db.update(schema.plans).set({ renduRetenuId: job!.id });

  const dir = mkdtempSync(join(tmpdir(), "labo-plans-"));
  try {
    const target = join(dir, "jeu.json");
    await exportPlans("jeu", [p!.id], db, target);
    const data = JSON.parse(readFileSync(target, "utf8")) as PlansDataset;
    const frozen = data.plans[0]!;
    assert.equal(data.kind, "plans");
    assert.equal(frozen.id, `${p!.id}-p${plan!.id}`);
    assert.equal(frozen.sceneAmbiance, "nuit");
    assert.equal(frozen.highlight, true);
    assert.match(frozen.prompt, /subject_definitions:\n<Subject 1> is <Picture 1>\./);
    assert.equal(frozen.refs[0]!.code, "CHAR_lea");
    assert.match(frozen.refs[0]!.file!, /CHAR_lea\.png$/);
    assert.deepEqual({ seed: frozen.renders[0]!.seed, kept: frozen.renders[0]!.kept }, { seed: "42", kept: true });
    await assert.rejects(exportPlans("jeu", [p!.id], db, target), /existe déjà/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
