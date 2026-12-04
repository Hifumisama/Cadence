import assert from "node:assert/strict";
import { test } from "node:test";
import { entreeTour } from "../lib/agents/brief-input";
import { carteChangement, ficheApresDecision, messageDecision } from "../lib/agents/chat-change";
import { MESSAGE_VALIDER_SYNOPSIS, synopsisValide } from "../lib/agents/chat-synopsis";
import fixture from "../lib/agents/fixtures/entretien-lion.json";
import { lireFiche } from "../lib/agents/sheet";
import type { MessageConversation } from "../lib/agents/types";
import { processInterviewNotes, visibleInterviewReply } from "./agents/postProcessing";

const validation = fixture.notes.find(({ trace }) => trace === 458)!;
const messages = validation.entree.conversation.map(({ qui, texte }): MessageConversation => {
  const [content = "", synopsis] = texte.split("\n\nSynopsis proposé :\n");
  return { role: qui === "utilisateur" ? "user" : "assistant", content, at: "", ...(synopsis ? { synopsis } : {}) };
});

test("valider le synopsis remplace le brouillon fourni sans carte de changement et conserve la fin ajoutée par les notes", () => {
  const before = lireFiche(validation.entree.fiche);
  assert.equal(before.statuts.arc, "fourni");
  const result = processInterviewNotes(before, validation.sortie, messages, []);
  assert.deepEqual(result.changements, []);
  assert.equal(result.fiche.contenu.arc, validation.sortie.modifications.arc);
  assert.equal(result.fiche.statuts.arc, "fourni");
});

test("valider le synopsis garde le texte de la carte si les notes l'omettent ou le réécrivent", () => {
  const before = lireFiche(validation.entree.fiche);
  const card = synopsisValide(messages);
  assert.ok(card);
  for (const modifications of [{}, { arc: `Le lion domine la savane. ${card}` }]) {
    const result = processInterviewNotes(before, { ...validation.sortie, modifications }, messages, []);
    assert.deepEqual(result.changements, []);
    assert.equal(result.fiche.contenu.arc, card);
    assert.equal(result.fiche.statuts.arc, "fourni");
  }
});

test("un clic de décision conserve la fiche choisie et son historique, même si les notes citent le clic", () => {
  const before = lireFiche(validation.entree.fiche);
  const oldArc = before.contenu.arc;
  const newArc = validation.sortie.modifications.arc;
  assert.ok(typeof oldArc === "string" && newArc);
  const card = carteChangement(before, [{ cle: "arc", libelle: "synopsis", avant: oldArc, apres: newArc }], []);
  assert.ok(card);

  for (const choice of ["garder", "nouveau"] as const) {
    const applied = ficheApresDecision({ ...before, contenu: { ...before.contenu, arc: newArc } }, card, choice);
    const decision = messageDecision(card, choice);
    const history: MessageConversation[] = [
      ...messages,
      { role: "assistant", content: "Quelle direction préfères-tu ?", changement: { ...card, choix: choice }, at: "" },
      { role: "user", content: decision, decision: choice, at: "" },
    ];
    const notes = {
      modifications: { arc: "Une tout autre histoire.", langueDialogues: "English" },
      sources: ["arc", "langueDialogues"].map((section) => ({ section, origine: "dit", citation: decision })),
    };
    const result = processInterviewNotes(applied, notes, history, ["langueDialogues"]);
    assert.deepEqual(result.changements, []);
    assert.deepEqual(result.cadre, []);
    assert.deepEqual(result.fiche, applied);

    const input = entreeTour(result.messages, result.fiche, { complete: false, manques: [] }, undefined, result.changements);
    assert.equal(input.at(-2)?.content, "Quelle direction préfères-tu ?");
    assert.ok(input.at(-1)?.content.startsWith(`${decision}\n\n[Fiche de notes`));
    assert.ok(input.at(-1)?.content.includes(JSON.stringify(choice === "garder" ? oldArc : newArc)));
    assert.ok(input.some(({ content }) => content === MESSAGE_VALIDER_SYNOPSIS));
  }
});

test("les anciens messages de décision de la fixture ne rouvrent pas le choix", () => {
  for (const trace of [468, 470]) {
    const note = fixture.notes.find((entry) => entry.trace === trace)!;
    const history = note.entree.conversation.map(({ qui, texte }): MessageConversation => ({
      role: qui === "utilisateur" ? "user" : "assistant", content: texte, at: "",
    }));
    const before = lireFiche(note.entree.fiche);
    const result = processInterviewNotes(before, note.sortie, history, []);
    assert.deepEqual(result.changements, []);
    assert.deepEqual(result.fiche, before);
  }
});

test("un changement de synopsis demandé après sa validation reste détectable", () => {
  const before = lireFiche(validation.entree.fiche);
  const { fiche } = processInterviewNotes(before, validation.sortie, messages, []);
  const request = "Finalement, la souris ne libère pas le lion.";
  const notes = { modifications: { arc: request }, sources: [{ section: "arc", origine: "dit", citation: request }] };
  const result = processInterviewNotes(fiche, notes, [...messages, { role: "user", content: request, at: "" }], []);
  assert.deepEqual(result.changements.map(({ cle }) => cle), ["arc"]);
});

test("seule la fuite de réflexion de la trace 485 est remplacée parmi les réponses de l'entretien", () => {
  for (const { trace, sortie } of fixture.scenariste) {
    const expected = trace === 485 ? "Voici la carte pour poursuivre." : sortie.reponse;
    assert.equal(visibleInterviewReply(sortie.reponse, true), expected, `trace ${trace}`);
  }
});

test("une fuite sans carte reçoit un message qui invite à reprendre", () => {
  const response = fixture.scenariste.find(({ trace }) => trace === 485)!.sortie.reponse;
  assert.equal(visibleInterviewReply(response, false), "Je n’ai pas pu formuler ma réponse. Tu peux me demander de reprendre.");
});
