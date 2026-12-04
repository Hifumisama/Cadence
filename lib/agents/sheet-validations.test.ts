import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isCardMessage } from "./card-messages";
import { messageValiderSequence, normaliserSequence, sequenceValidee } from "./chat-sequence";
import { MESSAGE_VALIDER_SYNOPSIS } from "./chat-synopsis";
import { MESSAGE_ARRET, PLAFOND_MESSAGES_DETAILS, SECTIONS_CADRE, appliquerNotes, contredit, demandeAuScenariste, ficheComplete, lireFiche, suppositions, type Fiche } from "./sheet";
import { carteChangement, ficheApresDecision, messageDecision } from "./chat-change";
import { closesInterview } from "../../worker/agents/postProcessing";

type Turn = { trace: number; entree: { fiche: unknown; conversation: { qui: string; texte: string }[] }; sortie: unknown };
const interview = JSON.parse(readFileSync(new URL("./fixtures/entretien-lion.json", import.meta.url), "utf-8")) as {
  notes: Turn[];
  scenariste: { trace: number; sortie: { sequence?: unknown } }[];
};

const conversationOf = (t: Turn) => t.entree.conversation.map((m) => ({ role: m.qui === "utilisateur" ? "user" : "assistant", content: m.texte }));
const authorOf = (t: Turn) => conversationOf(t).filter((m) => m.role === "user").map((m) => m.content);
const turn = (trace: number) => interview.notes.find((t) => t.trace === trace)!;

/** The notes outputs replayed in memory, each applied to the sheet the previous one left. */
function replay(): Map<number, Fiche> {
  const sheets = new Map<number, Fiche>();
  let sheet = lireFiche(interview.notes[0]!.entree.fiche);
  for (const t of interview.notes) {
    sheet = appliquerNotes(sheet, t.sortie, authorOf(t), conversationOf(t), SECTIONS_CADRE);
    sheets.set(t.trace, sheet);
  }
  return sheets;
}

/** A sheet with every essential settled and no detail to specify. */
const settled: Fiche = {
  contenu: { arc: "A", genreTon: "T", moments: ["Il court."], personnages: [{ nom: "Théo" }], style: { nom: "S" }, rythme: "vif", dureeEpisodeSecondes: 10, lieux: [{ nom: "La rue", aspect: { lumiere: "soir", matieres: "pavés", palette: "ocre" } }], musique: "N/A" },
  statuts: { arc: "fourni", genreTon: "fourni", moments: "fourni", personnages: "fourni", fin: "fourni", style: "fourni", rythme: "fourni", dureeEpisodeSecondes: "fourni" },
  details: { "tenue:theo": "delegue", "lieu:la rue": "delegue", raccords: "delegue" },
};
settled.contenu.personnages = [{ nom: "Théo", tenue: { coupe: "parka", couleurs: "gris", matieres: "nylon", evolution: "aucune" } }];

test("1. messages de carte : les métadonnées, sinon les seules formes générées (anciennes comprises)", () => {
  const generated = [
    MESSAGE_VALIDER_SYNOPSIS, messageValiderSequence(null), messageValiderSequence(3),
    "Je garde l'ancienne version.", "Je garde l'ancienne version (genre et ton).", "Je prends la nouvelle direction (arc : B). Revois ce qui en dépend : x.",
    "Je prends la nouvelle direction. Revois ce qui en dépend : les moments du film seront réécrits pour suivre.",
  ];
  for (const m of generated) assert.ok(isCardMessage(m), m);
  for (const m of ["Je garde l'ancienne version, mais le lion devient un tigre.", "Je prends la nouvelle direction, mais le lion reste dans la savane.", "Je valide la séquence telle quelle, mais ajoute une fin.", MESSAGE_ARRET])
    assert.ok(!isCardMessage(m), m);
  assert.ok(isCardMessage({ content: "texte", decision: "garder" }) && isCardMessage({ content: "texte", via: "sequence" }));
  assert.ok(!isCardMessage({ content: "Vif", via: "choix" }));
});

test("entretien du lion : les moments ne sont jamais « fourni » avant la validation de la séquence", () => {
  const sheets = replay();
  for (const [trace, sheet] of sheets) assert.notEqual(sheet.statuts.moments, "fourni", `trace ${trace}`);
  assert.notEqual(sheets.get(484)!.statuts.moments, "delegue", "« tu peux m'en proposer une ? » ne délègue pas la séquence");
  // On the card's message, the code (postProcessing) is what makes the sequence the user's.
  const card = normaliserSequence(interview.scenariste.find((s) => s.trace === 485)!.sortie.sequence)!;
  const last = authorOf(turn(486)).at(-1)!;
  assert.equal(last, messageValiderSequence(null));
  assert.deepEqual(sequenceValidee([{ role: "assistant", content: "", sequence: card }, { role: "user", content: last }]), card.moments.map((m, i) => (card.tempsFort === i + 1 ? `${m} (temps fort)` : m)));
});

test("trace 460 : une citation d'un message de carte ne prouve rien, même sur la fiche d'origine", () => {
  const t = turn(460);
  const sheet = appliquerNotes(lireFiche(t.entree.fiche), t.sortie, authorOf(t), conversationOf(t), SECTIONS_CADRE);
  assert.equal(sheet.statuts.moments, "deduit");
  assert.equal(sheet.statuts.arc, "fourni", "ce qui était tranché le reste");
});

test("trace 474 : demander des idées ne délègue pas les lieux, et l'entretien ne se ferme pas sur ce message", () => {
  const sheet = replay().get(474)!;
  const author = authorOf(turn(474));
  assert.equal(author.at(-1), "Tu as des idées ? hésite pas à me les proposer :).");
  assert.equal(sheet.statuts.lieux, "deduit");
  assert.equal(sheet.details?.["lieu:la savane"], "deduit");
  assert.equal(closesInterview(sheet, true, author, false), false);
  assert.equal(replay().get(476)!.statuts.lieux, "deduit", "choisir une proposition (« Conte de fées ») ne délègue rien non plus");
});

test("une délégation formulée avec une demande reste reconnue : globale, explicite ou arrêt", () => {
  const apply = (message: string, citation: string) =>
    appliquerNotes({ contenu: {}, statuts: {} }, { modifications: { rythme: "vif" }, sources: [{ section: "rythme", origine: "delegue", citation }] }, ["Un phare.", message]).statuts.rythme;
  assert.equal(apply("Je te laisse tout le reste, d'accord ?", "Je te laisse tout le reste"), "delegue");
  assert.equal(apply("Le rythme, je te laisse choisir, ça te va ?", "je te laisse choisir"), "delegue");
  assert.equal(apply("On peut s'arrêter là ?", "On peut s'arrêter là"), "delegue");
  assert.equal(apply("Tu as une idée de rythme ?", "Tu as une idée de rythme"), "deduit");
  assert.equal(apply("Propose-moi un rythme.", "Propose-moi un rythme"), "deduit");
});

test("3. message de décision : les libellés des points, sans les valeurs", () => {
  const avant: Fiche = { contenu: { genreTon: "Drame" }, statuts: { genreTon: "fourni" } };
  const carte = carteChangement(avant, [{ cle: "genreTon", libelle: "ton", avant: "Drame", apres: "Comédie" }], [])!;
  assert.equal(messageDecision(carte, "garder"), "Je garde l'ancienne version (genre et ton).");
  assert.doesNotMatch(messageDecision(carte, "nouveau"), /Drame|Comédie/);
  assert.ok(isCardMessage(messageDecision(carte, "garder")) && isCardMessage(messageDecision(carte, "nouveau")));
});

test("4. « prendre la nouvelle » : les sections dépendantes absentes de la carte sont à revalider", () => {
  const avant: Fiche = { contenu: { arc: "A", moments: ["Il court."], genreTon: "T" }, statuts: { arc: "fourni", moments: "fourni", genreTon: "fourni" } };
  const carte = carteChangement(avant, [{ cle: "arc", libelle: "synopsis", avant: "A", apres: "B" }], [])!;
  assert.deepEqual(ficheApresDecision(avant, carte, "nouveau").statuts, { arc: "fourni", moments: "deduit", genreTon: "fourni" });
  assert.equal(ficheApresDecision(avant, carte, "garder").statuts.moments, "fourni");
});

test("6. moments : les siens s'il les écrit tous, pas sur une précision ni un long assentiment", () => {
  const moments = ["La souris court.", "Le lion rugit. (temps fort)"];
  const apply = (message: string, citation = message) =>
    appliquerNotes({ contenu: {}, statuts: {} }, { modifications: { moments }, sources: [{ section: "moments", origine: "dit", citation }] }, [message]).statuts.moments;
  assert.equal(apply("La souris court. Puis le lion rugit !", "La souris court"), "fourni");
  assert.equal(apply("La souris court.", "La souris court"), "deduit");
  assert.equal(apply("Oui ça me va très bien comme ça"), "deduit");
  assert.equal(apply("1. La souris court — Comment ? La souris court. Le lion rugit.", "La souris court"), "fourni");
  assert.equal(apply("1. La souris court. Le lion rugit. — Ça va ? Oui", "La souris court"), "deduit", "l'intitulé d'une question n'est pas son texte");
});

test("6. un assentiment court sous la seule carte de séquence vaut le clic", () => {
  const sequence = { moments: ["La souris court.", "Le lion rugit."], tempsFort: 2 };
  const card = { role: "assistant", content: "Voici.", sequence };
  const answer = (content: string, previous: object = card) => sequenceValidee([previous as typeof card, { role: "user", content }]);
  for (const m of ["Ça me va", "ok", "Oui, c'est parfait !"]) assert.deepEqual(answer(m), ["La souris court.", "Le lion rugit. (temps fort)"], m);
  for (const m of ["ok ?", "ça me va mais enlève la fin", "Oui, et pour la musique du piano"]) assert.equal(answer(m), null, m);
  assert.equal(answer("ok", { ...card, questions: { sujet: "La fin", questions: [] } }), null, "autre chose est soumis");
  assert.equal(answer("ok", { role: "assistant", content: "Et le ton ?" }), null, "sans carte juste avant");
});

test("7. une demande ne retient pas la fiche, seulement la clôture automatique ; la réponse de carte se juge sur ce qui est tapé", () => {
  const asked = ["Un phare.", "Tu as des idées ?"];
  assert.equal(ficheComplete(settled, asked), true, "après la réponse du scénariste, la fiche seule décide");
  const open: Fiche = { ...settled, statuts: {} };
  assert.equal(closesInterview(open, true, asked, false), false);
  assert.equal(closesInterview(open, true, ["Un phare.", "ok"], false), true);
  assert.equal(closesInterview(open, true, ["Un phare.", "ok"], true), false, "une carte attend");
  assert.equal(closesInterview(open, true, ["Un phare.", "On peut s'arrêter là ?"], true), true);
  assert.equal(closesInterview(settled, true, ["Un phare.", "ok", "merci"], false), false, "déjà prête : pas de seconde annonce");
  const reply = "1. Rythme — Tu le vois comment ? Vif";
  assert.equal(demandeAuScenariste(reply), false);
  assert.equal(demandeAuScenariste("1. Rythme — Tu le vois comment ? Tu as des idées ?"), true);
  assert.equal(closesInterview(open, true, ["Un phare.", reply], false), true);
});

test("7. plafond des détails : validations et décisions ne comptent pas, les réponses aux cartes si", () => {
  const open: Fiche = { ...settled, details: { "lieu:la rue": "delegue" } }; // the first set is settled, other details are not
  const author = (n: number) => Array.from({ length: n }, (_, i) => `message ${i}`);
  assert.equal(ficheComplete(open, author(PLAFOND_MESSAGES_DETAILS)), true);
  assert.equal(ficheComplete(open, [...author(PLAFOND_MESSAGES_DETAILS - 1), MESSAGE_VALIDER_SYNOPSIS]), false);
  assert.equal(ficheComplete(open, [...author(PLAFOND_MESSAGES_DETAILS - 1), "1. Rythme — Lequel ? Vif"]), true);
});

test("8. délégation : une cession affirmative ou impérative, jamais une question ni une négation", () => {
  const apply = (message: string, citation: string) =>
    appliquerNotes({ contenu: {}, statuts: {} }, { modifications: { rythme: "vif" }, sources: [{ section: "rythme", origine: "delegue", citation }] }, ["Un phare.", message]).statuts.rythme;
  const yes: [string, string][] = [
    ["Je te laisse tout le reste, d'accord ?", "Je te laisse tout le reste"],
    ["Le rythme, choisis toi-même, d'accord ?", "choisis toi-même"],
    ["Le rythme, je te laisse choisir, ça te va ?", "je te laisse choisir"],
    ["Fais comme tu veux. Tu me proposes un titre ?", "Fais comme tu veux"],
    ["On peut s'arrêter là ?", "On peut s'arrêter là"],
    ["1. Rythme — Tu veux que je choisisse ? Je te laisse choisir", "Je te laisse choisir"],
  ];
  const no: [string, string][] = [
    ["Tu veux que je te laisse décider du rythme ?", "je te laisse décider"],
    ["On garde le même rythme pour le reste ?", "le reste"],
    ["T'aurais des idées de rythme", "des idées de rythme"],
    ["Je ne te laisse pas décider du rythme.", "décider du rythme"],
    ["Ne choisis pas le reste.", "le reste"],
    ["Tu as des idées ? hésite pas à me les proposer :).", "hésite pas à me les proposer"],
    ["Propose-moi un rythme.", "Propose-moi un rythme"],
    ["Conte de fées ce sera très bien !", "Conte de fées ce sera très bien"], // a picked proposal is said, not delegated
  ];
  for (const [m, c] of yes) assert.equal(apply(m, c), "delegue", m);
  for (const [m, c] of no) assert.equal(apply(m, c), "deduit", m);
});

test("9. suppositions : un détail déduit sous une section déléguée reste listé", () => {
  const sheet: Fiche = { contenu: { personnages: [{ nom: "Théo", tenue: { couleurs: "gris", coupe: "parka" } }] }, statuts: { personnages: "delegue" }, details: { "tenue:theo": "deduit" } };
  assert.deepEqual(suppositions(sheet), ["tenue:theo"]);
  assert.deepEqual(suppositions({ ...sheet, details: { "tenue:theo": "delegue" } }), []);
  assert.deepEqual(suppositions({ ...sheet, statuts: { personnages: "deduit" } }), ["personnages"]);
});

test("10. contredit : les pièces s'apparient une à une", () => {
  const gloves = [{ piece: "gant", couleur: "ocre" }, { piece: "gant", couleur: "bleu" }];
  assert.equal(contredit(gloves, structuredClone(gloves)), false);
  assert.equal(contredit(gloves, [...gloves].reverse()), false);
  assert.equal(contredit([gloves[0], gloves[0]], [gloves[0]]), true, "un des deux gants identiques retiré");
  assert.equal(contredit([{ piece: "gant" }, gloves[0]], [gloves[0], { piece: "gant", couleur: "vert" }]), false, "chacun trouve sa suite");
});
