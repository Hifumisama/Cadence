import { CLES_ABANDONNEES, briefVide, sansClesAbandonnees } from "./brief";
import { isCardMessage, isChoiceClick, isSheetAction, sentText, type SentMessage } from "./card-messages";
import { typedText } from "./chat-questions";
import { synopsisDejaValide } from "./chat-synopsis";
import { SHEET_SECTIONS, hasVisual, keepSheetFields } from "./sheet-values";
import type { BriefContenu, Choix } from "./types";

/** The interview's notes sheet: the brief being filled in, held BY THE CODE. At each user message,
 * the `notes-entretien` skill returns a PATCH (the sections this message changes, with the quote that proves it);
 * the code checks the quotes, applies the patch, and decides on its own what is missing and when the sheet is
 * complete. The model therefore keeps neither bookkeeping nor a stopping criterion (it kept them badly: too lenient, and it
 * contradicted itself). Once complete, the sheet becomes the brief's draft, without a writing call. Pure. */

/** `fourni`: the user said it. `delegue`: they explicitly left the agent to decide ("je te laisse choisir"): the question is
 * settled, the content remains a proposal from the agent. `deduit`: the agent assumed it, nobody settled it. */
export type StatutFiche = "fourni" | "delegue" | "deduit";
/** Status of a DETAIL (costume, look of a place, element, continuity): `incertain` = said, but in vague terms ("inspirée de…" without colour
 * nor material): it still has to be specified. */
export type StatutDetail = StatutFiche | "incertain";
/** `details`: the status of each detail to specify (key `tenue:<normalised name>`, `lieu:…`, `element:…`, `musique`, `raccords`), absent until one
 * is followed. It lives in the sheet only: the brief keeps a trace of it in the `statut` of the sub-objects (see `stampDetails`). */
export type Fiche = { contenu: Record<string, unknown>; statuts: Record<string, StatutFiche>; details?: Record<string, StatutDetail>; nommes?: NamedItem[] };
/** A character or a set the AUTHOR named in their own words (the quotation was checked), as opposed to one the notes deduced: only these get a
 * mini sheet unasked after the main ones (lib/agents/sheet-flow.ts). The status of an entry cannot tell: a validated card sets it to `fourni`. */
type NamedItem = { cible: "personnage" | "lieu"; nom: string };

export const FICHE_VIDE: Fiche = { contenu: {}, statuts: {} };

/** The brief sections the patch can write (`notes` is never written by the agent: the user sets them). */
export const SECTIONS_PATCHABLES = [
  "titre",
  "arc",
  "moments",
  "genreTon",
  "style",
  "langueDialogues",
  "dureeEpisodeSecondes",
  "rythme",
  "musique",
  "univers",
  "episodes",
  "personnages",
  "lieux",
  "elements",
  "inventions",
  "questionsOuvertes",
] as const;

/** The FRAME of a designed project (2026-11-18): chosen in the design form, the form is their only source. The notes model never writes
 * them (`appliquerNotes`, parameter `verrous`); a change asked in the interview goes through the change-of-direction card. */
export const SECTIONS_CADRE = ["style", "langueDialogues", "dureeEpisodeSecondes", "rythme"] as const;

/** Sections a `dit` quote proves only if it names them (see `appliquerNotes`): what gets drawn and is never an essential. */
const SECTIONS_NOMMEES: readonly string[] = ["lieux", "elements"];

/** Purely informative sections: a "delegation" on them settles nothing (and so never closes the interview). */
const SECTIONS_INFORMATIVES: readonly string[] = ["inventions", "questionsOuvertes"];

/** What the USER must have settled (said, or delegated to the agent, proven by a quote) for the sheet to be complete. `fin` is not
 * a brief section: the ending lives in `arc`, but we follow separately whether the user said it.
 * IN THE ORDER the interview builds them (test feedback 2026-11-23: the screenwriter asked for the ending before anything else): the synopsis,
 * the tone, the hero, the moments, and only then the ending; the frame (style, rhythm, duration) is usually set by the design form. */
export const REQUIS = [
  { cle: "arc", libelle: "le synopsis (où l'on est, le héros, ce qu'il veut, ce qui l'en empêche)" },
  { cle: "genreTon", libelle: "le ton et le genre" },
  { cle: "personnages", libelle: "le héros : son âge et son apparence" },
  { cle: "moments", libelle: "les moments du film" },
  { cle: "fin", libelle: "la fin (comment ça se termine, ce qu'on doit ressentir en sortant)" },
  { cle: "style", libelle: "le style visuel" },
  { cle: "rythme", libelle: "le rythme (lent, mesuré, vif…)" },
  { cle: "dureeEpisodeSecondes", libelle: "la durée visée" },
] as const;

/** The most moments a sequence card holds (lib/agents/chat-sequence.ts): the sheet never asks for more. */
export const MAX_MOMENTS = 40;

/** Distinct moments the film needs for its duration (project 259, 2026-11-17: three beats for 120 s gave a film half still). The
 * duration is a FLOOR: one moment with a visible action per ~10 seconds. 0 when the duration is unknown. */
export const SECONDES_PAR_MOMENT = 10;
export const momentsRequis = (dureeSecondes: unknown): number =>
  typeof dureeSecondes === "number" && Number.isFinite(dureeSecondes) && dureeSecondes > 0 ? Math.min(MAX_MOMENTS, Math.ceil(dureeSecondes / SECONDES_PAR_MOMENT)) : 0;

/** Safety net: from this number of user messages on, the moments no longer hold the interview (a notes model that never manages to
 * record them must not block it forever). Far above the usual length: a delegation or an "ok" on the proposed sequence settles them well before. */
export const PLAFOND_MESSAGES_MOMENTS = 20;

/** The moments noted in the sheet (non-empty strings). */
export const momentsDeFiche = (contenu: Record<string, unknown>): string[] =>
  Array.isArray(contenu.moments) ? contenu.moments.filter((m): m is string => typeof m === "string" && m.trim() !== "").map((m) => m.trim()) : [];

/** Sections the patch can cite without modifying them ("I confirmed what is already noted"): all of them, plus `fin`. */
const SECTIONS_CITABLES: readonly string[] = [...SECTIONS_PATCHABLES, "fin"];

/** User messages needed at minimum before a sheet can be declared complete: the idea, then a reply. */
export const MIN_MESSAGES_FICHE = 2;
/** When the first message is a big block (project 236: a single message filled everything), we want at least two replies after it:
 * the same information density, obtained over several exchanges. */
export const MIN_MESSAGES_GROS_BLOC = 3;
/** Length (characters) from which the first message counts as a "gros bloc": an idea usually fits in two or three sentences. */
export const SEUIL_GROS_BLOC = 500;
/** Cap on follow-ups about details: from this number of user messages (card clicks aside) on, the details still to specify no longer hold
 * the interview (they stay listed, the agent may keep digging into them), except the first set and the music, which move to the front. */
export const PLAFOND_MESSAGES_DETAILS = 10;
/** Firm upper bound: from this number of user messages (card clicks aside) on, no detail holds the interview. It never drags on. */
export const PLAFOND_MESSAGES_FERME = 14;
/** Maximum number of details followed, per family (in sheet order: the hero first). */
const MAX_DETAILS = { tenue: 3, lieu: 2, element: 2 } as const;

/** Is the user's first message a big block? */
export const premierMessageGrosBloc = (messagesUtilisateur: readonly SentMessage[]): boolean => sentText(messagesUtilisateur[0] ?? "").trim().length >= SEUIL_GROS_BLOC;

/** The minimum number of user messages for this conversation. */
export const minMessagesFiche = (messagesUtilisateur: readonly SentMessage[]): number => (premierMessageGrosBloc(messagesUtilisateur) ? MIN_MESSAGES_GROS_BLOC : MIN_MESSAGES_FICHE);

const normaliser = (t: string): string =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Minimum length (normalised) of a quote: a "oui" does not prove a subject. */
const CITATION_MIN = 4;

function citationVerifiee(citation: unknown, corpus: string[]): boolean {
  if (typeof citation !== "string") return false;
  const c = normaliser(citation);
  return c.length >= CITATION_MIN && corpus.some((m) => m.includes(c));
}

const objet = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** A value that says nothing (empty string, empty list, style with neither name nor clause): never applied, it erases nothing. */
export function valeurVide(v: unknown): boolean {
  if (v == null) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return Object.values(v as Record<string, unknown>).every(valeurVide);
  return false;
}

/** Reads a sheet coming from the database: an unexpected shape gives an empty sheet. */
export function lireFiche(brut: unknown): Fiche {
  const o = objet(brut);
  const contenu = sansClesAbandonnees(objet(o.contenu));
  const statuts: Record<string, StatutFiche> = {};
  for (const [k, v] of Object.entries(objet(o.statuts))) if (!CLES_ABANDONNEES.includes(k) && (v === "fourni" || v === "deduit" || v === "delegue")) statuts[k] = v;
  const details: Record<string, StatutDetail> = {};
  for (const [k, v] of Object.entries(objet(o.details))) if (v === "fourni" || v === "deduit" || v === "delegue" || v === "incertain") details[k] = v;
  const nommes = (Array.isArray(o.nommes) ? o.nommes : []).flatMap((x): NamedItem[] => {
    const { cible, nom } = objet(x);
    return (cible === "personnage" || cible === "lieu") && typeof nom === "string" && nom.trim() ? [{ cible, nom }] : [];
  });
  return { contenu: { ...contenu }, statuts, ...(Object.keys(details).length ? { details } : {}), ...(nommes.length ? { nommes } : {}) };
}

// --- Details to specify (second level of completeness) ---------------------------------------------------------------------
// Once the essentials are settled, the sheet still has to say what gets DRAWN: each character's costume, each place's look, the
// colour and scale of each effect or prop, and whether the costumes change (continuity). These details are generated from the sheet (one per
// character, place, element, capped); each is settled if it is said precisely (verified quote, without a vague formula) or delegated.

export type DetailAPreciser = {
  /** `tenue:<normalised name>`, `lieu:…`, `element:…`, `musique` or `raccords`. */
  cle: string;
  libelle: string;
  /** (Normalised) words that designate this detail in a question or an answer: its name and its theme. */
  themes: string[];
};

type Famille = "tenue" | "lieu" | "element";
/** `complete`: what a DELEGATED detail must hold (the agent fills it in full, `delegatedLooksLeftBlank`); `present` otherwise. */
type DetailCandidat = DetailAPreciser & { present: boolean; texte: string; complete?: boolean };

const chaine = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const listeObjets = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(objet) : []);

const cleDetail = (famille: Famille, nom: string): string => `${famille}:${normaliser(nom)}`;
export const detailKey = cleDetail;

/** A detail key without the leading article of its name: « tenue:maitre » and « tenue:le maitre » are the same detail. */
const bareKey = (cle: string): string => {
  const i = cle.indexOf(":");
  return i < 0 ? cle : `${cle.slice(0, i)}:${nomCite(cle.slice(i + 1))}`;
};

/** The followed status of a detail, whatever the article or the case its name was noted with. */
function detailStatus(details: Record<string, StatutDetail> | undefined, cle: string): StatutDetail | undefined {
  return details?.[cle] ?? Object.entries(details ?? {}).find(([k]) => bareKey(k) === bareKey(cle))?.[1];
}

/** What a delegated outfit or set must hold: everything that gets drawn. */
function lookComplete(famille: "tenue" | "lieu", item: Record<string, unknown>): boolean {
  const look = objet(famille === "tenue" ? item.tenue : item.aspect);
  return (famille === "tenue" ? ["couleurs", "matieres"] : ["lumiere", "palette", "matieres"]).every((k) => !!chaine(look[k]));
}

/** A name as it is said in a sentence: normalised, without its leading article ("La Danseuse" → "danseuse"), so that
 * "la tenue de danseuse" names it. The WHOLE name is required: "danse" does not name "La Scène de Danse". */
const nomCite = (nom: string): string => normaliser(nom).replace(/^(le|la|les|l|un|une|des|du|de|d) /, "");

/** Garments: a quote that names one talks about an outfit ("une robe rouge"). */
const VETEMENTS = ["robe", "veste", "manteau", "cape", "tunique", "pantalon", "jupe", "chemise", "armure", "pull", "parka", "uniforme", "kimono", "chapeau", "botte", "chaussure", "gant", "echarpe", "voile", "tutu", "justaucorps", "corset"];

/** A detail key returned by the model, normalised ("tenue:Aang" → "tenue:aang"); null if it does not have the expected shape. */
function lireCleDetail(brut: unknown): string | null {
  if (typeof brut !== "string") return null;
  const alone = normaliser(brut);
  if (alone === "raccords" || alone === "musique") return alone;
  const i = brut.indexOf(":");
  if (i < 0) return null;
  const famille = normaliser(brut.slice(0, i));
  const nom = normaliser(brut.slice(i + 1));
  return (famille === "tenue" || famille === "lieu" || famille === "element") && nom ? `${famille}:${nom}` : null;
}

/** A reference formula ("inspirée de…", "style de…", "comme dans…", "les couleurs de…") WITHOUT a named colour or material: it
 * does not get drawn. The text is normalised (accents, case) before being read. */
const VAGUE = / (inspir[a-z]*|style|facon|maniere|comme|rappel[a-z]*|reference|clin d oeil|couleurs? (de|du|des|d)) /;
const COULEUR =
  / (rouge|bleu|vert|jaune|orange|violet|violette|rose|noir|blanc|blanche|gris|grise|brun|marron|beige|ocre|dore|argente|safran|pourpre|ecarlate|turquoise|cyan|indigo|kaki|creme|ivoire|bordeaux|cuivre|bronze|sable|emeraude|rubis|saphir|ambre|lavande|mauve|olive|corail|anthracite|prune|fauve|roux|rousse|terracotta|sepia|pastel|carmin|vermillon|azur|magenta|taupe|chocolat|caramel|miel|terre)(s|e|es|x|ee|ees)? /;
const MATIERE =
  / (coton|lin|laine|soie|cuir|velours|jean|denim|toile|satin|feutre|fourrure|metal|metallique|acier|fer|bois|pierre|verre|plastique|nylon|polyester|cachemire|tweed|daim|tricot|papier|beton|marbre|brique|bambou|chanvre|caoutchouc|latex|lainage|mousseline|tulle|dentelle|maille|plume|ecaille|corne|argile|chaume|tuile|ardoise|granit|lame|brocart)(s|e|es|x)? /;

export function formuleVague(texte: string): boolean {
  const t = ` ${normaliser(texte)} `;
  return VAGUE.test(t) && !COULEUR.test(t) && !MATIERE.test(t);
}

/** The brief section a detail key belongs to (`raccords` belongs to the characters). */
const sectionDuDetail = (cle: string): string => (cle === "musique" ? "musique" : cle.startsWith("lieu:") ? "lieux" : cle.startsWith("element:") ? "elements" : "personnages");

/** The film wants no score (`MUSIQUE_AUCUNE` from the design form, or said so): the music is then never asked. */
const NO_MUSIC = /^(n a|aucune( musique)?|pas de musique|sans musique|no music|none)$/;

/** All the details the sheet calls for (settled or not), in interview order: costumes, sets, effects and props, continuity. */
function detailsCandidats(contenu: Record<string, unknown>): DetailCandidat[] {
  const d: DetailCandidat[] = [];
  const persos = listeObjets(contenu.personnages).filter((p) => chaine(p.nom));
  for (const p of persos.slice(0, MAX_DETAILS.tenue)) {
    const nom = chaine(p.nom);
    const t = objet(p.tenue);
    d.push({
      cle: cleDetail("tenue", nom),
      libelle: `la tenue de ${nom} (coupe, couleurs, matières)`,
      themes: [nomCite(nom), "tenue", "vetement", "costume", "habit", "habill", "porte", "couleur", "matiere", "coupe", ...VETEMENTS],
      // A validated mini sheet holds all that gets drawn (an undressed creature has no cut nor materials), in the author's choice.
      present: hasVisual(p) || (!!chaine(t.couleurs) && !!(chaine(t.coupe) || chaine(t.matieres))),
      complete: hasVisual(p) || lookComplete("tenue", p),
      texte: hasVisual(p) ? "" : [t.coupe, t.couleurs, t.matieres].map(chaine).join(" "),
    });
  }
  for (const l of listeObjets(contenu.lieux).filter((x) => chaine(x.nom)).slice(0, MAX_DETAILS.lieu)) {
    const nom = chaine(l.nom);
    const a = objet(l.aspect);
    d.push({
      cle: cleDetail("lieu", nom),
      libelle: `le décor « ${nom} » (lumière, matières, palette)`,
      themes: [nomCite(nom), "lieu", "decor", "lumiere", "eclair", "heure", "matiere", "palette", "couleur"],
      present: hasVisual(l) || (!!chaine(a.lumiere) && !!(chaine(a.matieres) || chaine(a.palette))),
      complete: hasVisual(l) || lookComplete("lieu", l),
      texte: hasVisual(l) ? "" : [a.lumiere, a.matieres, a.palette].map(chaine).join(" "),
    });
  }
  // The set and the music are addressed in every film: with no place noted yet, the main set is still to find.
  if (persos.length && !d.some((x) => x.cle.startsWith("lieu:"))) {
    d.push({ cle: "lieu:principal", libelle: "le décor principal (lieu, lumière, matières, palette)", themes: ["lieu", "decor", "endroit", "lumiere", "matiere", "palette"], present: false, texte: "" });
  }
  if (persos.length && !NO_MUSIC.test(normaliser(chaine(contenu.musique)))) {
    d.push({ cle: "musique", libelle: "la musique du film (instruments, tempo, caractère)", themes: THEMES_SECTION.musique!, present: !!chaine(contenu.musique), texte: "" });
  }
  for (const e of listeObjets(contenu.elements).filter((x) => chaine(x.nom)).slice(0, MAX_DETAILS.element)) {
    const nom = chaine(e.nom);
    d.push({
      cle: cleDetail("element", nom),
      libelle: `« ${nom} » (couleur, ampleur, comportement)`,
      themes: [nomCite(nom), "effet", "couleur", "ampleur", "taille", "comportement", "pouvoir", "magie", "objet"],
      present: !!chaine(e.couleur) && !!(chaine(e.ampleur) || chaine(e.comportement)),
      texte: [e.couleur, e.ampleur, e.comportement].map(chaine).join(" "),
    });
  }
  if (persos.length) {
    d.push({
      cle: "raccords",
      libelle: "les changements de tenue au fil du film (ou aucun)",
      themes: ["raccord", "change", "tenue", "costume", "evolu", "transform"],
      present: persos.some((p) => !!chaine(objet(p.tenue).evolution)),
      texte: "",
    });
  }
  return d;
}

/** A detail is settled: present in the sheet AND said precisely by the user, or delegated by them (verified quote). A detail said
 * in vague terms remains to be specified, whatever its status. */
function detailTranche(fiche: Fiche, d: DetailCandidat): boolean {
  // The music is also a brief section: settling the section settles the detail.
  if (d.cle === "musique" && d.present && tranche(fiche, "musique")) return true;
  const s = detailStatus(fiche.details, d.cle);
  if (s === "delegue") return d.complete ?? d.present;
  return d.present && s === "fourni" && !formuleVague(d.texte);
}

/** The details that still hold the interview past `PLAFOND_MESSAGES_DETAILS`: the first set and the music. */
function priorityDetails(contenu: Record<string, unknown>): Set<string> {
  const firstSet = detailsCandidats(contenu).find((d) => d.cle.startsWith("lieu:"))?.cle;
  return new Set(["musique", ...(firstSet ? [firstSet] : [])]);
}

const authoredMessages = (messages: number | readonly SentMessage[]): number => (typeof messages === "number" ? messages : messages.filter((m) => !isCardMessage(m)).length);

/** The details still to specify, in order (costumes, sets, music, effects and props, continuity). Past the cap on follow-ups
 * (`messagesUtilisateur` given), the first set and the music come first: they are what still holds the interview. */
export function detailsAPreciser(fiche: Fiche, messagesUtilisateur?: readonly SentMessage[]): DetailAPreciser[] {
  const open = detailsCandidats(fiche.contenu)
    .filter((d) => !detailTranche(fiche, d))
    .map(({ cle, libelle, themes }) => ({ cle, libelle, themes }));
  if (!messagesUtilisateur || authoredMessages(messagesUtilisateur) < PLAFOND_MESSAGES_DETAILS) return open;
  const priority = priorityDetails(fiche.contenu);
  return [...open.filter((d) => priority.has(d.cle)), ...open.filter((d) => !priority.has(d.cle))];
}

/** The themes of a section, to recognise a quote that names it (see `appliquerNotes`). */
const THEMES_SECTION: Record<string, string[]> = {
  titre: ["titre", "appel", "nom"],
  arc: ["histoire", "heros", "heroine", "coeur", "bascul", "veut", "intrigue", "recit"],
  moments: ["moment", "deroul", "sequence", "suite", "etape", "voit", "passe", "liste"],
  fin: ["fin", "finit", "termin", "conclu", "sortant", "denouement"],
  genreTon: ["ton", "genre", "ambiance", "humour", "drame", "comedie"],
  style: ["style", "visuel", "look", "rendu", "dessin", "anim", "realis", "aquarelle", "image"],
  rythme: ["rythme", "cadence", "tempo", "lent", "rapide", "nerveu", "vif", "pose", "montage"],
  dureeEpisodeSecondes: ["duree", "minute", "seconde", "court", "long"],
  personnages: ["heros", "heroine", "personnage", "age", "apparence", "physique"],
  langueDialogues: ["langue", "dialogue", "francais", "anglais"],
  univers: ["univers", "monde", "regle"],
  episodes: ["episode"],
  lieux: ["lieu", "decor", "endroit", "ville"],
  elements: ["effet", "vfx", "pouvoir", "magie", "objet", "accessoire"],
  musique: ["musique", "musical", "bande son", "instrument", "melodie", "morceau"],
};

/** The ending as a question or an answer names it (« la fin », « comment ça se termine »): « cuir fin » is not it. */
const ABOUT_ENDING = / (la|une|sa|cette|quelle|de) fin | fin (du|de l) | (finit|finir|finisse|termine|terminer|conclure|conclusion|denouement|en sortant) /;

/** The words that name a subject in a handing over or a question (whole words: stricter than `THEMES_SECTION`). */
const SUBJECTS: Record<string, RegExp> = {
  titre: / titre /,
  arc: / (histoire|synopsis|intrigue|recit) /,
  moments: / (moments?|sequence|deroule|deroulement|etapes?) /,
  fin: ABOUT_ENDING,
  genreTon: / (le|un|quel|du|ce|cote|au) ton | (genre|ambiance) /,
  style: / (style|rendu|look|visuel) /,
  rythme: / (rythme|cadence|tempo) /,
  dureeEpisodeSecondes: / duree /,
  personnages: / (heros|heroine|personnages?|apparence|age|physique|tenues?|vetements?|costumes?|habille[es]*) /,
  langueDialogues: / (langue|dialogues?) /,
  univers: / (univers|monde) /,
  episodes: / episodes? /,
  lieux: / (lieux?|decors?|endroit|theatre) | ou (se|est|ca) /,
  elements: / (effets?|vfx|pouvoirs?|magie|objets?|accessoires?) /,
  musique: / (musique|musical|musicale|bande son|instruments?|melodie|morceau) /,
  raccords: / (raccords?|changements? de tenue|change de tenue) /,
  tenue: / (tenues?|vetements?|costumes?|habits?|habille[es]*) /,
};

const itemNames = (contenu: Record<string, unknown>, section: string): string[] => listeObjets(contenu[section]).map(itemName).filter(Boolean);

/** Whether `text` (normalised, padded) names the target: a section, `fin` or `detail:<key>`. */
function namesTarget(text: string, target: string, contenu: Record<string, unknown>): boolean {
  const cited = (names: string[]) => names.some((n) => text.includes(` ${n} `));
  if (!target.startsWith("detail:")) return !!SUBJECTS[target]?.test(text) || cited(itemNames(contenu, target));
  const key = target.slice("detail:".length);
  if (key === "musique" || key === "raccords") return SUBJECTS[key]!.test(text);
  const famille = key.slice(0, key.indexOf(":")) as Famille;
  if (cited([nomCite(key.slice(key.indexOf(":") + 1))])) return true;
  const word = SUBJECTS[famille === "tenue" ? "tenue" : famille === "lieu" ? "lieux" : "elements"]!;
  return word.test(text) && !cited(itemNames(contenu, sectionDuDetail(key)));
}

/** Whether `text` (normalised, padded) names any subject of the sheet. */
const namesSomething = (text: string, contenu: Record<string, unknown>): boolean =>
  Object.values(SUBJECTS).some((r) => r.test(text)) || ["personnages", "lieux", "elements"].some((s) => itemNames(contenu, s).some((n) => text.includes(` ${n} `)));

/** Wordings that aim at everything that remains. */
const REST = / (le reste|ce qui reste|ce qu il reste|pour tout|de tout|decide tout|tout decider|tout choisir|te laisse tout|imagine tout|invente tout) /;

/** A GLOBAL delegation holds for several subjects at once: a wording that aims at "le reste" or "tout", a request to end the interview
 * (test feedback 2026-11-23: the user will answer nothing more, the notes fill in the rest), or « carte blanche » said of nothing in
 * particular (« carte blanche pour le rythme » leaves the rhythm only). */
export function delegationGlobale(citation: string, contenu: Record<string, unknown> = {}): boolean {
  const t = ` ${normaliser(citation)} `;
  return REST.test(t) || arretDemande(citation) || (t.includes(" carte blanche ") && !namesSomething(t, contenu));
}

/** Wordings that hand a choice over (normalised clause); an imperative only counts at the head of its clause. */
const CESSION = / (je te laisse|je vous laisse|a toi de|a vous de|c est toi qui (vois|choisis|decides|tranches)|tu peux (decider|choisir|trancher)|comme tu veux|comme tu voudras|comme tu preferes|comme tu le sens|je te fais confiance|je m en remets a toi|fais toi plaisir|lache toi|peu importe|carte blanche|choisis (toi|pour moi)|decide (toi|pour moi)) |^ (alors |donc |et |bon |oui |ok |vas y |pour (le|la|les) [a-z]+ )*(choisis|decide|tranche|imagine|invente|fais comme|surprends moi|occupe toi) /;
const NEGATED = / (ne|n|pas|jamais) .*(laisse|choisi|decid|tranch|imagin|invent|reste|carte blanche)|(laisse|choisi|decid|tranch|imagin|invent)[a-z]* (pas|jamais) /;
/** A closing request for a nod does not turn a handing over into a question (« je te laisse le reste, d'accord ? »). */
const CONFIRMATION = /[\s,;.!]*(?:d['’]accord|ok|okay|ça te va|ca te va|ça marche|ca marche|hein|tu veux bien|c['’]est bon)\s*\?\s*$/i;

/** The propositions of what the user wrote: a sentence, cut at « mais » and semicolons (what one side hands over says nothing of the other). */
const propositions = (typed: string): string[] =>
  (typed.replace(CONFIRMATION, "").match(/[^.!?…\n]+[.!?…]*/g) ?? []).flatMap((s) =>
    s.split(/;| mais /i).map((p) => (s.includes("?") ? `${p} ?` : p)),
  );

const hands = (p: string): boolean => !p.includes("?") && p.split(/[,:—]/).some((c) => CESSION.test(` ${normaliser(c)} `) && !NEGATED.test(` ${normaliser(c)} `));

/** What the screenwriter had asked just before `message`, narrowest first: the card's question, the questions of their bubble, then its
 * sentences from the last one back. */
function askedBefore(message: string, conversation: readonly SpokenTurn[]): string[] {
  for (let i = conversation.length - 1; i > 0; i--) {
    if (conversation[i]!.role !== "user" || conversation[i]!.content !== message) continue;
    const before = conversation.slice(0, i).reverse().find((m) => m.role !== "user");
    if (!before) return [];
    const sentences = before.content.match(/[^.!?…\n]+[.!?…]*/g) ?? [];
    return [before.choix?.question ?? "", sentences.filter((s) => s.includes("?")).join(" "), ...sentences.reverse()];
  }
  return [];
}

/** Whether a `delegue` quote really leaves `target` to the agent. The handing over, its negation and its scope are all read in the SAME
 * proposition the user wrote: only a handing over said in so many words counts (a click on « Je te laisse décider », « carte blanche »,
 * a stop). It aims at what that proposition names; naming nothing, at what the question before names; neither naming anything, at the
 * only target delegated with this quote (never the ending). A question, a negation, a remark or a picked proposal hands nothing over
 * (trace 503: « pas juste un duel à mort » had delegated the ending). A global delegation covers everything. */
function delegates(
  quote: string,
  target: string,
  alone: boolean,
  authored: readonly string[],
  replies: Map<string, CardReply>,
  conversation: readonly SpokenTurn[],
  contenu: Record<string, unknown>,
): boolean {
  const q = normaliser(quote);
  const source = [...authored].reverse().find((m) => normaliser(replies.get(m)?.own ?? m).includes(q));
  if (source === undefined) return false;
  const reply = replies.get(source);
  if (!reply?.click && arretDemande(quote)) return true;
  // A question card's reply: each line has its own heading (the subject and the question) and its own typed answer.
  const own = reply?.own ?? source;
  const lines = typedText(own) === own ? [{ typed: own, heading: "" }] : own.split("\n").map((l) => ({ typed: typedText(l), heading: l.slice(0, l.length - typedText(l).length) }));
  const all = lines.flatMap((l) => propositions(l.typed).map((p) => ({ p, heading: l.heading })));
  let quoted = all.filter(({ p }) => {
    const n = normaliser(p);
    return n !== "" && (n.includes(q) || q.includes(n));
  });
  // Not found in what the user typed: the quote comes from the heading of a card's question, and the typed answer decides.
  if (!quoted.length) quoted = lines.some((l) => normaliser(l.typed).includes(q)) ? [] : all;
  return quoted
    .filter(({ p }) => hands(p))
    .some(({ p, heading }) => {
      const said = ` ${normaliser(p)} `;
      if (delegationGlobale(p, contenu)) return true;
      if (namesSomething(said, contenu)) return namesTarget(said, target, contenu);
      const asked = (heading ? [heading] : askedBefore(source, conversation)).map((a) => ` ${normaliser(a)} `).find((a) => namesSomething(a, contenu));
      if (asked) return namesTarget(asked, target, contenu);
      return alone && target !== "fin";
    });
}

// --- A click on a choice card carries its option's words, which the user did not write ------------------------------------------

/** A turn of the conversation as the proofs read it: the screenwriter's card, and the labels the user clicked. */
export type SpokenTurn = { role: string; content: string; choix?: Choix | null; choisis?: readonly string[]; via?: unknown };

type CardReply = {
  /** What is the user's: the clicked labels (a typed reply: the message without the options' words). */
  own: string;
  /** The card's question (else its message), normalised. */
  topic: string;
  question: string;
  /** A click, not a typed reply: it asks nothing, stops nothing and removes nothing. */
  click: boolean;
};

/** The user messages that answer a choice card (a click, or a message carrying an option's description, colours or materials), by content. */
function cardReplies(conversation: readonly SpokenTurn[]): Map<string, CardReply> {
  const replies = new Map<string, CardReply>();
  for (let i = 1; i < conversation.length; i++) {
    const message = conversation[i]!;
    const card = conversation[i - 1]!;
    if (message.role !== "user" || !card.choix) continue;
    const click = isChoiceClick(message);
    let own = message.choisis?.length ? message.choisis.join(", ") : message.content;
    if (!message.choisis?.length)
      for (const o of card.choix.options) for (const part of [o.description, o.matieres, ...(o.couleurs ?? []).map((c) => `${c.nom} ${c.hex}`)]) if (part) own = own.split(part).join(" | ");
    if (click || own !== message.content)
      replies.set(message.content, { own, topic: ` ${normaliser(card.choix.question ?? card.content)} `, question: card.choix.question ?? "", click });
  }
  return replies;
}

const ownWords = (messages: readonly string[], replies: Map<string, CardReply>): string[] => messages.map((m) => replies.get(m)?.own ?? m);

/** The words that make a card's question one about a family of details. */
const FAMILY_WORDS: Record<Famille, string[]> = { tenue: ["tenue", "vetement", "costume", "habit"], lieu: ["lieu", "decor", "endroit", "theatre"], element: ["effet", "pouvoir", "magie", "objet", "accessoire"] };

/** Whether a card's question is about this target (a section, `fin` or `detail:<key>`). */
function onCard(target: string, topic: string, contenu: Record<string, unknown>): boolean {
  const names = (section: string) => listeObjets(contenu[section]).map(itemName).filter(Boolean);
  const aboutPlace = / ou (se|est|ca) /.test(topic) || mentionne(topic.trim(), FAMILY_WORDS.lieu);
  if (target === "fin") return ABOUT_ENDING.test(topic);
  if (target === "moments") return false;
  if (target.startsWith("detail:")) {
    const key = target.slice("detail:".length);
    if (key === "musique") return mentionne(topic.trim(), THEMES_SECTION.musique!);
    if (key === "raccords") return mentionne(topic.trim(), ["raccord", "change", "evolu", "transform"]);
    const famille = key.slice(0, key.indexOf(":")) as Famille;
    const all = names(sectionDuDetail(key));
    const named = topic.includes(` ${nomCite(key.slice(key.indexOf(":") + 1))} `);
    if (famille === "lieu") return named || (aboutPlace && all.length <= 1);
    return mentionne(topic.trim(), FAMILY_WORDS[famille]) && (named || all.length <= 1);
  }
  if (target === "lieux") return aboutPlace || names("lieux").some((n) => topic.includes(` ${n} `));
  if (target === "personnages" && names("personnages").some((n) => topic.includes(` ${n} `))) return true;
  return mentionne(topic.trim(), THEMES_SECTION[target] ?? []);
}

/** Whether a quote proves `target`: found in the user's own words, or in the option they clicked on a card about that very target. */
function quoteProves(citation: unknown, target: string, messages: readonly string[], replies: Map<string, CardReply>, contenu: Record<string, unknown>): boolean {
  if (citationVerifiee(citation, ownWords(messages, replies).map(normaliser))) return true;
  return pointsAtCard(citation, target, messages, replies, contenu);
}

/** Whether the quote comes from a card reply whose question is about `target`: the card then names what the click is about. */
function pointsAtCard(citation: unknown, target: string, messages: readonly string[], replies: Map<string, CardReply>, contenu: Record<string, unknown>): boolean {
  return messages.some((m) => {
    const reply = replies.get(m);
    return !!reply && citationVerifiee(citation, [normaliser(m)]) && onCard(target, reply.topic, contenu);
  });
}

/** The moments are the user's own only if EVERY one of them is in what they typed. */
function momentsAuthored(moments: readonly string[], authored: readonly string[]): boolean {
  const typed = authored.map((m) => ` ${normaliser(typedText(m))} `);
  return moments.length > 0 && moments.every((x) => typed.some((m) => m.includes(` ${momentKey(x)} `)));
}

/** A moment as compared: its words, without the strong moment's mark. */
const momentKey = (m: string): string => normaliser(m).replace(/ temps fort$/, "");
const sameMoments = (a: Record<string, unknown>, b: Record<string, unknown>): boolean =>
  JSON.stringify(momentsDeFiche(a).map(momentKey)) === JSON.stringify(momentsDeFiche(b).map(momentKey));

const MARQUE_TEMPS_FORT_RE = /\s*\(temps fort\)/i;

/** The notes rewrite the moments as a whole and never write the strong moment's mark (project 88: « temps fort : moment 11 » was validated,
 * then a later notes turn replaced the list and the mark was gone, so no clip ever became a temps fort). The sheet keeps the mark: when the
 * patch brings no mark of its own and the same number of moments, the one that was marked stays marked at the same rank. A patch that adds
 * or removes moments changes the ranks: the strong moment is chosen again when the author validates the new sequence. Pure. */
function gardeTempsFort(avant: Record<string, unknown>, patch: unknown): unknown {
  if (!Array.isArray(patch)) return patch;
  const anciens = momentsDeFiche(avant);
  const rang = anciens.findIndex((m) => MARQUE_TEMPS_FORT_RE.test(m));
  if (rang < 0 || patch.length !== anciens.length || patch.some((m) => typeof m === "string" && MARQUE_TEMPS_FORT_RE.test(m))) return patch;
  const cible = patch[rang];
  return typeof cible === "string" && cible.trim() ? patch.map((m, i) => (i === rang ? `${(cible as string).trim()} (temps fort)` : m)) : patch;
}

const mentionne = (texte: string, themes: string[]): boolean => themes.some((m) => m.length > 0 && ` ${texte}`.includes(` ${m}`));

// --- The patch of a list section is MERGED (trace 523 then 527: the student's outfit, left out of the list, was gone) ---------

/** List sections whose items are named: merged by name, field by field. The moments, an ordered story, are replaced as a whole. */
const MERGED_LISTS: Record<string, Famille> = { personnages: "tenue", lieux: "lieu", elements: "element" };

const itemName = (x: unknown): string => nomCite(chaine(objet(x).nom));

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** `patch` over `before`: a field the patch leaves out (or empty) is kept, sub-objects included; the rest is taken from the patch. */
function mergeFields(before: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  const merged = { ...before };
  for (const [k, v] of Object.entries(patch)) {
    if (valeurVide(v)) {
      if (!(k in merged)) merged[k] = v;
      continue;
    }
    const old = merged[k];
    merged[k] = isRecord(old) && isRecord(v) ? mergeFields(old, v) : v;
  }
  return merged;
}

/** The user renamed `before` into `after` in so many words (« renomme le maître en Kenji », « le maître s'appelle Kenji »). */
function renamedByUser(before: string, after: string, message: string | undefined): boolean {
  if (message === undefined || isCardMessage(message) || !before || !after) return false;
  const t = ` ${normaliser(typedText(message))} `;
  const article = "(?:(?:le|la|l) )?";
  return (
    new RegExp(` (?:renomme[zr]?|rebaptise[zr]?) ${article}${before} (?:en )?${article}${after} `).test(t) ||
    new RegExp(` ${before} (?:s appelle|s appellera|se nomme|devient) ${article}${after} `).test(t) ||
    new RegExp(`^ (?:appelle|appelons) ${article}${before} ${article}${after} `).test(t)
  );
}

const IDENTITY = ["role", "age", "apparence", "description"] as const;
const field = (x: unknown, k: string): string => normaliser(chaine(objet(x)[k]));
/** Nothing that identifies one contradicts the other. */
const compatible = (a: unknown, b: unknown): boolean => IDENTITY.every((k) => !field(a, k) || !field(b, k) || field(a, k) === field(b, k));

/** A patch that repeats an item (« Le Maître » and « Maître ») says it once. */
function withoutRepeats(patch: unknown[]): unknown[] {
  const out: unknown[] = [];
  for (const item of patch) {
    const i = itemName(item) ? out.findIndex((x) => itemName(x) === itemName(item) && compatible(x, item)) : -1;
    if (i < 0) out.push(item);
    else out[i] = mergeFields(objet(out[i]), { ...objet(item), nom: objet(out[i]).nom });
  }
  return out;
}

/** Merges the patch of a named list into the sheet's list, ADDITIVELY: an item the patch leaves out is kept, and a noted name keeps its
 * writing (article, case). Only an explicit renaming (`renamedByUser`, towards one single entry) moves an identity. Among homonyms, an
 * item that does not tell which one it is changes none of them. Returns the renamed items (old name → new name). */
function mergeList(before: unknown, patch: unknown, lastMessage: string | undefined): { list: unknown; renamed: [string, string][] } {
  const old = Array.isArray(before) ? before : [];
  if (!Array.isArray(patch)) return { list: patch, renamed: [] };
  const result: unknown[] = [...old];
  const matched = new Set<number>();
  const unmatched: unknown[] = [];
  const keeping = (j: number, item: unknown) => mergeFields(objet(old[j]), { ...objet(item), nom: objet(old[j]).nom });
  for (const item of withoutRepeats(patch)) {
    const name = itemName(item);
    const same = name ? old.map((_, j) => j).filter((j) => itemName(old[j]) === name) : [];
    const among = same.length > 1 ? same.filter((j) => compatible(old[j], item) && IDENTITY.some((k) => field(item, k) && field(old[j], k) === field(item, k))) : same;
    const free = among.filter((j) => !matched.has(j));
    if (free.length === 1 && among.length === 1) {
      matched.add(free[0]!);
      result[free[0]!] = keeping(free[0]!, item);
    } else if (same.length === 1 && hasVisual(old[same[0]!])) {
      // A second writing of a validated entry (its former name, brought back to it): one entry, never a homonym.
      result[same[0]!] = mergeFields(objet(result[same[0]!]), { ...objet(item), nom: objet(old[same[0]!]).nom });
    } else if (same.length <= 1) unmatched.push(item);
  }
  const renamed: [string, string][] = [];
  const keyName = (x: unknown): string => field(x, "nom");
  const added: unknown[] = [];
  for (const item of unmatched) {
    const from = old.map((_, j) => j).filter((j) => renamedByUser(itemName(old[j]), itemName(item), lastMessage));
    if (from.length === 1 && hasVisual(old[from[0]!])) {
      matched.add(from[0]!); // a validated sheet is renamed by its card only: neither renamed here nor doubled
    } else if (from.length === 1 && !matched.has(from[0]!)) {
      const j = from[0]!;
      matched.add(j);
      result[j] = mergeFields(objet(old[j]), objet(item));
      renamed.push([keyName(old[j]), keyName(item)]);
    } else added.push(item);
  }
  return { list: [...result, ...added], renamed };
}

/** What a removal asks, as the notes return it: the model understands the request, the code checks it (`retraitsDemandes`). */
export type RetraitSection = "personnages" | "lieux" | "elements";
/** An entry the notes took out, as it was: kept in the thread so that « Annuler » puts it back (`restaurerEntree`). */
export type RetraitFait = { section: RetraitSection; nom: string; entree: unknown; index: number; details: Record<string, StatutDetail> };
/** A validated mini sheet is never thrown away without the user's say: the removal waits for a confirmation. */
type RetraitAConfirmer = { section: RetraitSection; nom: string };
type RetraitIgnore = { nom: string; raison: string };
export type Retraits = { faits: RetraitFait[]; aConfirmer: RetraitAConfirmer[]; ignores: RetraitIgnore[] };
export const AUCUN_RETRAIT: Retraits = { faits: [], aConfirmer: [], ignores: [] };

type RetraitDemande = { section: RetraitSection; nom: string; citation: string };

/** The `retraits` of the notes' output that the user's last written message backs: the quotation is in it (case, accents, spaces and
 * apostrophes aside). The others are returned apart, with the reason. A card's button or a click asks for no removal. Pure. */
function retraitsDemandes(sortie: unknown, message: string | undefined): { demandes: RetraitDemande[]; ignores: RetraitIgnore[] } {
  const demandes: RetraitDemande[] = [];
  const ignores: RetraitIgnore[] = [];
  const brut = objet(sortie).retraits;
  if (!Array.isArray(brut)) return { demandes, ignores };
  const written = message === undefined || isCardMessage(message) ? "" : normaliser(typedText(message));
  for (const r of brut) {
    const { section, nom, citation } = objet(r);
    const label = typeof nom === "string" ? nom : "?";
    if (typeof nom !== "string" || !nomCite(nom) || typeof section !== "string" || !(section in MERGED_LISTS)) {
      ignores.push({ nom: label, raison: "section ou nom invalide" });
    } else if (typeof citation !== "string" || normaliser(citation).length < CITATION_MIN || !` ${written} `.includes(` ${normaliser(citation)} `)) {
      ignores.push({ nom: label, raison: "citation absente du dernier message de l'auteur" });
    } else if (!demandes.some((d) => d.section === section && nomCite(d.nom) === nomCite(nom))) demandes.push({ section: section as RetraitSection, nom, citation });
  }
  return { demandes, ignores };
}

/** The entries of ALL the lists a name designates: by its name, else by its role (« le chat de Lina »). */
function entreesDesignees(contenu: Record<string, unknown>, nom: string): { section: RetraitSection; item: unknown }[] {
  const target = nomCite(nom);
  const entries = (Object.keys(MERGED_LISTS) as RetraitSection[]).flatMap((section) => (Array.isArray(contenu[section]) ? (contenu[section] as unknown[]).map((item) => ({ section, item })) : []));
  const byName = entries.filter((e) => itemName(e.item) === target);
  return byName.length ? byName : entries.filter((e) => `${nomCite(chaine(objet(e.item).role))} `.startsWith(`${target} `));
}

/** Takes out what the notes say the user asks to take out (`retraits`), when the quotation is in the user's last message AND the name
 * designates ONE single entry of all the lists (two homonyms: nothing). A validated mini sheet is not taken out: its removal is returned
 * to confirm. Mutates `contenu`. The removed entries are returned as they were (their `details` are filled by the caller). */
function applyRetraits(contenu: Record<string, unknown>, sortie: unknown, message: string | undefined, locked: readonly string[]): Retraits {
  const { demandes, ignores } = retraitsDemandes(sortie, message);
  const result: Retraits = { faits: [], aConfirmer: [], ignores: [...ignores] };
  for (const { section, nom } of demandes) {
    const hits = entreesDesignees(contenu, nom);
    const hit = hits[0];
    if (hits.length !== 1 || !hit) result.ignores.push({ nom, raison: hits.length ? "plusieurs entrées portent ce nom" : "aucune entrée de ce nom" });
    else if (hit.section !== section) result.ignores.push({ nom, raison: `l'entrée est dans « ${hit.section} », pas dans « ${section} »` });
    else if (locked.includes(section)) result.ignores.push({ nom, raison: "section figée par la conception" });
    else if (hasVisual(hit.item)) result.aConfirmer.push({ section, nom: chaine(objet(hit.item).nom) || nom });
    else {
      const list = contenu[section] as unknown[];
      contenu[section] = list.filter((x) => x !== hit.item);
      result.faits.push({ section, nom: chaine(objet(hit.item).nom) || nom, entree: hit.item, index: list.indexOf(hit.item), details: {} });
    }
  }
  return result;
}

/** What THIS message takes out of a list, as the code accepts the quotation (the section, then the names): to tell a removal from a
 * change of direction. Pure. */
function nomsRetires(sortie: unknown, message: string | undefined): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const { section, nom } of retraitsDemandes(sortie, message).demandes) out.set(section, (out.get(section) ?? new Set()).add(nomCite(nom)));
  return out;
}

/** The detail statuses of an entry (`tenue:<name>`, `lieu:<name>`, `element:<name>`), to put them back with it. */
function detailsDe(details: Record<string, StatutDetail>, section: RetraitSection, nom: string): Record<string, StatutDetail> {
  const key = bareKey(cleDetail(MERGED_LISTS[section]!, nom));
  return Object.fromEntries(Object.entries(details).filter(([k]) => bareKey(k) === key));
}

/** Takes ONE entry out of the sheet, by name: the user confirmed the removal of a validated mini sheet. Null if the name designates no
 * entry or several of that section. Pure. */
export function retirerEntree(fiche: Fiche, section: RetraitSection, nom: string): { fiche: Fiche; retrait: RetraitFait } | null {
  const list = listeObjets(fiche.contenu[section]);
  const hits = list.filter((x) => itemName(x) === nomCite(nom));
  const hit = hits[0];
  if (hits.length !== 1 || !hit) return null;
  const details = { ...(fiche.details ?? {}) };
  const own = detailsDe(details, section, nom);
  if (section !== "lieux") for (const k of Object.keys(own)) delete details[k];
  const contenu = { ...fiche.contenu, [section]: (fiche.contenu[section] as unknown[]).filter((x) => x !== hit) };
  const retrait: RetraitFait = { section, nom: chaine(hit.nom) || nom, entree: hit, index: list.indexOf(hit), details: own };
  return { fiche: { ...fiche, contenu, ...(Object.keys(details).length ? { details } : {}) }, retrait };
}

/** Puts back an entry taken out, as it was (its place in the list, its followed details). Null if one of that name is there again. Pure. */
export function restaurerEntree(fiche: Fiche, retrait: Pick<RetraitFait, "section" | "nom" | "entree" | "index" | "details">): Fiche | null {
  const list = Array.isArray(fiche.contenu[retrait.section]) ? [...(fiche.contenu[retrait.section] as unknown[])] : [];
  if (list.some((x) => itemName(x) === nomCite(retrait.nom))) return null;
  list.splice(Math.min(Math.max(retrait.index, 0), list.length), 0, retrait.entree);
  const details = { ...retrait.details, ...(fiche.details ?? {}) };
  return { ...fiche, contenu: { ...fiche.contenu, [retrait.section]: list }, ...(Object.keys(details).length ? { details } : {}) };
}

/** « Finalement, plutôt la jungle », « change le décor pour la jungle »: the message swaps the set for the one it names after these words. */
function swapsTheSet(message: string | undefined, newName: string): boolean {
  if (message === undefined || isCardMessage(message)) return false;
  const t = ` ${normaliser(typedText(message))} `;
  if (/ (aussi|ajoute|ajoutons|en plus) /.test(t)) return false;
  const swap = / (finalement|en fait) (.* )?plutot | plutot (?=.* (finalement|a la place) )| (change|changeons|changer) (le |de )?(decor|lieu) /.exec(t);
  if (!swap) return false;
  const after = t.slice(swap.index);
  return newName.split(" ").some((w) => w.length >= 4 && after.includes(` ${w} `));
}

/** An explicit swap of the only set noted: the new place the patch brings replaces it. With several places, which one is meant is not
 * said: all are kept. */
function applySetSwap(contenu: Record<string, unknown>, before: unknown, message: string | undefined): { section: string; name: string }[] {
  const old = Array.isArray(before) ? before : [];
  const places = Array.isArray(contenu.lieux) ? (contenu.lieux as unknown[]) : [];
  if (old.length !== 1 || hasVisual(old[0])) return []; // a validated set is replaced by its card only
  const added = places.filter((x) => itemName(x) !== itemName(old[0]));
  if (added.length !== 1 || !swapsTheSet(message, itemName(added[0]))) return [];
  contenu.lieux = added;
  return [{ section: "lieux", name: field(old[0], "nom") }];
}

type Preuve = { cible: string; statut: StatutFiche; citation: string };

/** Puts back, on every character and place, the fields a validated mini sheet wrote: the notes never change them, a card does. */
function protectSheets(contenu: Record<string, unknown>, before: Record<string, unknown>): void {
  for (const section of Object.keys(SHEET_SECTIONS) as (keyof typeof SHEET_SECTIONS)[]) {
    if (!Array.isArray(contenu[section])) continue;
    const old = Array.isArray(before[section]) ? (before[section] as unknown[]) : [];
    const taken = new Set<unknown>();
    contenu[section] = (contenu[section] as unknown[]).map((item) => {
      if (old.includes(item)) return item;
      const previous = old.find((x) => !taken.has(x) && itemName(x) === itemName(item) && compatible(x, item)) ?? old.find((x) => !taken.has(x) && hasVisual(x) && itemName(x) === itemName(item));
      taken.add(previous);
      return keepSheetFields(section, previous, item);
    });
  }
}

/** Applies the patch of ONE `notes-entretien` call. A section is "fournie" only if its source is "dit" AND its
 * quote appears verbatim (accents, case, punctuation aside) in a user message: an invented, reworded or agent-taken
 * quote proves nothing, the section stays "déduite". The messages sent by a card click prove nothing either (`isCardMessage`): what a
 * card validates, the code settles itself. What the user said is confirmed
 * (a verified source on an unchanged section turns it to "fourni") but is never lost through an empty patch.
 * Delegations are bounded (`delegates`), and a delegation on an informative section (open questions, inventions) settles
 * nothing. The details (`details` of the output) follow the same rules; a detail said in vague terms is "incertain".
 * `conversation` (optional: all turns, agent included) is used to find the question a delegation answers, and the choice cards: what a
 * clicked option holds besides its label proves only the point of its card (`quoteProves`), never a delegation nor a moment. */
export function appliquerNotes(fiche: Fiche, sortie: unknown, messagesUtilisateur: string[], conversation?: SpokenTurn[], verrous: readonly string[] = []): Fiche {
  return appliquerNotesEtRetraits(fiche, sortie, messagesUtilisateur, conversation, verrous).fiche;
}

/** `appliquerNotes`, and what the notes took out (`retraits`: removals the code checked, to trace in the thread). */
export function appliquerNotesEtRetraits(
  fiche: Fiche,
  sortie: unknown,
  messagesUtilisateur: string[],
  conversation?: SpokenTurn[],
  /** Sections the patch cannot touch (the frame of a designed project, `SECTIONS_CADRE`): their content and status stay as they are. */
  verrous: readonly string[] = [],
): { fiche: Fiche; retraits: Retraits } {
  // A mini sheet button's message is known by its metadata only (the conversation carries it).
  const sheetClicks = new Set((conversation ?? []).filter((m) => m.role === "user" && isSheetAction(m)).map((m) => m.content));
  const authored = messagesUtilisateur.filter((m) => !isCardMessage(m) && !sheetClicks.has(m));
  const replies = cardReplies(conversation ?? []);
  const own = ownWords(authored, replies);
  const o = objet(sortie);
  const modifications = objet(o.modifications);

  const contenu = { ...fiche.contenu };
  const touchees = new Set<string>();
  const followed: Record<string, StatutDetail> = { ...(fiche.details ?? {}) };
  for (const [cle, valeur] of Object.entries(modifications)) {
    if (!(SECTIONS_PATCHABLES as readonly string[]).includes(cle) || verrous.includes(cle) || valeurVide(valeur) || cle in MERGED_LISTS) continue;
    contenu[cle] = cle === "moments" ? gardeTempsFort(fiche.contenu, valeur) : valeur;
    touchees.add(cle);
  }
  // What the user WROTE last: a click takes nothing out and renames nothing.
  const lastSent = messagesUtilisateur.at(-1);
  const lastWritten = lastSent === undefined || replies.get(lastSent)?.click ? undefined : lastSent;
  for (const [cle, famille] of Object.entries(MERGED_LISTS)) {
    if (verrous.includes(cle) || valeurVide(modifications[cle])) continue;
    const { list, renamed } = mergeList(contenu[cle], modifications[cle], lastWritten);
    contenu[cle] = list;
    touchees.add(cle);
    for (const [from, to] of renamed) {
      const status = detailStatus(followed, `${famille}:${from}`);
      for (const k of Object.keys(followed)) if (bareKey(k) === bareKey(`${famille}:${from}`)) delete followed[k];
      if (status) followed[`${famille}:${to}`] = status;
    }
  }
  const swappedOut = verrous.includes("lieux") ? [] : applySetSwap(contenu, fiche.contenu.lieux, lastWritten);
  const retraits = applyRetraits(contenu, sortie, lastWritten, verrous);
  retraits.faits = retraits.faits.map((r) => ({ ...r, details: detailsDe(followed, r.section, r.nom) }));
  for (const { section, name } of [...swappedOut, ...retraits.faits.map((r) => ({ section: r.section as string, name: field(r.entree, "nom") }))]) {
    touchees.add(section);
    const key = bareKey(`${MERGED_LISTS[section]}:${name}`);
    // A place keeps its followed details: the change card may bring it back (they are only read for a noted place).
    if (section !== "lieux" && !listeObjets(contenu[section]).some((x) => itemName(x) === nomCite(name))) for (const k of Object.keys(followed)) if (bareKey(k) === key) delete followed[k];
  }
  protectSheets(contenu, fiche.contenu);
  const candidats = detailsCandidats(contenu);

  // The proofs: section sources, the ending (its own field, mandatory: a model does fill a required field, and forgets an
  // optional source), and the details. Only verified quotes count.
  const preuves: Preuve[] = [];
  const fin = objet(o.fin);
  const sources = [...(Array.isArray(o.sources) ? o.sources : []), { section: "fin", origine: fin.origine, citation: fin.citation }];
  for (const s of sources) {
    const { section, origine, citation } = objet(s);
    if (typeof section !== "string" || !SECTIONS_CITABLES.includes(section)) continue;
    if ((origine !== "dit" && origine !== "delegue") || !quoteProves(citation, section, authored, replies, contenu)) continue;
    if (origine === "delegue" && SECTIONS_INFORMATIVES.includes(section)) continue;
    if (origine === "dit" && section === "moments" && !momentsAuthored(momentsDeFiche(contenu), own)) continue;
    preuves.push({ cible: section, statut: origine === "dit" ? "fourni" : "delegue", citation: normaliser(citation as string) });
  }
  for (const s of Array.isArray(o.details) ? o.details : []) {
    const { detail, origine, citation } = objet(s);
    const read = lireCleDetail(detail);
    // The model may drop or add the article of a name: the key is the sheet's.
    const cle = read && (candidats.find((d) => bareKey(d.cle) === bareKey(read))?.cle ?? read);
    if (!cle || (origine !== "dit" && origine !== "delegue") || !quoteProves(citation, `detail:${cle}`, authored, replies, contenu)) continue;
    preuves.push({ cible: `detail:${cle}`, statut: origine === "dit" ? "fourni" : "delegue", citation: normaliser(citation as string) });
  }
  const themesDe = (cible: string): string[] => {
    if (!cible.startsWith("detail:")) {
      const noms = SECTIONS_NOMMEES.includes(cible) ? listeObjets(contenu[cible]).map((x) => nomCite(chaine(x.nom))) : [];
      return [...(THEMES_SECTION[cible] ?? []), ...noms.filter(Boolean)];
    }
    const cle = cible.slice("detail:".length);
    return candidats.find((d) => d.cle === cle)?.themes ?? [nomCite(cle.slice(cle.indexOf(":") + 1))];
  };
  // A quote proves only what it NAMES (project 259: « Elle se mouille de noir, en quelques secondes », said of the outfit's change,
  // had proven the hero's whole outfit, cut and materials included). A `dit` quote counts for a place or effect section, or for a
  // detail, only if it contains the subject's whole name (article aside: "danse" does not name "La Scène de Danse") or a word of
  // its theme (THEMES_SECTION, the detail's `themes`). Otherwise the subject stays "déduit". The essentials keep the verbatim check
  // alone: they are quoted in the user's own words, rarely with a theme word, and a missed proof would hold the interview forever.
  // A click on a card about the subject names it too (« Noble & Spirituel » on « La tenue du Maître ? »).
  const nommees = preuves.filter(
    (p) => p.statut !== "fourni" || !(p.cible.startsWith("detail:") || SECTIONS_NOMMEES.includes(p.cible)) || mentionne(p.citation, themesDe(p.cible)) || pointsAtCard(p.citation, p.cible, authored, replies, contenu),
  );
  const verifiees = new Map<string, StatutFiche>(); // section (or "detail:<key>") → "fourni" (verified "dit") or "delegue"
  const delegated = new Map<string, Set<string>>(); // quote → the targets it is said to delegate
  for (const p of nommees) if (p.statut === "delegue") delegated.set(p.citation, (delegated.get(p.citation) ?? new Set()).add(p.cible));
  const kept = nommees.filter((p) => p.statut !== "delegue" || delegates(p.citation, p.cible, delegated.get(p.citation)!.size <= 1, authored, replies, conversation ?? [], contenu));
  for (const p of kept) if (verifiees.get(p.cible) !== "fourni") verifiees.set(p.cible, p.statut);

  const statuts = { ...fiche.statuts };
  // The tone or the heart the user had settled moves in this patch: the moments rewritten to follow it are the agent's new version, to be
  // validated again (project 261: the tone turned joyful, the old melancholic sequence stayed « validée »).
  const directionChangee = ["genreTon", "arc"].some(
    (k) => touchees.has(k) && tranche(fiche, k) && !valeurVide(fiche.contenu[k]) && JSON.stringify(fiche.contenu[k]) !== JSON.stringify(contenu[k]),
  );
  for (const cle of touchees) {
    const prouve = verifiees.get(cle);
    // Moments added, removed or replaced without proof (a sequence proposed by the agent, not yet approved) are not the user's: the section
    // goes back to "déduit" until they validate it. The same list written again keeps its status, unless the direction just changed.
    const momentsAjoutes = cle === "moments" && (directionChangee || !sameMoments(fiche.contenu, contenu));
    if (prouve) statuts[cle] = prouve;
    else statuts[cle] = !momentsAjoutes && (statuts[cle] === "fourni" || statuts[cle] === "delegue") ? statuts[cle]! : "deduit"; // enriching a said section does not make it assumed
  }
  for (const [cle, prouve] of verifiees) {
    if (cle.startsWith("detail:") || verrous.includes(cle)) continue;
    if (cle === "fin" || !valeurVide(contenu[cle])) statuts[cle] = statuts[cle] === "fourni" && prouve === "delegue" ? "fourni" : prouve;
  }

  const details: Record<string, StatutDetail> = followed;
  for (const d of candidats) {
    const prouve = verifiees.get(`detail:${d.cle}`);
    const avant = detailStatus(details, d.cle);
    for (const k of Object.keys(details)) if (k !== d.cle && bareKey(k) === bareKey(d.cle)) delete details[k];
    let s: StatutDetail | undefined = avant;
    if (prouve) s = avant === "fourni" && prouve === "delegue" ? "fourni" : prouve;
    else if (!avant && d.present && touchees.has(sectionDuDetail(d.cle))) s = "deduit";
    if (s === "fourni" && formuleVague(d.texte)) s = "incertain";
    if (s) details[d.cle] = s;
  }
  for (const [cible, prouve] of verifiees) {
    const cle = cible.startsWith("detail:") ? cible.slice("detail:".length) : null;
    if (cle && !candidats.some((d) => d.cle === cle)) details[cle] = prouve; // a detail beyond the cap: still noted
  }
  const avecDetails = Object.keys(details).length > 0;
  const nommes = namedItems(fiche.nommes, o.nommes, contenu, authored, replies);
  return { fiche: { contenu: avecDetails ? stampDetails(contenu, details) : contenu, statuts, ...(avecDetails ? { details } : {}), ...(nommes.length ? { nommes } : {}) }, retraits };
}

/** The words of a name that tell it apart (four letters or more, normalised): « Haute-Ville de Rabanastre » gives haute, ville, rabanastre. */
const nameWords = (nom: string): string[] => nomCite(nom).split(" ").filter((w) => w.length >= 4);

/** The characters and sets the author named, kept from before and completed by this call's `nommes`. An entry counts only if the item is in
 * the sheet, its quotation is copied from what the author typed (a card click proves nothing) and it names the item (a word of its name). */
function namedItems(before: readonly NamedItem[] | undefined, output: unknown, contenu: Record<string, unknown>, authored: readonly string[], replies: Map<string, CardReply>): NamedItem[] {
  const res = [...(before ?? [])];
  const corpus = ownWords(authored, replies).map(normaliser);
  for (const x of Array.isArray(output) ? output : []) {
    const { cible, nom, citation } = objet(x);
    if ((cible !== "personnage" && cible !== "lieu") || typeof nom !== "string" || !citationVerifiee(citation, corpus)) continue;
    const item = listeObjets(contenu[cible === "personnage" ? "personnages" : "lieux"]).find((i) => itemName(i) === nomCite(nom));
    if (!item) continue;
    const real = chaine(item.nom);
    const quoted = ` ${normaliser(citation as string)} `;
    if (!nameWords(real).some((w) => quoted.includes(` ${w} `))) continue;
    if (!res.some((n) => n.cible === cible && nomCite(n.nom) === nomCite(real))) res.push({ cible, nom: real });
  }
  return res;
}

/** A patch that swaps items of a named list: it leaves one out and brings a new one (« La savane » → « La jungle »). */
function swapsItems(before: unknown, patch: unknown): boolean {
  if (!Array.isArray(before) || !Array.isArray(patch)) return false;
  const old = before.map(itemName);
  const next = patch.map(itemName);
  return old.some((n) => !next.includes(n)) && next.some((n) => !old.includes(n));
}

/** The turn of a validation (card or assent) says nothing else: a section the user had settled that the patch contradicts takes back its
 * value, status and details. `validated`: the section the validation is about; `output`: the notes' output (a swapped item of a
 * named list contradicts too, although the merge keeps both). Additions stay. Pure. */
export function keepSettledSections(before: Fiche, after: Fiche, validated: string, output?: unknown): Fiche {
  const contenu = { ...after.contenu };
  const statuts = { ...after.statuts };
  const details = { ...(after.details ?? {}) };
  for (const key of Object.keys(before.contenu)) {
    if (key === validated || !tranche(before, key)) continue;
    const unchanged = JSON.stringify(before.contenu[key]) === JSON.stringify(after.contenu[key]);
    const swapped = key in MERGED_LISTS && swapsItems(before.contenu[key], objet(objet(output).modifications)[key]);
    if (unchanged ? tranche(after, key) : !swapped && !contredit(before.contenu[key], after.contenu[key])) continue;
    contenu[key] = before.contenu[key];
    statuts[key] = before.statuts[key]!;
    for (const [detail, status] of Object.entries(before.details ?? {})) if (sectionDuDetail(detail) === key) details[detail] = status;
  }
  return { contenu, statuts, ...(Object.keys(details).length ? { details } : {}), ...(after.nommes ? { nommes: after.nommes } : {}) };
}

/** The ending in the user's own words, as the notes quote it (`fin`, `dit`, quote verified); null otherwise. Pure. */
export function quotedEnding(sortie: unknown, messagesUtilisateur: readonly string[], conversation: readonly SpokenTurn[] = []): string | null {
  const { origine, citation } = objet(objet(sortie).fin);
  const authored = messagesUtilisateur.filter((m) => !isCardMessage(m));
  return origine === "dit" && quoteProves(citation, "fin", authored, cardReplies(conversation), {}) ? (citation as string).trim() : null;
}

/** What the notes model tried to write in a locked section (the frame): the section and the refused value, in the order of the patch.
 * A value identical to the current one is not a request. Pure. */
export function demandesSurLeCadre(fiche: Fiche, sortie: unknown, verrous: readonly string[]): { cle: string; valeur: unknown }[] {
  const modifications = objet(objet(sortie).modifications);
  return Object.entries(modifications)
    .filter(([cle, valeur]) => verrous.includes(cle) && !valeurVide(valeur) && JSON.stringify(valeur) !== JSON.stringify(fiche.contenu[cle]))
    .map(([cle, valeur]) => ({ cle, valeur }));
}

/** A change of direction (user request 2026-11-18, project 261: the tone moved from melancholic to « joyeux, la mort danse avec toi » and
 * the moments and the place were never revised; a change request was once taken for a validation). */
export type ChangementFiche = {
  cle: string;
  libelle: string;
  avant: string;
  apres: string;
  /** The values themselves (the card compares them line by line): `valeurAvant` without the entries the user asked to take out. */
  valeurAvant?: unknown;
  valeurApres?: unknown;
};

/** Sections whose change carries others with it: what must be revised when they move. The lists (characters, places) are not here: a look,
 * an outfit or an aspect that changes leaves the moments alone; only a character or a place taken out or renamed rewrites them
 * (lib/agents/chat-change.ts, line by line). */
export const DEPENDANCES_CHANGEMENT: Record<string, string[]> = {
  genreTon: ["moments", "musique", "lieux"],
  arc: ["moments"],
};

const enTexte = (v: unknown): string => (typeof v === "string" ? v : JSON.stringify(v ?? ""));

/** Whether `y` may continue the item `x` of a list: the same `nom`, else the same `piece` (the pieces of an outfit), and nothing of
 * `x` contradicted; an item with neither is continued by one that does not contradict it (an identical copy). */
function continues(x: unknown, y: unknown): boolean {
  for (const cle of ["nom", "piece"] as const) {
    const valeur = normaliser(chaine(objet(x)[cle]));
    if (valeur !== "") return normaliser(chaine(objet(y)[cle])) === valeur && !contredit(x, y);
  }
  return !contredit(x, y);
}

/** Whether every item of `avant` finds its own continuation in `apres`, one for one (two gloves stay two gloves). Augmenting paths. */
function allContinued(avant: unknown[], apres: unknown[]): boolean {
  const owner = new Map<number, number>();
  const place = (i: number, seen: Set<number>): boolean =>
    apres.some((y, j) => {
      if (seen.has(j) || !continues(avant[i], y)) return false;
      seen.add(j);
      const other = owner.get(j);
      if (other !== undefined && !place(other, seen)) return false;
      owner.set(j, i);
      return true;
    });
  return avant.every((_, i) => place(i, new Set()));
}

/** The new value CONTRADICTS the old one (test feedback 2026-11-23: the card came up for every precision): a text that no longer contains the
 * old one, a list item removed (matched one for one by `nom`, else by `piece`, else by equality), or one of its fields replaced. A text that grows, a new
 * item, a field filled in: a precision. Pure. */
export function contredit(avant: unknown, apres: unknown): boolean {
  if (valeurVide(avant)) return false;
  if (valeurVide(apres)) return true;
  if (typeof avant === "string" || typeof avant === "number") {
    if (typeof apres !== "string" && typeof apres !== "number") return true;
    const a = normaliser(String(avant));
    return !` ${normaliser(String(apres))} `.includes(` ${a} `);
  }
  if (Array.isArray(avant)) {
    if (!Array.isArray(apres)) return true;
    return !allContinued(avant, apres);
  }
  if (typeof avant === "object") {
    if (!apres || typeof apres !== "object" || Array.isArray(apres)) return true;
    return Object.entries(avant as Record<string, unknown>).some(([k, v]) => k !== "statut" && contredit(v, (apres as Record<string, unknown>)[k]));
  }
  return enTexte(avant) !== enTexte(apres);
}

/** The sections a `dit` source of the patch proves with a quote of the LAST user message (never a card's validation or decision). Pure. */
export function sectionsCitees(sortie: unknown, messagesUtilisateur: string[], conversation: readonly SpokenTurn[] = [], contenu: Record<string, unknown> = {}): Set<string> {
  const citees = new Set<string>();
  const dernier = messagesUtilisateur.slice(-1).filter((m) => !isCardMessage(m));
  const replies = cardReplies(conversation);
  if (!dernier.length) return citees;
  for (const s of Array.isArray(objet(sortie).sources) ? (objet(sortie).sources as unknown[]) : []) {
    const { section, origine, citation } = objet(s);
    if (typeof section === "string" && origine === "dit" && quoteProves(citation, section, dernier, replies, contenu)) citees.add(section);
  }
  return citees;
}

/** The user's last written message takes a place out of a SETTLED set (a removal or a swap, applied by the code): the card is due, whatever
 * the notes quoted. */
function settledSetTakenOut(avant: Fiche, apres: Fiche, message: string | undefined, conversation: readonly SpokenTurn[]): boolean {
  if (message === undefined || isCardMessage(message) || cardReplies(conversation).get(message)?.click) return false;
  const left = listeObjets(apres.contenu.lieux);
  const gone = listeObjets(avant.contenu.lieux).filter((x) => !left.some((y) => itemName(y) === itemName(x)));
  if (!gone.length || !left.some((x) => swapsTheSet(message, itemName(x)))) return false;
  return tranche(avant, "lieux") || gone.some((x) => ["fourni", "delegue"].includes(detailStatus(avant.details, cleDetail("lieu", chaine(x.nom))) ?? ""));
}

/** The sections the user had settled (said or delegated) and that THIS message changes: the content differs, and a source of the patch
 * quotes the last user message on that section. A rewording by the notes model alone (no quote of the new message) is not a change. Pure. */
export function changementsDeFiche(avant: Fiche, apres: Fiche, sortie: unknown, messagesUtilisateur: string[], conversation: readonly SpokenTurn[] = []): ChangementFiche[] {
  const citees = sectionsCitees(sortie, messagesUtilisateur, conversation, apres.contenu);
  const setSwapped = settledSetTakenOut(avant, apres, messagesUtilisateur.at(-1), conversation);
  // An entry the user asked to take out has its own trace (« Annuler »): its absence is no contradiction.
  const retires = nomsRetires(sortie, messagesUtilisateur.at(-1));
  const sansRetraits = (cle: string): unknown => {
    const gone = retires.get(cle);
    const before = avant.contenu[cle];
    if (!gone || !Array.isArray(before)) return before;
    const left = listeObjets(apres.contenu[cle]);
    return before.filter((x) => !(gone.has(itemName(x)) && !left.some((y) => itemName(y) === itemName(x))));
  };
  if (!citees.size && !setSwapped) return [];
  const res: ChangementFiche[] = [];
  for (const cle of SECTIONS_PATCHABLES) {
    // The moments are re-validated on their own card (« Valider la séquence »): no second confirmation on top.
    if (SECTIONS_INFORMATIVES.includes(cle) || cle === "titre" || cle === "moments") continue;
    // Until a synopsis has been validated, the story is still being built: remarks on it open no card (traces 501-506).
    if (cle === "arc" && !synopsisDejaValide(messagesUtilisateur)) continue;
    // Only what the USER said or validated (test feedback 2026-11-23): a point left to the screenwriter changes without a card.
    if (!(cle === "lieux" && setSwapped) && (avant.statuts[cle] !== "fourni" || !citees.has(cle) || valeurVide(avant.contenu[cle]))) continue;
    // A precision or an addition is not a change of direction: only a value the user had that is replaced or removed.
    if (!contredit(sansRetraits(cle), apres.contenu[cle])) continue;
    const libelle = REQUIS.find((r) => r.cle === cle)?.libelle.replace(/ \(.*\)$/, "") ?? cle;
    res.push({ cle, libelle, avant: enTexte(avant.contenu[cle]), apres: enTexte(apres.contenu[cle]), valeurAvant: sansRetraits(cle), valeurApres: apres.contenu[cle] });
  }
  return res;
}

/** Copies each detail's status into the brief sub-object it qualifies (`personnages[].tenue.statut`, `lieux[].aspect.statut`,
 * `elements[].statut`): the brief keeps a trace of it for its readers (concept-artist). Copy; nothing is created. */
export function stampDetails(contenu: Record<string, unknown>, details: Record<string, StatutDetail>): Record<string, unknown> {
  const c = { ...contenu };
  const estampiller = (section: string, sous: string | null, famille: Famille) => {
    const liste = c[section];
    if (!Array.isArray(liste)) return;
    let change = false;
    const nouvelle = liste.map((x) => {
      const o = objet(x);
      const nom = chaine(o.nom);
      const s = nom ? detailStatus(details, cleDetail(famille, nom)) : undefined;
      if (!s) return x;
      if (sous === null) {
        if (o.statut === s) return x;
        change = true;
        return { ...o, statut: s };
      }
      const so = o[sous];
      if (!so || typeof so !== "object" || Array.isArray(so) || (so as Record<string, unknown>).statut === s) return x;
      change = true;
      return { ...o, [sous]: { ...(so as Record<string, unknown>), statut: s } };
    });
    if (change) c[section] = nouvelle;
  };
  estampiller("personnages", "tenue", "tenue");
  estampiller("lieux", "aspect", "lieu");
  estampiller("elements", null, "element");
  return c;
}

const present = (fiche: Fiche, cle: string): boolean => (cle === "fin" ? true : !valeurVide(fiche.contenu[cle]));

const tranche = (fiche: Fiche, cle: string): boolean => fiche.statuts[cle] === "fourni" || fiche.statuts[cle] === "delegue";

/** The label of the moments when they are missing: how many are noted out of how many the duration calls for, and whether the user
 * has validated them. */
function libelleMoments(fiche: Fiche): string {
  const base = REQUIS.find((r) => r.cle === "moments")!.libelle;
  const requis = momentsRequis(fiche.contenu.dureeEpisodeSecondes);
  if (requis === 0) return base;
  const n = momentsDeFiche(fiche.contenu).length;
  return n > 0 && !tranche(fiche, "moments") ? `${base} (${n} notés sur ${requis}, pas encore validés par l'utilisateur)` : `${base} (${n} sur ${requis})`;
}

/** The moments are settled: the user said them or validated the proposed sequence (or delegated it), AND there are enough of them for
 * the duration (`momentsRequis`; with no known duration, at least one). */
export const momentsTranches = (fiche: Fiche): boolean =>
  tranche(fiche, "moments") && momentsDeFiche(fiche.contenu).length >= Math.max(1, momentsRequis(fiche.contenu.dureeEpisodeSecondes));

/** The ESSENTIALS the user has not yet settled (keys and labels), in `REQUIS` order. */
export function essentielsManquants(fiche: Fiche): { cle: string; libelle: string }[] {
  return REQUIS.filter((r) => (r.cle === "moments" ? !momentsTranches(fiche) : !(present(fiche, r.cle) && tranche(fiche, r.cle)))).map((r) => ({
    cle: r.cle,
    libelle: r.cle === "moments" ? libelleMoments(fiche) : r.libelle,
  }));
}

/** The ESSENTIALS the user has not yet settled (labels), in order. */
export function manquesEssentiels(fiche: Fiche): string[] {
  return essentielsManquants(fiche).map((r) => r.libelle);
}

/** What the user has not yet settled (labels), in order: the essentials, then the details to specify. This is what the agent
 * still has to dig into, and what the screen lists. */
export function manquesFiche(fiche: Fiche): string[] {
  return [...manquesEssentiels(fiche), ...detailsAPreciser(fiche).map((d) => d.libelle)];
}

/** The sheet is complete (decided in code): enough messages (two, three after a big first block), all the essentials settled (the moments:
 * enough for the duration and validated, except past `PLAFOND_MESSAGES_MOMENTS`), and the
 * details settled (said precisely or delegated); beyond `PLAFOND_MESSAGES_DETAILS` messages (card clicks aside), only the first set and
 * the music still hold, and beyond `PLAFOND_MESSAGES_FERME` nothing does. A request in the last message does not count here: it only holds back the automatic closing until the screenwriter has answered
 * (worker/agents/postProcessing.ts).
 * `messagesUtilisateur`: the messages as stored, with their card metadata (the first tells whether it is a big block), or just their count
 * (ordinary minimum). The bounds release the details only: the essentials keep holding. */
export function ficheComplete(fiche: Fiche, messagesUtilisateur: number | readonly SentMessage[]): boolean {
  const nb = typeof messagesUtilisateur === "number" ? messagesUtilisateur : messagesUtilisateur.length;
  const min = typeof messagesUtilisateur === "number" ? MIN_MESSAGES_FICHE : minMessagesFiche(messagesUtilisateur);
  // The user asked to stop (button « Terminer l'entretien » or a stop sentence, test feedback 2026-11-23): it is THEIR decision, so the
  // interview closes whatever is missing (the stop message delegates the rest: the notes fill it in and the summary lists it as assumed),
  // and it stays closed if they carry on.
  if (typeof messagesUtilisateur !== "number" && messagesUtilisateur.some(arretDemande)) return true;
  const bloquants = essentielsManquants(fiche).filter((r) => r.cle !== "moments" || nb < PLAFOND_MESSAGES_MOMENTS);
  if (nb < min || bloquants.length > 0) return false;
  const authored = authoredMessages(messagesUtilisateur);
  const open = detailsAPreciser(fiche);
  if (open.length === 0 || authored >= PLAFOND_MESSAGES_FERME) return true;
  const priority = priorityDetails(fiche.contenu);
  return authored >= PLAFOND_MESSAGES_DETAILS && !open.some((d) => priority.has(d.cle));
}

/** The message the « Terminer l'entretien » button sends: a stop (`arretDemande`) AND a global delegation (`delegationGlobale`), so the
 * notes fill in what is still missing as the screenwriter's proposals. */
export const MESSAGE_ARRET = "Terminons l'entretien ici : je te laisse tout le reste.";

/** The user asks to end the interview (« on peut s'arrêter là », « stop », « termine l'entretien », « passons au clap »). « ça me va »
 * validates a proposal, it does not end anything; « elle s'arrête au bord de la falaise » is the story. A click on a choice card never
 * stops: the stop comes from the button or from a written message. Pure. */
export function arretDemande(message: SentMessage): boolean {
  if (isChoiceClick(message)) return false;
  const t = ` ${normaliser(sentText(message))} `;
  return (
    /^ stop /.test(t) ||
    / (on peut|on va|je veux|j aimerais|on peut maintenant) (s arreter|arreter|en rester|terminer|finir) /.test(t) ||
    / (arretons nous|arretons la|on s arrete|on arrete la|on arrete ici|on a fini|c est bon pour moi|on a tout ce qu il faut|passons au clap|on passe au clap|passons a la suite|on peut passer a la suite) /.test(t) ||
    / (termine|terminons|terminer|arrete|arretons|finis|finissons) (l entretien|la discussion|la conversation|ici) /.test(t)
  );
}

/** The user's message asks the screenwriter for something (a question, « propose-m'en d'autres », « propose-moi la suite »): the screenwriter
 * answers it, even when the sheet has just become complete (project 265: a palette request got « Le briefing est prêt » instead). Pure. */
export function demandeAuScenariste(message: SentMessage): boolean {
  if (isChoiceClick(message)) return false; // an option's words ask nothing
  const brut = typedText(sentText(message)).trim(); // a question card's reply: what the user typed, not the questions recalled
  return brut.includes("?") || /^(propose|donne|peux[- ]tu|tu peux|montre|refais)/i.test(brut) || /propose-m/i.test(brut);
}

/** What the agent assumed (`deduit`) without the user's word: it cites them to the user so they keep or throw them away. A section or a
 * detail the user DELEGATED (`delegue`) is not listed: they chose to leave it to the agent. First the sections, then the details (outfit,
 * set, effect, continuity: their key, see `libelleDetail`) neither said nor delegated, unless their section is already listed (it covers
 * them): a delegated section does not delegate a detail the agent assumed. Internal keys (`source`, `episodes`) and the inventions / open questions are never listed. */
const CLES_NON_SUPPOSEES = ["inventions", "questionsOuvertes", "source", "episodes"];

export function suppositions(fiche: Fiche): string[] {
  const sections = Object.keys(fiche.contenu).filter(
    (k) => !valeurVide(fiche.contenu[k]) && fiche.statuts[k] !== "fourni" && fiche.statuts[k] !== "delegue" && !CLES_NON_SUPPOSEES.includes(k),
  );
  const details = detailsCandidats(fiche.contenu)
    .filter(
      (d) =>
        d.present &&
        d.cle !== "musique" && // a section of its own: listed (or not) above
        !["fourni", "delegue"].includes(detailStatus(fiche.details, d.cle) ?? "") &&
        !sections.includes(sectionDuDetail(d.cle)),
    )
    .map((d) => d.cle);
  return [...sections, ...details];
}

/** The label of a detail key returned by `suppositions` ("la tenue de Lina (coupe, couleurs, matières)"); undefined for a section. */
export function libelleDetail(fiche: Fiche, cle: string): string | undefined {
  return detailsCandidats(fiche.contenu).find((d) => d.cle === cle)?.libelle;
}

const TITRES_PROVISOIRES = new Set(["", "sans titre", "projet", "untitled"]);

/** The sheet does not (yet) have a real title. */
export const titreManquant = (fiche: Fiche): boolean => TITRES_PROVISOIRES.has(String(fiche.contenu.titre ?? "").trim().toLowerCase());

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** The detail keys of the characters and places whose mini sheet the user validated (article aside). */
function validatedSheets(contenu: Record<string, unknown>): string[] {
  const keys = (section: string, family: Famille) => listeObjets(contenu[section]).filter(hasVisual).map((x) => bareKey(cleDetail(family, chaine(x.nom))));
  return [...keys("personnages", "tenue"), ...keys("lieux", "lieu")];
}

/** The sheet without what a validated mini sheet adds for the code (the `visuel` blocks, the roles of the colour charts): the notes
 * model neither reads nor writes them. */
function withoutVisuals(contenu: Record<string, unknown>): Record<string, unknown> {
  const c = { ...contenu };
  for (const [section, sub] of [["personnages", "tenue"], ["lieux", "aspect"]] as const) {
    if (!Array.isArray(c[section])) continue;
    c[section] = (c[section] as unknown[]).map((x) => {
      if (!hasVisual(x)) return x;
      const { visuel: _visual, ...rest } = objet(x);
      const inner = objet(rest[sub]);
      if (!Array.isArray(inner.nuancier)) return rest;
      return { ...rest, [sub]: { ...inner, nuancier: inner.nuancier.map((n) => { const { role: _role, ...color } = objet(n); return color; }) } };
    });
  }
  return c;
}

/** Input of the `notes-entretien` skill: the sheet as it is, and the conversation (who speaks, what). */
export function entreeNotes(messages: { role: string; content: string }[], fiche: Fiche, cadre?: string) {
  const validated = validatedSheets(fiche.contenu);
  return {
    /** The frame chosen in the design form (format, music wanted), for a designed project: never written by the notes. */
    ...(cadre ? { cadre } : {}),
    fiche: { contenu: withoutVisuals(fiche.contenu), statuts: fiche.statuts },
    /** Characters and places whose mini sheet the user validated: their look is settled, the notes leave it as it is. */
    ...(validated.length ? { fichesValidees: validated } : {}),
    /** What the user has not yet settled: if their message leaves ALL the rest to the agent, each point is a delegation. */
    aTrancher: essentielsManquants(fiche).map((r) => r.cle),
    /** How many moments the duration calls for (0: duration unknown). On a delegation of the moments, the model writes at least that many. */
    momentsRequis: momentsRequis(fiche.contenu.dureeEpisodeSecondes),
    /** The details to specify (costumes, sets, effects, continuity): their keys are those of the output's `details`. */
    detailsATrancher: detailsAPreciser(fiche).map((d) => ({ cle: d.cle, libelle: d.libelle })),
    /** The title is missing and the story has a core: the model MUST propose one (it used to forget when nothing obliged it to). */
    titreAProposer: titreManquant(fiche) && !valeurVide(fiche.contenu.arc),
    conversation: messages.map((m) => ({ qui: m.role === "user" ? ("utilisateur" as const) : ("agent" as const), texte: m.content })),
  };
}

/** From the sheet to the brief draft: the full shape (consumers read `.length` without a guard), with what the code
 * can set without inventing anything important (project title, French, one episode taking up the arc), marked "déduit". */
export function ficheVersBrief(fiche: Fiche, titreProjet: string): { contenu: BriefContenu; statuts: Record<string, "fourni" | "deduit"> } {
  const base = { ...(briefVide(titreProjet) as unknown as Record<string, unknown>), source: "pitch" };
  const contenu: Record<string, unknown> = { ...base };
  const statuts: Record<string, "fourni" | "deduit"> = {};
  for (const [k, v] of Object.entries(fiche.contenu)) {
    if (valeurVide(v)) continue;
    contenu[k] = v;
    statuts[k] = fiche.statuts[k] === "fourni" ? "fourni" : "deduit"; // the brief only knows fourni / déduit
  }
  if (valeurVide(contenu.langueDialogues)) {
    contenu.langueDialogues = "Français";
    statuts.langueDialogues = "deduit";
  }
  if (valeurVide(contenu.episodes)) {
    const titreEp = String(contenu.titre || titreProjet);
    contenu.episodes = [{ titre: TITRES_PROVISOIRES.has(titreEp.trim().toLowerCase()) ? "" : titreEp, resume: String(contenu.arc ?? "") }];
    statuts.episodes = "deduit";
  }
  return { contenu: contenu as unknown as BriefContenu, statuts };
}

/** From the current draft to the sheet: when a draft exists it is authoritative (the user may have corrected a section by hand,
 * which then becomes "fourni"). The follow-ups that are not brief sections (the ending) come from the memorised sheet. */
export function briefVersFiche(brouillon: { contenu: unknown; statuts: Record<string, string> }, memorisee: Fiche): Fiche {
  const statuts: Record<string, StatutFiche> = { ...memorisee.statuts };
  for (const [k, v] of Object.entries(brouillon.statuts)) if (!CLES_ABANDONNEES.includes(k)) statuts[k] = v === "fourni" ? "fourni" : statuts[k] === "delegue" ? "delegue" : "deduit";
  const contenu = sansClesAbandonnees({ ...objet(brouillon.contenu) });
  // The long prompt and the style image belong to the code: the interview model does not see them (and cannot rewrite them).
  const style = objet(contenu.style);
  if ("promptImage" in style || "image" in style) {
    const { promptImage: _p, image: _i, ...visible } = style;
    contenu.style = visible;
  }
  // The details' statuses live only in the memorised sheet (the brief only keeps a trace of them in its sub-objects).
  return { contenu, statuts, ...(memorisee.details ? { details: { ...memorisee.details } } : {}), ...(memorisee.nommes ? { nommes: memorisee.nommes } : {}) };
}

/** What is shown to the conversation agent: the filled sections, without the statuses. */
export function fichePourAgent(fiche: Fiche): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fiche.contenu)) if (!valeurVide(v)) o[k] = v;
  return o;
}

/** The title the interview gives the project: the sheet's (said by the user or proposed by the model), adopted as long as the
 * project's name is still provisional ("Sans titre") or is only the sheet's former title. A title corrected by hand (at the clap)
 * is never overwritten. `null`: nothing to change. Pure. */
export function titreAAdopter(fiche: Fiche, ancienne: Fiche, nomProjet: string): string | null {
  const titre = typeof fiche.contenu.titre === "string" ? fiche.contenu.titre.trim() : "";
  if (TITRES_PROVISOIRES.has(titre.toLowerCase()) || titre === nomProjet.trim()) return null;
  const avant = typeof ancienne.contenu.titre === "string" ? ancienne.contenu.titre.trim() : "";
  const provisoire = TITRES_PROVISOIRES.has(nomProjet.trim().toLowerCase()) || (avant !== "" && nomProjet.trim() === avant);
  return provisoire ? titre.slice(0, 200) : null;
}

// --- Stillness written as a quality (project 259, 2026-11-17) --------------------------------------------------------------------
// The notes had written « apparence funèbre et statique », then « la danseuse est désormais statique »: the screenplay obeyed, and half the
// film stood still. A character's look, gestures and the film's moments never say stillness: they say what is SEEN (an action, a bearing).

/** Stillness words (normalised: accents and case aside). */
const IMMOBILITE = / (statique|statiques|immobile|immobiles|immobilite|fige|figee|figes|figees) /;

export const ditImmobilite = (texte: string): boolean => IMMOBILITE.test(` ${normaliser(texte)} `);

/** The places of a `notes-entretien` output that write stillness as a quality of a character (`apparence`, `gestuelle`) or as a moment of the
 * film: one French message per place, for the resend (lib/llm/checks.ts). Pure. */
export function immobiliteDansNotes(sortie: unknown): string[] {
  const m = objet(objet(sortie).modifications);
  const conseil =
    "écris ce qu'on VOIT, comme une action ou un maintien (« gestes lents, saccadés, comme une marionnette », « elle continue de danser pendant que la tache monte »), jamais « statique », « immobile » ou « figé » comme qualité du personnage ou comme moment.";
  const erreurs: string[] = [];
  for (const p of listeObjets(m.personnages)) {
    for (const champ of ["apparence", "gestuelle"] as const) {
      if (ditImmobilite(chaine(p[champ]))) erreurs.push(`personnages « ${chaine(p.nom) || "?"} », ${champ} : « ${chaine(p[champ])} » dit l'immobilité ; ${conseil}`);
    }
  }
  for (const [i, x] of (Array.isArray(m.moments) ? m.moments : []).entries()) {
    if (typeof x === "string" && ditImmobilite(x)) erreurs.push(`moments, n° ${i + 1} : « ${x.trim()} » est une pose, pas un moment ; ${conseil}`);
  }
  return erreurs;
}

// --- A delegated look left without colours ---------------------------------------------------------------------------------------

/** The outfits and sets a `notes-entretien` output takes as delegated but leaves without what gets drawn: one French message each, for
 * the resend (lib/llm/checks.ts). `input`: the call's input, whose sheet may already hold them. Still empty, the point is asked again. Pure. */
export function delegatedLooksLeftBlank(output: unknown, input: unknown): string[] {
  const modifications = objet(objet(output).modifications);
  const sheet = objet(objet(objet(input).fiche).contenu);
  const entries = Array.isArray(objet(output).details) ? (objet(output).details as unknown[]) : [];
  const errors: string[] = [];
  for (const entry of entries) {
    const { detail, origine } = objet(entry);
    const key = lireCleDetail(detail);
    if (origine !== "delegue" || !key || !(key.startsWith("tenue:") || key.startsWith("lieu:"))) continue;
    const section = sectionDuDetail(key);
    const name = nomCite(key.slice(key.indexOf(":") + 1));
    const named = (list: unknown) => listeObjets(list).find((x) => itemName(x) === name) ?? {};
    if (strings(objet(input).fichesValidees).some((k) => bareKey(k) === bareKey(key))) continue;
    const merged = mergeFields(named(sheet[section]), named(modifications[section]));
    const famille = key.startsWith("tenue:") ? "tenue" : "lieu";
    if (lookComplete(famille, merged)) continue;
    errors.push(
      famille === "tenue"
        ? `${String(detail)} est délégué : remplis \`tenue.couleurs\` (couleurs nommées) et \`tenue.matieres\` de ce personnage avec ta proposition.`
        : `${String(detail)} est délégué : remplis \`aspect.lumiere\`, \`aspect.palette\` (couleurs nommées) et \`aspect.matieres\` de ce lieu avec ta proposition.`,
    );
  }
  return errors;
}
