/** Assembles the generation prompt of a reference sheet: the model writes only what matters (the subject, the colours, the carried
 * objects), the CODE writes the structure, in the order of MiniMax's guide: deliverable, layout, subject, colours, « no text ».
 * The project's style is added afterwards by the ComfyUI graph. The wordings are the ones judged on images (essays of 2026-12-08).
 * Before that, the template sentence came after the description, and the model sometimes forgot or rewrote it (project 259). Pure, tested. */

/** What the skill `prompt-asset` returns about an image (the other fields of its output are not read here). */
export type SujetImage = {
  promptGeneration: string;
  /** A character only: which sheet layout. Absent = `humain`. */
  gabarit?: "humain" | "creature";
  /** 3 to 5 « part → hex » pairs. */
  couleurs?: { partie: string; hex: string }[];
  /** The objects that never leave the character, drawn alone beside the views. */
  objets?: string[];
};

const FIN = "The image contains no text, letters or numbers.";
const HEX = /^#[0-9a-f]{6}$/i;
const MAX_COULEURS = 5;
const NOMBRES = ["", "one", "two", "three", "four", "five"];

const EXPRESSIONS = "four small head close-ups with restrained, natural expressions (calm, faint smile, focused, mild surprise) in 2 rows and 2 columns";

type Couleur = { partie: string; hex: string };

const net = (s: unknown): string => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().replace(/[.;,:\s]+$/, "") : "");

function couleursValides(v: SujetImage["couleurs"]): Couleur[] {
  return (v ?? [])
    .map((c) => ({ partie: net(c?.partie), hex: net(c?.hex).toUpperCase() }))
    .filter((c) => c.partie !== "" && HEX.test(c.hex))
    .slice(0, MAX_COULEURS);
}

const nuancier = (c: Couleur[]): string => `a narrow column of ${NOMBRES[c.length]} small flat color swatches : ${c.map((x) => x.hex).join(", ")}`;

function miseEnPageHumain(couleurs: Couleur[], objets: string[]): string {
  const colonne = [
    "at the top a headshot portrait",
    `below it ${EXPRESSIONS}`,
    ...(objets.length ? [`below them, drawn alone as objects, ${objets.join(", ")}`] : []),
    ...(couleurs.length ? [`and at the far right edge ${nuancier(couleurs)}`] : []),
  ];
  return `Layout : the left two thirds hold three views side by side, front full-body view, side view and back view at full image height, neutral standing pose, empty hands. The right third is one column : ${colonne.join(", ")}.`;
}

function miseEnPageCreature(couleurs: Couleur[]): string {
  return `Layout : two large views side by side at full image height, front view and back view, standing at rest in the natural posture of its species${couleurs.length ? `, and at the far right edge ${nuancier(couleurs)}` : ""}.`;
}

const MISE_EN_PAGE_DECOR =
  "Layout : one wide establishing view at eye level across the whole top half of the image; below it, on the left, a reverse view of the same place seen from the opposite side; below it, on the right, a floor plan of the same place seen straight from above, showing its entrances, its rows of columns or large fixed shapes and its landmarks.";

type Feuille = { livrable: string; marque: string };
const FEUILLES: Record<"humain" | "creature" | "decor", Feuille> = {
  humain: { livrable: "A character reference sheet of one person, used as an identity reference for video production, on a plain light background.", marque: "The character" },
  creature: { livrable: "A creature reference sheet of one creature, used as an identity reference for video production, on a plain light grey background.", marque: "The creature" },
  decor: { livrable: "A set reference sheet of one deserted place, used as a location reference for video production.", marque: "The place" },
};

/** Where the subject starts in an already assembled prompt (the model may copy one back when it polishes it). */
const MARQUE_SUJET = /\bThe (?:character|creature|place) : /;

/** Sentences that are a template (any wording of « N views », the old fixed sentences, ours), never part of the subject. */
const PHRASE_GABARIT =
  /(?:has|with|showing|in)\s+(?:\d|three|four|two)\s+views?\b|\bturnaround\b|\b(?:character|creature|set) (?:reference )?sheet\b|\bmulti-view layout\b|\bplain (?:light|white|neutral)(?: grey)? background\b|^\s*close-up detail of\b|^\s*Layout :|\bcolors are :|\bcontains no text, letters or numbers\b/i;

/** The subject alone: what follows the mark of an assembled prompt, without the template sentences (a sentence is cut at « . » or a line break). */
export function sansGabarit(prompt: string): string {
  const marque = MARQUE_SUJET.exec(prompt);
  return (marque ? prompt.slice(marque.index + marque[0].length) : prompt)
    .split("\n")
    .map((ligne) =>
      (ligne.match(/[^.]+(?:\.|$)/g) ?? [ligne])
        .filter((phrase) => !PHRASE_GABARIT.test(phrase))
        .join("")
        .trim(),
    )
    .filter((l) => l !== "")
    .join("\n")
    .trim();
}

/** A map is a `decor` asset drawn from above in one image (skill rule): it gets no sheet. */
const CARTE = /\bunlabelled illustrated\b[^.]*\bmap\b/i;

/** The prompt to store and send: a character or a set in generation becomes its reference sheet. An edit is left as it is: its image 1
 * already carries the layout, and an edit may legitimately change the framing. Other types (prop, effect, poster) and maps too. */
export function avecGabarit(sortie: SujetImage, type: string, methode: "generation" | "edition"): string {
  const prompt = sortie.promptGeneration;
  if ((type !== "personnage" && type !== "decor") || methode === "edition" || CARTE.test(prompt)) return prompt;
  const genre = type === "decor" ? "decor" : sortie.gabarit === "creature" ? "creature" : "humain";
  const couleurs = couleursValides(sortie.couleurs);
  const objets = (sortie.objets ?? []).map(net).filter(Boolean);
  const miseEnPage = genre === "decor" ? MISE_EN_PAGE_DECOR : genre === "creature" ? miseEnPageCreature(couleurs) : miseEnPageHumain(couleurs, objets);
  const corps = sansGabarit(prompt).replace(/\s*\n\s*/g, " ");
  const { livrable, marque } = FEUILLES[genre];
  return [
    livrable,
    miseEnPage,
    `${marque} : ${corps}${/[.!?]$/.test(corps) ? "" : "."}`,
    ...(couleurs.length ? [`${marque}'s colors are : ${couleurs.map((c) => `the ${c.partie.replace(/^(?:the|its|her|his) /i, "")} ${c.hex}`).join(", ")}.`] : []),
    FIN,
  ].join(" ");
}
