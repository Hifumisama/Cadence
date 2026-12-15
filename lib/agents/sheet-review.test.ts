import { test } from "node:test";
import assert from "node:assert/strict";
import { entreeTour } from "./brief-input";
import { carteChangement, ficheApresDecision } from "./chat-change";
import { normaliserSequence } from "./chat-sequence";
import { formulerReponse, normaliserChoix } from "./choice";
import {
  MAX_MOMENTS,
  MESSAGE_ARRET,
  PLAFOND_MESSAGES_FERME,
  appliquerNotes,
  arretDemande,
  changementsDeFiche,
  delegatedLooksLeftBlank,
  demandeAuScenariste,
  detailsAPreciser,
  ficheComplete,
  momentsRequis,
  type Fiche,
} from "./sheet";
import type { Choix, MessageConversation } from "./types";
import { closesInterview, processInterviewNotes, readyAfterTurn, turnMessage } from "../../worker/agents/postProcessing";

const names = (f: Fiche, section = "personnages") => (f.contenu[section] as { nom: string }[]).map((x) => x.nom);
const at = "2026-12-04T10:00:00Z";

/** Every essential settled, and nothing left to specify. */
const done: Fiche = {
  contenu: {
    arc: "A", genreTon: "T", moments: ["Il court."], style: { nom: "S" }, rythme: "vif", dureeEpisodeSecondes: 10, musique: "N/A",
    personnages: [{ nom: "Kenji", tenue: { coupe: "kimono", couleurs: "gris", matieres: "lin", evolution: "aucune" } }],
    lieux: [{ nom: "La savane", aspect: { lumiere: "aube", matieres: "herbe", palette: "ocre" } }],
  },
  statuts: { arc: "fourni", fin: "fourni", genreTon: "fourni", moments: "fourni", personnages: "fourni", lieux: "fourni", style: "fourni", rythme: "fourni", dureeEpisodeSecondes: "fourni" },
  details: { "tenue:kenji": "delegue", "lieu:la savane": "delegue", raccords: "delegue" },
};

// --- 1. A click on a choice card -------------------------------------------------------------------------------------------

const clicked = (choix: Choix, label: string): MessageConversation[] => [
  { role: "user", content: "Un duel.", at },
  { role: "assistant", content: "Alors ?", at, choix },
  { role: "user", content: formulerReponse(choix, [label]), at, choisis: [label], via: "choix" },
];
const card = (question: string, label: string, description: string) =>
  normaliserChoix({ question, multiple: false, options: [{ libelle: label, description }, { libelle: "Je te laisse décider" }] })!;

test("1. un clic « choix » ne clôt pas, ne demande rien et ne retire personne, de la carte jusqu'au bouton « prêt »", () => {
  const open: Fiche = { ...done, statuts: { ...done.statuts, fin: "deduit" } };
  for (const [label, description] of [["Cape", "Le combat se termine ici. Passons au clap."], ["Voile", "Et si elle disparaissait ?"], ["Ultimatum", "Le sabreur ordonne : retire Kenji."]] as const) {
    const history = clicked(card("Et ensuite ?", label, description), label);
    const { sent, fiche } = processInterviewNotes(open, { modifications: {}, sources: [] }, history, []);
    assert.equal(arretDemande(sent.at(-1)!), false, label);
    assert.equal(demandeAuScenariste(sent.at(-1)!), false, label);
    assert.deepEqual(names(fiche), ["Kenji"], label);
    // The notes step, the turn step and the service read the same stored messages.
    assert.equal(ficheComplete(fiche, sent), false, label);
    assert.equal(closesInterview(open, ficheComplete(fiche, sent), sent, false), false, label);
    assert.equal(closesInterview(open, true, sent, true), false, "une carte attend, le clic ne passe pas outre");
    assert.match(history.at(-1)!.content, new RegExp(label), "le modèle lit toujours le texte enrichi");
  }
  assert.equal(arretDemande({ content: MESSAGE_ARRET, via: "arret" }), true, "le bouton arrête");
  assert.equal(arretDemande("On peut s'arrêter là."), true, "un message écrit aussi");
});

// --- 2. Additive merge -------------------------------------------------------------------------------------------------------

const patch = (before: Fiche, message: string, modifications: Record<string, unknown>, retraits: unknown[] = []) => appliquerNotes(before, { modifications, sources: [], retraits }, ["Un film.", message]);
const duo: Fiche = { contenu: { personnages: [{ nom: "Le Maître", apparence: "sobre", tenue: { coupe: "kimono" } }] }, statuts: { personnages: "fourni" }, details: { "tenue:le maitre": "fourni" } };

test("2. fusion additive : ni identité déplacée sans renommage, ni doublon, ni homonyme touché au hasard", () => {
  const added = patch(duo, "Ajoute Maya.", { personnages: [{ nom: "Maya", apparence: "sobre" }] });
  assert.deepEqual(names(added), ["Le Maître", "Maya"]);
  const twice = patch({ contenu: {}, statuts: {} }, "Un maître.", { personnages: [{ nom: "Le Maître", age: "50 ans" }, { nom: "maître", apparence: "sobre" }] });
  assert.deepEqual(twice.contenu.personnages, [{ nom: "Le Maître", age: "50 ans", apparence: "sobre" }]);
  const camilles: Fiche = { contenu: { personnages: [{ nom: "Camille", role: "mère" }, { nom: "Camille", role: "fille" }] }, statuts: {} };
  assert.deepEqual(patch(camilles, "Elle a froid.", { personnages: [{ nom: "Camille", apparence: "pâle" }] }).contenu.personnages, camilles.contenu.personnages);
  assert.deepEqual((patch(camilles, "La fille est pâle.", { personnages: [{ nom: "Camille", role: "fille", apparence: "pâle" }] }).contenu.personnages as unknown[])[1], { nom: "Camille", role: "fille", apparence: "pâle" });
  assert.equal(names(patch(camilles, "Enlève Camille.", {}, [{ section: "personnages", nom: "Camille", citation: "Enlève Camille" }])).length, 2, "deux homonymes : aucun ne part");
  const pet: Fiche = { contenu: { personnages: [{ nom: "Lina" }, { nom: "Mochi", role: "le chat de Lina" }] }, statuts: {} };
  assert.deepEqual(names(patch(pet, "Enlève le chat.", { personnages: pet.contenu.personnages }, [{ section: "personnages", nom: "Mochi", citation: "Enlève le chat" }])), ["Lina"]);
});

test("2. l'article ou la casse d'un nom ne fait pas perdre le statut des détails", () => {
  const f = patch(duo, "Il est grand.", { personnages: [{ nom: "maître", apparence: "grand" }] });
  assert.deepEqual(names(f), ["Le Maître"]);
  assert.equal(f.details?.["tenue:le maitre"], "fourni");
  const quoted = appliquerNotes(duo, { modifications: {}, details: [{ detail: "tenue:Maître", origine: "dit", citation: "sa tenue est un kimono" }] }, ["Un film.", "sa tenue est un kimono"]);
  assert.deepEqual(Object.keys(quoted.details ?? {}).filter((k) => k.startsWith("tenue:")), ["tenue:le maitre"]);
});

test("2. « finalement, plutôt la jungle » remplace le décor, avec la carte quand il était tranché", () => {
  const message = "Finalement, plutôt la jungle.";
  const output = { modifications: { lieux: [{ nom: "La jungle" }] }, sources: [] };
  const after = appliquerNotes(done, output, ["Un film.", message]);
  assert.deepEqual(names(after, "lieux"), ["La jungle"]);
  const changes = changementsDeFiche(done, after, output, ["Un film.", message]);
  assert.deepEqual(changes.map((c) => c.cle), ["lieux"]);
  const kept = ficheApresDecision(after, carteChangement(done, changes, [])!, "garder");
  assert.deepEqual(names(kept, "lieux"), ["La savane"]);
  assert.equal(kept.details?.["lieu:la savane"], "delegue", "le décor repris garde son statut");
  assert.deepEqual(names(patch(done, "Ajoute aussi une jungle.", output.modifications), "lieux"), ["La savane", "La jungle"]);
  const two: Fiche = { contenu: { lieux: [{ nom: "La savane" }, { nom: "La grotte" }] }, statuts: {} };
  assert.equal(names(patch(two, message, output.modifications), "lieux").length, 3, "lequel remplacer n'est pas dit : tous restent");
});

// --- 3. Handing over ---------------------------------------------------------------------------------------------------------

function delegated(message: string, section: string, { question = "Alors ?", citation = message, choix }: { question?: string; citation?: string; choix?: Choix } = {}) {
  const conversation = [
    { role: "user", content: "Un duel." },
    { role: "assistant", content: question, ...(choix ? { choix } : {}) },
    { role: "user", content: message, ...(choix ? { choisis: [message], via: "choix" } : {}) },
  ];
  const sources = section === "fin" ? [] : [{ section, origine: "delegue", citation }];
  const fin = section === "fin" ? { origine: "delegue", citation } : undefined;
  return appliquerNotes({ contenu: {}, statuts: {} }, { modifications: section === "fin" ? {} : { [section]: "x" }, sources, fin }, ["Un duel.", message], conversation).statuts[section];
}

test("3. cession : écrite par l'auteur, jamais niée, limitée à ce qu'elle nomme", () => {
  const rhythm = "Carte blanche pour le rythme";
  assert.equal(delegated(rhythm, "rythme"), "delegue");
  assert.equal(delegated(rhythm, "fin", { question: "Et la fin ?" }), undefined);
  assert.equal(delegated(rhythm, "fin", { citation: "Carte blanche" }), undefined);
  assert.notEqual(delegated("Pas de carte blanche pour la tenue", "rythme", { citation: "carte blanche" }), "delegue");
  assert.equal(delegated("Je te laisse choisir le rythme, mais je veux une fin joyeuse", "fin", { citation: "Je te laisse choisir" }), undefined);
  assert.equal(delegated("Carte blanche", "fin"), "delegue");
  assert.equal(delegated("Tu peux décider de la fin", "fin"), "delegue");
  assert.equal(delegated("C'est toi qui tranches", "fin", { question: "Et la fin ?" }), "delegue");
  assert.equal(delegated("Je te laisse décider", "fin", { question: "J'ai trois propositions.", choix: card("Quelle fin ?", "Une victoire", "x") }), "delegue");
});

// --- 4. Closing ---------------------------------------------------------------------------------------------------------------

test("4. la borne libère les détails seulement, et « prêt » attend la décision sur la carte de changement", () => {
  const many = Array.from({ length: PLAFOND_MESSAGES_FERME * 2 }, (_, i) => `message ${i}`);
  assert.equal(ficheComplete({ ...done, details: {} }, many), true);
  assert.equal(ficheComplete({ ...done, statuts: { ...done.statuts, fin: "deduit" } }, many), false);
  const changement = { points: [{ cle: "genreTon", libelle: "ton", sujet: "ton", avant: "a", apres: "b", cadre: false }], aRevoir: [] };
  assert.equal(readyAfterTurn(true, turnMessage({ reponse: "On change ?" }, null, changement)), false);
  assert.equal(readyAfterTurn(true, turnMessage({ reponse: "Voilà." }, null, null)), true);
});

// --- 5. The change card is the only subject -----------------------------------------------------------------------------------

test("5. sous une carte de changement : la note s'arrête là, et la séquence du tour est écartée", () => {
  const changement = { cle: "genreTon", libelle: "ton", avant: "a", apres: "b" };
  const note = entreeTour([{ role: "user", content: "Plutôt joyeux." }], { ...done, statuts: {} }, { manques: ["la fin"], details: ["la musique"], complete: false }, undefined, [changement]).at(-1)!.content;
  assert.match(note, /après sa décision\.\]$/);
  const sequence = { moments: ["Il court.", "Il tombe."], tempsFort: 1 };
  const card = { points: [{ ...changement, sujet: "ton", cadre: false }], aRevoir: [] };
  assert.equal(turnMessage({ reponse: "On change ?", sequence, synopsis: "Un duel." }, null, card).sequence, undefined);
  assert.ok(turnMessage({ reponse: "Voilà.", sequence }, null, null).sequence);
});

// --- 6. One presence rule for a delegated look ---------------------------------------------------------------------------------

test("6. décor ou tenue délégués : le renvoi et le suivi demandent la même chose", () => {
  for (const [key, section, item] of [
    ["tenue:Kenji", "personnages", { nom: "Kenji", tenue: { coupe: "kimono", couleurs: "gris" } }],
    ["lieu:La savane", "lieux", { nom: "La savane", aspect: { lumiere: "aube", palette: "ocre" } }],
  ] as const) {
    const output = { modifications: { [section]: [item] }, details: [{ detail: key, origine: "delegue", citation: "Je te laisse décider" }] };
    assert.equal(delegatedLooksLeftBlank(output, { fiche: { contenu: {} } }).length, 1, key);
    const sheet = appliquerNotes({ contenu: {}, statuts: {} }, output, ["Un duel.", "Je te laisse décider"]);
    assert.ok(detailsAPreciser(sheet).some((d) => d.cle.startsWith(key.slice(0, key.indexOf(":") + 1))), key);
  }
});

// --- 7. Forty moments at most --------------------------------------------------------------------------------------------------

test("7. la note ne demande jamais plus de moments que la carte n'en accepte", () => {
  assert.equal(momentsRequis(600), MAX_MOMENTS);
  assert.ok(normaliserSequence({ moments: Array.from({ length: momentsRequis(600) }, (_, i) => `Il fait ${i}.`) }));
});
