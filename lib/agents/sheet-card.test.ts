import { test } from "node:test";
import assert from "node:assert/strict";
import { normaliseSheetCard } from "./sheet-card";
import { compactValues } from "./sheet-flow";
import type { CreatureVariant, HumanoidVariant, PlaceVariant, SheetDecision } from "./visual-sheet";

const colour = (role: string, nom: string, hex?: string) => ({ role, nom, ...(hex ? { hex } : {}) });
const student = (nom: string, extra: Record<string, unknown> = {}) => ({
  nature: "humanoide",
  resume: `${nom}, la vive`,
  nom,
  age: "19 ans",
  genre: "Femme",
  silhouette: "élancée",
  visage: "ovale",
  cheveux: "très longs, queue haute",
  tenue: { pieces: [{ piece: "jupe fendue", role: "principale" }], matieres: "soie" },
  accessoires: ["ruban"],
  signe: "ruban qui flotte",
  pouvoirs: [],
  palette: [colour("principale", "écarlate", "#b3122e"), colour("cheveux", "bruns", "#4a2e20")],
  ...extra,
});
const card = (variantes: unknown[], extra: Record<string, unknown> = {}) => ({ cible: "personnage", nom: "L'Élève", variantes, ...extra });

test("une carte propre passe telle quelle ; le conseil du modèle (compté à partir de 1) devient un rang à partir de 0", () => {
  const c = normaliseSheetCard(card([student("Kaori"), student("Saya")], { conseillee: 2, raison: "Elle se lit mieux." }))!;
  assert.deepEqual([c.cible, c.nom, c.variantes.length, c.conseillee, c.raison], ["personnage", "L'Élève", 2, 1, "Elle se lit mieux."]);
  assert.deepEqual((c.variantes[0] as HumanoidVariant).palette, [colour("principale", "écarlate", "#b3122e"), colour("cheveux", "bruns", "#4a2e20")]);
});

test("les écarts d'un petit modèle sont rattrapés : genre, rôles, hex, pouvoirs, « aucun »", () => {
  const c = normaliseSheetCard(
    card(
      [
        student("Kaori", {
          nature: "Humain",
          genre: "féminin",
          pouvoirs: ["a", "b", "c", "d"],
          accessoires: "aucun",
          palette: [colour("Principale", "écarlate"), colour("chevelure", "bruns", "4A2E20"), colour("Peau", "hâlée", "pas une couleur"), colour("moustache", "noir", "#000000"), colour("principale", "doublon", "#111111")],
          tenue: { pieces: ["brassière", { piece: "ceinture", role: "Secondaire" }] },
        }),
      ],
      { cible: "Personnage", conseillee: 1 },
    ),
  )!;
  const v = c.variantes[0] as HumanoidVariant;
  assert.equal(v.nature, "humanoide");
  assert.equal(v.genre, "Femme");
  assert.deepEqual(v.pouvoirs, ["a", "b", "c"]);
  assert.deepEqual(v.accessoires, []);
  assert.deepEqual(v.tenue, { pieces: [{ piece: "brassière", role: "principale" }, { piece: "ceinture", role: "secondaire" }], matieres: "" });
  assert.deepEqual(v.palette.map((x) => [x.role, x.nom]), [["principale", "écarlate"], ["cheveux", "bruns"], ["peau", "hâlée"]]);
  for (const x of v.palette) assert.match(x.hex, /^#[0-9a-f]{6}$/);
  assert.equal(v.palette[1]!.hex, "#4a2e20");
  assert.equal(c.conseillee, undefined, "une seule variante : pas de conseil");
});

test("une créature non habillée et un décor", () => {
  const hen = normaliseSheetCard(card([{ nom: "Cocotte", espece: "poule", taille: "tient dans les bras", corps: "ronde, deux pattes", genre: "Femme", palette: [colour("plumage", "roux", "#a3471f"), colour("principale", "doublon")] }]))!.variantes[0] as CreatureVariant;
  assert.equal(hen.nature, "creature");
  assert.deepEqual(hen.tenue.pieces, []);
  assert.deepEqual(hen.palette.map((c) => c.role), ["corps"]);
  const set = normaliseSheetCard({ cible: "décor", nom: "L'arène", variantes: [{ description: "Des dalles suspendues", lumiere: "rasante", moment: "Crépuscule", meteo: "brouillard", palette: [colour("fond", "pourpre", "#6e1f4f")] }] })!;
  const place = set.variantes[0] as PlaceVariant;
  assert.deepEqual([set.cible, place.nature, place.nom, place.moment, place.meteo, place.palette[0]!.role], ["lieu", "lieu", "L'arène", "crepuscule", "brume", "ciel"]);
});

test("une carte inexploitable est jetée ; une variante inexploitable seulement écartée", () => {
  for (const raw of [null, "carte", {}, card([]), card([{ nom: "Vide" }]), card([student("K", { palette: [] })]), { cible: "lieu", nom: "X", variantes: [{ palette: [colour("sol", "ocre")] }] }])
    assert.equal(normaliseSheetCard(raw), null, JSON.stringify(raw));
  const c = normaliseSheetCard(card([{ nom: "Vide" }, student("A"), student("B"), student("C"), student("D")], { conseillee: 3, raison: "B." }))!;
  assert.deepEqual(c.variantes.map((v) => v.nom), ["A", "B", "C"]);
  assert.equal(c.conseillee, 1, "le conseil suit la variante gardée");
});

const validated = normaliseSheetCard(card([student("Kaori", { palette: [colour("principale", "écarlate", "#aa0011"), colour("cheveux", "bruns", "#4a2e20"), colour("peau", "hâlée", "#b47c52")] })]))!.variantes[0]!;
const decision: SheetDecision = { etat: "validee", cible: "personnage", nom: "L'Élève", valeurs: validated };

test("retouche d'une fiche validée : le modèle ne redonne que ce qu'il change, le reste et les teintes validées restent", () => {
  const c = normaliseSheetCard({ cible: "personnage", nom: "Kaori", variantes: [{ nature: "humanoide", cheveux: "courts, dégradés", accessoires: [], palette: [{ role: "principale", nom: "écarlate", hex: "#ff0000" }, { role: "cheveux", nom: "roux", hex: "#a3471f" }] }] }, [decision])!;
  assert.equal(c.nom, "L'Élève", "la fiche garde son nom");
  const v = c.variantes[0] as HumanoidVariant;
  assert.deepEqual([v.nom, v.age, v.cheveux, v.accessoires, v.tenue.matieres], ["Kaori", "19 ans", "courts, dégradés", [], "soie"]);
  assert.deepEqual(v.palette.map((x) => [x.nom, x.hex]), [["écarlate", "#aa0011"], ["roux", "#a3471f"], ["hâlée", "#b47c52"]]);
});

test("la fiche validée vue par le scénariste : compacte, sans hex ni champs vides", () => {
  const t = compactValues(validated);
  assert.ok(!t.includes("#") && !t.includes("pouvoirs") && !t.includes("resume"), t);
  assert.match(t, /"palette":\[\{"role":"principale","nom":"écarlate"\}/);
});
