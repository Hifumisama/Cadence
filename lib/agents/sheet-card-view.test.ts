import { test } from "node:test";
import assert from "node:assert/strict";
import * as view from "./sheet-card-view";
import { checkSheetValues } from "./sheet-values";
import type { SheetHistoryMessage } from "./sheet-card-view";
import { sheetOthersMessage, sheetSkipMessage, sheetValidationMessage, type CreatureVariant, type HumanoidVariant, type PlaceVariant, type SheetCard } from "./visual-sheet";

const human: HumanoidVariant = {
  nature: "humanoide", resume: "r", nom: "Kaori", age: "19 ans", genre: "Femme", silhouette: "Élancée", visage: "Ovale", cheveux: "Très longs, queue haute",
  tenue: { pieces: [{ piece: "jupe fendue", role: "principale" }], matieres: "soie" }, accessoires: ["ruban"], signe: "Ruban", pouvoirs: ["Bond"],
  palette: [{ role: "principale", nom: "écarlate", hex: "#b3122e" }, { role: "cheveux", nom: "brun", hex: "#4a2e20" }],
};
const place: PlaceVariant = { nature: "lieu", resume: "r", nom: "Arène céleste", description: "Plateforme au-dessus des nuages", lumiere: "rose", matieres: "marbre", moment: "crepuscule", palette: [] };

const card = (...variantes: SheetCard["variantes"]): SheetCard => ({ cible: "personnage", nom: "L'Élève", variantes });
let clock = 0;
const says = (carteFiche?: SheetCard): SheetHistoryMessage => ({ role: "assistant", content: "…", at: `a${++clock}`, ...(carteFiche ? { carteFiche } : {}) });
const writes = (content = "…"): SheetHistoryMessage => ({ role: "user", content, at: `u${++clock}` });
const validates = (valeurs: HumanoidVariant, nom = "L'Élève"): SheetHistoryMessage => ({ ...writes(sheetValidationMessage(nom)), via: "fiche", validationFiche: { cible: "personnage", nom, valeurs } });
const skips = (nom = "L'Élève"): SheetHistoryMessage => ({ ...writes(sheetSkipMessage(nom)), via: "fiche-plus-tard", ficheEcartee: { cible: "personnage", nom } });
const others = (): SheetHistoryMessage => ({ ...writes(sheetOthersMessage("L'Élève")), via: "fiche-autres" });

const placed = (messages: SheetHistoryMessage[], index: number): view.SheetCardView => {
  const p = view.sheetPlacements(messages).get(index);
  assert.equal(p?.kind, "card", `pas de carte au message ${index}`);
  return (p as Extract<view.SheetPlacement, { kind: "card" }>).view;
};

test("une proposition : carte « proposée » sous son message", () => {
  const v = placed([says(card(human, human, human))], 0);
  assert.equal(v.etat, "proposee");
  assert.equal(v.series.length, 1);
  assert.equal(v.validated, null);
});

test("les séries d'une même fiche forment une seule carte, à la place de la dernière", () => {
  const messages = [says(card(human, human, human)), others(), says({ ...card(human, human, human), nom: "élève" })];
  assert.deepEqual([...view.sheetPlacements(messages).keys()], [2]);
  assert.equal(placed(messages, 2).series.length, 2);
  assert.ok(view.awaitingVariants(messages.slice(0, 2), placed(messages.slice(0, 2), 0)));
  assert.ok(!view.awaitingVariants(messages, placed(messages, 2)));
});

test("validée : la carte reste à sa place avec les valeurs écrites, une revalidation les remplace", () => {
  const messages = [says(card(human, human)), validates(human), says(), validates({ ...human, age: "20 ans" })];
  const v = placed(messages, 0);
  assert.equal(v.etat, "validee");
  assert.equal((v.validated as HumanoidVariant).age, "20 ans");
});

test("« Plus tard » : carte passée", () => {
  assert.equal(placed([says(card(human, human)), skips()], 0).etat, "passee");
});

test("retouche demandée dans le chat : carte rouverte en bas, trace à la place d'origine", () => {
  const short = { ...human, cheveux: "Courts" };
  const messages = [says(card(human, human)), validates(human), says(), writes("cheveux courts"), says(card(short))];
  assert.deepEqual(view.sheetPlacements(messages).get(0), { kind: "trace", nom: "Kaori" });
  const open = placed(messages, 4);
  assert.equal(open.etat, "modification");
  assert.equal(open.validated, human);
  assert.deepEqual([...view.changedFields(open.validated!, open.series[0]!.card.variantes[0]!)], ["cheveux"]);

  const accepted = placed([...messages, validates(short)], 4);
  assert.equal(accepted.etat, "validee");
  assert.equal(accepted.validated, short);

  const refused = [...messages, skips()];
  assert.equal(placed(refused, 4).etat, "validee");
  assert.equal(placed(refused, 4).validated, human);
  assert.ok(view.keptOldVersion(refused, 5));

});

test("une proposition reste ouverte tant qu'elle n'est ni validée ni écartée, même si des messages ont suivi", () => {
  const first = [says(card(human, human)), writes("la première me plaît"), says()];
  assert.equal(placed(first, 0).etat, "proposee");
  assert.equal(placed([...first, skips("Le Maître")], 0).etat, "proposee");
  const change = [says(card(human, human)), validates(human), says(card({ ...human, cheveux: "Courts" })), writes("autre chose"), says()];
  assert.equal(placed(change, 2).etat, "modification");
});

test("une édition commencée avant une décision ou sur une autre proposition ne revient pas", () => {
  const messages = [says(card(human, human)), validates(human)];
  const saved = placed(messages, 0);
  const draft: view.SheetDraft = { edits: {}, modifying: { stamp: saved.stamp, value: human } };
  assert.equal(view.editedValues(placed([...messages, writes(), says()], 0), draft), human);
  assert.equal(view.editedValues(placed([...messages, validates(human)], 0), draft), null);

  const change = [...messages, says(card(human))];
  const open = placed(change, 2);
  assert.equal(view.editedValues(open, draft), null);
  const retouch: view.SheetDraft = { edits: {}, modifying: { stamp: open.stamp, value: human } };
  assert.equal(view.editedValues(placed([...change, skips()], 2), retouch), null);
});

test("champs obligatoires vides : signalés, comme le contrôle de la validation les refuse", () => {
  const hen: CreatureVariant = { ...(view.switchNature(human, "creature") as CreatureVariant), espece: "Poule" };
  const cases: [HumanoidVariant | CreatureVariant | PlaceVariant, view.RequiredField[]][] = [
    [human, []],
    [{ ...human, age: " " }, ["age"]],
    [{ ...human, nom: "Le " , palette: [] }, ["nom", "palette"]],
    [hen, []],
    [{ ...hen, espece: "" }, ["espece"]],
    [{ ...place, palette: human.palette.map((c) => ({ ...c, role: "ciel" as const })).slice(0, 1) }, []],
    [{ ...place, description: "" }, ["description", "palette"]],
  ];
  for (const [variant, missing] of cases) {
    assert.deepEqual(view.missingRequired(variant), missing);
    assert.equal(checkSheetValues(variant.nature === "lieu" ? "lieu" : "personnage", view.cleanVariant(variant)).ok, missing.length === 0);
  }
});

test("« Plus tard » sur une fiche jamais validée n'est pas une ancienne version gardée", () => {
  assert.ok(!view.keptOldVersion([says(card(human, human)), skips()], 1));
});

test("brouillon : une nouvelle série ramène au choix, les retouches restent à leur variante", () => {
  const first = says(card(human, human));
  const one = placed([first], 0);
  const id = view.variantId(first.at, 1);
  const draft: view.SheetDraft = { edits: { [id]: { ...human, age: "30 ans" } }, chosen: { id, seriesCount: 1, advised: false } };
  assert.equal((view.pickedVariant(one, draft)!.value as HumanoidVariant).age, "30 ans");
  const messages = [first, others(), says(card(human, human))];
  const two = placed(messages, 2);
  assert.equal(view.pickedVariant(two, draft), null);
  assert.equal(view.shownSeries(two, draft), 1);
  const back = { ...draft, tab: { series: 0, seriesCount: 2 }, chosen: { id, seriesCount: 2, advised: false } };
  assert.equal(view.shownSeries(two, back), 0);
  assert.equal((view.pickedVariant(two, back)!.value as HumanoidVariant).age, "30 ans");
});

test("advisedIndex : la première variante quand le conseil est absent ou hors bornes", () => {
  assert.equal(view.advisedIndex({ ...card(human, human), conseillee: 1 }), 1);
  assert.equal(view.advisedIndex({ ...card(human, human), conseillee: 5 }), 0);
  assert.equal(view.advisedIndex(card(human)), 0);
});

test("choix rapides sur un texte libre", () => {
  assert.equal(view.toggleChoice("Très longs, queue haute", "Courts", view.HAIR_LENGTHS), "Queue haute, courts");
  assert.equal(view.toggleChoice("Élancée", "Musclée"), "Élancée, musclée");
  assert.equal(view.toggleChoice("Élancée, musclée", "Musclée"), "Élancée");
  assert.ok(view.hasChoice("Élancée, musclée", "Musclée"));
  assert.deepEqual(view.addTag(["a", "b", "c"], "d", 3), ["a", "b", "c"]);
  assert.deepEqual(view.addTag(["a"], " A "), ["a"]);
});

test("changement de nature : l'aller-retour ne perd rien, un animal sans tenue n'a pas la couleur Tenue", () => {
  const creature = view.switchNature(human, "creature") as CreatureVariant;
  assert.equal(creature.nature, "creature");
  assert.equal(view.colorOf(creature, "corps")?.hex, "#4a2e20");
  assert.equal(view.colorOf(creature, "tenue")?.hex, "#b3122e");
  assert.deepEqual(view.switchNature({ ...creature, nom: "Kao" }, "humanoide", human), { ...human, nom: "Kao" });
  const naked = view.undressCreature(creature);
  assert.ok(!view.paletteRoles(naked).includes("tenue"));
  assert.ok(view.paletteRoles(view.addPiece(naked, "gilet")).includes("tenue"));
});

test("setColor : une couleur par rôle, dans l'ordre des rôles", () => {
  const v = view.setColor(human, "peau", "#b47c52");
  assert.deepEqual(v.palette.map((c) => c.role), ["principale", "cheveux", "peau"]);
  assert.ok(view.colorOf(v, "peau")!.nom);
});

test("repère : choisi d'après la fiche, ou imposé", () => {
  assert.equal(view.autoShape(human), "femme");
  assert.equal(view.autoShape({ ...human, genre: "Autre" }), "neutre");
  assert.equal(view.autoShape(place), "celeste");
  assert.equal(view.autoShape({ ...place, nom: "Pavillon des vents" }), "interieur");
  assert.equal(view.autoShape({ ...place, nom: "Le pic", description: "Un sommet sous l'orage, face à la mer" }), "eau");
  assert.equal(view.autoShape({ ...place, nom: "Le pic", description: "Un sommet rocheux" }), "paysage");
  const hen = { ...(view.switchNature(human, "creature") as CreatureVariant), espece: "Poule rousse" };
  assert.equal(view.autoShape(hen), "oiseau");
  assert.equal(view.autoShape({ ...hen, espece: "Dragon" }), "dragon");
  assert.equal(view.autoShape({ ...hen, espece: "Renard" }), "quadrupede");
  assert.equal(view.markerShape({ ...human, repere: "bandes" }), "bandes");
  assert.ok(view.hasLongHair(human));
  assert.ok(!view.hasLongHair({ ...human, cheveux: "Courts, dégradés" }));
  assert.equal(view.markerColors(hen).peau, view.markerColors(hen).corps);
});

test("textes d'une fiche et valeurs envoyées", () => {
  assert.equal(view.fieldText(place, "lumiere"), "Crépuscule · rose");
  assert.equal(view.fieldText({ ...place, meteo: "pluie" }, "lumiere"), "Crépuscule, pluie · rose");
  assert.equal(view.sheetTitle("L'Élève", human), "L'Élève · Kaori, 19 ans");
  assert.equal(view.sheetTitle("L'Arène céleste", place), "Arène céleste");
  const clean = view.cleanVariant({ ...human, nom: " Kaori ", accessoires: ["ruban", "  "], repere: undefined });
  assert.equal(clean.nom, "Kaori");
  assert.deepEqual(clean.accessoires, ["ruban"]);
  assert.ok(!("repere" in clean));
});

test("fiche renommée à la validation : la retouche sous le nouveau nom reste la même fiche", () => {
  const messages = [says(card(human, human)), validates(human), says(), writes("cheveux courts"), says({ ...card({ ...human, cheveux: "Courts" }), nom: "Kaori" })];
  assert.deepEqual(view.sheetPlacements(messages).get(0), { kind: "trace", nom: "Kaori" });
  assert.equal(placed(messages, 4).etat, "modification");
  assert.ok(view.keptOldVersion([...messages, skips("Kaori")], 5));
});
