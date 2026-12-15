import assert from "node:assert/strict";
import { test } from "node:test";
import { CREATIVITE_TEMPS_FORT } from "../h3ir/settings";
import { markedMomentNumber } from "../clips/moments";
import { depuisScenarioEpisode, type EpisodeCourant, type SortieScenarioEpisode } from "./conversion";
import { appliquerNotes, lireFiche } from "./sheet";

const MOMENTS = ["Le vaisseau glisse en orbite.", "Amp tire dans le salon.", "Les tentacules jaillissent (temps fort)"];

test("la marque du temps fort survit à une réécriture des moments par les notes", () => {
  const fiche = lireFiche({ contenu: { moments: MOMENTS }, statuts: { moments: "fourni" } });
  const sortie = { modifications: { moments: ["Le vaisseau glisse en orbite, néons clignotants.", "Amp tire en riant dans le salon.", "Les tentacules jaillissent de la planète."] } };
  const apres = appliquerNotes(fiche, sortie, [], [], []);
  assert.deepEqual(apres.contenu.moments, ["Le vaisseau glisse en orbite, néons clignotants.", "Amp tire en riant dans le salon.", "Les tentacules jaillissent de la planète. (temps fort)"]);
});

test("une réécriture qui change le nombre de moments ne garde pas la marque (le rang n'a plus de sens)", () => {
  const fiche = lireFiche({ contenu: { moments: MOMENTS }, statuts: { moments: "fourni" } });
  const apres = appliquerNotes(fiche, { modifications: { moments: ["a", "b", "c", "d"] } }, [], [], []);
  assert.deepEqual(apres.contenu.moments, ["a", "b", "c", "d"]);
});

test("une marque posée par la réécriture elle-même est respectée", () => {
  const fiche = lireFiche({ contenu: { moments: MOMENTS }, statuts: { moments: "fourni" } });
  const apres = appliquerNotes(fiche, { modifications: { moments: ["a", "b (temps fort)", "c"] } }, [], [], []);
  assert.deepEqual(apres.contenu.moments, ["a", "b (temps fort)", "c"]);
});

test("markedMomentNumber : le rang du moment marqué dans le brief, sans scène ou dans la scène", () => {
  assert.equal(markedMomentNumber({ briefExtrait: { moments: MOMENTS } }), 3);
  assert.equal(markedMomentNumber({ briefExtrait: { moments: ["a", "b"] } }), null);
  assert.equal(markedMomentNumber({ briefExtrait: { moments: MOMENTS }, scene: { moments: ["Les tentacules jaillissent", "Amp tire dans le salon."] } }), 1);
});

const ep: EpisodeCourant = { id: 1, titre: "E", resume: "R", scenes: [], plans: [] };
const plan = (titre: string, moment?: number, extra: object = {}) => ({ titre, description: "d", dureeSecondes: 6, ...(moment ? { moment } : {}), ...extra });
const sortie = (plans: ReturnType<typeof plan>[]): SortieScenarioEpisode => ({ episode: { titre: "E", resume: "R" }, scenes: [{ titre: "S", fonction: "f", plans }], inventions: [], notes: "" });
const forts = (s: SortieScenarioEpisode, options = {}, courant = ep) =>
  depuisScenarioEpisode(s, courant, { moments: MOMENTS, ...options })
    .filter((c) => c.cibleType === "plan" && (c.apres as { creativite?: string }).creativite === CREATIVITE_TEMPS_FORT)
    .map((c) => c.libelle);

test("scénario d'épisode : deux plans sur le moment marqué, un seul devient temps fort (le premier)", () => {
  const s = sortie([plan("P1", 1), plan("P2", 3), plan("P3", 3), plan("P4", 2)]);
  assert.deepEqual(forts(s, { momentTempsFort: 3 }), ["Plan · P2"]);
});

test("scénario d'épisode : aucun plan sur le moment marqué, ou aucun moment marqué : pas de temps fort", () => {
  const s = sortie([plan("P1", 1), plan("P4", 2), plan("P5")]);
  assert.deepEqual(forts(s, { momentTempsFort: 3 }), []);
  assert.deepEqual(forts(sortie([plan("P2", 3)]), {}), []);
  assert.deepEqual(forts(sortie([plan("P2", 3)]), { momentTempsFort: null }), []);
});

test("scénario d'épisode : un temps fort déjà posé (par le scénariste, ou à la main sur un plan existant) n'est pas doublé", () => {
  assert.deepEqual(forts(sortie([plan("P1", 3), plan("P2", 3, { tempsFort: true })]), { momentTempsFort: 3 }), ["Plan · P2"]);
  const courant: EpisodeCourant = { ...ep, plans: [{ uuid: "u1", titre: "P0", sceneId: null, creativite: CREATIVITE_TEMPS_FORT }] };
  assert.deepEqual(forts(sortie([plan("P1", 3)]), { momentTempsFort: 3 }, courant), []);
});

test("scénario d'épisode : un plan existant non marqué n'écrit rien sur sa créativité", () => {
  const courant: EpisodeCourant = { ...ep, plans: [{ uuid: "u1", titre: "P1", sceneId: null, creativite: CREATIVITE_TEMPS_FORT }] };
  const bruts = depuisScenarioEpisode(sortie([plan("P1", 1)]), courant, { moments: MOMENTS, momentTempsFort: 3 });
  assert.ok(bruts.every((c) => !("creativite" in (c.apres as object))));
});
