import assert from "node:assert/strict";
import { test } from "node:test";
import { processInterviewNotes } from "../../worker/agents/postProcessing";
import { chargerSkill } from "../llm/skills";
import { fusionnerPartielDansBrouillon } from "./brief";
import { extraitsBrief } from "./context";
import { detailsDuBrief, withoutScreenData } from "./registry";
import { withEntryIds } from "./brief-entry-ids";
import { briefVersFiche, entreeNotes, ficheVersBrief, type Fiche } from "./sheet";
import { decideOthers, decideSkip, decideSkipAll, decideValidation } from "./sheet-actions";
import type { BriefContenu, MessageConversation } from "./types";
import { isOpenProposal, type HumanoidVariant, type SheetCard } from "./visual-sheet";

const lion: HumanoidVariant = {
  nature: "humanoide",
  resume: "Argenté",
  nom: "Lion Argent",
  age: "30 ans",
  genre: "Homme",
  silhouette: "massif",
  visage: "carré",
  cheveux: "crinière",
  tenue: { pieces: [{ piece: "cape", role: "principale" }], matieres: "laine" },
  accessoires: [],
  signe: "",
  pouvoirs: ["Onde de feu"],
  palette: [{ role: "principale", nom: "anthracite", hex: "#4a4e57" }],
  repere: "homme",
};

const card = (nom: string): MessageConversation => ({ role: "assistant", content: "Voici.", at: "", carteFiche: { cible: "personnage", nom, variantes: [lion] } as SheetCard });
const typed = (content: string): MessageConversation => ({ role: "user", content, at: "" });
const empty: Fiche = { contenu: { personnages: [{ nom: "Lion", role: "héros", age: "adulte", apparence: "un lion", reconnaissable: "" }] }, statuts: {} };

function validated(history: MessageConversation[] = [card("Lion")]): { fiche: Fiche; history: MessageConversation[] } {
  const d = decideValidation(history, empty, { cible: "personnage", nom: "Lion", valeurs: lion }, "t");
  assert.ok(d.ok, d.ok ? "" : d.error);
  return { fiche: d.fiche, history: [...history, d.message] };
}

const people = (f: Fiche) => f.contenu.personnages as BriefContenu["personnages"];

test("proposition décidable : la dernière carte d'une fiche ni validée ni écartée, même suivie de messages", () => {
  const followed = [card("Lion"), typed("La première me plaît."), { role: "assistant", content: "Bien.", at: "" } as MessageConversation];
  assert.ok(isOpenProposal(followed, 0));
  assert.ok(decideSkip(followed, { cible: "personnage", nom: "Lion" }, "t").ok);
  assert.ok(decideOthers(followed, "Lion", "t").ok);
  validated(followed);
  assert.ok(!isOpenProposal([...followed, card("Lion")], 0), "une carte plus récente de la même fiche la remplace");
  assert.ok(isOpenProposal([card("Lion"), card("Plage")], 0), "la carte d'une autre fiche ne la ferme pas");
  const done = validated(followed).history;
  assert.ok(!isOpenProposal(done, 0));
  assert.equal(decideOthers(done, "Lion", "t").ok, false);
  assert.equal(decideSkip(done, { cible: "personnage", nom: "Lion Argent" }, "t").ok, false);
  const skipped = [card("Lion"), (decideSkip([card("Lion")], { cible: "personnage", nom: "Lion" }, "t") as { message: MessageConversation }).message];
  assert.equal(decideValidation(skipped, empty, { cible: "personnage", nom: "Lion", valeurs: lion }, "t").ok, false);
  // A change asked in the chat on a validated sheet: same rule, under either name; « Revalider » needs no card.
  const change = [...done, card("Lion Argent"), typed("Hmm.")];
  assert.ok(isOpenProposal(change, done.length));
  assert.ok(decideSkip(change, { cible: "personnage", nom: "Lion Argent" }, "t").ok);
  assert.ok(decideValidation(done, validated(followed).fiche, { cible: "personnage", nom: "Lion", valeurs: lion }, "t").ok);
});

test("une validation survit au passage d'un brief partiel en brouillon", () => {
  const { fiche } = validated();
  const generated = ficheVersBrief(fiche, "T");
  for (const byHand of [[{ nom: "Hyène", role: "rivale", age: "adulte", apparence: "tachetée", reconnaissable: "" }], [{ nom: "Lion Argent", role: "roi", age: "5 ans", apparence: "x", reconnaissable: "", gestuelle: "lente" }]]) {
    const partial = { contenu: { personnages: byHand } as unknown as BriefContenu, statuts: { personnages: "fourni" as const } };
    const draft = fusionnerPartielDansBrouillon(generated, partial);
    const reloaded = briefVersFiche(draft, fiche);
    const kept = people(reloaded).find((p) => p.nom === "Lion Argent")!;
    assert.ok(kept.visuel);
    assert.equal(kept.age, "30 ans");
    assert.equal(kept.tenue!.nuancier![0]!.hex, "#4a4e57");
    assert.equal(reloaded.statuts.personnages, "fourni");
    assert.equal(reloaded.details!["tenue:lion argent"], "fourni");
    assert.equal(people(reloaded).filter((p) => p.nom === "Lion Argent").length, 1);
    if (byHand[0]!.nom === "Lion Argent") assert.deepEqual([kept.role, kept.gestuelle], ["roi", "lente"]);
    else assert.equal(people(reloaded).length, 2);
  }
});

test("notes : deux écritures d'une fiche validée n'en font qu'une, et elle ne se retire pas", () => {
  const { fiche, history } = validated();
  const twice = { modifications: { personnages: [{ nom: "Lion", age: "adulte" }, { nom: "Lion Argent", age: "vieux", gestuelle: "lente" }] } };
  const after = processInterviewNotes(fiche, twice, [...history, typed("Il bouge lentement.")], []).fiche;
  assert.equal(people(after).length, 1);
  assert.deepEqual([people(after)[0]!.nom, people(after)[0]!.age, people(after)[0]!.gestuelle], ["Lion Argent", "30 ans", "lente"]);
  for (const output of [{ modifications: {} }, { modifications: { personnages: [{ nom: "Lion Argent" }] } }]) {
    const removed = processInterviewNotes(fiche, output, [...history, typed("Supprime Lion Argent.")], []).fiche;
    assert.deepEqual(people(removed).map((p) => p.nom), ["Lion Argent"]);
    assert.ok(people(removed)[0]!.visuel);
  }
});

test("concept-artist : ni hex ni repère dans l'entrée ciblée comme dans l'extrait ; les pouvoirs passent (le concept artist décide de les montrer)", () => {
  const brief: BriefContenu = withEntryIds({ ...ficheVersBrief(validated().fiche, "T").contenu, lieux: [{ nom: "La grotte", description: "Roche #223344", aspect: { nuancier: [{ nom: "Ocre", hex: "#c8862f" }] } }] });
  const { extrait } = extraitsBrief(brief);
  assert.match(JSON.stringify(extrait), /Onde de feu/, "l'entrée de l'inventaire garde les pouvoirs");
  const sent = JSON.stringify([withoutScreenData(extrait), detailsDuBrief(brief, { type: "personnage", briefEntreeId: brief.personnages[0]!.id }), detailsDuBrief(brief, { type: "decor", briefEntreeId: brief.lieux[0]!.id })]);
  assert.doesNotMatch(sent, /#[0-9a-f]{6}|repere/i);
  assert.match(sent, /Onde de feu/);
  assert.match(sent, /anthracite/);
  assert.match(sent, /Ocre/);
});

test("notes : ni leur schéma ni leur entrée ne portent ce que seul le code écrit", () => {
  assert.doesNotMatch(JSON.stringify(chargerSkill("notes-entretien").schema), /visuel/);
  assert.doesNotMatch(JSON.stringify(entreeNotes([], validated().fiche).fiche), /visuel|"role":"principale"/);
});

test("« Plus tard pour tous » : la fiche de la carte et les autres éléments nommés qui attendent", () => {
  const fiche: Fiche = {
    contenu: { lieux: [{ nom: "Haute-Ville" }, { nom: "Marché" }], personnages: [{ nom: "Lion" }, { nom: "Brann" }] },
    statuts: {},
    nommes: [{ cible: "personnage", nom: "Brann" }, { cible: "lieu", nom: "Haute-Ville" }, { cible: "lieu", nom: "Marché" }],
  };
  const history = [card("Brann")];
  const decided = decideSkipAll(history, fiche, { cible: "personnage", nom: "Brann" }, "t");
  assert.ok(decided.ok);
  assert.deepEqual(decided.message.ficheEcartee, {
    cible: "personnage",
    nom: "Brann",
    aussi: [
      { cible: "lieu", nom: "Haute-Ville" },
      { cible: "lieu", nom: "Marché" },
    ],
  });
  assert.equal(decided.message.via, "fiche-plus-tard");
  assert.equal(decideSkipAll([], fiche, { cible: "personnage", nom: "Brann" }, "t").ok, false, "sans carte ouverte");
  // Une carte hors de la file (fiche principale) ne met de côté qu'elle-même.
  const main = decideSkipAll([card("Lion")], fiche, { cible: "personnage", nom: "Lion" }, "t");
  assert.ok(main.ok);
  assert.deepEqual(main.message.ficheEcartee, { cible: "personnage", nom: "Lion" });
});
