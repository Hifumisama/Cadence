import { test } from "node:test";
import assert from "node:assert/strict";
import { entreeTour } from "./brief-input";
import { contenuPourLlm, messageValiderSequence } from "./chat-sequence";
import { MESSAGE_VALIDER_SYNOPSIS } from "./chat-synopsis";
import duel from "./fixtures/entretien-duel.json";
import lion from "./fixtures/entretien-lion.json";
import { PLAFOND_MESSAGES_FERME, lireFiche, type Fiche } from "./sheet";
import { controleurPourSkill } from "../llm/checks";
import { adoptExpectedName, coveredBySheet, expectedSheet, pendingSheet, readTurnCard, sheetTurn, turnSheetCard } from "./sheet-flow";
import { writeSheet } from "./sheet-write";
import type { MessageConversation } from "./types";
import { sheetDecisions, sheetOthersMessage, sheetSkipMessage, sheetValidationMessage, type SheetCard, type SheetVariant } from "./visual-sheet";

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
  assert.deepEqual(pendingSheet(sheet, both), { cible: "lieu", nom: "L'arène", unlisted: true });
  assert.equal(pendingSheet(sheet, [...both, validated("L'arène", "lieu")]), null);
});

test("ordre des fiches : sans personnage noté, celui du synopsis ; trois personnages au plus ; un nom donné par l'auteur compte", () => {
  assert.deepEqual(pendingSheet({ contenu: {}, statuts: {} }, start), { cible: "personnage", nom: null });
  const crowd: Fiche = { contenu: { personnages: ["A", "B", "C", "D"].map((nom) => ({ nom })) }, statuts: {} };
  assert.deepEqual(pendingSheet(crowd, [...start, validated("A"), validated("B"), skipped("C")]), { cible: "lieu", nom: null });
  // A sheet the author asked for beyond the main ones consumes nothing, and a secondary set does not settle the main one.
  assert.deepEqual(pendingSheet(crowd, [...start, skipped("Z"), validated("Y"), validated("A")]), { cible: "personnage", nom: "B" });
  const cave: Fiche = { contenu: { personnages: [{ nom: "A" }], lieux: [{ nom: "La grotte" }, { nom: "La plage" }] }, statuts: {} };
  assert.deepEqual(pendingSheet(cave, [...start, validated("A"), skipped("La plage", "lieu")]), { cible: "lieu", nom: "La grotte", unlisted: true });
  assert.equal(pendingSheet(cave, [...start, validated("A"), skipped("La grotte", "lieu")]), null);
  // The sheet proposed as « Le Maître » was renamed « Daigo » in the film sheet.
  assert.deepEqual(pendingSheet({ contenu: { personnages: [{ nom: "Daigo" }, { nom: "L'Élève" }] }, statuts: {} }, firstDone), { cible: "personnage", nom: "L'Élève" });
});

test("les bornes libèrent les fiches ; une conversation déjà passée aux moments ne se les voit pas imposer", () => {
  assert.equal(pendingSheet(sheet, [...start, said("Terminons l'entretien ici : je te laisse tout le reste.", { via: "arret" })]), null);
  const long = [...start, ...Array.from({ length: PLAFOND_MESSAGES_FERME }, () => said("Encore un détail."))];
  assert.equal(pendingSheet(sheet, long), null);
  const others = Array.from({ length: PLAFOND_MESSAGES_FERME - 1 }, () => said(sheetOthersMessage("Le Maître"), { via: "fiche-autres" }));
  assert.equal(pendingSheet(sheet, [...start, ...others]), null, "des « D'autres variantes » sans fin finissent par libérer l'entretien");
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
  const written = writeSheet(sheet, { cible: "personnage", nom: "Le Maître", valeurs: values }, start);
  assert.ok(written.ok);
  const next = note(firstDone, {}, written.fiche);
  assert.match(next, /"personnages":\[\{"nom":"Daigo","role":"","tenue":\{"statut":"fourni"\}|"personnages":\[\{"nom":"Daigo"/);
  assert.ok(!next.includes("visuel") && !next.includes("#4a4e57"));
  assert.equal(next.split("52 ans").length, 2, "les valeurs validées ne sont dites qu'une fois");
  assert.equal(next.split("ardoise").length, 2);
  // Corrected by hand in the brief (the entry lost its `visuel`): the film sheet says it, the recap only names it.
  assert.match(note(firstDone), /« Le Maître » : corrigée depuis, voir la fiche de notes/);
  assert.match(next, /la fiche du personnage « L'Élève »/);
  assert.match(next, /Mini fiches validées par lui :\n- personnage « Le Maître » : \{"nature":"humanoide","nom":"Daigo"/);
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
  assert.equal(other("La jeune élève"), "L'Élève");
  assert.equal(other("La disciple"), "La disciple", "sans mot en commun, c'est un autre sujet");
});

const humanCard = (nom: string, cible = "personnage") => ({
  cible,
  nom,
  variantes: [cible === "lieu" ? { description: "Du sable", palette: [{ role: "sol", nom: "sable" }] } : { nature: "humanoide", age: "20 ans", visage: "rond", palette: [{ role: "principale", nom: "ocre" }] }],
});

test("le sujet du tour : carte attendue absente ou d'un autre sujet, un problème ; les exceptions bornées passent", () => {
  const due = sheetTurn(sheet, firstDone)!;
  assert.match(readTurnCard(undefined, due).problem!, /La carte attendue manque.*nom exact « L'Élève »/);
  assert.match(readTurnCard({ cible: "personnage", nom: "X", variantes: [] }, due).problem!, /inexploitable/);
  for (const wrong of [humanCard("La plage", "lieu"), humanCard("Le Maître")]) {
    const r = readTurnCard(wrong, due);
    assert.equal(r.card, null);
    assert.ok(r.problem);
  }
  assert.equal(readTurnCard(humanCard("La jeune élève"), due).card?.nom, "L'Élève");
  assert.ok(readTurnCard(humanCard("Le marchand"), due).problem);
  // A change of a validated sheet, typed in the chat, comes before the due sheet.
  const retouch = sheetTurn(sheet, [...firstDone, agent("Ok ?"), said("Rends Daigo plus vieux.")])!;
  assert.equal(readTurnCard(humanCard("Daigo"), retouch).card?.nom, "Le Maître");
  assert.equal(readTurnCard(humanCard("Le marchand"), sheetTurn(sheet, [...firstDone, said("Fais la fiche du marchand.")])!).card?.nom, "Le marchand");
  // At the set step, a main character the notes do not list yet may come first; another set may not.
  const setStep = sheetTurn(sheet, [...firstDone, skipped("L'Élève")])!;
  assert.equal(readTurnCard(humanCard("Le rival"), setStep).card?.nom, "Le rival");
  assert.equal(readTurnCard(humanCard("L'arène céleste", "lieu"), setStep).card?.nom, "L'arène");
  assert.ok(readTurnCard(humanCard("La plage", "lieu"), setStep).problem);
});

test("« D'autres variantes » : la même cible et la même identité, sinon un problème", () => {
  const turn = sheetTurn(sheet, [...start, agent("Voici.", { carteFiche: proposal }), said(sheetOthersMessage("Le Maître"), { via: "fiche-autres" })])!;
  assert.equal(readTurnCard(humanCard("Le Maître"), turn).problem, null);
  for (const wrong of [humanCard("L'Élève"), humanCard("Le Maître", "lieu"), undefined]) assert.ok(readTurnCard(wrong, turn).problem);
});

test("le contrôle du skill : mêmes faits que le rangement, aucun sous une carte de changement, un seul renvoi (exécuteur)", () => {
  const check = (options: unknown) => controleurPourSkill("conversation-agent", [], options);
  const turn = sheetTurn(sheet, firstDone);
  assert.equal(check({ sheetTurn: JSON.parse(JSON.stringify(turn)) })!({ reponse: "r" }).length, 1);
  assert.equal(check({ sheetTurn: null }), undefined);
  assert.deepEqual(check({})!({ reponse: "r" }), []);
  // A retouch is judged over the validated values.
  const partial = { carteFiche: { cible: "personnage", nom: "Daigo", variantes: [{ cheveux: "courts" }] } };
  assert.deepEqual(check({ sheetTurn: sheetTurn(sheet, [...firstDone, said("Rends Daigo chauve.")]) })!(partial), []);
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

// --- Les éléments nommés par l'auteur, après les fiches principales (suites du défi de Noël, 01) -----------------------------------------

const mainsDone = [...start, agent("Voici.", { carteFiche: proposal }), validated("Le Maître"), validated("L'Élève"), validated("Karl"), validated("L'arène", "lieu")];
const withNamed = (...nommes: NonNullable<Fiche["nommes"]>): Fiche => ({
  contenu: { ...sheet.contenu, lieux: [{ nom: "L'arène" }, { nom: "La Haute-Ville" }, { nom: "La vue aérienne" }], personnages: [{ nom: "Le Maître" }, { nom: "L'Élève" }, { nom: "Karl" }, { nom: "Brann" }, { nom: "Le chat" }] },
  statuts: { arc: "fourni" },
  nommes,
});

test("éléments nommés : une fiche à la fois après les principales, un élément seulement déduit ne déclenche rien", () => {
  const f = withNamed({ cible: "lieu", nom: "La Haute-Ville" }, { cible: "personnage", nom: "Brann" });
  assert.deepEqual(pendingSheet(f, mainsDone), { cible: "personnage", nom: "Brann", added: true }, "les personnages d'abord, puis les décors");
  const next = [...mainsDone, validated("Brann")];
  assert.deepEqual(pendingSheet(f, next), { cible: "lieu", nom: "La Haute-Ville", added: true });
  assert.equal(pendingSheet(f, [...next, skipped("La Haute-Ville", "lieu")]), null, "« La vue aérienne » et « Le chat », non nommés, ne sont pas demandés");
  assert.equal(pendingSheet(withNamed(), mainsDone), null);
  // Les principales passent avant : tant qu'une fiche principale manque, la file attend.
  assert.deepEqual(pendingSheet(f, [...firstDone]), { cible: "personnage", nom: "L'Élève" });
  // Un élément nommé retiré de la fiche du film ne bloque plus.
  const gone: Fiche = { ...f, contenu: { ...f.contenu, lieux: [{ nom: "L'arène" }] } };
  assert.deepEqual(pendingSheet(gone, next), null);
  // Ajouté tard, après les moments : sa carte vient au tour suivant.
  const late = [...mainsDone, agent("Les moments :"), said(messageValiderSequence(null), { via: "sequence" })];
  assert.deepEqual(pendingSheet(f, late), { cible: "personnage", nom: "Brann", added: true }, "même après les moments");
  assert.deepEqual(pendingSheet(f, [...mainsDone, agent("La suite ?"), said("Ajoute Brann, un vieux forgeron.")]), { cible: "personnage", nom: "Brann", added: true });
  // La carte attendue est celle de l'élément nommé.
  const expected = expectedSheet(f, [...mainsDone, said("Ajoute Brann, un vieux forgeron.")]);
  assert.deepEqual(expected, { cible: "personnage", nom: "Brann", added: true, why: "due" });
  assert.match(note([...mainsDone, said("Ajoute Brann.")], {}, f), /les mini fiches continuent\. Ton sujet de ce tour : la fiche du personnage « Brann », que l'auteur a nommé lui-même/);
});

test("éléments nommés : les bornes libèrent la file, « plus tard pour tous » la vide d'un geste", () => {
  const f = withNamed({ cible: "personnage", nom: "Brann" }, { cible: "lieu", nom: "La Haute-Ville" });
  assert.equal(pendingSheet(f, [...mainsDone, said("Terminons l'entretien ici : je te laisse tout le reste.", { via: "arret" })]), null);
  assert.equal(pendingSheet(f, [...mainsDone, ...Array.from({ length: PLAFOND_MESSAGES_FERME }, () => said("Encore un détail."))]), null);
  const all = said("La fiche de Brann, La Haute-Ville : plus tard, pour tous.", {
    via: "fiche-plus-tard",
    ficheEcartee: { cible: "personnage", nom: "Brann", aussi: [{ cible: "lieu", nom: "La Haute-Ville" }] },
  });
  assert.equal(pendingSheet(f, [...mainsDone, all]), null);
  assert.deepEqual(sheetDecisions([...mainsDone, all]).get("lieu:haute-ville")?.etat ?? sheetDecisions([...mainsDone, all]).get("lieu:haute ville")?.etat, "passee");
});
