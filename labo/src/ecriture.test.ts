import assert from "node:assert/strict";
import { test } from "node:test";
import { checkEcriture, repairEcriture, type EcritureInput, type EcritureOutput, type Temps } from "./missions/ecriture";

const input: EcritureInput = {
  cadre: { langue: "Français", style: "Pixar", musique: "discrète" },
  film: { titre: "La Dernière Livraison", propos: "p" },
  scene: {
    titre: "L'atelier",
    position: "2 sur 2",
    fonction: "f",
    resume: "r",
    evenements: ["e"],
    ambiance: "soir",
    dureeSecondes: 20,
    texteAuteur: "ANTOINE : « Une signature ici. »\nMADELEINE : « Ouvrez-le d'abord. »",
  },
  entites: [
    { nom: "Antoine", type: "personnage", description: "livreur" },
    { nom: "Madeleine", type: "personnage", description: "horlogère" },
    { nom: "L'atelier", type: "lieu", description: "horloges" },
  ],
  etatsEntree: { calcules: [], narratif: "" },
  voisines: { precedente: "", suivante: "" },
  informations: [
    { fait: "Madeleine est sa grand-mère.", aReveler: true },
    { fait: "Le père est mort.", aReveler: false },
  ],
};

const beat = (over: Partial<Temps>): Temps => ({ titre: "t", lieu: "L'atelier", participants: ["Antoine", "Madeleine"], prose: "p", repliques: [], changementsEtat: [], revele: [], dureeSecondes: 10, ...over });

const good: EcritureOutput = {
  temps: [
    beat({ participants: ["Antoine", "Madeleine", "Le colis"], repliques: [{ locuteur: "Antoine", texte: "Une signature ici.", langue: "French", mode: "ecran" }], changementsEtat: [{ entite: "Le colis", attribut: "tenu_par", valeur: "personne" }] }),
    beat({ repliques: [{ locuteur: "Madeleine", texte: "Ouvrez-le d'abord.", langue: "French", mode: "ecran" }], revele: ["Madeleine est sa grand-mère."] }),
  ],
  nouveauxObjets: [{ nom: "Le colis", description: "ficelé" }],
  etatSortie: "s",
  resume: "r",
  alertes: [],
};

test("une scène conforme : ni bloquant ni signal", () => {
  assert.deepEqual(checkEcriture(good, input), { blocking: [], signals: [] });
});

test("noms inconnus, locuteur hors champ, fait caché révélé, fait à révéler tu, réplique de l'auteur changée : bloquants nommés", () => {
  const bad: EcritureOutput = {
    ...good,
    nouveauxObjets: [],
    temps: [
      beat({ lieu: "La rue", participants: ["Antoine", "Le colis"], repliques: [{ locuteur: "Madeleine", texte: "Une signature ici, hein.", langue: "French", mode: "ecran" }] }),
      beat({ repliques: [{ locuteur: "Madeleine", texte: "Ouvrez-le d'abord.", langue: "French", mode: "ecran" }], revele: ["Le père est mort."] }),
    ],
  };
  const rules = new Set(checkEcriture(bad, input).blocking.map((b) => b.split(" : ")[0]));
  assert.deepEqual([...rules].sort(), ["locuteur-vu", "noms-connus", "repliques-mot-pour-mot", "revelations"]);
});

test("film sans dialogue : une réplique bloque", () => {
  const silent = { ...input, cadre: { ...input.cadre, langue: "Sans dialogue" }, scene: { ...input.scene, texteAuteur: undefined } };
  assert.ok(checkEcriture(good, silent).blocking.some((b) => b.startsWith("sans-dialogue")));
});

test("la consolidation du monde et les alertes de l'auteur de la scène sont des signaux", () => {
  const moved: EcritureOutput = {
    ...good,
    temps: [good.temps[0]!, { ...good.temps[1]!, lieu: "La rue", participants: ["Antoine", "Madeleine", "Le colis"] }],
    alertes: ["« pose le colis » / « le colis en main »"],
  };
  const withStreet = { ...input, entites: [...input.entites, { nom: "La rue", type: "lieu" as const, description: "pluie" }] };
  const { blocking, signals } = checkEcriture(moved, withStreet);
  assert.deepEqual(blocking, []);
  assert.ok(signals.some((s) => s.startsWith("continuite : temps 2 : « Le colis » est vu à « La rue »")));
  assert.ok(signals.some((s) => s.startsWith("scene-contradictoire")));
});

test("correction mécanique : les guillemets autour d'une réplique sont retirés", () => {
  const quoted = { ...good, temps: [{ ...good.temps[0]!, repliques: [{ ...good.temps[0]!.repliques[0]!, texte: "« Une signature ici. »" }] }, good.temps[1]!] };
  const { output, repairs } = repairEcriture(quoted);
  assert.deepEqual(repairs, ["repliques-sans-guillemets"]);
  assert.deepEqual(checkEcriture(output, input).blocking, []);
});

test("correction mécanique : « un personnage tenu par un sac » est inversé, un objet rangé dans un sac n'est pas un changement", () => {
  const bags = { ...good, nouveauxObjets: [...good.nouveauxObjets, { nom: "Le sac", description: "toile" }] };
  const written = {
    ...bags,
    temps: [
      { ...good.temps[0]!, changementsEtat: [{ entite: "Antoine", attribut: "tenu_par", valeur: "Le sac" }, { entite: "Le colis", attribut: "tenu_par", valeur: "Le sac" }] },
      good.temps[1]!,
    ],
  };
  const { output, repairs } = repairEcriture(written, input);
  assert.deepEqual(repairs, ["tenu-par-inverse", "objet-range"]);
  assert.deepEqual((output as EcritureOutput).temps[0]!.changementsEtat, [{ entite: "Le sac", attribut: "tenu_par", valeur: "Antoine" }]);
});

test("un temps sans durée bloque", () => {
  const empty = { ...good, temps: [good.temps[0]!, { ...good.temps[1]!, dureeSecondes: 0 }] };
  assert.ok(checkEcriture(empty, input).blocking.some((b) => b.startsWith("duree-d-un-temps")));
});

test("chaîne : la scène suivante reçoit l'état calculé par le code, l'état narratif, le résumé et les objets déclarés", async () => {
  const { inputOfScene } = await import("./p4");
  const film = {
    id: "f",
    kind: "corpus" as const,
    cadre: input.cadre,
    film: input.film,
    entites: input.entites,
    narratifInitial: "début",
    scenes: [
      { scene: input.scene, informations: [] },
      { scene: { ...input.scene, titre: "Suite", texteAuteur: undefined }, informations: [] },
    ],
    evaluation: { cadre: {}, vision: {} },
  };
  const first = inputOfScene(film, 0, null);
  assert.equal(first.etatsEntree.narratif, "début");
  const second = inputOfScene(film, 1, { input: first, output: good });
  assert.ok(second.entites.some((e) => e.nom === "Le colis" && e.type === "objet"));
  assert.ok(second.etatsEntree.calcules.some((c) => c.entite === "Le colis" && c.attribut === "lieu" && c.valeur === "L'atelier"));
  assert.equal(second.etatsEntree.narratif, "s");
  assert.equal(second.voisines.precedente, "r");
});
