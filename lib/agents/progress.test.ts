import { test } from "node:test";
import assert from "node:assert/strict";
import { MESSAGE_VALIDER_SYNOPSIS } from "./chat-synopsis";
import { essentielsOuverts, interviewProgress } from "./progress";
import type { Fiche } from "./sheet";
import type { NoteAffichee } from "./sheet-display";
import type { MessageConversation } from "./types";
import { sheetSkipMessage, sheetValidationMessage, type SheetVariant } from "./visual-sheet";

const said = (content: string, extra: Partial<MessageConversation> = {}): MessageConversation => ({ role: "user", content, at: "", ...extra });
const agent = (content: string, extra: Partial<MessageConversation> = {}): MessageConversation => ({ role: "assistant", content, at: "", ...extra });
const start = [said("Un maître et son élève."), agent("Voilà.", { synopsis: "s" }), said(MESSAGE_VALIDER_SYNOPSIS, { via: "synopsis" })];

const values: SheetVariant = { nature: "humanoide", resume: "", nom: "Daigo", age: "52 ans", genre: "Homme", silhouette: "massif", visage: "carré", cheveux: "gris", tenue: { pieces: [], matieres: "" }, accessoires: [], signe: "", pouvoirs: [], palette: [{ role: "principale", nom: "ardoise", hex: "#4a4e57" }] };
const validated = (nom: string, cible: "personnage" | "lieu" = "personnage") => said(sheetValidationMessage(nom), { via: "fiche", validationFiche: { cible, nom, valeurs: { ...values, nom } } });
const skipped = (nom: string, cible: "personnage" | "lieu" = "personnage") => said(sheetSkipMessage(nom), { via: "fiche-plus-tard", ficheEcartee: { cible, nom } });

const film: Fiche = {
  contenu: { arc: "A", personnages: [{ nom: "Le Maître" }, { nom: "L'Élève" }, { nom: "Le Garde" }], lieux: [{ nom: "L'arène" }], musique: "Taiko" },
  statuts: { arc: "fourni", musique: "fourni" },
};

const states = (p: ReturnType<typeof interviewProgress>) => p.steps.map((s) => `${s.label}:${s.state}`);

test("avant le synopsis : tout est à faire, le synopsis est en cours dès qu'il est proposé", () => {
  const p = interviewProgress({ contenu: {}, statuts: {} }, [said("Un maître et son élève.")]);
  assert.deepEqual(states(p), ["Synopsis:todo", "Personnages:todo", "Décor:todo", "Séquence:todo", "Fin:todo", "Musique:todo"]);
  assert.equal(p.toSpecify, null);
  assert.equal(interviewProgress(film, [said("x"), agent("Voilà.", { synopsis: "s" })]).steps[0]!.state, "doing");
});

test("personnages : un validé, un en cours, un reporté ; le décor attend son tour", () => {
  const history = [...start, validated("Le Maître"), skipped("L'Élève")];
  const p = interviewProgress(film, history);
  assert.deepEqual(states(p).slice(0, 5), ["Synopsis:done", "Le Maître:done", "L'Élève:left", "Le Garde:doing", "Décor:todo"]);
  assert.equal(p.steps.find((s) => s.label === "Séquence")!.state, "todo", "la séquence attend la fin des fiches");
});

test("décor, séquence, fin et musique suivent le déroulé", () => {
  const sheets = [...start, validated("Le Maître"), validated("L'Élève"), validated("Le Garde")];
  assert.deepEqual(states(interviewProgress(film, sheets)).slice(4), ["Décor:doing", "Séquence:todo", "Fin:todo", "Musique:done"]);
  const set = [...sheets, validated("L'arène", "lieu")];
  assert.deepEqual(states(interviewProgress(film, set)).slice(4), ["Décor:done", "Séquence:doing", "Fin:todo", "Musique:done"]);
  const sequenced: Fiche = { ...film, contenu: { ...film.contenu, moments: ["Un.", "Deux."], dureeEpisodeSecondes: 20 }, statuts: { ...film.statuts, moments: "fourni" } };
  assert.deepEqual(states(interviewProgress(sequenced, set)).slice(5), ["Séquence:done", "Fin:doing", "Musique:done"]);
  const ended: Fiche = { ...sequenced, statuts: { ...sequenced.statuts, fin: "delegue" } };
  assert.deepEqual(states(interviewProgress(ended, set)).slice(5), ["Séquence:done", "Fin:left", "Musique:done"]);
  const noMusic: Fiche = { ...ended, contenu: { ...ended.contenu, musique: "" }, statuts: { ...ended.statuts, musique: undefined as never } };
  assert.equal(interviewProgress(noMusic, set).steps.at(-1)!.state, "doing");
});

test("à préciser : les détails encore ouverts, absent si rien (ou avant le synopsis)", () => {
  const open: Fiche = { ...film, contenu: { ...film.contenu, elements: [{ nom: "Le souffle", nature: "vfx", description: "" }] } };
  assert.match(interviewProgress(open, start).toSpecify ?? "", /^\d+ détails?$/);
  assert.equal(interviewProgress(open, [said("x")]).toSpecify, null);
  const closed: Fiche = { contenu: { arc: "A", musique: "Taiko", personnages: [], lieux: [] }, statuts: { arc: "fourni", musique: "fourni" } };
  const all = [...start, validated("Le Maître"), validated("L'arène", "lieu")];
  assert.equal(interviewProgress(closed, all).toSpecify, null);
});

const note = (cle: string, statut: NoteAffichee["statut"], requis = true): NoteAffichee => ({ cle, libelle: cle, texte: "", statut, requis });

test("essentielsOuverts : ce qui n'est ni dit ni délégué ; les moments attendent d'être tous là", () => {
  const notes = [note("arc", "fourni"), note("fin", "absent"), note("moments", "fourni"), note("style", "fourni"), note("titre", "absent", false)];
  assert.deepEqual(essentielsOuverts(notes, 0), ["fin"]);
  assert.deepEqual(essentielsOuverts(notes, 2), ["fin", "moments"]);
});
