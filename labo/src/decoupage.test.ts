import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDecoupage, linesOf, planClips, type DecoupageInput, type DecoupageOutput } from "./missions/decoupage";

const input: DecoupageInput = {
  cadre: { style: "Photographie.", langue: "French", musique: null },
  scene: {
    titre: "SCÈNE 1",
    texte: "La cabine s'arrête.\nLÉNA : « Pourquoi on s'arrête ? »\nMARC : « On attend. Assieds-toi. »\nElle grimpe.",
    ambiance: "Jour.",
    dureeSecondes: 12,
  },
  identites: [
    { code: "CHAR_lena", nom: "Léna", type: "personnage", description: "veste rouge" },
    { code: "CHAR_marc", nom: "Marc", type: "personnage", description: "combinaison grise" },
    { code: "DEC_in", nom: "la cabine", type: "decor", description: "vitrée" },
    { code: "DEC_toit", nom: "le toit", type: "decor", description: "métal" },
  ],
  profil: { clipMaxSecondes: 10, clipMinSecondes: 4, planMinSecondes: 1.2 },
};

const shot = (over: Partial<DecoupageOutput["plans"][number]>): DecoupageOutput["plans"][number] => ({
  lieu: "DEC_in",
  sujets: ["CHAR_lena"],
  valeur: "plan moyen",
  angle: "à hauteur d'yeux",
  mouvement: "fixe",
  dureeSecondes: 3,
  raccord: "continu",
  action: "a",
  son: "",
  repliques: [],
  ...over,
});

const good: DecoupageOutput = {
  intention: "i",
  plans: [
    shot({ raccord: "ellipse", repliques: [{ locuteur: "CHAR_lena", texte: "Pourquoi on s'arrête ?", langue: "French" }] }),
    shot({ sujets: ["CHAR_marc"], valeur: "gros plan", repliques: [{ locuteur: "CHAR_marc", texte: "On attend. Assieds-toi.", langue: "French" }] }),
    shot({ dureeSecondes: 2 }),
    shot({ lieu: "DEC_toit", raccord: "continu", dureeSecondes: 4 }),
  ],
  sonGlobal: "vent",
};

test("les répliques d'une scène écrite, dans l'ordre", () => {
  assert.deepEqual(linesOf(input.scene.texte), ["Pourquoi on s'arrête ?", "On attend. Assieds-toi."]);
});

test("un découpage conforme n'a ni bloquant ni signal", () => {
  assert.deepEqual(checkDecoupage(good, input), { blocking: [], signals: [] });
});

test("identités, vocabulaire fermé, plan trop long, répliques changées : bloquants nommés", () => {
  const bad: DecoupageOutput = {
    ...good,
    plans: [
      shot({ lieu: "CHAR_lena", valeur: "plan serré", repliques: [{ locuteur: "CHAR_lena", texte: "Pourquoi on s'arrête, hein ?", langue: "French" }] }),
      shot({ sujets: ["CHAR_x"], dureeSecondes: 12, repliques: [{ locuteur: "CHAR_marc", texte: "On attend. Assieds-toi.", langue: "French" }] }),
    ],
  };
  const rules = new Set(checkDecoupage(bad, input).blocking.map((b) => b.split(" : ")[0]));
  assert.deepEqual([...rules].sort(), ["identites-connues", "plan-dans-un-clip", "repliques-mot-pour-mot", "vocabulaire-ferme"]);
});

test("le mouvement commence par un type du lexique, suivi de mots libres", () => {
  const moving = { ...good, plans: [{ ...good.plans[0]!, mouvement: "travelling d'accompagnement, de dos, lent" }, ...good.plans.slice(1)] };
  assert.deepEqual(checkDecoupage(moving, input).blocking, []);
  const vague = { ...good, plans: [{ ...good.plans[0]!, mouvement: "léger suivi latéral" }, ...good.plans.slice(1)] };
  assert.ok(checkDecoupage(vague, input).blocking.some((b) => b.startsWith("vocabulaire-ferme : plan 1, mouvement")));
});

test("un décor visible au fond peut être un sujet ; une identité inventée bloque", () => {
  const withDecor = { ...good, plans: [{ ...good.plans[0]!, sujets: ["CHAR_lena", "DEC_toit"] }, ...good.plans.slice(1)] };
  assert.deepEqual(checkDecoupage(withDecor, input).blocking, []);
  const invented = { ...good, plans: [{ ...good.plans[0]!, sujets: ["OBJ_cle"] }, ...good.plans.slice(1)] };
  assert.ok(checkDecoupage(invented, input).blocking.some((b) => b.includes("OBJ_cle")));
});

test("correction mécanique : les guillemets du scénario autour d'une réplique sont retirés, et nommés", async () => {
  const { repairDecoupage } = await import("./missions/decoupage");
  const quoted = { ...good, plans: [{ ...good.plans[0]!, repliques: [{ locuteur: "CHAR_lena", texte: "« Pourquoi on s'arrête ? »", langue: "French" }] }, ...good.plans.slice(1)] };
  assert.ok(checkDecoupage(quoted, input).blocking.length > 0);
  const { output, repairs } = repairDecoupage(quoted);
  assert.deepEqual(repairs, ["repliques-sans-guillemets"]);
  assert.deepEqual(checkDecoupage(output, input).blocking, []);
  assert.deepEqual(repairDecoupage(good).repairs, []);
});

test("répliques dans le désordre : bloquant ; plan trop court et durée de scène loin de la cible : signaux", () => {
  const swapped = { ...good, plans: [good.plans[1]!, good.plans[0]!, shot({ dureeSecondes: 1 })] };
  const { blocking, signals } = checkDecoupage(swapped, input);
  assert.ok(blocking.some((b) => b.includes("désordre")));
  assert.ok(signals.some((s) => s.startsWith("plan-lisible")));
  assert.ok(signals.some((s) => s.startsWith("duree-de-la-scene")));
});

test("planification : même lieu et même moment dans un clip, nouveau clip au changement de lieu, clip court allongé à 4 s", () => {
  const clips = planClips(input, good);
  assert.deepEqual(clips.map((c) => c.shots), [[0, 1, 2], [3]]);
  const first = clips[0]!.input;
  assert.equal(first.dureeSecondes, 8);
  assert.deepEqual(first.plans.map((p) => [p.debut, p.fin]), [[0, 3], [3, 6], [6, 8]]);
  assert.deepEqual(first.sujets.map((s) => [s.image, s.nom]), [[1, "Léna"], [2, "Marc"], [3, "la cabine"]]);
  assert.equal(first.plans[1]!.repliques[0]!.sujet, 2);
  assert.equal(first.plans[1]!.repliques[0]!.locuteur, "Marc");
  assert.equal(clips[1]!.input.dureeSecondes, 4);
  assert.equal(clips[1]!.input.plans[0]!.fin, 4);
});

test("mise bout à bout d'une scène : chaque clip ramené à la taille du premier, image et son enchaînés dans l'ordre", async () => {
  const { concatArgs } = await import("./p2");
  const args = concatArgs(["a.mp4", "b.mp4"], 832, 480, "out.mp4");
  assert.deepEqual(args.filter((_, k) => args[k - 1] === "-i"), ["a.mp4", "b.mp4"]);
  const graph = args[args.indexOf("-filter_complex") + 1]!;
  assert.ok(graph.includes("[0:v]scale=832:480") && graph.includes("[1:v]scale=832:480"));
  assert.ok(graph.endsWith("[v0][0:a][v1][1:a]concat=n=2:v=1:a=1[v][a]"));
  assert.equal(args.at(-1), "out.mp4");
});

test("une contradiction de la scène nommée par le découpage est un signal, pas un bloquant", () => {
  const { blocking, signals } = checkDecoupage({ ...good, alertes: ["« pose le sac » / « le sac toujours en main »"] }, input);
  assert.deepEqual(blocking, []);
  assert.deepEqual(signals, ["scene-contradictoire : « pose le sac » / « le sac toujours en main »"]);
});

test("planification : un nouveau clip quand le suivant déborderait, ou sur une ellipse", () => {
  const long = { ...good, plans: [shot({ raccord: "ellipse", dureeSecondes: 6 }), shot({ dureeSecondes: 5 }), shot({ raccord: "ellipse", dureeSecondes: 4 })] };
  assert.deepEqual(planClips(input, long).map((c) => c.shots), [[0], [1], [2]]);
});
