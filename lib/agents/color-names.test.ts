import assert from "node:assert/strict";
import { test } from "node:test";
import { colorName } from "./color-names";

test("colorName : le nom français le plus proche, sans hex", () => {
  assert.equal(colorName("#1f2a4a"), "bleu nuit");
  assert.equal(colorName("#212C4D"), "bleu nuit");
  assert.equal(colorName("#000000"), "noir");
  assert.equal(colorName("#ffffff"), "blanc");
  assert.equal(colorName("#b57d53"), "hâlé");
  assert.equal(colorName("#ff0000"), "écarlate");
  assert.equal(colorName(""), "");
  assert.equal(colorName("rouge"), "couleur");
});
