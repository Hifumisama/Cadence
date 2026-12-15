import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noteChangements } from "./brief-input";
import { MESSAGE_VALIDER_SYNOPSIS } from "./chat-synopsis";
import {
  MESSAGE_ARRET,
  PLAFOND_MESSAGES_DETAILS,
  PLAFOND_MESSAGES_FERME,
  SECTIONS_CADRE,
  appliquerNotes,
  changementsDeFiche,
  delegatedLooksLeftBlank,
  detailsAPreciser,
  ficheComplete,
  lireFiche,
  suppositions,
  type Fiche,
} from "./sheet";
import { controleurPourSkill } from "../llm/checks";
import { chargerSkill } from "../llm/skills";

type Turn = { trace: number; entree: { fiche: unknown; conversation: { qui: string; texte: string }[] }; sortie: Record<string, unknown> };
const duel = JSON.parse(readFileSync(new URL("./fixtures/entretien-duel.json", import.meta.url), "utf-8")) as { notes: Turn[] };

const turn = (trace: number) => duel.notes.find((t) => t.trace === trace)!;
const conversationOf = (t: Turn) => t.entree.conversation.map((m) => ({ role: m.qui === "utilisateur" ? "user" : "assistant", content: m.texte }));
const authorOf = (t: Turn) => conversationOf(t).filter((m) => m.role === "user").map((m) => m.content);
const replayTurn = (t: Turn, before: Fiche = lireFiche(t.entree.fiche)) => appliquerNotes(before, t.sortie, authorOf(t), conversationOf(t), SECTIONS_CADRE);

type Item = { nom: string; role?: string; apparence?: string; tenue?: Record<string, unknown> };
const people = (f: Fiche) => f.contenu.personnages as Item[];
const named = (f: Fiche, nom: string) => people(f).find((p) => p.nom === nom)!;

// --- 1. The patch of a list is merged ----------------------------------------------------------------------------------------

test("duel, traces 523 puis 527 : la tenue de l'élève, omise par le patch, reste", () => {
  const first = replayTurn(turn(523));
  assert.equal(named(first, "L'Élève").tenue?.coupe, "Tenue légère de danseuse martiale");
  assert.equal(named(first, "Le Maître").tenue?.coupe, "Style Guerrier Zen, noble et spirituel");
  const then = replayTurn(turn(527), first);
  assert.equal(named(then, "L'Élève").tenue?.coupe, "Tenue légère de danseuse martiale");
  assert.equal(people(then).length, 2);
});

const cast: Fiche = {
  contenu: {
    personnages: [
      { nom: "Lina", role: "héroïne", apparence: "brune, nattes", tenue: { coupe: "cape", couleurs: "rouille", matieres: "laine" } },
      { nom: "Mochi", role: "le chat de Lina", apparence: "chat roux" },
    ],
    moments: ["Lina court.", "Mochi saute."],
  },
  statuts: { personnages: "fourni", moments: "fourni" },
  details: { "tenue:lina": "fourni" },
};
const patched = (message: string, personnages: unknown[] | undefined, before: Fiche = cast, retraits: unknown[] = []) =>
  appliquerNotes(before, { modifications: personnages ? { personnages } : {}, sources: [], retraits }, ["Une fille et son chat.", message]);
const mochi = (citation: string) => [{ section: "personnages", nom: "Mochi", citation }];
const names = (f: Fiche) => people(f).map((p) => p.nom);
const lina = { nom: "Lina", role: "héroïne", apparence: "brune, cheveux courts", tenue: { couleurs: "bleu nuit" } };

test("fusion par nom, champ par champ, sous-objets compris ; les moments restent remplacés en entier", () => {
  const f = patched("Elle a les cheveux courts.", [{ ...lina, nom: "lina", age: "" }]);
  assert.deepEqual(names(f), ["Lina", "Mochi"], "le nom noté garde son écriture");
  assert.deepEqual(people(f)[0]!.tenue, { coupe: "cape", couleurs: "bleu nuit", matieres: "laine", statut: "fourni" });
  assert.equal(people(f)[0]!.apparence, "brune, cheveux courts");
  const moments = appliquerNotes(cast, { modifications: { moments: ["Lina dort."] }, sources: [] }, ["x"]).contenu.moments;
  assert.deepEqual(moments, ["Lina dort."]);
});

test("suppression voulue : les notes la désignent, le code vérifie la citation et l'unicité", () => {
  assert.deepEqual(names(patched("Enlève Mochi.", undefined, cast, mochi("Enlève Mochi"))), ["Lina"], "même si les notes n'écrivent rien d'autre");
  assert.deepEqual(names(patched("Finalement, enlève le chat ^^", [lina], cast, mochi("enlève le CHAT"))), ["Lina"], "casse et ponctuation ignorées");
  assert.deepEqual(names(patched("On peut supprimer… non, retire Mochi du film.", [lina], cast, mochi("retire Mochi du film"))), ["Lina"]);
  assert.deepEqual(names(patched("Enlève le chat.", [lina, { nom: "Mochi" }], cast, [{ section: "personnages", nom: "le chat", citation: "Enlève le chat" }])), ["Lina"], "désigné par son rôle, même recopié par les notes");
  // Without a quotation of the last message, nothing leaves: the model alone does not decide.
  for (const m of ["Elle retire sa cape.", "Sans le chat, elle serait perdue.", "Une autre chose."])
    assert.deepEqual(names(patched(m, [lina], cast, mochi("enlève le chat"))), ["Lina", "Mochi"], m);
  assert.deepEqual(names(patched("Enlève le chat.", [lina], cast, mochi(""))), ["Lina", "Mochi"], "citation vide");
  assert.deepEqual(names(patched("Enlève le chat.", [lina], cast, [{ section: "lieux", nom: "Mochi", citation: "Enlève le chat" }])), ["Lina", "Mochi"], "mauvaise section");
  assert.deepEqual(names(patched("Enlève le chat.", [lina], cast, [{ section: "personnages", nom: "Inconnu", citation: "Enlève le chat" }])), ["Lina", "Mochi"], "nom inconnu");
  const places: Fiche = { contenu: { lieux: [{ nom: "La savane" }] }, statuts: { lieux: "fourni" } };
  const swapped = appliquerNotes(places, { modifications: { lieux: [{ nom: "La jungle" }] }, sources: [], retraits: [{ section: "lieux", nom: "La savane", citation: "Remplace la savane" }] }, ["Remplace la savane par la jungle."]);
  assert.deepEqual(swapped.contenu.lieux, [{ nom: "La jungle" }]);
});

test("suppression et renommage suivent le détail d'un nom à article", () => {
  const f: Fiche = { contenu: { personnages: [{ nom: "Le Maître", apparence: "sobre" }, { nom: "L'Élève" }] }, statuts: {}, details: { "tenue:le maitre": "delegue", "tenue:l eleve": "fourni" } };
  const renamed = appliquerNotes(f, { modifications: { personnages: [{ nom: "Kenji", apparence: "sobre" }] } }, ["Le maître s'appelle Kenji."]);
  assert.deepEqual([renamed.details?.["tenue:kenji"], renamed.details?.["tenue:le maitre"]], ["delegue", undefined]);
  const removed = appliquerNotes(f, { modifications: {}, retraits: [{ section: "personnages", nom: "L'Élève", citation: "Enlève l’élève" }] }, ["Enlève l'élève."]);
  assert.deepEqual(names(removed), ["Le Maître"]);
  assert.equal(removed.details?.["tenue:l eleve"], undefined);
});

test("renommage : seulement dit par l'auteur ; les champs et le détail suivent", () => {
  const said = patched("Renomme Lina en Maya.", [{ nom: "Maya", role: "héroïne" }]);
  assert.deepEqual(names(said), ["Maya", "Mochi"]);
  assert.equal(people(said)[0]!.tenue?.couleurs, "rouille");
  assert.equal(said.details?.["tenue:maya"], "fourni");
  assert.equal(said.details?.["tenue:lina"], undefined);
  assert.deepEqual(names(patched("Ajoute Maya.", [{ nom: "Maya", apparence: "brune, nattes" }])), ["Lina", "Mochi", "Maya"], "même apparence : un ajout reste un ajout");
  assert.deepEqual(names(patched("Ajoute une sœur, Maya.", [{ nom: "Maya", apparence: "blonde" }])), ["Lina", "Mochi", "Maya"]);
});

// --- 2. No change card on the story before a synopsis ------------------------------------------------------------------------

test("duel, traces 501-506 : sans synopsis validé, une remarque sur l'histoire n'ouvre pas de carte", () => {
  const t = turn(503);
  const before = lireFiche(t.entree.fiche);
  const after = replayTurn(t);
  assert.equal(before.statuts.arc, "fourni");
  assert.deepEqual(changementsDeFiche(before, after, t.sortie, authorOf(t)), []);
  const validated = [MESSAGE_VALIDER_SYNOPSIS, ...authorOf(t)];
  const changed: Fiche = { ...after, contenu: { ...after.contenu, arc: "Une tout autre histoire." } };
  assert.deepEqual(changementsDeFiche(before, changed, t.sortie, validated).map((c) => c.cle), ["arc"], "après validation, la carte revient");
});

test("sous une carte de changement, les questions ne sont pas demandées au modèle", () => {
  const note = noteChangements([{ cle: "genreTon", libelle: "ton", avant: "a", apres: "b" }]);
  assert.match(note, /Ne remplis ni « questions », ni « choix », ni « sequence », ni « synopsis » : tes questions viendront au tour suivant/);
  assert.match(chargerSkill("conversation-agent").systeme, /do \*\*not\*\* fill `questions`, `choix` or `sequence`/);
});

// --- 3. A delegation needs a handing over ------------------------------------------------------------------------------------

test("duel rejoué : la fin n'est jamais déléguée, ni aucun point sur une remarque ou une proposition choisie", () => {
  let sheet = lireFiche(duel.notes[0]!.entree.fiche);
  for (const t of duel.notes) {
    sheet = replayTurn(t, sheet);
    assert.notEqual(sheet.statuts.fin, "delegue", `trace ${t.trace}`);
  }
  assert.notEqual(replayTurn(turn(503)).statuts.titre, "delegue");
  assert.notEqual(replayTurn(turn(521)).details?.["tenue:le maitre"], "delegue", "« Style Guerrier Zen » choisit, il ne délègue pas");
  assert.equal(replayTurn(turn(527)).details?.["tenue:le maitre"], "delegue", "le clic « Je te laisse décider » délègue bien");
});

test("fin : déléguée par une cession sur la fin ou sur tout le reste", () => {
  const ending = (message: string, question: string, citation = message) =>
    appliquerNotes(
      { contenu: {}, statuts: {} },
      { modifications: {}, sources: [], fin: { origine: "delegue", citation } },
      ["Un duel.", message],
      [{ role: "user", content: "Un duel." }, { role: "assistant", content: question }, { role: "user", content: message }],
    ).statuts.fin;
  assert.equal(ending("Je te laisse décider", "Et la fin, tu la vois comment ?"), "delegue");
  assert.equal(ending("Je te laisse décider", "Comment ça se termine ?"), "delegue");
  assert.equal(ending("Carte blanche !", "Et le ton ?", "Carte blanche"), "delegue");
  assert.equal(ending(MESSAGE_ARRET, "Et le ton ?"), "delegue");
  assert.equal(ending("La fin, à toi de voir.", "Autre chose ?", "à toi de voir"), "delegue");
  assert.equal(ending("Je te laisse décider", "Et sa tenue, plutôt en cuir fin ?"), undefined, "une cession sur la tenue ne délègue pas la fin");
  assert.equal(ending("Pas juste un duel à mort, à la fin.", "Et la fin ?", "Pas juste un duel à mort"), undefined, "une remarque n'est pas une cession");
});

// --- 4. The set and the music before the automatic closing -------------------------------------------------------------------

/** Every essential settled; costume, set and music still open. */
const open: Fiche = {
  contenu: {
    arc: "A", genreTon: "T", moments: ["Il court."], style: { nom: "S" }, rythme: "vif", dureeEpisodeSecondes: 10,
    personnages: [{ nom: "Théo" }], lieux: [{ nom: "L'arène" }], elements: [{ nom: "La lueur" }],
  },
  statuts: { arc: "fourni", fin: "fourni", genreTon: "fourni", moments: "fourni", personnages: "fourni", style: "fourni", rythme: "fourni", dureeEpisodeSecondes: "fourni" },
};
const set = { lumiere: "aube", matieres: "pierre", palette: "ocre" };
const decided: Fiche = { contenu: { ...open.contenu, lieux: [{ nom: "L'arène", aspect: set }], musique: "Taiko drums, 90 BPM" }, statuts: { ...open.statuts, musique: "delegue" }, details: { "lieu:l arene": "delegue" } };
const messages = (n: number) => Array.from({ length: n }, (_, i) => `message ${i}`);

test("la musique est un détail à demander, sauf quand le film n'en veut pas", () => {
  assert.ok(detailsAPreciser(open).some((d) => d.cle === "musique"));
  assert.ok(!detailsAPreciser({ ...open, contenu: { ...open.contenu, musique: "N/A" } }).some((d) => d.cle === "musique"));
  assert.ok(!detailsAPreciser(decided).some((d) => d.cle === "musique"));
  assert.ok(!suppositions(decided).includes("musique"));
  const asked = appliquerNotes(
    open,
    { modifications: { musique: "Solo flute, slow" }, sources: [{ section: "musique", origine: "delegue", citation: "Je te laisse décider" }] },
    ["Un duel.", "Je te laisse décider"],
  );
  assert.ok(!detailsAPreciser(asked).some((d) => d.cle === "musique"));
  assert.ok(detailsAPreciser({ ...open, contenu: { ...open.contenu, lieux: [] } }).some((d) => d.cle === "lieu:principal"), "sans lieu noté, le décor reste à trouver");
});

test("au plafond, le premier décor et la musique retiennent encore et passent devant ; la borne ferme et l'arrêt closent", () => {
  assert.equal(ficheComplete(open, messages(PLAFOND_MESSAGES_DETAILS)), false);
  assert.equal(ficheComplete(decided, messages(PLAFOND_MESSAGES_DETAILS - 1)), false, "avant le plafond, tous les détails retiennent");
  assert.equal(ficheComplete(decided, messages(PLAFOND_MESSAGES_DETAILS)), true);
  assert.equal(ficheComplete(open, messages(PLAFOND_MESSAGES_FERME - 1)), false);
  assert.equal(ficheComplete(open, messages(PLAFOND_MESSAGES_FERME)), true);
  assert.equal(ficheComplete(open, ["Un duel.", MESSAGE_ARRET]), true, "« Terminer l'entretien » reste immédiat");
  assert.deepEqual(detailsAPreciser(open, messages(PLAFOND_MESSAGES_DETAILS)).map((d) => d.cle).slice(0, 2), ["lieu:l arene", "musique"]);
  assert.equal(detailsAPreciser(open, messages(2))[0]!.cle, "tenue:theo");
});

// --- 5. Palette cards, and a delegated outfit filled ---------------------------------------------------------------------------

test("duel, trace 527 : une tenue déléguée sans couleurs ni matières est renvoyée au modèle, et sinon redemandée", () => {
  const t = turn(527);
  const errors = delegatedLooksLeftBlank(t.sortie, t.entree);
  assert.equal(errors.length, 1);
  assert.match(errors[0]!, /Le Maître.*couleurs.*matieres/);
  assert.deepEqual(controleurPourSkill("notes-entretien", t.entree)!(t.sortie), errors);
  assert.ok(detailsAPreciser(replayTurn(t)).some((d) => d.cle === "tenue:le maitre"), "redemandé tant que c'est vide");
  const filled = structuredClone(t.sortie) as { modifications: { personnages: Item[] } };
  filled.modifications.personnages[0]!.tenue = { coupe: "kimono", couleurs: "gris perle", matieres: "lin" };
  assert.deepEqual(delegatedLooksLeftBlank(filled, t.entree), []);
  assert.ok(!detailsAPreciser(replayTurn({ ...t, sortie: filled })).some((d) => d.cle === "tenue:le maitre"));
});

test("consignes : cartes palette pour tenue et décor, et séquence en cause à effet", () => {
  const screenwriter = chargerSkill("conversation-agent").systeme;
  assert.match(screenwriter, /every card about an outfit or a set is a palette card/);
  for (const rule of [/« mais ».*« donc »/, /\*\*Filmable\*\*/, /\*\*A concrete ending\*\*/, /one moment per ten seconds: \*\*reach that count, do not exceed it\*\*/])
    assert.match(screenwriter, rule);
  assert.match(chargerSkill("notes-entretien").systeme, /\*\*A delegated outfit\*\*.*`couleurs` \*\*and\*\* `matieres`/);
});

// --- A clicked option's words prove only the card's point ----------------------------------------------------------------------

test("clic sur une carte : la description de l'option ne prouve que le point de la carte, jamais une délégation", () => {
  const description = "Soie lourde et cuir fin, le combat se finit à genoux, à toi de voir";
  const card = { role: "assistant", content: "Pour sa tenue…", choix: { question: "La tenue du Maître ?", multiple: false, options: [{ libelle: "Noble & Spirituel", description }, { libelle: "Je te laisse décider" }] } };
  const reply = `Noble & Spirituel (${description})`;
  const apply = (origine: string, citation: string) =>
    appliquerNotes(
      { contenu: { personnages: [{ nom: "Le Maître", tenue: { coupe: "kimono", couleurs: "bleu nuit", matieres: "soie" } }, { nom: "L'Élève" }], genreTon: "Drame" }, statuts: {} },
      {
        modifications: {},
        sources: ["genreTon", "rythme"].map((section) => ({ section, origine, citation })),
        fin: { origine, citation },
        details: [{ detail: "tenue:Le Maître", origine, citation }, { detail: "tenue:L'Élève", origine, citation }],
      },
      ["Un duel.", reply],
      [{ role: "user", content: "Un duel." }, card, { role: "user", content: reply, choisis: ["Noble & Spirituel"] }],
    );
  const said = apply("dit", "Soie lourde et cuir fin");
  assert.equal(said.details?.["tenue:le maitre"], "fourni");
  assert.deepEqual([said.statuts.genreTon, said.statuts.fin, said.details?.["tenue:l eleve"]], [undefined, undefined, undefined]);
  assert.equal(apply("dit", "le combat se finit à genoux").statuts.fin, undefined);
  const delegated = apply("delegue", "à toi de voir");
  assert.deepEqual([delegated.details?.["tenue:le maitre"], delegated.statuts.fin], [undefined, undefined]);
});
