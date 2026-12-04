import { test } from "node:test";
import assert from "node:assert/strict";
import { entreeTour } from "./brief-input";
import { contenuPourLlm, messageValiderSequence } from "./chat-sequence";
import { MESSAGE_VALIDER_SYNOPSIS } from "./chat-synopsis";
import duel from "./fixtures/entretien-duel.json";
import lion from "./fixtures/entretien-lion.json";
import { PLAFOND_MESSAGES_FERME, lireFiche, type Fiche } from "./sheet";
import { adoptExpectedName, coveredBySheet, expectedSheet, pendingSheet, turnSheetCard } from "./sheet-flow";
import type { MessageConversation } from "./types";
import { sheetOthersMessage, sheetSkipMessage, sheetValidationMessage, type SheetCard, type SheetVariant } from "./visual-sheet";

const said = (content: string, extra: Partial<MessageConversation> = {}): MessageConversation => ({ role: "user", content, at: "", ...extra });
const agent = (content: string, extra: Partial<MessageConversation> = {}): MessageConversation => ({ role: "assistant", content, at: "", ...extra });
const start = [said("Un maître et son élève."), agent("Voilà.", { synopsis: "s" }), said(MESSAGE_VALIDER_SYNOPSIS, { via: "synopsis" })];
const sheet: Fiche = { contenu: { arc: "A", personnages: [{ nom: "Le Maître" }, { nom: "L'Élève" }], lieux: [{ nom: "L'arène" }] }, statuts: { arc: "fourni" } };

const values: SheetVariant = { nature: "humanoide", resume: "", nom: "Daigo", age: "52 ans", genre: "Homme", silhouette: "massif", visage: "carré", cheveux: "gris", tenue: { pieces: [], matieres: "" }, accessoires: [], signe: "", pouvoirs: [], palette: [{ role: "principale", nom: "ardoise", hex: "#4a4e57" }] };
const proposal: SheetCard = { cible: "personnage", nom: "Le Maître", variantes: [values] };
const validated = (nom: string, cible: "personnage" | "lieu" = "personnage") => said(sheetValidationMessage(nom), { via: "fiche", validationFiche: { cible, nom, valeurs: values } });
const skipped = (nom: string, cible: "personnage" | "lieu" = "personnage") => said(sheetSkipMessage(nom), { via: "fiche-plus-tard", ficheEcartee: { cible, nom } });
const firstDone = [...start, agent("Voici.", { carteFiche: proposal }), validated("Le Maître")];

test("ordre des fiches : les personnages un à un, puis le décor principal ; validée ou « plus tard » ne revient pas", () => {
  assert.equal(pendingSheet(sheet, start.slice(0, 2)), null, "rien avant le synopsis validé");
  assert.deepEqual(pendingSheet(sheet, start), { cible: "personnage", nom: "Le Maître" });
  assert.deepEqual(pendingSheet(sheet, firstDone), { cible: "personnage", nom: "L'Élève" });
  const both = [...firstDone, skipped("L'Élève")];
  assert.deepEqual(pendingSheet(sheet, both), { cible: "lieu", nom: "L'arène" });
  assert.equal(pendingSheet(sheet, [...both, validated("L'arène", "lieu")]), null);
});

test("ordre des fiches : sans personnage noté, celui du synopsis ; trois personnages au plus ; un nom donné par l'auteur compte", () => {
  assert.deepEqual(pendingSheet({ contenu: {}, statuts: {} }, start), { cible: "personnage", nom: null });
  const crowd: Fiche = { contenu: { personnages: ["A", "B", "C", "D"].map((nom) => ({ nom })) }, statuts: {} };
  assert.deepEqual(pendingSheet(crowd, [...start, validated("A"), validated("B"), skipped("C")]), { cible: "lieu", nom: null });
  // The sheet proposed as « Le Maître » was renamed « Daigo » in the film sheet.
  assert.deepEqual(pendingSheet({ contenu: { personnages: [{ nom: "Daigo" }, { nom: "L'Élève" }] }, statuts: {} }, firstDone), { cible: "personnage", nom: "L'Élève" });
});

test("les bornes libèrent les fiches ; une conversation déjà passée aux moments ne se les voit pas imposer", () => {
  assert.equal(pendingSheet(sheet, [...start, said("Terminons l'entretien ici : je te laisse tout le reste.", { via: "arret" })]), null);
  const long = [...start, ...Array.from({ length: PLAFOND_MESSAGES_FERME }, () => said("Encore un détail."))];
  assert.equal(pendingSheet(sheet, long), null);
  assert.equal(pendingSheet(sheet, [...start, agent("La suite :"), said(messageValiderSequence(null), { via: "sequence" })]), null);
  const moments: Fiche = { contenu: { ...sheet.contenu, moments: ["a", "b"] }, statuts: { moments: "fourni" } };
  assert.equal(pendingSheet(moments, [...start, agent("Un ton ?"), said("Léger.")]), null);
  assert.ok(pendingSheet(moments, start), "juste après le synopsis, même si un gros premier message donnait déjà les moments");
  assert.ok(pendingSheet(moments, firstDone), "les fiches commencées continuent");
});

const note = (history: MessageConversation[], rappel: { complete?: boolean; manques?: string[] } = {}, f: Fiche = sheet) =>
  entreeTour(history.map((m) => ({ role: m.role, content: contenuPourLlm(m) })), f, { manques: rappel.manques ?? ["le ton et le genre"], complete: rappel.complete ?? false, sent: history.filter((m) => m.role === "user"), history }).at(-1)!.content;

test("note : la fiche due avant les essentiels, la liste des décisions ensuite, sans hex", () => {
  assert.match(note(start), /avant la suite, les mini fiches\. Ton sujet de ce tour : la fiche du personnage « Le Maître », dans le champ « carteFiche » \(cible « personnage », nom exact « Le Maître »\)/);
  assert.ok(!/voici ce qui reste/.test(note(start)));
  const next = note(firstDone);
  assert.match(next, /la fiche du personnage « L'Élève »/);
  assert.match(next, /Mini fiches validées par lui :\n- personnage « Le Maître » : \{"nature":"humanoide","nom":"Daigo"/);
  assert.ok(!next.includes("#4a4e57"));
  const set = note([...firstDone, skipped("L'Élève")]);
  assert.match(set, /la fiche du décor principal « L'arène ».*s'il reste un personnage principal du synopsis sans fiche/);
  assert.match(set, /Mini fiches remises à plus tard : « L'Élève »\./);
  assert.match(note([...firstDone, skipped("L'Élève"), skipped("L'arène", "lieu")]), /voici ce qui reste : le ton et le genre/);
});

test("note : une demande passe avant la fiche due ; « d'autres variantes » redemande la même, même fiche complète", () => {
  const asked = note([...start, said("Tu as des idées de fin ?")]);
  assert.ok(!/mini fiches\. Ton sujet/.test(asked));
  assert.match(asked, /Il te demande quelque chose/);
  const again = [...start, agent("Voici.", { carteFiche: proposal }), said(sheetOthersMessage("Le Maître"), { via: "fiche-autres" })];
  for (const complete of [false, true]) assert.match(note(again, { complete }), /d'autres variantes\. Ton sujet de ce tour : une nouvelle carte pour « Le Maître »/);
  assert.match(again.map(contenuPourLlm).join("\n"), /Mini fiche proposée \(personnage « Le Maître »\) :\n1\. Daigo : ardoise/);
  assert.match(contenuPourLlm(validated("Le Maître")), /Nom retenu : « Daigo »/);
});

test("note : les couleurs d'une fiche écrite dans la fiche du film perdent leur hex", () => {
  const written: Fiche = { contenu: { personnages: [{ nom: "Le Maître", palette: [{ role: "principale", nom: "ardoise", hex: "#4a4e57" }] }], lieux: [{ nom: "X", palette: [{ nom: "ocre", hex: "#c27a2c" }] }] }, statuts: {} };
  const n = note(firstDone, {}, written);
  assert.ok(!n.includes("#4a4e57"));
  assert.ok(n.includes("#c27a2c"), "une palette sans rôle ne vient pas d'une fiche : inchangée");
});

test("carte sous le tour : nom attendu adopté, jamais avant le synopsis ni juste après sa décision", () => {
  const raw = (nom: string) => ({ cible: "personnage", nom, variantes: [{ nature: "humanoide", nom, age: "50 ans", visage: "carré", palette: [{ role: "principale", nom: "ardoise" }] }] });
  assert.equal(turnSheetCard(raw("Maître Daigo"), sheet, start)?.nom, "Le Maître");
  assert.equal(turnSheetCard(raw("Daigo"), sheet, start.slice(0, 2)), null);
  assert.equal(turnSheetCard(raw("Le Maître"), sheet, firstDone), null);
  const expected = expectedSheet(sheet, firstDone)!;
  const other = (nom: string, last = "") => adoptExpectedName({ ...proposal, nom }, expected, ["Le Maître", "L'Élève"], last).nom;
  assert.equal(other("Le Maître"), "Le Maître", "un autre connu garde son nom");
  assert.equal(other("Le marchand", "Fais la fiche du marchand"), "Le marchand", "celui que l'auteur nomme aussi");
  assert.equal(other("La disciple"), "L'Élève");
});

test("détails : ce qu'une fiche validée dit ne se redemande pas", () => {
  assert.ok(coveredBySheet("tenue:maitre", firstDone));
  assert.ok(!coveredBySheet("tenue:eleve", firstDone));
  assert.ok(coveredBySheet("lieu:principal", [...start, validated("L'arène", "lieu")]));
  assert.ok(!coveredBySheet("musique", firstDone));
});

type Fixture = { notes: { trace: number; entree: { fiche: unknown; conversation: { qui: string; texte: string }[] } }[] };

test("rejeu des entretiens réels : juste après le synopsis validé, la note demande une fiche", () => {
  for (const fixture of [lion, duel] as unknown as Fixture[]) {
    const turn = fixture.notes.find((n) => n.entree.conversation.at(-1)!.texte === MESSAGE_VALIDER_SYNOPSIS)!;
    const history = turn.entree.conversation.map(({ qui, texte }) => (qui === "utilisateur" ? said(texte) : agent(texte)));
    const f = lireFiche(turn.entree.fiche);
    const n = note(history, {}, f);
    assert.match(n, /avant la suite, les mini fiches\. Ton sujet de ce tour : la fiche du premier personnage principal du synopsis/, `trace ${turn.trace}`);
  }
});
