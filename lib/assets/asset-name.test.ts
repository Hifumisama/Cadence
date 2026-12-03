import { test } from "node:test";
import assert from "node:assert/strict";
import { assetCodeForName, findAssetByName } from "./asset-name";

test("asset name: a readable name gives its usual code, another script a code by rank", () => {
  assert.equal(assetCodeForName("personnage", "Maëlle", 1), "CHAR_maelle");
  assert.equal(assetCodeForName("personnage", "美咲", 1), "CHAR_p1");
  assert.equal(assetCodeForName("personnage", "Анна 2", 3), "CHAR_p3");
  assert.equal(assetCodeForName("decor", "灯台", 2), "DEC_p2");
  assert.equal(assetCodeForName("personnage", "美咲"), "");
  assert.equal(assetCodeForName("personnage", "  ", 1), "");
  assert.equal(assetCodeForName("personnage", "!!!", 1), "");
});

test("asset name: the label wins over the code (a renamed character keeps its asset)", () => {
  const assets = [
    { code: "CHAR_iris", label: "Mia" },
    { code: "CHAR_mia", label: null },
  ];
  assert.equal(findAssetByName("personnage", "MÍA ", assets)?.code, "CHAR_iris", "CHAR_mia holds the code, CHAR_iris the label");
  assert.equal(findAssetByName("personnage", "Iris", assets)?.code, "CHAR_iris", "no label says « Iris »: the code does");
  assert.equal(findAssetByName("personnage", "Léo", assets), null);
});

test("asset name: non-latin names are found by label, else by rank on an unlabelled asset", () => {
  assert.equal(findAssetByName("personnage", "美咲", [{ code: "CHAR_p2", label: "美咲" }], 1)?.code, "CHAR_p2");
  assert.equal(findAssetByName("personnage", "美咲", [{ code: "CHAR_p1" }], 1)?.code, "CHAR_p1");
  assert.equal(findAssetByName("personnage", "美咲", [{ code: "CHAR_p1", label: "葵" }], 1), null);
  assert.equal(findAssetByName("personnage", "が", [{ code: "CHAR_x", label: "か" }]), null);
});

test("asset name: an asset of another type is not read by its label", () => {
  assert.equal(findAssetByName("personnage", "Phare", [{ code: "DEC_tour", label: "Phare", type: "decor" }]), null);
});
