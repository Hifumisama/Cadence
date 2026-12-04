import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isCardMessage } from "./card-messages";
import { messageValiderSequence, normaliserSequence, sequenceValidee } from "./chat-sequence";
import { MESSAGE_VALIDER_SYNOPSIS } from "./chat-synopsis";
import { MESSAGE_ARRET, PLAFOND_MESSAGES_DETAILS, SECTIONS_CADRE, appliquerNotes, demandeAuScenariste, ficheComplete, lireFiche, type Fiche } from "./sheet";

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
  contenu: { arc: "A", genreTon: "T", moments: ["Il court."], personnages: [{ nom: "Théo" }], style: { nom: "S" }, rythme: "vif", dureeEpisodeSecondes: 10 },
  statuts: { arc: "fourni", genreTon: "fourni", moments: "fourni", personnages: "fourni", fin: "fourni", style: "fourni", rythme: "fourni", dureeEpisodeSecondes: "fourni" },
  details: { "tenue:theo": "delegue", raccords: "delegue" },
};
settled.contenu.personnages = [{ nom: "Théo", tenue: { coupe: "parka", couleurs: "gris", evolution: "aucune" } }];

test("messages de carte : reconnus, et eux seuls", () => {
  for (const m of [MESSAGE_VALIDER_SYNOPSIS, messageValiderSequence(null), messageValiderSequence(3), "Je garde l'ancienne version (arc : A).", "Je prends la nouvelle direction (arc : B). Revois ce qui en dépend : x."])
    assert.ok(isCardMessage(m), m);
  for (const m of ["Je valide la séquence telle quelle, mais ajoute une fin.", "Un mélange : de l'ancienne version je garde …", "Conte de fées ce sera très bien !", MESSAGE_ARRET])
    assert.ok(!isCardMessage(m), m);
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

test("trace 474 : demander des idées ne délègue pas les lieux, et la fiche n'est pas complète sur ce message", () => {
  const sheet = replay().get(474)!;
  const author = authorOf(turn(474));
  assert.equal(author.at(-1), "Tu as des idées ? hésite pas à me les proposer :).");
  assert.equal(sheet.statuts.lieux, "deduit");
  assert.equal(sheet.details?.["lieu:la savane"], "deduit");
  assert.equal(ficheComplete(sheet, author), false);
  assert.equal(replay().get(476)!.statuts.lieux, "delegue", "la réponse suivante, elle, laisse choisir");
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

test("moments : ceux que l'auteur écrit lui-même sont les siens, pas une réponse brève sur un temps", () => {
  const moments = ["La souris observe le lion."];
  const apply = (message: string) =>
    appliquerNotes({ contenu: {}, statuts: {} }, { modifications: { moments }, sources: [{ section: "moments", origine: "dit", citation: message }] }, [message]).statuts.moments;
  assert.equal(apply("La souris observe le lion pris au filet."), "fourni");
  assert.equal(apply("Rapide et fluide"), "deduit");
});

test("ficheComplete : jamais en pleine demande, sauf arrêt demandé", () => {
  assert.equal(ficheComplete(settled, ["Un phare.", "ok"]), true);
  assert.equal(ficheComplete(settled, ["Un phare.", "Tu as des idées ?"]), false);
  assert.equal(ficheComplete(settled, ["Un phare.", "Propose-moi la suite."]), false);
  assert.equal(ficheComplete(settled, ["Un phare.", "Je te laisse tout le reste, d'accord ?"]), false, "la délégation compte, mais la question attend sa réponse");
  assert.equal(ficheComplete(settled, ["Un phare.", "On peut s'arrêter là ?"]), true, "un arrêt demandé clôt, même en question");
  assert.equal(ficheComplete(settled, ["Un phare.", MESSAGE_VALIDER_SYNOPSIS]), true);
});

test("ficheComplete : les clics sur les cartes ne comptent pas dans le plafond des détails", () => {
  const open: Fiche = { ...settled, details: {} };
  const author = (n: number) => Array.from({ length: n }, (_, i) => `message ${i}`);
  assert.equal(ficheComplete(open, author(PLAFOND_MESSAGES_DETAILS)), true);
  assert.equal(ficheComplete(open, [...author(PLAFOND_MESSAGES_DETAILS - 1), MESSAGE_VALIDER_SYNOPSIS]), false);
  const users = authorOf(turn(474));
  assert.equal(users.length, PLAFOND_MESSAGES_DETAILS);
  assert.ok(users.filter(isCardMessage).length > 0);
  assert.equal(ficheComplete(open, users.map((m) => (demandeAuScenariste(m) ? "ok" : m))), false, "même sans la demande, le plafond n'est pas atteint");
});
