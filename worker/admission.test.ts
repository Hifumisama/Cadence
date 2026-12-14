import assert from "node:assert/strict";
import { test } from "node:test";
import { apresBascule, apresFin, apresLancement, decider, etatInitial, observer, type EtatAdmission, type ReglagesAdmission } from "./admission";
import type { TacheEnAttente } from "./scheduler";

const R: ReglagesAdmission = { capaciteLlm: 4, graceMs: 3_000, tenueMaxMs: 600_000 };
const t = (genre: TacheEnAttente["genre"], id: number, extra: Partial<TacheEnAttente> = {}): TacheEnAttente => ({ genre, id, createdAt: new Date(id * 1000), ...extra });

/** Reads then decides, as the worker loop does. */
function tour(etat: EtatAdmission, pret: TacheEnAttente[], maintenant: number) {
  const e = observer(etat, pret, maintenant);
  return { e, d: decider(e, pret, maintenant, R) };
}

test("au démarrage, la carte va au domaine de la première tâche (décharge l'autre par prudence)", () => {
  assert.deepEqual(tour(etatInitial(), [t("video", 1), t("llm", 2)], 0).d, { action: "basculer", vers: "llm", motif: "demarrage" });
  assert.deepEqual(tour(etatInitial(), [], 0).d, { action: "attendre", drainage: null });
});

test("le LLM lance jusqu'à 4 appels ensemble ; ComfyUI une tâche à la fois", () => {
  const llm = apresBascule(etatInitial(), "llm");
  const pret = [1, 2, 3, 4, 5].map((i) => t("llm", i));
  const d = tour(llm, pret, 0).d;
  assert.equal(d.action, "lancer");
  assert.deepEqual(d.action === "lancer" && d.taches.map((x) => x.id), [1, 2, 3, 4]);
  let plein = llm;
  for (const x of pret.slice(0, 4)) plein = apresLancement(plein, x);
  assert.deepEqual(tour(plein, [t("llm", 5)], 0).d, { action: "attendre", drainage: null });
  const comfy = apresBascule(etatInitial(), "comfyui");
  const dc = tour(comfy, [t("video", 1), t("image", 2), t("video", 3)], 0).d;
  assert.deepEqual(dc.action === "lancer" && dc.taches.map((x) => x.id), [2], "une image passe avant les vidéos");
});

test("un lot LLM ne bascule pas vers une vidéo qui attend : il se vide d'abord, puis 3 s de grâce", () => {
  let e = apresBascule(etatInitial(), "llm");
  e = apresLancement(e, t("llm", 1));
  // A video arrives while a call runs and another is queued: the LLM keeps the card.
  let r = tour(e, [t("llm", 2), t("video", 9)], 0);
  assert.equal(r.d.action, "lancer");
  e = apresFin(apresLancement(r.e, t("llm", 2)), t("llm", 1));
  e = apresFin(e, t("llm", 2));
  // Nothing left on the LLM side: not yet (grace), then the switch.
  r = tour(e, [t("video", 9)], 10_000);
  assert.deepEqual(r.d, { action: "attendre", drainage: null });
  r = tour(r.e, [t("video", 9)], 12_000);
  assert.deepEqual(r.d, { action: "attendre", drainage: null });
  r = tour(r.e, [t("video", 9)], 13_000);
  assert.deepEqual(r.d, { action: "basculer", vers: "comfyui", motif: "file-vide" });
});

test("une tâche qui arrive pendant la grâce garde la carte au propriétaire", () => {
  let e = apresBascule(etatInitial(), "llm");
  let r = tour(e, [t("video", 9)], 0);
  r = tour(r.e, [t("video", 9), t("llm", 3)], 2_000);
  assert.equal(r.d.action, "lancer");
  e = apresFin(apresLancement(r.e, t("llm", 3)), t("llm", 3));
  r = tour(e, [t("video", 9)], 3_500);
  assert.deepEqual(r.d, { action: "attendre", drainage: null }, "la grâce repart de zéro");
});

test("un tour d'entretien pendant une vidéo : pas de coupure, la vidéo suivante ne part pas, puis bascule", () => {
  let e = apresLancement(apresBascule(etatInitial(), "comfyui"), t("video", 1));
  const pret = [t("video", 2), t("llm", 7, { interactif: true })];
  let r = tour(e, pret, 0);
  assert.deepEqual(r.d, { action: "attendre", drainage: { vers: "llm", motif: "interactif" } });
  e = apresFin(r.e, t("video", 1));
  r = tour(e, pret, 1_000);
  assert.deepEqual(r.d, { action: "basculer", vers: "llm", motif: "interactif" });
  // On the LLM side, the turn goes before the batch of sheets.
  const llm = apresBascule(r.e, "llm");
  const d = tour(llm, [t("llm", 3, { demande: true }), t("llm", 4), t("llm", 7, { interactif: true })], 2_000).d;
  assert.deepEqual(d.action === "lancer" && d.taches[0]!.id, 7);
});

test("une étape de demande ordinaire (toutes les fiches) ne fait pas basculer avant l'heure", () => {
  const e = apresLancement(apresBascule(etatInitial(), "comfyui"), t("video", 1));
  const r = tour(e, [t("video", 2), t("llm", 5, { demande: true })], 0);
  assert.deepEqual(r.d, { action: "attendre", drainage: null });
});

test("plafond de tenue : après 10 min d'attente de l'autre côté, le propriétaire passe la main", () => {
  let e = apresBascule(etatInitial(), "comfyui");
  e = apresLancement(e, t("video", 1));
  const pret = [t("video", 2), t("video", 3), t("llm", 5)];
  let r = tour(e, pret, 0);
  assert.deepEqual(r.d, { action: "attendre", drainage: null });
  r = tour(r.e, pret, 599_000);
  assert.deepEqual(r.d, { action: "attendre", drainage: null });
  r = tour(r.e, pret, 600_000);
  assert.deepEqual(r.d, { action: "attendre", drainage: { vers: "llm", motif: "tenue" } }, "la vidéo en cours finit");
  r = tour(apresFin(r.e, t("video", 1)), pret, 700_000);
  assert.deepEqual(r.d, { action: "basculer", vers: "llm", motif: "tenue" });
  // The new owner serves at least one task before the clock can send the card back.
  const llm = apresBascule(r.e, "llm");
  const d = tour(llm, pret, 700_000).d;
  assert.equal(d.action, "lancer");
});

test("deux côtés interactifs : le propriétaire sert le sien d'abord", () => {
  const e = apresBascule(etatInitial(), "llm");
  const d = tour(e, [t("llm", 1, { interactif: true }), t("image", 2, { interactif: true })], 0).d;
  assert.equal(d.action, "lancer");
});

test("rien de prêt d'un côté indisponible : pas de bascule vers lui", () => {
  const e = apresBascule(etatInitial(), "llm");
  let r = tour(e, [], 0);
  r = tour(r.e, [], 60_000);
  assert.deepEqual(r.d, { action: "attendre", drainage: null });
});
