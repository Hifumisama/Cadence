/** What the screenwriter (`conversation-agent`) receives: its output schema for the answer cards, and where each rule is written
 * (skill, state note, schema). Based on the real outputs of the 2026-12-04 interview. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { controleurPourSkill } from "../llm/checks";
import { chargerSkill } from "../llm/skills";
import { valider } from "../llm/validation";
import { entreeTour } from "./brief-input";
import { normaliserChoix } from "./choice";
import { MESSAGE_VALIDER_SYNOPSIS } from "./chat-synopsis";
import { normaliseSheetCard } from "./sheet-card";
import type { Fiche } from "./sheet";
import lion from "./fixtures/entretien-lion.json";

const skill = chargerSkill("conversation-agent");
const outputs = lion.scenariste as unknown as { trace: number; sortie: Record<string, unknown> }[];
const output = (trace: number) => outputs.find((o) => o.trace === trace)!.sortie;

const turn = (choix: unknown) => ({ reflexion: "r", reponse: "Voilà.", resteADefinir: [], choix });
const DECIDE = { libelle: "Je te laisse décider" };
const PALETTE = {
  question: "La crinière du lion ?",
  multiple: false,
  options: [
    { libelle: "Ambrée et dorée", description: "Des tons solaires", couleurs: [{ nom: "ambre", hex: "#ffbf00" }, { nom: "sienne brûlée", hex: "#a0522d" }], matieres: "poil soyeux" },
    { libelle: "Sombre et terreuse", couleurs: [{ nom: "brun profond", hex: "#3b2418" }, { nom: "ocre", hex: "#cc7722" }] },
    DECIDE,
  ],
};

test("schéma : les sorties réelles de l'entretien restent valides, sauf la palette mal placée (trace 463)", () => {
  // The first output is the opening hook (another skill, without `resteADefinir`).
  const turns = outputs.filter((o) => "resteADefinir" in o.sortie);
  assert.equal(turns.length, outputs.length - 1);
  for (const { trace, sortie } of turns) {
    const v = valider(skill.schema, sortie);
    if (trace !== 463) assert.deepEqual(v, { ok: true }, `trace ${trace}`);
  }
  const v = valider(skill.schema, output(463));
  assert.ok(!v.ok);
  assert.match(v.erreurs.join("\n"), /\/choix : .*« palette »/, "l'erreur nomme le champ : le renvoi automatique peut le corriger");
});

test("schéma : tout choix réel accepté par le schéma est affichable par normaliserChoix", () => {
  const cards = outputs.filter((o) => o.sortie.choix && o.trace !== 463);
  assert.ok(cards.length >= 4);
  for (const { trace, sortie } of cards) assert.ok(normaliserChoix(sortie.choix), `trace ${trace}`);
});

test("schéma : la carte palette valide garde ses couleurs et ses matières jusqu'à l'écran", () => {
  assert.deepEqual(valider(skill.schema, turn(PALETTE)), { ok: true });
  const shown = normaliserChoix(PALETTE)!;
  assert.equal(shown.options[0]!.couleurs?.length, 2);
  assert.equal(shown.options[0]!.matieres, "poil soyeux");
});

test("schéma : les formes que normaliserChoix refuserait en silence sont refusées", () => {
  const refused: unknown[] = [
    { options: [{ libelle: "A" }, DECIDE] },
    { multiple: false, options: [DECIDE] },
    { multiple: false, options: [{ description: "sans libellé" }, DECIDE] },
    { multiple: false, options: [{ libelle: "A", palette: [] }, DECIDE] },
    { multiple: false, options: [{ libelle: "A", couleurs: ["ambre"] }, DECIDE] },
  ];
  for (const c of refused) assert.ok(!valider(skill.schema, turn(c)).ok, JSON.stringify(c));
});

test("schéma : longueur et espaces du libellé sont l'affaire de normaliserChoix, jamais un tour perdu", () => {
  const padded = { multiple: false, options: [{ libelle: `${" ".repeat(60)}Ambrée` }, DECIDE] };
  assert.deepEqual(valider(skill.schema, turn(padded)), { ok: true });
  assert.equal(normaliserChoix(padded)!.options[0]!.libelle, "Ambrée");
  for (const libelle of ["x".repeat(61), "   "]) {
    const bad = { multiple: false, options: [{ libelle }, DECIDE] };
    assert.deepEqual(valider(skill.schema, turn(bad)), { ok: true });
    assert.equal(normaliserChoix(bad), null, "la carte tombe, le texte du tour reste");
  }
  const emptyName = { multiple: false, options: [{ libelle: "A", couleurs: [{ nom: "", hex: "#000000" }] }, DECIDE] };
  assert.deepEqual(valider(skill.schema, turn(emptyName)), { ok: true });
});

test("skill : les exemples de choix suivent l'ordre des propriétés que la grammaire écrit", () => {
  const properties = (skill.schema as { properties: { choix: { required: string[]; properties: Record<string, unknown> } } }).properties.choix;
  const order = Object.keys(properties.properties);
  assert.deepEqual(order.slice(0, properties.required.length), properties.required, "requises d'abord, comme dans la grammaire");
  const examples = [...skill.systeme.matchAll(/`choix`: `([{].*[}])`/g)].map((m) => JSON.parse(m[1]!) as object);
  assert.equal(examples.length, 2);
  for (const e of examples) {
    assert.deepEqual(Object.keys(e), order.filter((k) => k in e));
    assert.deepEqual(valider(skill.schema, turn(e)), { ok: true });
  }
});

test("schéma : ce que le code sait rattraper ne fait pas perdre le tour", () => {
  const tolerated = {
    question: "q".repeat(300),
    multiple: false,
    options: [{ libelle: "A", description: "d".repeat(300), couleurs: [{ nom: "ambre", hex: "ambre" }] }, DECIDE],
  };
  assert.deepEqual(valider(skill.schema, turn(tolerated)), { ok: true });
  assert.ok(normaliserChoix(tolerated));
});

const SHEET = {
  cible: "personnage",
  nom: "Le lion",
  variantes: [1, 2, 3].map((n) => ({
    nature: "creature", resume: `Version ${n}`, nom: "Le lion", palette: [{ role: "corps", nom: "ocre", hex: "#cc7722" }, { role: "yeux", nom: "ambre" }],
    espece: "lion", taille: "haut comme un cheval", corps: "massif", revetement: "pelage", tete: "crinière sombre", accessoires: [], signe: "oreille fendue",
  })),
  conseillee: 1,
  raison: "La plus lisible.",
};

test("schéma : la mini fiche à trois variantes passe, sa forme est gardée par le normaliseur", () => {
  const sortie = { reflexion: "r", reponse: "Voilà.", resteADefinir: [], carteFiche: SHEET };
  assert.deepEqual(valider(skill.schema, sortie), { ok: true });
  assert.equal(normaliseSheetCard(sortie.carteFiche)?.variantes.length, 3);
  assert.deepEqual(controleurPourSkill("conversation-agent", [])!(sortie), []);
  assert.equal(controleurPourSkill("conversation-agent", [])!({ ...sortie, carteFiche: { ...SHEET, variantes: [{ nature: "creature", resume: "r", nom: "L", palette: [] }] } }).length, 1);
  assert.match(skill.systeme, /Mini sheets/);
  assert.ok(skill.systeme.includes("avant la suite, les mini fiches") && skill.systeme.includes("il demande d'autres variantes") && skill.systeme.includes("Mini fiches validées par lui"));
});

const interview = [
  { role: "user" as const, content: "Un lion pris dans un filet, une souris." },
  { role: "assistant" as const, content: "Voilà le synopsis." },
  { role: "user" as const, content: MESSAGE_VALIDER_SYNOPSIS },
];
const sheet = lion.notes.at(-1)!.entree.fiche as unknown as Fiche;
const note = (messages: typeof interview, rappel: Parameters<typeof entreeTour>[2]) => entreeTour(messages, sheet, rappel).at(-1)!.content.split("\n\n[État de l'entretien")[1]!;
const DETAILS = { manques: [], details: ["le décor « La savane » (lumière, matières, palette)"], complete: false };
const NOTHING_LEFT = { manques: [], details: [], complete: false };
/** A big first message asks for three messages at least: with its validation, the user has still hardly spoken. */
const hardlySpoken = [{ role: "user" as const, content: "Un lion pris dans un filet, une souris. ".repeat(30) }, ...interview.slice(1)];
const allNotes = () => [
  note(interview.slice(0, 1), { manques: ["le ton et le genre"], complete: false }),
  note(interview, { manques: ["les moments du film"], complete: false }),
  note(interview, DETAILS),
  note(hardlySpoken, NOTHING_LEFT),
  note(interview, { manques: [], complete: true }),
];

const asking = (text: string) => [...interview, { role: "assistant" as const, content: "Et ensuite ?" }, { role: "user" as const, content: text }];

test("note des détails : un sujet, ses questions groupées, des cartes quand elles aident", () => {
  const details = allNotes()[2]!;
  assert.ok(details.includes("Ton sujet : le premier détail de la liste, ses questions groupées (trois au plus, champ `questions`)"));
  assert.ok(details.includes("une carte `choix` à la place"));
  for (const n of allNotes()) assert.ok(!/UNE question|une seule/i.test(n), n);
});

test("demande explicite : la note ne désigne qu'elle, l'ordre reprend au tour suivant (trace 475)", () => {
  const messages = asking("Tu as des idées ?");
  for (const rappel of [{ manques: ["les moments du film", "la fin"], complete: false }, DETAILS, NOTHING_LEFT, { manques: [], complete: true }]) {
    const n = note(messages, rappel);
    assert.match(n, /ton sujet de ce tour est sa demande/);
    assert.ok(!/PREMIER point|premier détail de la liste|à toi de proposer|étape en cours/.test(n), n);
  }
  assert.match(note(asking("Propose-moi la suite des moments."), { manques: ["les moments du film"], complete: false }), /sa demande.*Les moments sont l'étape en cours/);
  assert.ok(!/sa demande/.test(note(asking("Une savane dorée."), DETAILS)));
  assert.match(skill.systeme, /Their request comes first.+only subject of this turn.+the order resumes on the next turn/);
});

test("fiche notée : « encore jeune » seulement quand l'auteur a à peine parlé", () => {
  assert.ok(note(hardlySpoken, NOTHING_LEFT).includes("tout ce qui se demande est noté, mais l'entretien est encore jeune."));
  const long = note(asking("Tu as des idées ?"), NOTHING_LEFT);
  assert.ok(long.includes("tout ce qui se demande est noté."));
  assert.ok(!long.includes("encore jeune"));
  assert.match(skill.systeme, /one question of substance/);
  assert.ok(!/already announced/.test(skill.systeme));
});

test("moments : la skill exige de garder la fin déjà dite, que la séquence réelle avait perdue (trace 485)", () => {
  assert.match(JSON.stringify(sheet.contenu.arc), /remercie la souris/);
  const moments = (output(485).sequence as { moments: string[] }).moments;
  assert.ok(!moments.some((m) => /remerci/i.test(m)));
  assert.match(skill.systeme, /Keep the ending they already told\*\* \(in the conversation or in the sheet's `arc`\).*a thank-you/);
});

test("une règle à un seul endroit : synopsis, moments et fin d'entretien sont dans la skill, ni dans la note ni dans le schéma", () => {
  const schema = JSON.stringify(skill.schema);
  const elsewhere = `${schema}\n${allNotes().join("\n")}`;
  for (const rule of [/3 (à|to) 5 (phrases|sentences)/i, /(SANS la fin|WITHOUT the ending|Never the ending)/i, /statique|still pose/i, /briefing (est prêt|is ready)/i]) {
    assert.ok(!rule.test(elsewhere), String(rule));
    assert.ok(rule.test(skill.systeme), String(rule));
  }
  assert.equal(skill.systeme.match(/3 to 5 sentences|3 à 5 phrases/g)?.length, 1);
});

test("les marqueurs des notes d'état sont ceux que la skill cite", () => {
  const rules = skill.systeme.split("=== output contract")[0]!;
  const [synopsis, moments, details, young, complete] = allNotes() as [string, string, string, string, string];
  const pairs: [string, string][] = [
    [synopsis, "première étape, le synopsis, pas encore validé"],
    [moments, "Les moments sont l'étape en cours"],
    [moments, "l'histoire se construit dans cet ordre, et voici ce qui reste"],
    [details, "l'essentiel est noté. Détails à préciser, dans cet ordre"],
    [young, "tout ce qui se demande est noté"],
    [young, "l'entretien est encore jeune"],
    [complete, "la fiche est complète et l'utilisateur continue à l'affiner"],
  ];
  for (const [n, marker] of pairs) {
    assert.ok(n.includes(marker), marker);
    assert.ok(rules.includes(marker), marker);
  }
});
