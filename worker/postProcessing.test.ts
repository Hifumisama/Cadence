import assert from "node:assert/strict";
import { test } from "node:test";
import { entreeTour } from "../lib/agents/brief-input";
import { carteChangement, ficheApresDecision, messageDecision } from "../lib/agents/chat-change";
import { MESSAGE_VALIDER_SEQUENCE, normaliserSequence } from "../lib/agents/chat-sequence";
import { MESSAGE_VALIDER_SYNOPSIS, synopsisValide } from "../lib/agents/chat-synopsis";
import fixture from "../lib/agents/fixtures/entretien-lion.json";
import { SECTIONS_CADRE, lireFiche, sectionsCitees, type Fiche } from "../lib/agents/sheet";
import type { MessageConversation } from "../lib/agents/types";
import { closesInterview, processInterviewNotes, turnMessage, visibleInterviewReply } from "./agents/postProcessing";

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
    assert.equal(result.fiche.contenu.arc, `${card} ${validation.sortie.fin.citation}`);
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

test("2. un tour de validation n'ouvre ni carte ni changement de cadre, et ne réécrit rien de tranché", () => {
  const before: Fiche = {
    contenu: { genreTon: "Fable douce", moments: ["La souris court."], lieux: [{ nom: "La savane" }], dureeEpisodeSecondes: 60 },
    statuts: { genreTon: "fourni", moments: "fourni", lieux: "delegue", dureeEpisodeSecondes: "fourni" },
  };
  const synopsis = "Dans la savane, une souris découvre un lion prisonnier et veut le libérer.";
  const sequence = { moments: ["Le lion rugit."], tempsFort: null };
  for (const [card, content, validated] of [
    [{ synopsis }, MESSAGE_VALIDER_SYNOPSIS, "arc"],
    [{ sequence }, MESSAGE_VALIDER_SEQUENCE, "moments"],
    [{ sequence }, "ça me va", "moments"],
  ] as const) {
    const history: MessageConversation[] = [{ role: "assistant", content: "Voici.", at: "", ...card }, { role: "user", content, at: "" }];
    const notes = {
      modifications: { genreTon: "Drame sombre", moments: ["La souris s'enfuit."], lieux: [{ nom: "La jungle" }], dureeEpisodeSecondes: 180, titre: "Le filet" },
      sources: ["genreTon", "moments", "dureeEpisodeSecondes"].map((section) => ({ section, origine: "dit", citation: content })),
    };
    const result = processInterviewNotes(before, notes, history, ["dureeEpisodeSecondes"]);
    assert.deepEqual([result.changements, result.cadre], [[], []], content);
    assert.equal(result.fiche.contenu.genreTon, "Fable douce");
    assert.equal(result.fiche.statuts.genreTon, "fourni");
    assert.deepEqual(result.fiche.contenu.lieux, before.contenu.lieux);
    assert.equal(result.fiche.statuts.lieux, "delegue");
    assert.equal(result.fiche.contenu.titre, "Le filet", "un ajout reste");
    assert.deepEqual(result.fiche.contenu.moments, validated === "moments" ? sequence.moments : before.contenu.moments);
    assert.equal(result.fiche.statuts.moments, "fourni");
  }
  assert.equal(sectionsCitees({ sources: [{ section: "genreTon", origine: "dit", citation: "Je valide" }] }, [MESSAGE_VALIDER_SEQUENCE]).size, 0);
});

test("5. la fin survit à la validation du synopsis, ou redevient à demander", () => {
  const before = lireFiche(validation.entree.fiche);
  const card = synopsisValide(messages)!;
  const reworded = processInterviewNotes(before, { modifications: { arc: card.replace(/'/g, "’") + "  Fin heureuse." } }, messages, []);
  assert.match(String(reworded.fiche.contenu.arc), /Fin heureuse\.$/, "apostrophes et espaces ne comptent pas");
  const lost = processInterviewNotes(before, { modifications: {}, fin: { origine: "dit", citation: "une fin inventée" } }, messages, []);
  assert.equal(lost.fiche.contenu.arc, card);
  assert.equal(lost.fiche.statuts.fin, undefined);
});

test("11. un nom de champ entre backticks suffit à masquer la réponse", () => {
  for (const field of ["sequence", "synopsis", "questions", "choix", "reponse", "resteADefinir"])
    assert.notEqual(visibleInterviewReply(`Je mets la liste dans \`${field}\`.`, false).includes(field), true, field);
  assert.equal(visibleInterviewReply("La séquence te convient ?", false), "La séquence te convient ?");
});

test("12. rejeu complet de l'entretien avec la copie du worker : à 486 les moments sont ceux de la carte", () => {
  let sheet = lireFiche(fixture.notes[0]!.entree.fiche);
  for (const note of fixture.notes) {
    const history = note.entree.conversation.map(({ qui, texte }): MessageConversation => {
      const [withoutSequence = "", list] = texte.split("\n\nSéquence proposée :\n");
      const [content = "", synopsis] = withoutSequence.split("\n\nSynopsis proposé :\n");
      const sequence = list
        ?.split("\n\n")[0]!.split("\n")
        .map((l) => l.replace(/^\d+\. /, ""));
      const strong = sequence?.findIndex((m) => m.endsWith(" (temps fort)")) ?? -1;
      return {
        role: qui === "utilisateur" ? "user" : "assistant", content, at: "",
        ...(synopsis ? { synopsis } : {}),
        ...(sequence ? { sequence: { moments: sequence.map((m) => m.replace(/ \(temps fort\)$/, "")), tempsFort: strong < 0 ? null : strong + 1 } } : {}),
      };
    });
    sheet = processInterviewNotes(sheet, note.sortie, history, SECTIONS_CADRE).fiche;
    if (note.trace < 486) assert.notEqual(sheet.statuts.moments, "fourni", `trace ${note.trace}`);
  }
  const card = normaliserSequence(fixture.scenariste.find(({ trace }) => trace === 485)!.sortie.sequence)!;
  assert.equal(fixture.notes.at(-1)!.trace, 486);
  assert.equal(sheet.statuts.moments, "fourni");
  assert.deepEqual(sheet.contenu.moments, card.moments.map((m, i) => (card.tempsFort === i + 1 ? `${m} (temps fort)` : m)));
});

test("sous une mini fiche, rien d'autre ; la carte de changement reste prioritaire", () => {
  const raw = { cible: "personnage", nom: "Le lion", variantes: [{ nature: "creature", nom: "Le lion", espece: "lion", corps: "massif", palette: [{ role: "corps", nom: "ocre" }] }] };
  const output = { reponse: "Voici le lion.", synopsis: "x".repeat(60), sequence: { moments: ["a", "b"] }, questions: { sujet: "s", questions: [{ question: "q ?" }] }, carteFiche: raw };
  const choice = { multiple: false, options: [{ libelle: "A" }, { libelle: "Je te laisse décider" }] };
  const message = turnMessage(output, choice, null);
  assert.deepEqual(Object.keys(message).filter((k) => !["role", "content", "at"].includes(k)), ["carteFiche"]);
  const changed = turnMessage(output, choice, { points: [] } as never);
  assert.ok(changed.changement && !changed.carteFiche);
  assert.equal(visibleInterviewReply("Je remplis `carteFiche`.", true), "Voici la carte pour poursuivre.");
});

test("une carte de synopsis ou de séquence porte seule sa validation : pas de question ni de choix à côté (traces 852, 854, 990)", () => {
  const questions = { sujet: "Le synopsis", questions: [{ question: "Le synopsis te convient tel quel ?", reponses: ["Oui, je valide", "Petit ajustement"] }] };
  const choice = { multiple: false, options: [{ libelle: "A" }, { libelle: "Je te laisse décider" }] };
  const cles = (m: object) => Object.keys(m).filter((k) => !["role", "content", "at"].includes(k));
  assert.deepEqual(cles(turnMessage({ reponse: "Voici le synopsis.", synopsis: "x".repeat(60), questions }, choice, null)), ["synopsis"]);
  assert.deepEqual(cles(turnMessage({ reponse: "Voici les moments.", sequence: { moments: ["a", "b"] }, questions }, choice, null)), ["sequence"]);
  assert.deepEqual(cles(turnMessage({ reponse: "Une question.", questions }, choice, null)), ["questions"]);
});

test("une mini fiche en attente retient la clôture ; sa décision la libère, même si la fiche était déjà complète", () => {
  const complete: Fiche = {
    contenu: { arc: "A", genreTon: "T", personnages: [{ nom: "L", tenue: { coupe: "c", couleurs: "ocre", matieres: "lin" } }], moments: ["a", "b"], style: { nom: "s" }, rythme: "r", dureeEpisodeSecondes: 20, lieux: [{ nom: "X", aspect: { lumiere: "l", matieres: "bois", palette: "ocre" } }], musique: "aucune" },
    statuts: { arc: "fourni", genreTon: "fourni", personnages: "fourni", moments: "fourni", fin: "fourni", style: "fourni", rythme: "fourni", dureeEpisodeSecondes: "fourni" },
    details: { "tenue:l": "fourni", "lieu:x": "fourni", raccords: "delegue" },
  };
  const sent = ["Une idée.", "Un détail.", "La fiche de X : plus tard."];
  const settled: Fiche = { ...complete, contenu: { ...complete.contenu, personnages: [{ nom: "L", tenue: { coupe: "c", couleurs: "ocre", matieres: "lin", evolution: "aucune" } }] }, details: { ...complete.details, raccords: "fourni" } };
  assert.equal(closesInterview(settled, false, sent, false, true), false, "tant qu'une fiche attend");
  assert.equal(closesInterview(settled, true, sent, false), false, "complète depuis avant, sans fiche en attente : rien à annoncer");
  assert.equal(closesInterview(settled, true, sent, false, true), true);
});
