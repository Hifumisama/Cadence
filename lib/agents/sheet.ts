import { CLES_ABANDONNEES, briefVide, sansClesAbandonnees } from "./brief";
import { isCardMessage } from "./card-messages";
import { typedText } from "./chat-questions";
import type { BriefContenu } from "./types";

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
type StatutDetail = StatutFiche | "incertain";
/** `details`: the status of each detail to specify (key `tenue:<normalised name>`, `lieu:…`, `element:…`, `raccords`), absent until one
 * is followed. It lives in the sheet only: the brief keeps a trace of it in the `statut` of the sub-objects (see `estampillerDetails`). */
export type Fiche = { contenu: Record<string, unknown>; statuts: Record<string, StatutFiche>; details?: Record<string, StatutDetail> };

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

/** Distinct moments the film needs for its duration (project 259, 2026-11-17: three beats for 120 s gave a film half still). The
 * duration is a FLOOR: one moment with a visible action per ~10 seconds. 0 when the duration is unknown. */
export const SECONDES_PAR_MOMENT = 10;
export const momentsRequis = (dureeSecondes: unknown): number =>
  typeof dureeSecondes === "number" && Number.isFinite(dureeSecondes) && dureeSecondes > 0 ? Math.ceil(dureeSecondes / SECONDES_PAR_MOMENT) : 0;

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
 * the interview (they stay listed, the agent may keep digging into them). The interview never drags on. */
export const PLAFOND_MESSAGES_DETAILS = 10;
/** Maximum number of details followed, per family (in sheet order: the hero first). */
const MAX_DETAILS = { tenue: 3, lieu: 2, element: 2 } as const;

/** Is the user's first message a big block? */
export const premierMessageGrosBloc = (messagesUtilisateur: readonly string[]): boolean => (messagesUtilisateur[0]?.trim().length ?? 0) >= SEUIL_GROS_BLOC;

/** The minimum number of user messages for this conversation. */
export const minMessagesFiche = (messagesUtilisateur: readonly string[]): number => (premierMessageGrosBloc(messagesUtilisateur) ? MIN_MESSAGES_GROS_BLOC : MIN_MESSAGES_FICHE);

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
  return { contenu: { ...contenu }, statuts, ...(Object.keys(details).length ? { details } : {}) };
}

// --- Details to specify (second level of completeness) ---------------------------------------------------------------------
// Once the essentials are settled, the sheet still has to say what gets DRAWN: each character's costume, each place's look, the
// colour and scale of each effect or prop, and whether the costumes change (continuity). These details are generated from the sheet (one per
// character, place, element, capped); each is settled if it is said precisely (verified quote, without a vague formula) or delegated.

export type DetailAPreciser = {
  /** `tenue:<normalised name>`, `lieu:…`, `element:…` or `raccords`. */
  cle: string;
  libelle: string;
  /** (Normalised) words that designate this detail in a question or an answer: its name and its theme. */
  themes: string[];
};

type Famille = "tenue" | "lieu" | "element";
type DetailCandidat = DetailAPreciser & { present: boolean; texte: string };

const chaine = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const listeObjets = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(objet) : []);

const cleDetail = (famille: Famille, nom: string): string => `${famille}:${normaliser(nom)}`;

/** A name as it is said in a sentence: normalised, without its leading article ("La Danseuse" → "danseuse"), so that
 * "la tenue de danseuse" names it. The WHOLE name is required: "danse" does not name "La Scène de Danse". */
const nomCite = (nom: string): string => normaliser(nom).replace(/^(le|la|les|l|un|une|des|du|de|d) /, "");

/** Garments: a quote that names one talks about an outfit ("une robe rouge"). */
const VETEMENTS = ["robe", "veste", "manteau", "cape", "tunique", "pantalon", "jupe", "chemise", "armure", "pull", "parka", "uniforme", "kimono", "chapeau", "botte", "chaussure", "gant", "echarpe", "voile", "tutu", "justaucorps", "corset"];

/** A detail key returned by the model, normalised ("tenue:Aang" → "tenue:aang"); null if it does not have the expected shape. */
function lireCleDetail(brut: unknown): string | null {
  if (typeof brut !== "string") return null;
  if (normaliser(brut) === "raccords") return "raccords";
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
const sectionDuDetail = (cle: string): string => (cle.startsWith("lieu:") ? "lieux" : cle.startsWith("element:") ? "elements" : "personnages");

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
      present: !!chaine(t.couleurs) && !!(chaine(t.coupe) || chaine(t.matieres)),
      texte: [t.coupe, t.couleurs, t.matieres].map(chaine).join(" "),
    });
  }
  for (const l of listeObjets(contenu.lieux).filter((x) => chaine(x.nom)).slice(0, MAX_DETAILS.lieu)) {
    const nom = chaine(l.nom);
    const a = objet(l.aspect);
    d.push({
      cle: cleDetail("lieu", nom),
      libelle: `le décor « ${nom} » (lumière, matières, palette)`,
      themes: [nomCite(nom), "lieu", "decor", "lumiere", "eclair", "heure", "matiere", "palette", "couleur"],
      present: !!chaine(a.lumiere) && !!(chaine(a.matieres) || chaine(a.palette)),
      texte: [a.lumiere, a.matieres, a.palette].map(chaine).join(" "),
    });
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
  const s = fiche.details?.[d.cle];
  return d.present && (s === "delegue" || (s === "fourni" && !formuleVague(d.texte)));
}

/** The details still to specify, in order (costumes, sets, effects and props, continuity). */
export function detailsAPreciser(fiche: Fiche): DetailAPreciser[] {
  return detailsCandidats(fiche.contenu)
    .filter((d) => !detailTranche(fiche, d))
    .map(({ cle, libelle, themes }) => ({ cle, libelle, themes }));
}

/** The themes of a section, to recognise a delegation aimed at it (see `delegationsBornees`). */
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
};

/** A GLOBAL delegation: only a wording that aims at "le reste" or "tout" ("carte blanche pour le reste", "imagine le reste",
 * "décide de tout") holds for several subjects at once. "Carte blanche" alone is understood as global (it is the set phrase). */
const GLOBALE = / (carte blanche|le reste|ce qui reste|ce qu il reste|pour tout|de tout|decide tout|tout decider|tout choisir|te laisse tout|imagine tout|invente tout) /;
/** A request to end the interview is one too (test feedback 2026-11-23): the user will answer nothing more, the notes fill in the rest. */
export const delegationGlobale = (citation: string): boolean => GLOBALE.test(` ${normaliser(citation)} `) || arretDemande(citation);

/** Wordings that hand a choice over (normalised clause); an imperative only counts at the head of its clause. */
const CESSION = / (je te laisse|je vous laisse|a toi de|a vous de|comme tu veux|comme tu voudras|comme tu le sens|je te fais confiance|carte blanche) |^ (alors |donc |bon |oui |ok |vas y )?(choisis|decide|imagine|invente|fais comme|surprends moi|occupe toi) /;
const NEGATED = / (ne|n|pas|jamais) .*(laisse|choisi|decid|imagin|invent|reste)|(laisse|choisi|decid|imagin|invent)[a-z]* (pas|jamais) /;
/** A closing request for a nod does not turn a handing over into a question (« je te laisse le reste, d'accord ? »). */
const CONFIRMATION = /[\s,;.!]*(?:d['’]accord|ok|okay|ça te va|ca te va|ça marche|ca marche|hein|tu veux bien|c['’]est bon)\s*\?\s*$/i;
/** A request for ideas typed without a question mark (« T'aurais des idées de rythme », « hésite pas à me les proposer »). */
const IDEA_REQUEST = /^ (est ce que )?(t |tu )?(as|aurais) (tu )?(des|une|quelques) idees? | hesite pas a /;

/** Whether a `delegue` quote, read in the whole sentence the user typed, hands nothing over: a question or a request is not a delegation
 * (« Tu as des idées ? » had delegated the places), nor is the formula taken inside a question or a negation. An affirmative or imperative
 * handing over counts, and so does a stop; any other statement is left to the notes (the user picking a proposal: « conte de fées, très bien »). */
function delegatesNothing(quote: string, authored: readonly string[]): boolean {
  if (arretDemande(quote)) return false;
  const q = normaliser(quote);
  const source = [...authored].reverse().find((m) => normaliser(m).includes(q));
  if (source === undefined) return false;
  const typed = typedText(source).replace(CONFIRMATION, "");
  const sentences = (typed.match(/[^.!?…\n]+[.!?…]*/g) ?? []).filter((s) => {
    const n = normaliser(s);
    return n !== "" && (n.includes(q) || q.includes(n));
  });
  // Not found in what the user typed: the quote comes from the heading of a card's question.
  if (!sentences.length) return !normaliser(typed).includes(q);
  const clauses = (s: string): string[] => s.split(/[,;:—]| mais /i).map((c) => ` ${normaliser(c)} `);
  const hands = (s: string): boolean => !s.includes("?") && clauses(s).some((c) => CESSION.test(c) && !NEGATED.test(c));
  if (sentences.some(hands)) return false;
  return sentences.some((s) => demandeAuScenariste(s) || IDEA_REQUEST.test(` ${normaliser(s)} `) || clauses(s).some((c) => NEGATED.test(c)));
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

const mentionne = (texte: string, themes: string[]): boolean => themes.some((m) => m.length > 0 && ` ${texte}`.includes(` ${m}`));

type Preuve = { cible: string; statut: StatutFiche; citation: string };

/** Bounded delegations (feedback from project 236: "Je te laisse décider", a reply to ONE question about the music, had been applied to all
 * sections): a delegation that is not global holds only for the subject of the question. Concretely, when the same non-global quote
 * delegates SEVERAL subjects, only those that the user's reply, or the agent's question just before, names (name or theme) are
 * kept; a delegation of a single subject is kept (the model tied it to the question). */
function delegationsBornees(preuves: Preuve[], themesDe: (cible: string) => string[], contexte: (citation: string) => string): Preuve[] {
  const cibles = new Map<string, Set<string>>();
  for (const p of preuves) if (p.statut === "delegue") cibles.set(p.citation, (cibles.get(p.citation) ?? new Set()).add(p.cible));
  return preuves.filter((p) => {
    if (p.statut !== "delegue" || delegationGlobale(p.citation)) return true;
    if ((cibles.get(p.citation)?.size ?? 0) <= 1) return true;
    return mentionne(contexte(p.citation), themesDe(p.cible));
  });
}

/** Applies the patch of ONE `notes-entretien` call. A section is "fournie" only if its source is "dit" AND its
 * quote appears verbatim (accents, case, punctuation aside) in a user message: an invented, reworded or agent-taken
 * quote proves nothing, the section stays "déduite". The messages sent by a card click prove nothing either (`isCardMessage`): what a
 * card validates, the code settles itself. What the user said is confirmed
 * (a verified source on an unchanged section turns it to "fourni") but is never lost through an empty patch.
 * Delegations are bounded (`delegationsBornees`), and a delegation on an informative section (open questions, inventions) settles
 * nothing. The details (`details` of the output) follow the same rules; a detail said in vague terms is "incertain".
 * `conversation` (optional: all turns, agent included) is used to find the question a delegation answers. */
export function appliquerNotes(
  fiche: Fiche,
  sortie: unknown,
  messagesUtilisateur: string[],
  conversation?: { role: string; content: string }[],
  /** Sections the patch cannot touch (the frame of a designed project, `SECTIONS_CADRE`): their content and status stay as they are. */
  verrous: readonly string[] = [],
): Fiche {
  const authored = messagesUtilisateur.filter((m) => !isCardMessage(m));
  const corpus = authored.map(normaliser);
  const o = objet(sortie);
  const modifications = objet(o.modifications);

  const contenu = { ...fiche.contenu };
  const touchees = new Set<string>();
  for (const [cle, valeur] of Object.entries(modifications)) {
    if (!(SECTIONS_PATCHABLES as readonly string[]).includes(cle) || verrous.includes(cle) || valeurVide(valeur)) continue;
    contenu[cle] = valeur;
    touchees.add(cle);
  }
  const candidats = detailsCandidats(contenu);

  // The proofs: section sources, the ending (its own field, mandatory: a model does fill a required field, and forgets an
  // optional source), and the details. Only verified quotes count.
  const preuves: Preuve[] = [];
  const fin = objet(o.fin);
  const sources = [...(Array.isArray(o.sources) ? o.sources : []), { section: "fin", origine: fin.origine, citation: fin.citation }];
  for (const s of sources) {
    const { section, origine, citation } = objet(s);
    if (typeof section !== "string" || !SECTIONS_CITABLES.includes(section)) continue;
    if ((origine !== "dit" && origine !== "delegue") || !citationVerifiee(citation, corpus)) continue;
    if (origine === "delegue" && (SECTIONS_INFORMATIVES.includes(section) || delegatesNothing(citation as string, authored))) continue;
    if (origine === "dit" && section === "moments" && !momentsAuthored(momentsDeFiche(contenu), authored)) continue;
    preuves.push({ cible: section, statut: origine === "dit" ? "fourni" : "delegue", citation: normaliser(citation as string) });
  }
  for (const s of Array.isArray(o.details) ? o.details : []) {
    const { detail, origine, citation } = objet(s);
    const cle = lireCleDetail(detail);
    if (!cle || (origine !== "dit" && origine !== "delegue") || !citationVerifiee(citation, corpus)) continue;
    if (origine === "delegue" && delegatesNothing(citation as string, authored)) continue;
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
  const nommees = preuves.filter((p) => p.statut !== "fourni" || !(p.cible.startsWith("detail:") || SECTIONS_NOMMEES.includes(p.cible)) || mentionne(p.citation, themesDe(p.cible)));
  const contexte = (citation: string): string => {
    const conv = conversation ?? [];
    for (let i = conv.length - 1; i >= 0; i--) {
      if (conv[i]!.role !== "user" || isCardMessage(conv[i]!.content) || !normaliser(conv[i]!.content).includes(citation)) continue;
      const question = conv.slice(0, i).reverse().find((m) => m.role !== "user");
      return `${normaliser(conv[i]!.content)} ${question ? normaliser(question.content) : ""}`;
    }
    return corpus.find((m) => m.includes(citation)) ?? "";
  };

  const verifiees = new Map<string, StatutFiche>(); // section (or "detail:<key>") → "fourni" (verified "dit") or "delegue"
  for (const p of delegationsBornees(nommees, themesDe, contexte)) if (verifiees.get(p.cible) !== "fourni") verifiees.set(p.cible, p.statut);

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

  const details: Record<string, StatutDetail> = { ...(fiche.details ?? {}) };
  for (const d of candidats) {
    const prouve = verifiees.get(`detail:${d.cle}`);
    const avant = details[d.cle];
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
  return { contenu: avecDetails ? estampillerDetails(contenu, details) : contenu, statuts, ...(avecDetails ? { details } : {}) };
}

/** The turn of a validation (card or assent) says nothing else: a section the user had settled that the patch contradicts takes back its
 * value, status and details. `validated`: the section the validation is about. Additions stay. Pure. */
export function keepSettledSections(before: Fiche, after: Fiche, validated: string): Fiche {
  const contenu = { ...after.contenu };
  const statuts = { ...after.statuts };
  const details = { ...(after.details ?? {}) };
  for (const key of Object.keys(before.contenu)) {
    if (key === validated || !tranche(before, key)) continue;
    const unchanged = JSON.stringify(before.contenu[key]) === JSON.stringify(after.contenu[key]);
    if (unchanged ? tranche(after, key) : !contredit(before.contenu[key], after.contenu[key])) continue;
    contenu[key] = before.contenu[key];
    statuts[key] = before.statuts[key]!;
    for (const [detail, status] of Object.entries(before.details ?? {})) if (sectionDuDetail(detail) === key) details[detail] = status;
  }
  return { contenu, statuts, ...(Object.keys(details).length ? { details } : {}) };
}

/** The ending in the user's own words, as the notes quote it (`fin`, `dit`, quote verified); null otherwise. Pure. */
export function quotedEnding(sortie: unknown, messagesUtilisateur: readonly string[]): string | null {
  const { origine, citation } = objet(objet(sortie).fin);
  const corpus = messagesUtilisateur.filter((m) => !isCardMessage(m)).map(normaliser);
  return origine === "dit" && citationVerifiee(citation, corpus) ? (citation as string).trim() : null;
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
export type ChangementFiche = { cle: string; libelle: string; avant: string; apres: string };

/** Sections whose change carries others with it: what must be revised when they move. */
export const DEPENDANCES_CHANGEMENT: Record<string, string[]> = {
  genreTon: ["moments", "musique", "lieux"],
  lieux: ["moments"],
  arc: ["moments"],
  personnages: ["moments"],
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
export function sectionsCitees(sortie: unknown, messagesUtilisateur: string[]): Set<string> {
  const citees = new Set<string>();
  const dernier = messagesUtilisateur.slice(-1).filter((m) => !isCardMessage(m)).map(normaliser);
  if (!dernier.length) return citees;
  for (const s of Array.isArray(objet(sortie).sources) ? (objet(sortie).sources as unknown[]) : []) {
    const { section, origine, citation } = objet(s);
    if (typeof section === "string" && origine === "dit" && citationVerifiee(citation, dernier)) citees.add(section);
  }
  return citees;
}

/** The sections the user had settled (said or delegated) and that THIS message changes: the content differs, and a source of the patch
 * quotes the last user message on that section. A rewording by the notes model alone (no quote of the new message) is not a change. Pure. */
export function changementsDeFiche(avant: Fiche, apres: Fiche, sortie: unknown, messagesUtilisateur: string[]): ChangementFiche[] {
  const citees = sectionsCitees(sortie, messagesUtilisateur);
  if (!citees.size) return [];
  const res: ChangementFiche[] = [];
  for (const cle of SECTIONS_PATCHABLES) {
    // The moments are re-validated on their own card (« Valider la séquence »): no second confirmation on top.
    if (SECTIONS_INFORMATIVES.includes(cle) || cle === "titre" || cle === "moments") continue;
    // Only what the USER said or validated (test feedback 2026-11-23): a point left to the screenwriter changes without a card.
    if (avant.statuts[cle] !== "fourni" || !citees.has(cle) || valeurVide(avant.contenu[cle])) continue;
    // A precision or an addition is not a change of direction: only a value the user had that is replaced or removed.
    if (!contredit(avant.contenu[cle], apres.contenu[cle])) continue;
    const libelle = REQUIS.find((r) => r.cle === cle)?.libelle.replace(/ \(.*\)$/, "") ?? cle;
    res.push({ cle, libelle, avant: enTexte(avant.contenu[cle]), apres: enTexte(apres.contenu[cle]) });
  }
  return res;
}

/** Copies each detail's status into the brief sub-object it qualifies (`personnages[].tenue.statut`, `lieux[].aspect.statut`,
 * `elements[].statut`): the brief keeps a trace of it for its readers (prompt-asset, inventaire-assets). Copy; nothing is created. */
function estampillerDetails(contenu: Record<string, unknown>, details: Record<string, StatutDetail>): Record<string, unknown> {
  const c = { ...contenu };
  const estampiller = (section: string, sous: string | null, famille: Famille) => {
    const liste = c[section];
    if (!Array.isArray(liste)) return;
    let change = false;
    const nouvelle = liste.map((x) => {
      const o = objet(x);
      const nom = chaine(o.nom);
      const s = nom ? details[cleDetail(famille, nom)] : undefined;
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
 * details settled (said precisely or delegated); beyond `PLAFOND_MESSAGES_DETAILS` messages (card clicks aside), the details no longer
 * hold. A request in the last message does not count here: it only holds back the automatic closing until the screenwriter has answered
 * (worker/agents/postProcessing.ts).
 * `messagesUtilisateur`: the messages (the first tells whether it is a big block), or just their count (ordinary minimum). */
export function ficheComplete(fiche: Fiche, messagesUtilisateur: number | readonly string[]): boolean {
  const nb = typeof messagesUtilisateur === "number" ? messagesUtilisateur : messagesUtilisateur.length;
  const min = typeof messagesUtilisateur === "number" ? MIN_MESSAGES_FICHE : minMessagesFiche(messagesUtilisateur);
  // The user asked to stop (button « Terminer l'entretien » or a stop sentence, test feedback 2026-11-23): it is THEIR decision, so the
  // interview closes whatever is missing (the stop message delegates the rest: the notes fill it in and the summary lists it as assumed),
  // and it stays closed if they carry on.
  if (typeof messagesUtilisateur !== "number" && messagesUtilisateur.some(arretDemande)) return true;
  const bloquants = essentielsManquants(fiche).filter((r) => r.cle !== "moments" || nb < PLAFOND_MESSAGES_MOMENTS);
  if (nb < min || bloquants.length > 0) return false;
  const authoredCount = typeof messagesUtilisateur === "number" ? nb : messagesUtilisateur.filter((m) => !isCardMessage(m)).length;
  return authoredCount >= PLAFOND_MESSAGES_DETAILS || detailsAPreciser(fiche).length === 0;
}

/** The message the « Terminer l'entretien » button sends: a stop (`arretDemande`) AND a global delegation (`delegationGlobale`), so the
 * notes fill in what is still missing as the screenwriter's proposals. */
export const MESSAGE_ARRET = "Terminons l'entretien ici : je te laisse tout le reste.";

/** The user asks to end the interview (« on peut s'arrêter là », « stop », « termine l'entretien », « passons au clap »). « ça me va »
 * validates a proposal, it does not end anything; « elle s'arrête au bord de la falaise » is the story. Pure. */
export function arretDemande(message: string): boolean {
  const t = ` ${normaliser(message)} `;
  return (
    /^ stop /.test(t) ||
    / (on peut|on va|je veux|j aimerais|on peut maintenant) (s arreter|arreter|en rester|terminer|finir) /.test(t) ||
    / (arretons nous|arretons la|on s arrete|on arrete la|on arrete ici|on a fini|c est bon pour moi|on a tout ce qu il faut|passons au clap|on passe au clap|passons a la suite|on peut passer a la suite) /.test(t) ||
    / (termine|terminons|terminer|arrete|arretons|finis|finissons) (l entretien|la discussion|la conversation|ici) /.test(t)
  );
}

/** The user's message asks the screenwriter for something (a question, « propose-m'en d'autres », « propose-moi la suite »): the screenwriter
 * answers it, even when the sheet has just become complete (project 265: a palette request got « Le briefing est prêt » instead). Pure. */
export function demandeAuScenariste(message: string): boolean {
  const brut = typedText(message).trim(); // a question card's reply: what the user typed, not the questions recalled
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
        fiche.details?.[d.cle] !== "fourni" &&
        fiche.details?.[d.cle] !== "delegue" &&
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

/** Input of the `notes-entretien` skill: the sheet as it is, and the conversation (who speaks, what). */
export function entreeNotes(messages: { role: string; content: string }[], fiche: Fiche, cadre?: string) {
  return {
    /** The frame chosen in the design form (format, music wanted), for a designed project: never written by the notes. */
    ...(cadre ? { cadre } : {}),
    fiche: { contenu: fiche.contenu, statuts: fiche.statuts },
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
  return { contenu, statuts, ...(memorisee.details ? { details: { ...memorisee.details } } : {}) };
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
