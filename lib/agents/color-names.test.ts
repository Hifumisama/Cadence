import assert from "node:assert/strict";
import { test } from "node:test";
import { colorName } from "./color-names";

test("colorName : le nom français le plus proche, sans hex", () => {
  assert.equal(colorName("#1f2a4a"), "bleu nuit");
  assert.equal(colorName("#212C4D"), "bleu nuit");
  assert.equal(colorName("#000000"), "noir");
  assert.equal(colorName("#ffffff"), "blanc");
  assert.equal(colorName("#ff0000"), "écarlate");
  assert.equal(colorName(""), "");
  assert.equal(colorName("rouge"), "couleur");
});

test("colorName : les teintes de peau et de cheveux de la maquette ont leur nom", () => {
  const skins = ["#f1d9c6", "#e3bf9f", "#c99a76", "#b47c52", "#c8925c", "#8a5a3b", "#5e3a26", "#3b2619"];
  assert.deepEqual(skins.map(colorName), ["chair très claire", "chair claire", "peau mate", "hâlé", "peau dorée", "brun doré", "brun profond", "ébène"]);
  const hair = ["#1d1b20", "#4a2e20", "#6e4a2e", "#a3471f", "#d8b26a", "#8d8d92", "#e8e6e1"];
  assert.deepEqual(hair.map(colorName), ["noir", "brun", "châtain", "roux", "blond", "gris", "blanc"]);
});
