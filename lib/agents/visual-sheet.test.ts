import { test } from "node:test";
import assert from "node:assert/strict";
import { sheetDecisions, sheetKey, type PlaceVariant } from "./visual-sheet";

const place: PlaceVariant = { nature: "lieu", resume: "r", nom: "L'Arène", description: "d", lumiere: "l", matieres: "m", moment: "jour", palette: [] };

test("sheetKey: l'article, la casse et les accents ne distinguent pas deux fiches", () => {
  assert.equal(sheetKey("lieu", "L'Arène"), sheetKey("lieu", "arene"));
  assert.notEqual(sheetKey("lieu", "Arène"), sheetKey("personnage", "Arène"));
});

test("sheetDecisions: « Plus tard » n'annule pas une validation, une validation remplace « Plus tard »", () => {
  const skip = { role: "user", ficheEcartee: { cible: "lieu" as const, nom: "Arène" } };
  const valid = { role: "user", validationFiche: { cible: "lieu" as const, nom: "L'Arène", valeurs: place } };
  assert.equal(sheetDecisions([skip]).get("lieu:arene")?.etat, "passee");
  assert.equal(sheetDecisions([skip, valid]).get("lieu:arene")?.etat, "validee");
  assert.equal(sheetDecisions([valid, skip]).get("lieu:arene")?.etat, "validee");
});
