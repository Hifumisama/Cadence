import assert from "node:assert/strict";
import test from "node:test";
import { calculerAuFilm, type PlanDeLEpisode } from "./appearances";

const plan = (n: number, description: string): PlanDeLEpisode => ({ planId: 100 + n, uuid: `u${n}`, episodeId: 7, position: n, titre: `Plan ${n}`, description });
const amp = { code: "CHAR_amp", label: "Amp" };

const plans = [
  plan(1, "Un vaisseau.\nAmp (voix off) : « Notre bateau est une épave. »"),
  plan(2, "Amp rit.\nAmp : « Moi c'est Amp. »\nElle tire.\nAmp : « À vous les verres ! »"),
  plan(3, "Amp sourit.\nAmp (voix off) : « Retenez ce sourire. »"),
  plan(4, "Naya boit.\nNaya : « Santé. »"),
  plan(5, null as unknown as string),
];

test("la frise dit pour chaque plan : à l'écran, en voix off, absente, avec les répliques du personnage", () => {
  const cases = calculerAuFilm(plans, [{ planId: 102, refId: 9 }, { planId: 103, refId: 10 }, { planId: 103, refId: 11 }], amp, false, new Set([102]));
  assert.deepEqual(cases.map((c) => c.presence), ["voix_off", "ecran", "ecran", "absente", "absente"]);
  assert.deepEqual(cases.map((c) => c.aussiVoixOff), [false, false, true, false, false]);
  assert.equal(cases[0]!.replique, "« Notre bateau est une épave. »");
  assert.equal(cases[1]!.replique, "« Moi c'est Amp. » « À vous les verres ! »");
  assert.equal(cases[3]!.replique, "");
  assert.deepEqual(cases[2]!.refIds, [10, 11]);
  assert.deepEqual(cases.map((c) => c.perime), [false, true, false, false, false]);
  assert.deepEqual(cases.map((c) => c.position), [1, 2, 3, 4, 5]);
});

test("un personnage dont le brief dit « voix off » est en voix off dès qu'il parle, sans le marqueur", () => {
  const cases = calculerAuFilm(plans, [], amp, true, new Set());
  assert.deepEqual(cases.map((c) => c.presence), ["voix_off", "voix_off", "voix_off", "absente", "absente"]);
});

test("un autre locuteur ne compte pas, et un plan sans description est absent", () => {
  const cases = calculerAuFilm(plans, [], { code: "CHAR_naya", label: "Naya" }, false, new Set());
  assert.deepEqual(cases.map((c) => c.presence), ["absente", "absente", "absente", "absente", "absente"]);
  assert.equal(cases[3]!.replique, "« Santé. »");
});
