/** What the screenwriter (`conversation-agent`) receives: its output schema for the answer cards, and where each rule is written
 * (skill, state note, schema). Based on the real outputs of the 2026-12-04 interview. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { chargerSkill } from "../llm/skills";
import { valider } from "../llm/validation";
import { entreeTour } from "./brief-input";
import { normaliserChoix } from "./choice";
import { MESSAGE_VALIDER_SYNOPSIS } from "./chat-synopsis";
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
    { multiple: false, options: [{ libelle: "x".repeat(61) }, DECIDE] },
    { multiple: false, options: [{ libelle: "A", palette: [] }, DECIDE] },
    { multiple: false, options: [{ libelle: "A", couleurs: ["ambre"] }, DECIDE] },
  ];
  for (const c of refused) assert.ok(!valider(skill.schema, turn(c)).ok, JSON.stringify(c));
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

const interview = [
  { role: "user" as const, content: "Un lion pris dans un filet, une souris." },
  { role: "assistant" as const, content: "Voilà le synopsis." },
  { role: "user" as const, content: MESSAGE_VALIDER_SYNOPSIS },
];
const sheet = lion.notes.at(-1)!.entree.fiche as unknown as Fiche;
const note = (messages: typeof interview, rappel: Parameters<typeof entreeTour>[2]) => entreeTour(messages, sheet, rappel).at(-1)!.content.split("\n\n[État de l'entretien")[1]!;
const allNotes = () => [
  note(interview.slice(0, 1), { manques: ["le ton et le genre"], complete: false }),
  note(interview, { manques: ["les moments du film"], complete: false }),
  note(interview, { manques: [], details: ["le décor « La savane » (lumière, matières, palette)"], complete: false }),
  note(interview, { manques: [], details: [], complete: false }),
  note(interview, { manques: [], complete: true }),
];

test("note des détails : un sujet, ses questions groupées, des cartes quand elles aident, des directions si on demande des idées", () => {
  const details = allNotes()[2]!;
  assert.match(details, /Ton sujet : le premier détail de la liste, ses questions groupées \(trois au plus, champ `questions`\)/);
  assert.match(details, /une carte `choix` à la place/);
  assert.match(details, /demande des idées, propose des directions concrètes \(pour une apparence ou un lieu : des palettes/);
  for (const n of allNotes()) assert.ok(!/UNE question|une seule\./i.test(n), n);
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
    [young, "tout ce qui se demande est noté, mais l'entretien est encore jeune"],
    [complete, "la fiche est complète et l'utilisateur continue à l'affiner"],
  ];
  for (const [n, marker] of pairs) {
    assert.ok(n.includes(marker), marker);
    assert.ok(rules.includes(marker), marker);
  }
});
