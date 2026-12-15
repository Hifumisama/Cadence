import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleInterviewReply } from "../../worker/agents/postProcessing";
import { MESSAGE_VALIDER_SYNOPSIS } from "./chat-synopsis";
import type { Fiche } from "./sheet";
import { decideValidation } from "./sheet-actions";
import { normaliseSheetCard } from "./sheet-card";
import { namedQueue, pendingSheet, turnSheetCard } from "./sheet-flow";
import type { MessageConversation } from "./types";
import { splitVariantLabel, type SheetCard, type SheetVariant } from "./visual-sheet";

/** Replay of project 88 (the interview of « Amp »): the names the variants carried, and the sheet proposed again. */

const human = (nom: string, resume = ""): Record<string, unknown> => ({
  nature: "humanoide", resume, nom, age: "19 ans", genre: "Femme", silhouette: "fine", visage: "ovale", cheveux: "courts",
  tenue: { pieces: [{ piece: "veste", role: "principale" }], matieres: "cuir" }, accessoires: [], signe: "", pouvoirs: [],
  palette: [{ role: "principale", nom: "rouge", hex: "#a01010" }],
});
const place = (nom: string): Record<string, unknown> => ({
  nature: "lieu", resume: "", nom, description: "Une salle", lumiere: "chaude", matieres: "bois", moment: "nuit", palette: [{ role: "ciel", nom: "noir", hex: "#101010" }],
});
const raw = (cible: string, nom: string, variantes: Record<string, unknown>[]) => ({ cible, nom, variantes });

const said = (content: string, extra: Partial<MessageConversation> = {}): MessageConversation => ({ role: "user", content, at: "", ...extra });
const agent = (content: string, extra: Partial<MessageConversation> = {}): MessageConversation => ({ role: "assistant", content, at: "", ...extra });
const validate = (card: SheetCard, valeurs: SheetVariant, nom = card.nom): MessageConversation =>
  said(`Je valide la fiche de ${valeurs.nom}.`, { via: "fiche", validationFiche: { cible: card.cible, nom, valeurs } });

test("une variante « Naya — Braise Noire » porte le nom de la carte, son titre passe dans le résumé", () => {
  assert.deepEqual(splitVariantLabel("Naya — Braise Noire", "Naya"), { nom: "Naya", titre: "Braise Noire" });
  assert.deepEqual(splitVariantLabel("Roccam — Salvageur"), { nom: "Roccam", titre: "Salvageur" });
  assert.deepEqual(splitVariantLabel("Planète-poumon", "Planète verte"), { nom: "Planète-poumon", titre: "" });

  const card = normaliseSheetCard(raw("personnage", "Naya", [human("Naya — Braise Noire", "Rouge et cendre"), human("Naya — Cendre Rouge"), human("Naya — Ardoise Violacée")]))!;
  assert.deepEqual(card.variantes.map((v) => v.nom), ["Naya", "Naya", "Naya"]);
  assert.deepEqual(card.variantes.map((v) => v.resume), ["Braise Noire : Rouge et cendre", "Cendre Rouge", "Ardoise Violacée"]);

  const decor = normaliseSheetCard(raw("lieu", "Taverne", [place("Taverne — Salon Doré"), place("Taverne — Bas-Fond")]))!;
  assert.deepEqual(decor.variantes.map((v) => v.nom), ["Taverne", "Taverne"]);
  // Without a card name, what comes before the dash.
  assert.equal(normaliseSheetCard({ variantes: [human("Roccam — Salvageur")] })!.nom, "Roccam");
});

test("la validation d'une ancienne carte (nom + titre) écrit le nom seul dans le brief", () => {
  const old: SheetCard = { cible: "personnage", nom: "Roccam", variantes: [human("Roccam — Salvageur", "Vieux") as unknown as SheetVariant] };
  const history: MessageConversation[] = [agent("Voici.", { carteFiche: old })];
  const fiche: Fiche = { contenu: { personnages: [{ nom: "Roccam" }] }, statuts: {} };
  const d = decideValidation(history as never, fiche, { cible: "personnage", nom: "Roccam", valeurs: old.variantes[0]! }, "t");
  assert.ok(d.ok);
  if (!d.ok) return;
  assert.deepEqual((d.fiche.contenu.personnages as { nom: string }[]).map((p) => p.nom), ["Roccam"]);
  assert.equal(d.message.validationFiche!.valeurs.nom, "Roccam");
  assert.equal(d.message.content, "Je valide la fiche de Roccam.");
  assert.equal(d.message.validationFiche!.valeurs.resume, "Salvageur : Vieux");
  // A name the author typed is left alone.
  const typed = decideValidation(history as never, fiche, { cible: "personnage", nom: "Roccam", valeurs: { ...old.variantes[0]!, nom: "Roc" } }, "t");
  assert.ok(typed.ok && typed.message.validationFiche!.valeurs.nom === "Roc");
});

// Project 88 as it stood after the last validation: « Amp » validated under the name « Zelda » the first card had.
const film: Fiche = {
  contenu: { personnages: [{ nom: "Amp" }, { nom: "Naya" }, { nom: "Roccam" }], lieux: [{ nom: "Vaisseau" }, { nom: "Taverne" }, { nom: "Planète verte" }] },
  statuts: {},
  nommes: [{ nom: "Naya", cible: "personnage" }, { nom: "Roccam", cible: "personnage" }, { nom: "Vaisseau", cible: "lieu" }, { nom: "Planète verte", cible: "lieu" }, { nom: "Taverne", cible: "lieu" }],
};
const variant = (r: Record<string, unknown>) => r as unknown as SheetVariant;
const decided: MessageConversation[] = [
  said("Un équipage."), agent("Voilà.", { synopsis: "s" }), said(MESSAGE_VALIDER_SYNOPSIS, { via: "synopsis" }),
  validate({ cible: "personnage", nom: "Zelda", variantes: [] }, variant(human("Amp")), "Zelda"),
  validate({ cible: "personnage", nom: "Naya", variantes: [] }, variant(human("Naya"))),
  validate({ cible: "personnage", nom: "Roccam", variantes: [] }, variant(human("Roccam"))),
  validate({ cible: "lieu", nom: "Vaisseau", variantes: [] }, variant(place("Vaisseau"))),
  validate({ cible: "lieu", nom: "Taverne", variantes: [] }, variant(place("Taverne"))),
  validate({ cible: "lieu", nom: "Planète verte", variantes: [] }, variant(place("Planète-poumon"))),
  agent("Tout est en place."),
  said("Oula ça va ? :D"),
];

test("projet 88 : « Amp » validée sous le nom « Zelda » n'est pas reproposée avec trois variantes, ni attendue", () => {
  assert.equal(pendingSheet(film, decided), null);
  assert.deepEqual(namedQueue(film, decided), []);
  const reproposed = raw("personnage", "Amp", [human("Zelda — Rose Flash"), human("Zelda — Toxic"), human("Zelda — Volt")]);
  assert.equal(turnSheetCard(reproposed, film, decided), null);
  // A change of the validated sheet (one variant) is still read as a retouch under its first name.
  const retouch = turnSheetCard(raw("personnage", "Amp", [human("Amp")]), film, [...decided.slice(0, -1), said("Amp a les cheveux roses.")]);
  assert.equal(retouch?.variantes.length, 1);
  // Other variants asked by the author stay possible.
  const asked: MessageConversation[] = [...decided.slice(0, -2), agent("v", { carteFiche: { cible: "personnage", nom: "Amp", variantes: [] } }), said("Propose d'autres variantes pour la fiche de Amp.", { via: "fiche-autres" })];
  assert.equal(turnSheetCard(reproposed, film, asked)?.variantes.length, 3);
});

test("projet 88 : un champ « réponse » qui ne contient que son nom ne s'affiche pas", () => {
  assert.equal(visibleInterviewReply("réponse", false), "Je n’ai pas pu formuler ma réponse. Tu peux me demander de reprendre.");
  assert.equal(visibleInterviewReply("  ", true), "Voici la carte pour poursuivre.");
  assert.equal(visibleInterviewReply("Réponse.", false).startsWith("Je n’ai pas pu"), true);
  assert.equal(visibleInterviewReply("Ma réponse est oui.", false), "Ma réponse est oui.");
});
