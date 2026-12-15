import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  apercu,
  carteChangement,
  carteVue,
  changementsAffiches,
  choixGlobal,
  conceptionApresDecision,
  ficheApresDecision,
  messageDecision,
  normaliserCarteChangement,
  pointsCadre,
  pointsDetailles,
  valeurCadre,
} from "./chat-change";
import { SECTIONS_CADRE, appliquerNotes, changementsDeFiche, contredit, type Fiche } from "./sheet";
import type { Conception } from "../projects/design";

const avant: Fiche = {
  contenu: {
    genreTon: "Drame mélancolique",
    moments: ["Elle danse", "Elle se fane"],
    musique: "Slow solo piano",
    dureeEpisodeSecondes: 120,
    langueDialogues: "Français",
  },
  statuts: { genreTon: "fourni", moments: "fourni", musique: "deduit", dureeEpisodeSecondes: "fourni", langueDialogues: "fourni" },
};
const messages = ["Une danseuse dans un jardin", "En fait je veux que ce soit joyeux, et en 3 minutes !"];
const sortie = {
  modifications: { genreTon: "Comédie joyeuse", moments: ["Elle danse", "Elle rit", "Elle s'envole"], musique: "Bright marimba", dureeEpisodeSecondes: 180 },
  sources: [
    { section: "genreTon", origine: "dit", citation: "je veux que ce soit joyeux" },
    { section: "dureeEpisodeSecondes", origine: "dit", citation: "en 3 minutes" },
  ],
};

test("valeurCadre : durée dans les bornes, langue de la liste (ou son nom en français)", () => {
  assert.equal(valeurCadre("dureeEpisodeSecondes", 180), 180);
  assert.equal(valeurCadre("dureeEpisodeSecondes", "90"), 90);
  assert.equal(valeurCadre("dureeEpisodeSecondes", 5), null);
  assert.equal(valeurCadre("langueDialogues", "anglais"), "English");
  assert.equal(valeurCadre("langueDialogues", "english"), "English");
  assert.equal(valeurCadre("langueDialogues", "film muet"), "Sans dialogue");
  assert.equal(valeurCadre("langueDialogues", "Klingon"), null);
  assert.equal(valeurCadre("style", "x"), null);
});

test("carteChangement : l'histoire et le cadre, avec ce qu'il faut revoir ; rien quand rien ne change", () => {
  const apres = appliquerNotes(avant, sortie, messages, undefined, SECTIONS_CADRE);
  const changements = changementsDeFiche(avant, apres, sortie, messages);
  const cadre = pointsCadre(avant, sortie, SECTIONS_CADRE, messages);
  assert.deepEqual(cadre, [{ cle: "dureeEpisodeSecondes", valeur: 180 }]);
  const carte = carteChangement(avant, changements, cadre)!;
  assert.deepEqual(
    carte.points.map((p) => [p.cle, p.avant, p.apres, p.cadre]),
    [
      ["dureeEpisodeSecondes", "2 min", "3 min", true],
      ["genreTon", "Drame mélancolique", "Comédie joyeuse", false],
    ],
  );
  assert.equal(carte.points[0]!.libelle, "durée du film");
  assert.ok(carte.aRevoir.some((r) => /moments/.test(r)), "les moments dépendent du ton");
  assert.ok(!carte.aRevoir.some((r) => r.startsWith("le nombre de moments")), "pas de doublon avec les moments à revoir");
  assert.ok(carte.aRevoir.includes("les moments du film seront réécrits pour suivre"), "les conséquences en phrases");
  assert.deepEqual(carteChangement(avant, [], cadre)!.aRevoir, ["le nombre de moments suivra la nouvelle durée (un toutes les dix secondes environ)"]);
  assert.deepEqual(carte.cadre, { dureeEpisodeSecondes: 180 });
  assert.deepEqual(carte.restaurer!.contenu.moments, ["Elle danse", "Elle se fane"], "les dépendants reviennent avec une ligne gardée");
  assert.equal(carte.points.find((p) => p.cle === "genreTon")!.retour!.valeur, "Drame mélancolique");
  assert.equal(carteChangement(avant, [], []), null);
  // A frame value not quoted in the last message is not a request.
  assert.deepEqual(pointsCadre(avant, { ...sortie, sources: [] }, SECTIONS_CADRE, messages), []);
});

test("décision : garder remet l'histoire d'avant, prendre le nouveau écrit le cadre dans la fiche et la conception", () => {
  const apres = appliquerNotes(avant, sortie, messages, undefined, SECTIONS_CADRE);
  const carte = carteChangement(avant, changementsDeFiche(avant, apres, sortie, messages), pointsCadre(avant, sortie, SECTIONS_CADRE, messages))!;

  const gardee = ficheApresDecision(apres, carte, "garder");
  assert.equal(gardee.contenu.genreTon, "Drame mélancolique");
  assert.deepEqual(gardee.contenu.moments, ["Elle danse", "Elle se fane"]);
  assert.equal(gardee.statuts.moments, "fourni");
  assert.equal(gardee.contenu.dureeEpisodeSecondes, 120);

  const prise = ficheApresDecision(apres, carte, "nouveau");
  assert.equal(prise.contenu.genreTon, "Comédie joyeuse");
  assert.equal(prise.contenu.dureeEpisodeSecondes, 180);
  assert.equal(prise.statuts.dureeEpisodeSecondes, "fourni");

  const c = { genres: [], dureeSecondes: 120, dureeChoisie: false, rythme: "variable", langue: "Français", langueChoisie: false, style: { source: "bibliotheque", styleId: "g" } } as Conception;
  assert.deepEqual(conceptionApresDecision(c, carte, "nouveau"), { ...c, dureeSecondes: 180, dureeChoisie: true });
  assert.equal(conceptionApresDecision(c, carte, "garder"), null);

  assert.equal(messageDecision(carte, "garder"), "Je garde l'ancienne version (durée du film ; genre et ton).");
  assert.equal(messageDecision(carte, "nouveau"), `Je prends la nouvelle direction (durée du film ; genre et ton). Revois ce qui en dépend : ${carte.aRevoir.join(", ")}.`);
  // An older card (no per-line data) keeps its own list.
  assert.equal(messageDecision({ points: carte.points.map(({ aRevoir: _a, dependances: _d, retour: _r, ...p }) => p), aRevoir: [] }, "nouveau"), "Je prends la nouvelle direction (durée du film ; genre et ton).");
});

test("normaliserCarteChangement : aller-retour, forme abîmée refusée ; la vue ne garde que l'affichage", () => {
  const apres = appliquerNotes(avant, sortie, messages, undefined, SECTIONS_CADRE);
  const carte = carteChangement(avant, changementsDeFiche(avant, apres, sortie, messages), pointsCadre(avant, sortie, SECTIONS_CADRE, messages))!;
  assert.deepEqual(normaliserCarteChangement(JSON.parse(JSON.stringify(carte))), carte);
  assert.equal(normaliserCarteChangement({ points: [] }), null);
  assert.equal(normaliserCarteChangement("x"), null);
  const vue = carteVue({ ...carte, choix: "garder" });
  assert.deepEqual(Object.keys(vue).sort(), ["aRevoir", "choix", "points"]);
});

test("apercu : noms des listes, durée lisible, texte court", () => {
  assert.equal(apercu("lieux", [{ nom: "Le Jardin" }, { nom: "La Gare" }]), "Le Jardin, La Gare");
  assert.equal(apercu("dureeEpisodeSecondes", 150), "2 min 30");
  assert.equal(apercu("arc", ""), "—");
  assert.equal(apercu("arc", "x".repeat(300)), "x".repeat(300), "une phrase entière se lit (retours 2026-11-23)");
  assert.ok(apercu("arc", "x".repeat(500)).length <= 360);
});

test("pointsDetailles : un personnage comparé champ par champ, les moments rang par rang (projet 264)", () => {
  const avantP = [{ nom: "La jeune femme", age: "25 ans", tenue: { coupe: "robe longue", couleurs: "bleu nuit", statut: "deduit" } }];
  const apresP = [{ nom: "La jeune femme", age: "25 ans", tenue: { coupe: "salopette", couleurs: "ocre", statut: "fourni" } }];
  assert.deepEqual(pointsDetailles("personnages", avantP, apresP), [
    { cle: "personnages", sujet: "personnages", libelle: "La jeune femme (personnage) · tenue", avant: "robe longue · bleu nuit", apres: "salopette · ocre", retour: { nom: "La jeune femme", champ: "tenue", valeur: avantP[0]!.tenue } },
  ]);
  assert.deepEqual(pointsDetailles("personnages", avantP, [...avantP, { nom: "Le chat", description: "un chat roux" }]), [], "un personnage ajouté n'est pas une ligne");
  const m = pointsDetailles("moments", ["Elle arrive.", "Elle peint.", "Elle part."], ["Elle arrive.", "Elle danse.", "Elle part."])!;
  assert.deepEqual(m.map((p) => [p.libelle, p.avant, p.apres]), [["moment 2", "Elle peint.", "Elle danse."]]);
  assert.deepEqual(pointsDetailles("moments", ["Elle arrive."], ["Elle arrive. Puis elle sourit.", "Elle part."]), [], "un moment qui s'allonge, un moment de plus");
  // Too many differences: the section is shown as a whole.
  assert.equal(pointsDetailles("moments", ["a", "b", "c", "d", "e", "f"], ["u", "v", "w", "x", "y", "z"]), null);
  assert.equal(pointsDetailles("genreTon", "a", "b"), null);
});

// Real outfits of the lion fable (fixture, 2026-12-04): the pieces have a `piece`, not a `nom`.
const entretienLion = JSON.parse(readFileSync(new URL("./fixtures/entretien-lion.json", import.meta.url), "utf-8")) as {
  notes: Record<string, { entree: { fiche: { contenu: { personnages: { nom?: string; tenue?: unknown }[] } } } }>;
};
const copie = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

test("contredit : deux copies d'une même tenue (fixture de l'entretien du lion) ne se contredisent pas", () => {
  const tenues = entretienLion.notes["6"]!.entree.fiche.contenu.personnages;
  assert.ok(tenues.length === 2 && (tenues[1]!.tenue as { pieces?: unknown[] }).pieces?.length === 2, "la fixture a bien des pièces");
  assert.ok(!contredit(tenues, copie(tenues)), "une liste identique n'est pas un changement");
  assert.ok(!contredit(tenues[1]!.tenue, copie(tenues[1]!.tenue)), "la tenue du lion, identique");
});

test("contredit : une pièce de tenue retirée ou dont la couleur change est un changement (fixture)", () => {
  const tenue = copie((entretienLion.notes["6"]!.entree.fiche.contenu.personnages[1]!.tenue ?? {}) as { pieces: { piece: string; couleur: string }[] });
  const sansPelage = { ...tenue, pieces: tenue.pieces.filter((p) => p.piece !== "pelage") };
  assert.ok(contredit(tenue, sansPelage), "« pelage » retiré");
  const recolore = copie(tenue);
  recolore.pieces[1]!.couleur = "gris ardoise";
  assert.ok(contredit(tenue, recolore), "la couleur du pelage remplacée");
  const precise = copie(tenue);
  precise.pieces[1]!.couleur = "ocre chaud, reflets dorés";
  assert.ok(!contredit(tenue, precise), "une couleur précisée (le texte s'enrichit) n'est pas un changement");
});

test("contredit : une précision ou un ajout n'est pas un changement de direction (retours 2026-11-23)", () => {
  assert.ok(!contredit("Drame", "Drame mélancolique"), "le texte s'enrichit");
  assert.ok(contredit("Drame mélancolique", "Comédie joyeuse"));
  assert.ok(!contredit([{ nom: "Mia", age: "25 ans" }], [{ nom: "Mia", age: "25 ans", tenue: { coupe: "robe" } }, { nom: "Léo" }]), "un champ rempli, un personnage ajouté");
  assert.ok(contredit([{ nom: "Mia", age: "25 ans" }], [{ nom: "Mia", age: "60 ans" }]), "un champ remplacé");
  assert.ok(contredit([{ nom: "Mia" }, { nom: "Léo" }], [{ nom: "Mia" }]), "un personnage retiré");
  assert.ok(!contredit(undefined, "x"));
});

test("changementsDeFiche : seulement un point écrit ou validé par l'utilisateur, jamais les moments (re-validés sur leur carte)", () => {
  const delegue: Fiche = { ...avant, statuts: { ...avant.statuts, genreTon: "delegue" } };
  const apres = appliquerNotes(delegue, sortie, messages, undefined, SECTIONS_CADRE);
  assert.deepEqual(changementsDeFiche(delegue, apres, sortie, messages), [], "laissé au scénariste : il met à jour sans carte");
  const precis = { modifications: { genreTon: "Drame mélancolique et lumineux" }, sources: [{ section: "genreTon", origine: "dit", citation: "et lumineux" }] };
  const msg = ["Une danseuse", "Drame mélancolique et lumineux"];
  assert.deepEqual(changementsDeFiche(avant, appliquerNotes(avant, precis, msg), precis, msg), [], "une précision");
  const seq = { modifications: { moments: ["Elle rit", "Elle s'envole"] }, sources: [{ section: "moments", origine: "dit", citation: "Elle rit" }] };
  const msgSeq = ["Une danseuse", "Elle rit, puis elle s'envole"];
  assert.deepEqual(changementsDeFiche(avant, appliquerNotes(avant, seq, msgSeq), seq, msgSeq), []);
});

// --- Carte point par point (2026-12-15, ticket 03) ----------------------------------------------------------------------------

import { isChangeDecision } from "./card-messages";
import type { ChangementFiche } from "./sheet";

type Lieu = { nom: string; aspect?: { nuancier?: { hex: string; nom: string }[] } & Record<string, unknown> } & Record<string, unknown>;
const carte25 = JSON.parse(readFileSync(new URL("./fixtures/carte-message-25.json", import.meta.url), "utf-8")) as { avant: Lieu[] };
const sansStatuts = (contenu: Record<string, unknown>): Fiche => ({ contenu, statuts: Object.fromEntries(Object.keys(contenu).map((k) => [k, "fourni" as const])) });
const changement = (cle: string, av: Fiche, ap: Fiche): ChangementFiche => ({ cle, libelle: cle, avant: JSON.stringify(av.contenu[cle]), apres: JSON.stringify(ap.contenu[cle]), valeurAvant: av.contenu[cle], valeurApres: ap.contenu[cle] });
const rejouer = (av: Fiche, ap: Fiche, cle: string) => carteChangement(av, [changement(cle, av, ap)], []);

test("carte du message 25 rejouée : seules les deux lignes du vaisseau restent (les trois fantômes, les précisions et les ajouts disparaissent)", () => {
  const avantLieux = carte25.avant;
  const apresLieux = copie(avantLieux) as Lieu[];
  const [, vaisseau, sommets, haute, vue] = apresLieux as [Lieu, Lieu, Lieu, Lieu, Lieu];
  vaisseau.aspect = { ...vaisseau.aspect, lumiere: "nuit, lampions rouges et or, lumière bleutée des propulseurs sur la coque métallique", matieres: "métal riveté, cordages" };
  vaisseau.description = "Vaisseau spatial de type galère volante, coque massive en métal sombre, propulseurs à l'arrière.";
  // Hidden differences only (the swatches): the same text on the screen.
  for (const l of [sommets, haute, vue]) l.aspect!.nuancier = l.aspect!.nuancier!.map((c) => ({ ...c, hex: "#000000" }));
  // A precision and a new place are no lines either.
  haute.description = `${String(haute.description)} Des étendards claquent sur les toits.`;
  apresLieux.push({ nom: "Le Port franc", description: "un quai" });
  const av = sansStatuts({ lieux: avantLieux, moments: ["m1"] });
  const ap = sansStatuts({ lieux: apresLieux, moments: ["m1"] });
  const sortie = { modifications: { lieux: apresLieux }, sources: [{ section: "lieux", origine: "dit", citation: "façon pirates du ciel" }] };
  const changements = changementsDeFiche(av, ap, sortie, ["Un film.", "Le vaisseau, façon pirates du ciel de FFXII"]);
  assert.deepEqual(changements.map((c) => c.cle), ["lieux"]);
  const carte = carteChangement(av, changements, [])!;
  assert.deepEqual(carte.points.map((p) => p.libelle), ["Vaisseau de Caelum (lieu) · aspect", "Vaisseau de Caelum (lieu) · description"]);
  assert.deepEqual(carte.aRevoir, [], "un aspect ou une description ne touche pas la séquence validée");
  assert.equal(carte.restaurer, undefined);
  assert.deepEqual(changementsAffiches(carte, changements).map((c) => c.cle), ["lieux"]);
});

test("un nouveau personnage seul, une précision ou un champ rempli n'ouvrent pas de carte ; un âge remplacé en est une", () => {
  const av = sansStatuts({ personnages: [{ nom: "Mog", age: "jeune homme", tenue: "gilet" }] });
  const avecAjout = sansStatuts({ personnages: [{ nom: "Mog", age: "jeune homme", tenue: "gilet" }, { nom: "Kupo", description: "un moogle voisin" }] });
  assert.equal(rejouer(av, avecAjout, "personnages"), null);
  const precise = sansStatuts({ personnages: [{ nom: "Mog", age: "jeune homme", tenue: "gilet, adapté à sa petite taille", voix: "aiguë" }] });
  assert.equal(rejouer(av, precise, "personnages"), null, "le texte s'allonge, un champ se remplit");
  const remplace = sansStatuts({ personnages: [{ nom: "Mog", age: "jeune adulte (équivalent)", tenue: "gilet, adapté à sa petite taille" }] });
  const carte = rejouer(av, remplace, "personnages")!;
  assert.deepEqual(carte.points.map((p) => [p.libelle, p.avant, p.apres]), [["Mog (personnage) · âge", "jeune homme", "jeune adulte (équivalent)"]]);
  assert.equal(rejouer(av, av, "personnages"), null);
});

test("choix mixte : la ligne gardée revient à sa valeur, la ligne prise reste, le reste de l'élément est intact", () => {
  const av = sansStatuts({ personnages: [{ nom: "Mog", age: "jeune homme", apparence: "fourrure blanche", tenue: "gilet" }] });
  const ap = sansStatuts({ personnages: [{ nom: "Mog", age: "jeune adulte", apparence: "fourrure rose", tenue: "gilet, adapté à sa petite taille", voix: "aiguë" }] });
  const carte = rejouer(av, ap, "personnages")!;
  assert.deepEqual(carte.points.map((p) => p.libelle), ["Mog (personnage) · âge", "Mog (personnage) · apparence"]);
  assert.deepEqual(carte.points.map((p) => p.choix), [undefined, undefined]);
  const fiche = ficheApresDecision(ap, carte, ["garder", "nouveau"]);
  assert.deepEqual(fiche.contenu.personnages, [{ nom: "Mog", age: "jeune homme", apparence: "fourrure rose", tenue: "gilet, adapté à sa petite taille", voix: "aiguë" }]);
  assert.deepEqual(ficheApresDecision(ap, carte, ["nouveau", "nouveau"]).contenu, ap.contenu);
  assert.equal(choixGlobal(["garder", "nouveau"]), "melange");
  assert.equal(messageDecision(carte, ["garder", "nouveau"]), "Je prends : Mog (personnage) · apparence ; je garde : Mog (personnage) · âge.");
  assert.ok(isChangeDecision(messageDecision(carte, ["garder", "nouveau"])), "le message d'un choix mixte est reconnu comme une décision");
  assert.ok(isChangeDecision(messageDecision(carte, ["garder", "garder"])));
  assert.ok(!isChangeDecision("Je prends le train, je garde le chat."));
  // The per-line choices can be rebuilt from the stored card.
  const relue = normaliserCarteChangement(JSON.parse(JSON.stringify({ ...carte, points: carte.points.map((p, i) => ({ ...p, choix: (["garder", "nouveau"] as const)[i] })), choix: "melange" })))!;
  assert.deepEqual(relue.points.map((p) => p.choix), ["garder", "nouveau"]);
  assert.deepEqual(relue.points.map((p) => p.retour), carte.points.map((p) => p.retour));
  assert.deepEqual(carteVue(relue).points.map((p) => Object.keys(p).includes("retour")), [false, false]);
});

test("les moments : un look changé n'y touche pas ; un lieu retiré ou renommé, ou le ton changé, les marquent à revoir", () => {
  const base = { moments: ["m1", "m2"], genreTon: "Drame", personnages: [{ nom: "Mia", apparence: "brune" }], lieux: [{ nom: "Le Jardin", description: "sans murs" }] };
  const av = sansStatuts(base);
  const look = sansStatuts({ ...base, personnages: [{ nom: "Mia", apparence: "rousse" }] });
  const carteLook = rejouer(av, look, "personnages")!;
  assert.deepEqual(carteLook.aRevoir, []);
  assert.equal(ficheApresDecision(look, carteLook, ["nouveau"]).statuts.moments, "fourni", "la séquence validée reste");

  const renomme = sansStatuts({ ...base, lieux: [{ nom: "Le Parc", description: "sans murs" }] });
  const carteLieu = rejouer(av, renomme, "lieux")!;
  assert.deepEqual(carteLieu.points.map((p) => [p.libelle, p.apres]), [["Le Jardin (lieu)", "remplacé par Le Parc"]]);
  assert.deepEqual(carteLieu.aRevoir, ["les moments du film seront réécrits pour suivre"]);
  assert.equal(ficheApresDecision(renomme, carteLieu, ["nouveau"]).statuts.moments, "deduit");
  const gardee = ficheApresDecision(renomme, carteLieu, ["garder"]);
  assert.deepEqual(gardee.contenu.lieux, [{ nom: "Le Jardin", description: "sans murs" }], "l'ancien lieu revient, le nouveau part");
  assert.equal(gardee.statuts.moments, "fourni");

  const retire = sansStatuts({ ...base, lieux: [] });
  assert.deepEqual(rejouer(av, retire, "lieux")!.aRevoir, ["les moments du film seront réécrits pour suivre"]);

  const ton = sansStatuts({ ...base, genreTon: "Comédie" });
  const carteTon = rejouer(av, ton, "genreTon")!;
  assert.ok(carteTon.aRevoir.includes("les moments du film seront réécrits pour suivre"));
  assert.equal(ficheApresDecision(ton, carteTon, ["nouveau"]).statuts.moments, "deduit");
  assert.equal(ficheApresDecision(ton, carteTon, ["garder"]).contenu.genreTon, "Drame");
  assert.equal(ficheApresDecision(ton, carteTon, ["garder"]).statuts.moments, "fourni");
  // « À revoir » follows the lines taken only: the tone kept, the duration taken.
  const duree = carteChangement(av, [changement("genreTon", av, ton)], [{ cle: "dureeEpisodeSecondes", valeur: 180 }])!;
  assert.equal(duree.points.length, 2);
  assert.match(messageDecision(duree, ["nouveau", "garder"]), /^Je prends : durée du film ; je garde : genre et ton\. Revois ce qui en dépend : le nombre de moments/);
});

test("une ancienne carte stockée (choix global, sans données par ligne) se relit et se décide", () => {
  const ancienne = {
    points: [{ cle: "genreTon", libelle: "genre et ton", sujet: "genre et ton", avant: "Drame", apres: "Comédie", cadre: false }],
    aRevoir: ["les moments du film seront réécrits pour suivre"],
    restaurer: { contenu: { genreTon: "Drame", moments: ["m1"] }, statuts: { genreTon: "fourni", moments: "fourni" } },
    choix: "nouveau",
  };
  const carte = normaliserCarteChangement(JSON.parse(JSON.stringify(ancienne)))!;
  assert.equal(carte.choix, "nouveau");
  assert.equal(carte.points[0]!.retour, undefined);
  const fiche: Fiche = { contenu: { genreTon: "Comédie", moments: ["m1 bis"] }, statuts: { genreTon: "fourni", moments: "fourni" } };
  assert.equal(ficheApresDecision(fiche, carte, "garder").contenu.genreTon, "Drame");
  assert.deepEqual(ficheApresDecision(fiche, carte, "garder").contenu.moments, ["m1"]);
  assert.equal(messageDecision(carte, "garder"), "Je garde l'ancienne version (genre et ton).");
  assert.equal(messageDecision(carte, "nouveau"), "Je prends la nouvelle direction (genre et ton). Revois ce qui en dépend : les moments du film seront réécrits pour suivre.");
  assert.deepEqual(carteVue(carte).points[0], { cle: "genreTon", libelle: "genre et ton", sujet: "genre et ton", avant: "Drame", apres: "Comédie", cadre: false });
});
