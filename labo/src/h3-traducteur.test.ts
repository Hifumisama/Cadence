import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTranslation, RULES, shotsOf, timecode, type TranslatorInput, type TranslatorOutput } from "./missions/h3-traducteur";

const input: TranslatorInput = {
  dureeSecondes: 8,
  style: "Animation dessinée.",
  ambiance: "Nuit.",
  sujets: [
    { image: 1, nom: "Léna", type: "personnage", description: "veste rouge" },
    { image: 2, nom: "la cabine", type: "decor", description: "cabine vitrée" },
  ],
  plans: [
    { debut: 0, fin: 4.5, valeur: "plan moyen", angle: "face", mouvement: "fixe", action: "Elle tape sur la vitre.", repliques: [{ locuteur: "LÉNA", sujet: 1, langue: "French", texte: "Pourquoi on s'arrête ?" }] },
    { debut: 4.5, fin: 8, valeur: "gros plan", angle: "face", mouvement: "fixe", action: "Elle se tait.", repliques: [] },
  ],
  sonGlobal: "Vent.",
  musique: null,
};

const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");
const good: TranslatorOutput = {
  subject_definitions: "<Subject 1> is Léna in <Picture 1>, wearing a red jacket.\n<Subject 2> is the cabin in <Picture 2>, a glass cabin.",
  summary: "[reference generation] <Subject 1> knocks on the glass of <Subject 2>.",
  retention_analysis: "<Subject 1> (appears in [Shot 1], [Shot 2]): fully_preserved - red jacket.\n<Subject 2> (appears in [Shot 1]): fully_preserved - glass cabin.",
  detailed_description: `The target video is hand-drawn animation. [Shot 1] A medium shot. <Subject 1> (S1) says, <d>[French] Pourquoi on s'arrête ?</d> ${words(380)} [Shot 2] At 00:04.500, a close-up; she falls silent.`,
  overall_soundscape: "Wind.",
  non_diegetic_music: "N/A",
};

test("une traduction conforme n'a ni bloquant ni signal", () => {
  assert.deepEqual(checkTranslation(good, input), { blocking: [], signals: [] });
});

test("chaque écart au contrat ou au format bloque, avec la règle qui le dit", () => {
  const bad: TranslatorOutput = {
    ...good,
    summary: "<Subject 1> knocks.",
    detailed_description: `Style. [Shot 1] A medium shot. <Subject 1> (S1) says, <d>[French] Pourquoi on s'arrête, hein ?</d> <d>[French] Ouvrez !</d> ${words(380)} [Shot 2] At 00:05.000, a close-up. <Video 1>`,
    non_diegetic_music: "Soft piano.",
  };
  const { blocking } = checkTranslation(bad, input);
  const rules = new Set(blocking.map((b) => b.split(" : ")[0]));
  for (const id of ["type-de-tache", "prises-conservees", "repliques-mot-pour-mot", "musique-du-cadre", "etiquettes-connues"]) assert.ok(rules.has(id), `${id} attendue dans ${blocking.join(" | ")}`);
  assert.ok(blocking.some((b) => b.includes("réplique ajoutée : « Ouvrez")));
});

test("la longueur hors de 350-500 mots n'est qu'un signal : le guide la donne comme indication", () => {
  const { blocking, signals } = checkTranslation({ ...good, detailed_description: good.detailed_description.replace(words(380), "short") }, input);
  assert.deepEqual(blocking, []);
  assert.equal(signals.length, 1);
});

test("toute règle a une catégorie et une source ; aucune n'est une convention d'Open H3 IR par défaut", () => {
  for (const r of RULES) assert.ok(r.source.length > 10, r.id);
  assert.equal(RULES.filter((r) => r.category === "convention_h3ir").length, 0);
});

test("valeur de plan : le terme fermé du lexique, pas un voisin (« plan rapproché » n'est pas un close-up)", () => {
  const near = { ...input, plans: [{ ...input.plans[0]!, valeur: "plan rapproché" }, input.plans[1]!] };
  const asCloseUp = { ...good, detailed_description: good.detailed_description.replace("A medium shot.", "A close-up.") };
  assert.ok(checkTranslation(asCloseUp, near).blocking.some((b) => b.startsWith("valeur-de-plan : [Shot 1]")));
  const right = { ...good, detailed_description: good.detailed_description.replace("A medium shot.", "A medium close-up.") };
  assert.deepEqual(checkTranslation(right, near).blocking, []);
  assert.ok(checkTranslation({ ...good, detailed_description: good.detailed_description.replace("a close-up", "a medium close-up") }, input).blocking.some((b) => b.startsWith("valeur-de-plan : [Shot 2]")));
});

test("prises et horodatages", () => {
  assert.equal(timecode(4.5), "00:04.500");
  assert.equal(timecode(65.25), "01:05.250");
  assert.deepEqual(shotsOf("[Shot 1] a [Shot 2] At 00:06.500, b"), [{ n: 1, time: null }, { n: 2, time: 6.5 }]);
});

test("correction mécanique : les étiquettes sans chevrons sont rétablies, sans toucher celles qui en ont, et chaque correction est nommée", async () => {
  const { repairTranslation } = await import("./missions/h3-traducteur");
  const raw = { ...good, subject_definitions: "Subject 1 is Léna in Picture 1, wearing a red jacket.\n<Subject 2> is the cabin in <Picture 2>, a glass cabin.", retention_analysis: "Subject 1 (appears in [Shot 1], [Shot 2]): fully_preserved - red jacket.\n<Subject 2> (appears in [Shot 1]): fully_preserved - glass cabin." };
  assert.ok(checkTranslation(raw, input).blocking.length > 0);
  const { output, repairs } = repairTranslation(raw);
  assert.deepEqual(repairs, ["etiquettes-entre-chevrons"]);
  assert.equal((output as TranslatorOutput).subject_definitions.split("\n")[1], "<Subject 2> is the cabin in <Picture 2>, a glass cabin.");
  assert.deepEqual(checkTranslation(output, input).blocking, []);
  assert.deepEqual(repairTranslation(good).repairs, []);
});

test("correction mécanique : une réplique écrite sans sa langue la reprend de l'entrée ; une réplique inconnue n'est pas touchée", async () => {
  const { repairTranslation } = await import("./missions/h3-traducteur");
  const raw = { ...good, detailed_description: good.detailed_description.replace("<d>[French] Pourquoi on s'arrête ?</d>", "<d>Pourquoi on s'arrête ?</d> <d>Ouvrez !</d>") };
  const { output, repairs } = repairTranslation(raw, input);
  assert.deepEqual(repairs, ["langue-des-repliques"]);
  const d = (output as TranslatorOutput).detailed_description;
  assert.ok(d.includes("<d>[French] Pourquoi on s'arrête ?</d>") && d.includes("<d>Ouvrez !</d>"));
  assert.deepEqual(repairTranslation(good, input).repairs, []);
  const unbracketed = { ...good, detailed_description: good.detailed_description.replace("<d>[French] Pourquoi", "<d>French Pourquoi") };
  assert.ok((repairTranslation(unbracketed, input).output as TranslatorOutput).detailed_description.includes("<d>[French] Pourquoi on s'arrête ?</d>"));
});
