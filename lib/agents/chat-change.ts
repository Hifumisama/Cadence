import { DUREE_MAX_SECONDES, DUREE_MIN_SECONDES, LANGUES_DIALOGUES, SANS_DIALOGUE, type Conception } from "../projects/design";
import { DEPENDANCES_CHANGEMENT, contredit, demandesSurLeCadre, sectionsCitees, valeurVide, type ChangementFiche, type Fiche, type SpokenTurn, type StatutFiche } from "./sheet";
import { REVOIR_MOMENTS, REVOIR_NOMBRE_MOMENTS, fusionnerARevoir } from "./chat-change-revoir";
import { SECTIONS_BRIEF } from "./types";

/** The « changement de direction » card (2026-11-18, mock-up C1; line by line since 2026-12-15): when the user changes something already
 * settled (the story: genre, heart, characters, places; or the FRAME of a designed project: duration, language), the screenwriter's message
 * carries a card. A LINE exists only where a value the user had is replaced or removed (`contredit`): a precision, an addition, a line whose
 * before and after read the same are not lines (no line left: no card, the change applies). One choice per line, « Prendre » by default.
 * It is the only way the interview changes the frame: the notes never write it (`verrousDeConception`), a taken frame line does, in the
 * design itself, so the steps ribbon follows. Pure. */

/** `garder` / `nouveau` for a whole card (older cards, « Tout garder »); `melange` once the lines were chosen one by one (or the old draft). */
export type ChoixChangement = "garder" | "nouveau" | "melange";
const CHOIX_CHANGEMENT: readonly ChoixChangement[] = ["garder", "nouveau", "melange"];
export type ChoixLigne = "garder" | "nouveau";

/** Where a line's old value goes back, and what it was (server side only: the screen never gets it). */
type RetourPoint = {
  /** The list item (matched by name) the line is about. */
  nom?: string;
  /** The item's field that changed; absent on a removed item or a whole section. */
  champ?: string;
  /** Rank of a removed item or of a moment. */
  rang?: number;
  /** The whole section goes back (a point that could not be detailed). */
  entier?: boolean;
  /** The item that took its place (a swap or a rename: as many items out as in): put back, it leaves. */
  remplace?: string;
  /** The status the whole section had (null = none). */
  statut?: StatutFiche | null;
  /** The raw value from before. */
  valeur: unknown;
};

type PointChangement = {
  cle: string;
  /** What exactly changes (« Mia (personnage) · tenue », « moment 3 »), or the section's name. */
  libelle: string;
  /** The section it belongs to (« personnages »), for the card's title; absent on older cards (then `libelle`). */
  sujet?: string;
  avant: string;
  apres: string;
  /** A frame section (design form), not the story. */
  cadre: boolean;
  /** What must be revised if THIS line is taken (sentences). */
  aRevoir?: string[];
  /** The sections that depend on this line (the moments of a removed character…): to revise if it is taken, put back if it is kept. */
  dependances?: string[];
  retour?: RetourPoint;
  /** The choice made on this line, once the card is decided. */
  choix?: ChoixLigne;
};

export type CarteChangement = {
  points: PointChangement[];
  /** What must be revised if every line is taken (sentences; the screen recomputes it from the lines ticked). */
  aRevoir: string[];
  /** The frame values a taken frame line applies (checked values). */
  cadre?: { dureeEpisodeSecondes?: number; langueDialogues?: string };
  /** The dependent sections as they were before this message (content, status; null = absent), put back with a kept line. */
  restaurer?: { contenu: Record<string, unknown>; statuts: Record<string, StatutFiche | null> };
  /** Set once the user has chosen: the card is then read only. */
  choix?: ChoixChangement;
};

/** The frame sections the card can change. The style is not one of them: it is changed from the Brief (its long image prompt comes with it). */
const CADRE_MODIFIABLE = ["dureeEpisodeSecondes", "langueDialogues"] as const;

const LANGUES_EN_FRANCAIS: Record<string, string> = {
  francais: "Français",
  anglais: "English",
  japonais: "日本語",
  coreen: "한국어",
  chinois: "中文",
  allemand: "Deutsch",
  russe: "Русский",
  portugais: "Português",
  espagnol: "Español",
  italien: "Italiano",
};
const sansAccents = (t: string): string => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** A frame value as the design accepts it, or null (out of bounds, unknown language). */
export function valeurCadre(cle: string, v: unknown): number | string | null {
  if (cle === "dureeEpisodeSecondes") {
    const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(",", ".")) : NaN;
    return Number.isFinite(n) && n >= DUREE_MIN_SECONDES && n <= DUREE_MAX_SECONDES ? Math.round(n) : null;
  }
  if (cle === "langueDialogues" && typeof v === "string") {
    const t = v.trim();
    const connue = [...LANGUES_DIALOGUES, SANS_DIALOGUE].find((l) => sansAccents(l) === sansAccents(t));
    return connue ?? LANGUES_EN_FRANCAIS[sansAccents(t)] ?? (/sans dialogue|muet/.test(sansAccents(t)) ? SANS_DIALOGUE : null);
  }
  return null;
}

/** A project is a film: the brief's « Durée d'un épisode » reads « durée du film » on the card. */
const LIBELLES_CARTE: Record<string, string> = { dureeEpisodeSecondes: "durée du film" };
const libelleSection = (cle: string): string => LIBELLES_CARTE[cle] ?? (SECTIONS_BRIEF.find((x) => x.cle === cle)?.libelle ?? cle).replace(/ \(.*\)$/, "").toLowerCase();

const duree = (s: number): string => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${String(s % 60).padStart(2, "0")}` : ""}`);
// Long enough to read a whole sentence (test feedback 2026-11-23: « on n'avait aucune idée de ce que ça bougeait »).
const court = (t: string, n = 360): string => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/** A section's value in a few words, for the card. */
export function apercu(cle: string, v: unknown): string {
  if (v == null || valeurVide(v)) return "—";
  if (cle === "dureeEpisodeSecondes" && typeof v === "number") return duree(v);
  if (typeof v === "string") return court(v.replace(/\s+/g, " ").trim());
  if (Array.isArray(v)) {
    const noms = v.map((x) => (x && typeof x === "object" ? (x as { nom?: unknown }).nom : x)).filter((x): x is string => typeof x === "string" && x.trim() !== "");
    return noms.length ? court(noms.join(", ")) : `${v.length} élément${v.length > 1 ? "s" : ""}`;
  }
  if (typeof v === "object") {
    const nom = (v as { nom?: unknown }).nom;
    if (typeof nom === "string" && nom.trim()) return court(nom.trim());
    // A sub-object (an outfit, a place's look): its texts, in order.
    const textes = Object.entries(v as Record<string, unknown>).filter(([k, x]) => k !== "statut" && typeof x === "string" && x.trim()).map(([, x]) => (x as string).trim());
    if (textes.length) return court(textes.join(" · "));
  }
  return court(JSON.stringify(v));
}

const SINGULIER: Record<string, string> = { personnages: "personnage", lieux: "lieu", elements: "élément" };
const CHAMPS: Record<string, string> = {
  age: "âge",
  apparence: "apparence",
  tenue: "tenue",
  gestuelle: "gestuelle",
  voix: "voix",
  reconnaissable: "signe distinctif",
  description: "description",
  aspect: "aspect",
  role: "rôle",
};
/** Beyond this many detailed differences, the card says the section changed as a whole (a list of ten lines is no longer a card). */
const MAX_POINTS_DETAILLES = 5;
const norm = (t: unknown): string => (typeof t === "string" ? sansAccents(t).replace(/\s+/g, " ") : "");
const texteMoment = (m: unknown): string => (typeof m === "string" ? m : m && typeof m === "object" ? String((m as { texte?: unknown; text?: unknown }).texte ?? (m as { text?: unknown }).text ?? "") : "");

type Ligne = Omit<PointChangement, "cadre">;
const nomDe = (x: unknown): string => (x && typeof x === "object" ? String((x as { nom?: unknown }).nom ?? "") : "");
/** The names of a list that the new value no longer has (a character or a place taken out, or renamed). */
const nomsPerdus = (avant: unknown, apres: unknown): string[] => {
  if (!Array.isArray(avant) || !Array.isArray(apres)) return [];
  const restes = new Set(apres.map((x) => norm(nomDe(x))));
  return avant.map(nomDe).filter((n) => n !== "" && !restes.has(norm(n)));
};
/** What a line of this section carries with it when taken: the tone and the heart rewrite what follows them; a character or a place taken
 * out (or renamed) rewrites the moments; a look, an outfit, an aspect, a description change nothing else. */
const DEPENDANCES_LISTES = ["personnages", "lieux"];
const dependancesEntieres = (cle: string, avant: unknown, apres: unknown): string[] => [
  ...(DEPENDANCES_CHANGEMENT[cle] ?? []),
  ...(DEPENDANCES_LISTES.includes(cle) && nomsPerdus(avant, apres).length ? ["moments"] : []),
];
/** Fields the code derives from the others (the image prompt): never a point the author laid down. */
const CHAMPS_DERIVES = ["nom", "statut", "visuel"];

/** What exactly changed inside a list section (2026-11-18, project 264: a changed outfit showed « La jeune femme → La jeune femme »). Characters,
 * places and elements are matched by name and compared field by field; the moments, rank by rank. Only a value that was there and is replaced
 * or removed is a line (`contredit`): a field filled in, an item added, a text that grows, or a line reading the same before and after is not.
 * [] when nothing is; null when the difference cannot be told in a few lines (not a list, or too many: the section is then shown as a whole). */
export function pointsDetailles(cle: string, avant: unknown, apres: unknown): Ligne[] | null {
  if (!Array.isArray(avant) || !Array.isArray(apres)) return null;
  const sujet = libelleSection(cle);
  const points: Ligne[] = [];
  if (cle === "moments") {
    const a = avant.map(texteMoment);
    const b = apres.map(texteMoment);
    for (let i = 0; i < a.length; i++) {
      if (!contredit(a[i], b[i] ?? "")) continue;
      points.push({ cle, sujet, libelle: `moment ${i + 1}`, avant: apercu(cle, a[i]), apres: i < b.length ? apercu(cle, b[i]) : "retiré", retour: { rang: i, valeur: avant[i] } });
    }
  } else if (SINGULIER[cle]) {
    const mb = new Map(apres.map((x) => [norm(nomDe(x)), x as Record<string, unknown>]));
    // As many items out as in: a swap or a rename, each new one taking the place of the old one of the same rank.
    const noms = new Set(avant.map((x) => norm(nomDe(x))));
    const sortis = avant.filter((x) => !mb.has(norm(nomDe(x))));
    const entres = apres.filter((x) => !noms.has(norm(nomDe(x))));
    const relais = sortis.length > 0 && sortis.length === entres.length ? new Map(sortis.map((x, i) => [x, nomDe(entres[i])])) : new Map<unknown, string>();
    avant.forEach((x, rang) => {
      const a = x as Record<string, unknown>;
      const etiquette = `${nomDe(a)} (${SINGULIER[cle]})`;
      const b = mb.get(norm(nomDe(a)));
      if (!b) {
        const dependances = DEPENDANCES_LISTES.includes(cle) ? ["moments"] : [];
        points.push({ cle, sujet, libelle: etiquette, avant: apercu(cle, a.description ?? a.apparence ?? ""), apres: relais.has(x) ? `remplacé par ${relais.get(x)}` : "retiré", ...(dependances.length ? { dependances } : {}), retour: { nom: nomDe(a), rang, valeur: a, ...(relais.has(x) ? { remplace: relais.get(x) } : {}) } });
        return;
      }
      for (const champ of Object.keys(a)) {
        if (CHAMPS_DERIVES.includes(champ) || !contredit(a[champ], b[champ])) continue;
        const [av, ap] = [apercu(champ, a[champ]), apercu(champ, b[champ])];
        if (av === ap) continue;
        points.push({ cle, sujet, libelle: `${etiquette} · ${CHAMPS[champ] ?? champ}`, avant: av, apres: ap, retour: { nom: nomDe(a), champ, valeur: a[champ] } });
      }
    });
  } else return null;
  return points.length <= MAX_POINTS_DETAILLES ? points : null;
}

/** The frame changes the user asked for in their last message: a locked section the notes wanted to write, quoted (`dit`) in that message,
 * with a value the design accepts and that differs from the current one. */
export function pointsCadre(fiche: Fiche, sortie: unknown, verrous: readonly string[], messagesUtilisateur: string[], conversation: readonly SpokenTurn[] = []): { cle: string; valeur: number | string }[] {
  const citees = sectionsCitees(sortie, messagesUtilisateur, conversation, fiche.contenu);
  return demandesSurLeCadre(fiche, sortie, verrous)
    .filter((d) => (CADRE_MODIFIABLE as readonly string[]).includes(d.cle) && citees.has(d.cle))
    .map((d) => ({ cle: d.cle, valeur: valeurCadre(d.cle, d.valeur) }))
    .filter((d): d is { cle: string; valeur: number | string } => d.valeur !== null && d.valeur !== fiche.contenu[d.cle]);
}

/** What a dependent section becomes if the new idea is taken. */
const CONSEQUENCES: Record<string, string> = {
  moments: REVOIR_MOMENTS,
  musique: "la musique sera revue pour suivre le nouveau ton",
  lieux: "l'aspect des lieux sera revu pour suivre le nouveau ton",
};
const consequence = (k: string): string => CONSEQUENCES[k] ?? `${libelleSection(k)} sera revu pour suivre`;

/** The card for this turn, or null when no line is left (a precision, an addition, a new character: the change applies without a card).
 * `changements`: story changes (`changementsDeFiche`); `cadre`: `pointsCadre`. */
export function carteChangement(avant: Fiche, changements: ChangementFiche[], cadre: { cle: string; valeur: number | string }[]): CarteChangement | null {
  const histoire: Omit<PointChangement, "cadre">[] = changements.flatMap((c) => {
    const av = c.valeurAvant !== undefined ? c.valeurAvant : avant.contenu[c.cle];
    const ap = c.valeurApres !== undefined ? c.valeurApres : safeParse(c.apres);
    const detail = pointsDetailles(c.cle, av, ap);
    if (detail) return detail;
    // Not detailed: the section as a whole. A text that reads the same before and after is no line.
    if (!Array.isArray(av) && apercu(c.cle, av) === apercu(c.cle, ap)) return [];
    const dependances = dependancesEntieres(c.cle, av, ap);
    return [{ cle: c.cle, libelle: libelleSection(c.cle), sujet: libelleSection(c.cle), avant: apercu(c.cle, av), apres: apercu(c.cle, ap), ...(dependances.length ? { dependances } : {}), retour: { entier: true, statut: avant.statuts[c.cle] ?? null, valeur: av ?? null } }];
  });
  if (!histoire.length && !cadre.length) return null;
  const lignesCadre: PointChangement[] = cadre.map((c) => ({
    cle: c.cle,
    libelle: libelleSection(c.cle),
    sujet: libelleSection(c.cle),
    avant: apercu(c.cle, avant.contenu[c.cle]),
    apres: apercu(c.cle, c.valeur),
    cadre: true,
    aRevoir: c.cle === "dureeEpisodeSecondes" ? [REVOIR_NOMBRE_MOMENTS] : ["les répliques seront écrites dans la nouvelle langue"],
  }));
  // A dependent that has lines of its own is handled by them.
  const montrees = new Set(histoire.map((p) => p.cle));
  const lignesHistoire: PointChangement[] = histoire.map((p) => {
    const dependances = (p.dependances ?? []).filter((k) => !montrees.has(k));
    const { dependances: _brutes, ...reste } = p;
    return { ...reste, cadre: false, ...(dependances.length ? { dependances, aRevoir: dependances.map(consequence) } : {}) };
  });
  const points = [...lignesCadre, ...lignesHistoire];
  const carte: CarteChangement = { points, aRevoir: fusionnerARevoir(points.map((p) => p.aRevoir ?? [])) };
  if (cadre.length) carte.cadre = Object.fromEntries(cadre.map((c) => [c.cle, c.valeur])) as CarteChangement["cadre"];
  const dependantes = [...new Set(points.flatMap((p) => p.dependances ?? []))];
  if (dependantes.length) {
    carte.restaurer = {
      contenu: Object.fromEntries(dependantes.map((k) => [k, avant.contenu[k] ?? null])),
      statuts: Object.fromEntries(dependantes.map((k) => [k, avant.statuts[k] ?? null])),
    };
  }
  return carte;
}

/** The story changes that have a line on the card (the screenwriter is told about those only). */
export const changementsAffiches = (carte: CarteChangement | null, changements: ChangementFiche[]): ChangementFiche[] =>
  carte ? changements.filter((c) => carte.points.some((p) => !p.cadre && p.cle === c.cle)) : [];

/** `changementsDeFiche` gives the new value as text (JSON for structures): back to a value for the preview. */
function safeParse(t: string): unknown {
  try {
    return JSON.parse(t);
  } catch {
    return t;
  }
}

/** A choice for every line: `lignes` as given, or one answer for the whole card. */
function choixParLigne(carte: CarteChangement, choix: ChoixChangement | readonly ChoixLigne[]): ChoixLigne[] {
  if (typeof choix !== "string") return carte.points.map((_, i) => choix[i] ?? "nouveau");
  return carte.points.map(() => (choix === "garder" ? "garder" : "nouveau"));
}

/** The whole card's state from its lines: all kept, all taken, or mixed (« melange »). */
export const choixGlobal = (lignes: readonly ChoixLigne[]): ChoixChangement => (lignes.every((l) => l === "garder") ? "garder" : lignes.every((l) => l === "nouveau") ? "nouveau" : "melange");

/** A kept line puts back what the item had (or the whole section, or the removed item). */
function remettre(contenu: Record<string, unknown>, statuts: Record<string, StatutFiche | null | undefined>, p: PointChangement): void {
  const r = p.retour;
  if (!r) return;
  if (r.entier) {
    if (r.valeur === null || r.valeur === undefined) delete contenu[p.cle];
    else contenu[p.cle] = r.valeur;
    if (r.statut) statuts[p.cle] = r.statut;
    else delete statuts[p.cle];
    return;
  }
  const liste = Array.isArray(contenu[p.cle]) ? [...(contenu[p.cle] as unknown[])] : null;
  if (!liste) return;
  if (r.nom === undefined) {
    // A moment taken out or rewritten.
    if (r.rang !== undefined) liste[r.rang] = r.valeur;
  } else if (r.champ !== undefined) {
    const i = liste.findIndex((x) => norm(nomDe(x)) === norm(r.nom));
    if (i >= 0) liste[i] = { ...(liste[i] as Record<string, unknown>), [r.champ]: r.valeur };
  } else if (!liste.some((x) => norm(nomDe(x)) === norm(r.nom))) {
    if (r.remplace) {
      const i = liste.findIndex((x) => norm(nomDe(x)) === norm(r.remplace));
      if (i >= 0) liste.splice(i, 1);
    }
    liste.splice(Math.min(r.rang ?? liste.length, liste.length), 0, r.valeur);
  }
  contenu[p.cle] = liste;
}

/** Before the lines (older cards): the dependants of a whole card. */
const DEPENDANCES_ANCIENNES: Record<string, string[]> = { ...DEPENDANCES_CHANGEMENT, lieux: ["moments"], personnages: ["moments"] };

/** The sheet once the user has chosen, line by line. A kept line puts back its old value (the rest of the item, and the lines taken, stay);
 * a taken line stays, its dependants go back to "déduit" (to be validated again) and its frame value is written, settled. A dependant of a
 * kept line only is put back as it was. « Un mélange » (old draft): nothing yet, the user writes it. */
export function ficheApresDecision(fiche: Fiche, carte: CarteChangement, choix: ChoixChangement | readonly ChoixLigne[]): Fiche {
  if (choix === "melange") return fiche;
  const lignes = choixParLigne(carte, choix);
  const contenu = { ...fiche.contenu };
  const statuts = { ...fiche.statuts };
  if (!carte.points.some((p) => p.retour || p.dependances)) {
    // A card stored before the lines: one choice for all.
    if (lignes[0] === "garder" && carte.restaurer) {
      for (const [k, v] of Object.entries(carte.restaurer.contenu)) {
        if (v === null) delete contenu[k];
        else contenu[k] = v;
      }
      for (const [k, s] of Object.entries(carte.restaurer.statuts)) {
        if (s === null) delete statuts[k];
        else statuts[k] = s;
      }
    }
    if (lignes[0] === "nouveau") {
      const shown = new Set(carte.points.map((p) => p.cle));
      for (const k of carte.points.flatMap((p) => DEPENDANCES_ANCIENNES[p.cle] ?? [])) if (!shown.has(k) && statuts[k]) statuts[k] = "deduit";
    }
  } else {
    const prises = new Set(carte.points.flatMap((p, i) => (lignes[i] === "nouveau" ? (p.dependances ?? []) : [])));
    carte.points.forEach((p, i) => {
      if (lignes[i] !== "garder") return;
      remettre(contenu, statuts, p);
      for (const k of p.dependances ?? []) {
        if (prises.has(k) || !carte.restaurer) continue;
        const v = carte.restaurer.contenu[k];
        if (v === null || v === undefined) delete contenu[k];
        else contenu[k] = v;
        const s = carte.restaurer.statuts[k];
        if (s) statuts[k] = s;
        else delete statuts[k];
      }
    });
    for (const k of prises) if (statuts[k]) statuts[k] = "deduit";
  }
  carte.points.forEach((p, i) => {
    const v = (carte.cadre as Record<string, unknown> | undefined)?.[p.cle];
    if (!p.cadre || lignes[i] !== "nouveau" || v === undefined) return;
    contenu[p.cle] = v;
    statuts[p.cle] = "fourni";
  });
  return { ...fiche, contenu, statuts };
}

/** The design once the user has taken the new frame (same effect as going back to that step of the form); null when it does not change. */
export function conceptionApresDecision(c: Conception, carte: CarteChangement, choix: ChoixChangement | readonly ChoixLigne[]): Conception | null {
  if (choix === "melange" || !carte.cadre) return null;
  const lignes = choixParLigne(carte, choix);
  const prise = (cle: string): boolean => carte.points.some((p, i) => p.cadre && p.cle === cle && lignes[i] === "nouveau");
  const d = prise("dureeEpisodeSecondes") ? carte.cadre.dureeEpisodeSecondes : undefined;
  const l = prise("langueDialogues") ? carte.cadre.langueDialogues : undefined;
  if (d === undefined && l === undefined) return null;
  return { ...c, ...(d !== undefined ? { dureeSecondes: d, dureeChoisie: true } : {}), ...(l !== undefined ? { langue: l, langueChoisie: true } : {}) };
}

/** The message the choice sends: the lines' labels without their values (the values are in the sheet; a refused one repeated here would be
 * read back as the user's). The forms are recognized by lib/agents/card-messages.ts. All kept, all taken: the short forms; a mix: « Je prends :
 * …, … ; je garde : … ». « Un mélange » alone is a draft to complete. */
export function messageDecision(carte: CarteChangement, choix: ChoixChangement | readonly ChoixLigne[]): string {
  if (choix === "melange") return `Un mélange : de l'ancienne version je garde … ; de la nouvelle je prends …`;
  const lignes = choixParLigne(carte, choix);
  const libelles = (voulu: ChoixLigne): string[] => [...new Set(carte.points.filter((_, i) => lignes[i] === voulu).map((p) => p.libelle))];
  // What must be revised comes from the lines taken (older cards: the card's own list).
  const parLigne = carte.points.some((p) => p.aRevoir);
  const revoir = parLigne ? fusionnerARevoir(carte.points.filter((_, i) => lignes[i] === "nouveau").map((p) => p.aRevoir ?? [])) : lignes.includes("nouveau") ? carte.aRevoir : [];
  const suite = revoir.length ? ` Revois ce qui en dépend : ${revoir.join(", ")}.` : "";
  const gardees = libelles("garder");
  const prises = libelles("nouveau");
  if (!prises.length) return `Je garde l'ancienne version (${gardees.join(" ; ")}).`;
  if (!gardees.length) return `Je prends la nouvelle direction (${prises.join(" ; ")}).${suite}`;
  return `Je prends : ${prises.join(", ")} ; je garde : ${gardees.join(", ")}.${suite}`;
}

const chaine = (v: unknown): v is string => typeof v === "string";
const listeChaines = (v: unknown): string[] => (Array.isArray(v) ? v.filter(chaine) : []);
const STATUTS: readonly string[] = ["fourni", "delegue", "deduit"];
const statutOuNul = (s: unknown): StatutFiche | null => (typeof s === "string" && STATUTS.includes(s) ? (s as StatutFiche) : null);

function normaliserRetour(v: unknown): RetourPoint | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const r = v as Record<string, unknown>;
  return {
    ...(chaine(r.nom) ? { nom: r.nom } : {}),
    ...(chaine(r.champ) ? { champ: r.champ } : {}),
    ...(typeof r.rang === "number" ? { rang: r.rang } : {}),
    ...(chaine(r.remplace) ? { remplace: r.remplace } : {}),
    ...(r.entier === true ? { entier: true, statut: statutOuNul(r.statut) } : {}),
    valeur: r.valeur ?? null,
  };
}

/** The card as stored on a message (or carried by the turn's task), checked; null when absent or malformed. A card from before the lines
 * (a single `choix`, no per-line data) is still read. */
export function normaliserCarteChangement(v: unknown): CarteChangement | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o.points)) return null;
  const points = o.points
    .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
    .filter((p) => chaine(p.cle) && chaine(p.libelle) && chaine(p.avant) && chaine(p.apres))
    .map((p): PointChangement => {
      const retour = normaliserRetour(p.retour);
      return {
        cle: p.cle as string,
        libelle: p.libelle as string,
        ...(chaine(p.sujet) ? { sujet: p.sujet } : {}),
        avant: p.avant as string,
        apres: p.apres as string,
        cadre: p.cadre === true,
        ...(Array.isArray(p.aRevoir) ? { aRevoir: listeChaines(p.aRevoir) } : {}),
        ...(Array.isArray(p.dependances) && p.dependances.length ? { dependances: listeChaines(p.dependances) } : {}),
        ...(retour ? { retour } : {}),
        ...(p.choix === "garder" || p.choix === "nouveau" ? { choix: p.choix } : {}),
      };
    });
  if (!points.length) return null;
  const carte: CarteChangement = { points, aRevoir: listeChaines(o.aRevoir) };
  if (o.cadre && typeof o.cadre === "object") {
    const c = o.cadre as Record<string, unknown>;
    const d = valeurCadre("dureeEpisodeSecondes", c.dureeEpisodeSecondes);
    const l = valeurCadre("langueDialogues", c.langueDialogues);
    if (typeof d === "number" || typeof l === "string") carte.cadre = { ...(typeof d === "number" ? { dureeEpisodeSecondes: d } : {}), ...(typeof l === "string" ? { langueDialogues: l } : {}) };
  }
  if (o.restaurer && typeof o.restaurer === "object") {
    const r = o.restaurer as { contenu?: unknown; statuts?: unknown };
    const statuts: Record<string, StatutFiche | null> = {};
    for (const [k, s] of Object.entries((r.statuts as Record<string, unknown>) ?? {})) statuts[k] = statutOuNul(s);
    if (r.contenu && typeof r.contenu === "object") carte.restaurer = { contenu: { ...(r.contenu as Record<string, unknown>) }, statuts };
  }
  if ((CHOIX_CHANGEMENT as readonly unknown[]).includes(o.choix)) carte.choix = o.choix as ChoixChangement;
  return carte;
}

/** What the screen shows: the card without what only the server needs (the values to put back, the dependants). */
type PointChangementVue = Pick<PointChangement, "cle" | "libelle" | "sujet" | "avant" | "apres" | "cadre" | "aRevoir" | "choix">;
export type CarteChangementVue = { points: PointChangementVue[]; aRevoir: string[]; choix?: ChoixChangement };
export const carteVue = (c: CarteChangement): CarteChangementVue => ({
  points: c.points.map((p) => ({
    cle: p.cle,
    libelle: p.libelle,
    ...(p.sujet ? { sujet: p.sujet } : {}),
    avant: p.avant,
    apres: p.apres,
    cadre: p.cadre,
    ...(p.aRevoir ? { aRevoir: p.aRevoir } : {}),
    ...(p.choix ? { choix: p.choix } : {}),
  })),
  aRevoir: c.aRevoir,
  ...(c.choix ? { choix: c.choix } : {}),
});
