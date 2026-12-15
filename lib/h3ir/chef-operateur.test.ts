import assert from "node:assert/strict";
import { test } from "node:test";
import { lireApresFiche } from "../agents/sheets";
import type { BriefH3ir } from "./brief";
import { entreeChefOperateur, estResultatChefOperateur, finDuPlanFilme, sectionsPropres, verifierChefOperateur, type ResultatChefOperateur } from "./chef-operateur";
import { avecCadence, depuisChefOperateur } from "./conversion";
import type { SectionsPrompt } from "./retouch";

const BRIEF: BriefH3ir = {
  intent: "Kaede pare l'anneau.\nMai parle.",
  assets: [
    { path: "/m/mai.png", kind: "image", role: "subject", note: "Mai — jeune danseuse" },
    { path: "/m/arene.png", kind: "image", role: "environment", note: "Arène — dos de baleine" },
  ],
  seconds: 8,
  megapixels: 0.4,
  dialogue: [{ text: "Encore une fois !", language: "French", speaker: "Mai", voiceover: false }],
  creativity: "extreme",
  effort: "standard",
};
const LIENS = [
  { path: "/m/mai.png", code: "CHAR_mai", type: "picture" as const },
  { path: "/m/arene.png", code: "DEC_arene", type: "picture" as const },
];
const CTX = { liaison: "coupe", precedent: "Avant.", suivant: "x".repeat(700), directionArtistique: "CGI, lumière dorée.", musique: "Cordes et cuivres." };

const bonnes = (): SectionsPrompt => ({
  subject_definitions: "<Subject 1> is the dancer in <Picture 1>.\n<Subject 2> is the arena in <Picture 2>.",
  summary: "[reference generation] The target video shows <Subject 1> in <Subject 2>.",
  retention_analysis: "<Subject 1> (appears in [Shot 1]): fully_preserved - kept.",
  detailed_description: 'Golden CGI look.\n[Shot 1] A wide shot of <Subject 2>. <Subject 1> (S1) shouts, <d>[French] Encore une fois !</d>\n[Shot 2] At 00:04.000, the camera cuts to a close-up of <Subject 1> and a "spark".',
  overall_soundscape: "Wind over the arena.",
  non_diegetic_music: "Strings.",
});
const ATTENDU = { nbImages: 2, repliques: [{ texte: "Encore une fois !" }], dureeSecondes: 8 };

test("entreeChefOperateur : images dans l'ordre du brief, temps fort, voisins coupés, musique du film", () => {
  const { entree, images } = entreeChefOperateur(BRIEF, LIENS, CTX);
  assert.deepEqual(images, [
    { slot: 1, code: "CHAR_mai", role: "subject" },
    { slot: 2, code: "DEC_arene", role: "environment" },
  ]);
  assert.deepEqual(entree.images.map((i) => i.picture), [1, 2]);
  assert.equal(entree.images[1]!.reference, "Arène — dos de baleine");
  assert.equal(entree.plan.tempsFort, true);
  assert.equal(entree.plan.dureeSecondes, 8);
  assert.equal(entree.raccord.precedent, "Avant.");
  assert.equal(entree.raccord.suivant!.length, 600);
  assert.equal(entree.film.musique, "Cordes et cuivres.");
  assert.equal(entree.film.langueDialogues, "French");
  assert.deepEqual(entree.repliques, [{ locuteur: "Mai", texte: "Encore une fois !", langue: "French", voixOff: false }]);
  assert.equal(entreeChefOperateur({ ...BRIEF, dialogue: [] }, LIENS, { ...CTX, musique: null }).entree.film.musique, "N/A");
});

test("verifierChefOperateur : une sortie juste passe", () => {
  assert.deepEqual(verifierChefOperateur({ sections: bonnes() }, ATTENDU), []);
});

test("verifierChefOperateur : sections, étiquettes, répliques et shots sont des faits vérifiés", () => {
  const s = bonnes();
  assert.match(verifierChefOperateur({ sections: { ...s, summary: "The video." } }, ATTENDU).join(" | "), /reference generation/);
  assert.match(verifierChefOperateur({ sections: { ...s, subject_definitions: "<Subject 1> is the dancer in <Picture 1>." } }, ATTENDU).join(" | "), /Picture 2> est envoyée mais jamais citée.*Subject 2> est utilisé sans être défini/);
  assert.match(verifierChefOperateur({ sections: { ...s, retention_analysis: "<Picture 3> x" } }, ATTENDU).join(" | "), /Picture 3> est cité/);
  // A line said twice, or a line that is not the plan's.
  const deux = { ...s, detailed_description: `${s.detailed_description} <Subject 1> (S1) <d>[French] Encore une fois !</d>` };
  assert.match(verifierChefOperateur({ sections: deux }, ATTENDU).join(" | "), /dite 2 fois/);
  const inventee = { ...s, detailed_description: s.detailed_description.replace("Encore une fois !", "Une fois encore !") };
  assert.match(verifierChefOperateur({ sections: inventee }, ATTENDU).join(" | "), /n'est pas reprise mot pour mot.*n'est pas dans les répliques/);
  // A cut beyond the clip.
  const tard = { ...s, detailed_description: s.detailed_description.replace("00:04.000", "00:09.000") };
  assert.match(verifierChefOperateur({ sections: tard }, ATTENDU).join(" | "), /au-delà/);
  const { summary: _s, ...sansResume } = s;
  assert.deepEqual(verifierChefOperateur({ sections: sansResume as SectionsPrompt }, ATTENDU), ["la section « summary » manque"]);
});

test("sectionsPropres : guillemets droits hors répliques changés en chevrons", () => {
  const p = sectionsPropres(bonnes());
  assert.match(p.detailed_description, /«spark»/);
  assert.match(p.detailed_description, /<d>\[French\] Encore une fois !<\/d>/);
});

test("depuisChefOperateur : fiche avec signature, références dans l'ordre donné, moteur h3ir", () => {
  const res: ResultatChefOperateur = {
    moteur: "chef-operateur",
    planUuid: "u1",
    sections: bonnes(),
    notes: ["Plan dense."],
    images: [
      { slot: 1, code: "CHAR_mai", role: "subject" },
      { slot: 2, code: "DEC_arene", role: "environment" },
    ],
    avertissements: [],
    entree: entreeChefOperateur(BRIEF, LIENS, CTX).entree,
    essais: 2,
    modeleChef: "qwen",
  };
  assert.ok(estResultatChefOperateur(res));
  const [ch] = depuisChefOperateur(res, { uuid: "u1", titre: "Le choc", fps: 24 }, { signature: "In the style of FF." });
  const apres = ch!.apres as { sections: Record<string, string>; refs: { slot: number; asset: string }[]; moteur: string };
  assert.equal(apres.moteur, "h3ir");
  assert.ok(apres.sections.detailed_description!.startsWith("In the style of FF.\nShot at a native 24 frames per second, smooth cinematic motion.\nGolden CGI look."));
  assert.deepEqual(apres.refs.map((r) => [r.slot, r.asset]), [[1, "CHAR_mai"], [2, "DEC_arene"]]);
  assert.match(ch!.libelle, /chef opérateur/);
  assert.ok(ch!.avertissements!.some((a) => /Plan dense/.test(a.texte)));
  assert.ok(ch!.avertissements!.some((a) => /2 essais/.test(a.texte)));
  // The flag survives the storage of the proposal (the applier keeps the old prompt in the history).
  assert.equal(lireApresFiche(JSON.parse(JSON.stringify(apres))).moteur, "h3ir");
  assert.equal(lireApresFiche({ ...apres, moteur: "autre" }).moteur, undefined);
});

test("verifierChefOperateur : ordre, langue et locuteur des répliques (revue Codex)", () => {
  const deux = (d: string) => ({ ...bonnes(), detailed_description: `Look.\n[Shot 1] ${d}` });
  const attendu = {
    nbImages: 2,
    dureeSecondes: 8,
    repliques: [
      { texte: "Bonjour.", locuteur: "Mai", langue: "French" },
      { texte: "Salut.", locuteur: "Kaede", langue: "French" },
    ],
  };
  const juste = "<Subject 1> (S1) says <d>[French] Bonjour.</d> <Subject 2> (S2) says <d>[French] Salut.</d>";
  assert.deepEqual(verifierChefOperateur({ sections: deux(juste) }, attendu), []);
  assert.match(verifierChefOperateur({ sections: deux("(S2) <d>[French] Salut.</d> (S1) <d>[French] Bonjour.</d>") }, attendu).join(" | "), /pas dites dans l'ordre/);
  assert.match(verifierChefOperateur({ sections: deux("(S1) <d>[Korean] Bonjour.</d> (S2) <d>Salut.</d>") }, attendu).join(" | "), /balisée \[Korean\].*pas de balise de langue/);
  assert.match(verifierChefOperateur({ sections: deux("(S1) <d>[French] Bonjour.</d> (S1) <d>[French] Salut.</d>") }, attendu).join(" | "), /partagent le même identifiant/);
  assert.match(verifierChefOperateur({ sections: deux("<d>[French] Bonjour.</d> (S2) <d>[French] Salut.</d>") }, attendu).join(" | "), /pas d'identifiant de locuteur/);
});

test("sans réglage de l'auteur, le chef opérateur choisit le nombre de shots", () => {
  const { entree } = entreeChefOperateur(BRIEF, LIENS, CTX);
  assert.equal("shots" in entree.plan, false);

  const sections = bonnes();
  const continu = sections.detailed_description.split("\n[Shot 2]")[0]!;
  assert.deepEqual(verifierChefOperateur({ sections: { ...sections, detailed_description: continu } }, ATTENDU), []);
  assert.deepEqual(verifierChefOperateur({ sections }, ATTENDU), []);
});

test("verifierChefOperateur : le nombre de shots fixé par l'auteur est respecté", () => {
  assert.deepEqual(verifierChefOperateur({ sections: bonnes() }, { ...ATTENDU, shots: 2 }), []);
  assert.match(verifierChefOperateur({ sections: bonnes() }, { ...ATTENDU, shots: 3 }).join(" | "), /3 shots.*en a 2/);
});

test("entreeChefOperateur : une vidéo de référence est écartée et signalée, les images gardent des numéros continus", () => {
  const brief: BriefH3ir = { ...BRIEF, shots: 2, assets: [BRIEF.assets[0]!, { path: "/m/v.mp4", kind: "video", role: "subject" }, BRIEF.assets[1]!] };
  const liens = [LIENS[0]!, { path: "/m/v.mp4", code: "VID_x", type: "video" as const }, LIENS[1]!];
  const { entree, images, ecartees } = entreeChefOperateur(brief, liens, CTX);
  assert.deepEqual(images.map((i) => [i.slot, i.code]), [[1, "CHAR_mai"], [2, "DEC_arene"]]);
  assert.deepEqual(entree.images.map((i) => i.picture), [1, 2]);
  assert.equal(entree.plan.shots, 2);
  assert.match(ecartees.join(" "), /VID_x est une vidéo/);
});

test("fin du plan précédent tel qu'il a été filmé : son dernier plan, ses étiquettes remplacées par les noms courts (duel du projet 82)", () => {
  const definitions = "<Subject 1> is the young woman in <Picture 1>, with mahogany hair.\n<Subject 2> is the woman in <Picture 2>, with a long robe.";
  const description = "In the style of X.\n[Shot 1] <Subject 1> slides.\n[Shot 2] At 00:03.200, <Subject 2> swings <Subject 1> over her shoulder; <Subject 1> lands behind her, frame left.";
  assert.equal(finDuPlanFilme(description, definitions), "[Shot 2] At 00:03.200, the woman swings the young woman over her shoulder; the young woman lands behind her, frame left.");
  assert.equal(finDuPlanFilme("<Subject 3> waits.", ""), "a subject of the previous clip waits.");
  // Banc de nuit du 2026-12-13 : « Liora from <Picture 1>: an eighteen-year-old woman… » donnait un nom cassé, avec l'étiquette d'image de l'autre plan.
  assert.equal(finDuPlanFilme("[Shot 3] <Subject 1> lands.", "<Subject 1> is Liora from <Picture 1>: an eighteen-year-old woman with a supple, lithe build."), "[Shot 3] Liora lands.");
  assert.equal(finDuPlanFilme("", definitions), null);
  assert.equal(finDuPlanFilme(null, null), null);
  const long = finDuPlanFilme(`[Shot 1] ${"x".repeat(900)} fin`, null)!;
  assert.equal(long.length, 600);
  assert.ok(long.endsWith("fin"), "on garde la fin : c'est là que tout le monde se tient à la coupe");
  const { entree } = entreeChefOperateur(BRIEF, LIENS, { ...CTX, precedentFilme: "[Shot 2] the woman stands frame right." });
  assert.equal(entree.raccord.finDuPrecedentFilme, "[Shot 2] the woman stands frame right.");
});

test("avecCadence : la cadence du plan ouvre la description, une seule fois, et prend la nouvelle valeur sur place", () => {
  const une = avecCadence("[Shot 1] A wide shot.", 24);
  assert.equal(une, "Shot at a native 24 frames per second, smooth cinematic motion.\n[Shot 1] A wide shot.");
  assert.equal(avecCadence(une, 24), une);
  const signee = `In the style of FF.\n${une}`;
  assert.equal(avecCadence(signee, 30), "In the style of FF.\nShot at a native 30 frames per second, smooth cinematic motion.\n[Shot 1] A wide shot.");
  assert.equal(avecCadence("[Shot 1] x", null), "[Shot 1] x");
  assert.equal(avecCadence("", 24), "");
});
