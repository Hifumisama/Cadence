/** P1 (refonte des fondations): the MiniMax H3 translator. Its input is a clip whose realisation is ALREADY decided (labo/corpus/p1-reference);
 * its output, the six sections of a full-reference prompt. Its checks are a REGISTER OF RULES, each one classified by origin
 * (03-feuille-de-route.md, P1, GPT's second precision):
 *
 * - `moteur`: a real constraint of the engine, from MiniMax's own guide (ref-en.txt) or an observed behaviour;
 * - `materiel`: a hardware constraint (VRAM, duration, resolution);
 * - `contrat`: the translator's contract, certain and checkable: it keeps the decisions it was given (shots, times, lines, music);
 * - `pratique`: a good practice that only a measure can promote;
 * - `convention_h3ir`: a convention of Open H3 IR, never a requirement unless a test requalifies it.
 *
 * Only `moteur`, `materiel` and `contrat` block (a resend). A rule enters this file only with its source, and a new rule only when a defect
 * observed in a run justifies it: no Open H3 IR rule is ported by default. */

import { dureeEffectiveSecondes } from "../../../lib/renders/image-grid";
import { registerMission } from "../mission";
import { SHOT_SIZES } from "./lexicon";

type Replique = { locuteur: string; sujet?: number; langue: string; texte: string; mode?: "voix_off" };
export type TranslatorInput = {
  dureeSecondes: number;
  style: string;
  ambiance: string;
  sujets: { image: number; nom: string; type: string; description: string }[];
  plans: { debut: number; fin: number; valeur: string; angle: string; mouvement: string; action: string; son?: string; repliques: Replique[] }[];
  sonGlobal: string;
  musique: string | null;
};

export const SECTIONS = ["subject_definitions", "summary", "retention_analysis", "detailed_description", "overall_soundscape", "non_diegetic_music"] as const;
export type TranslatorOutput = Record<(typeof SECTIONS)[number], string>;

type Category = "moteur" | "materiel" | "contrat" | "pratique" | "convention_h3ir";
type Rule = { id: string; category: Category; source: string; check: (o: TranslatorOutput, i: TranslatorInput) => string[] };

const BLOCKING: Category[] = ["moteur", "materiel", "contrat"];

/** `MM:SS.mmm` of a time in seconds. Pure. */
export const timecode = (seconds: number): string => {
  const ms = Math.round(seconds * 1000);
  const mm = String(Math.floor(ms / 60000)).padStart(2, "0");
  const ss = String(Math.floor((ms % 60000) / 1000)).padStart(2, "0");
  return `${mm}:${ss}.${String(ms % 1000).padStart(3, "0")}`;
};

/** The shots of `detailed_description`, in order: their number and their time (null for the first, which has none). */
export function shotsOf(description: string): { n: number; time: number | null }[] {
  return [...description.matchAll(/\[Shot (\d+)\]\s*(?:At (\d{2}):(\d{2})\.(\d{3}))?/g)].map((m) => ({
    n: Number(m[1]),
    time: m[2] ? Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000 : null,
  }));
}

/** The text of each `[Shot N]` block, in order. Pure. */
function shotBlocks(description: string): string[] {
  return description.split(/(?=\[Shot \d+\])/).filter((b) => b.startsWith("[Shot "));
}

/** A line compared without its end punctuation: the guide asks to end a statement with `.`, `?` or `!`. */
const bare = (text: string) => text.trim().replace(/[\s.!?…]+$/u, "").trim();

export const RULES: Rule[] = [
  {
    id: "sections-presentes",
    category: "moteur",
    source: "ref-en.txt §1 : six sections, dans l'ordre",
    check: (o) => SECTIONS.filter((s) => typeof o[s] !== "string" || !o[s].trim()).map((s) => `section vide : ${s}`),
  },
  {
    id: "sujets-definis",
    category: "moteur",
    source: "ref-en.txt §2.1 : une ligne par sujet, son étiquette et son image",
    check: (o, i) =>
      i.sujets.flatMap((s) => (new RegExp(`<Subject ${s.image}>[^\\n]*<Picture ${s.image}>`).test(o.subject_definitions) ? [] : [`<Subject ${s.image}> n'est pas défini à partir de <Picture ${s.image}>`])),
  },
  {
    id: "etiquettes-connues",
    category: "moteur",
    source: "ref-en.txt §2 : une étiquette désigne une image fournie ; pas de vidéo ni d'audio de référence ici",
    check: (o, i) => {
      const known = new Set(i.sujets.map((s) => s.image));
      const all = SECTIONS.map((s) => o[s] ?? "").join("\n");
      const unknown = [...all.matchAll(/<(Subject|Picture) (\d+)>/g)].filter((m) => !known.has(Number(m[2]))).map((m) => m[0]);
      const media = [...all.matchAll(/<(Video|Audio) \d+>/g)].map((m) => m[0]);
      return [...new Set([...unknown, ...media])].map((l) => `étiquette sans image : ${l}`);
    },
  },
  {
    id: "type-de-tache",
    category: "moteur",
    source: "ref-en.txt §3 : le résumé commence par le type de tâche entre crochets",
    check: (o) => (/^\s*\[reference generation\]/.test(o.summary ?? "") ? [] : ["le résumé ne commence pas par [reference generation]"]),
  },
  {
    id: "marqueurs-de-conservation",
    category: "moteur",
    source: "ref-en.txt §4.1 : une ligne par sujet avec un marqueur fixe",
    check: (o, i) =>
      i.sujets.flatMap((s) =>
        new RegExp(`<Subject ${s.image}> \\(appears in [^)]*\\): (fully_preserved|partially_preserved|attribute_transfer|weak_reference)\\b`).test(o.retention_analysis ?? "")
          ? []
          : [`<Subject ${s.image}> sans ligne de conservation valide`],
      ),
  },
  {
    id: "format-des-prises",
    category: "moteur",
    source: "ref-en.txt §5.1 : [Shot 1] sans horodatage, puis [Shot N] At MM:SS.mmm",
    check: (o) => {
      const shots = shotsOf(o.detailed_description ?? "");
      if (shots.length === 0) return ["aucune prise [Shot N]"];
      const errors: string[] = [];
      if (shots[0]!.n !== 1 || shots[0]!.time !== null) errors.push("la première prise doit être [Shot 1], sans horodatage");
      shots.slice(1).forEach((s, k) => {
        if (s.n !== k + 2) errors.push(`prises mal numérotées (attendu [Shot ${k + 2}])`);
        if (s.time === null) errors.push(`[Shot ${s.n}] sans horodatage At MM:SS.mmm`);
      });
      return errors;
    },
  },
  {
    id: "duree-sur-la-grille",
    category: "materiel",
    source: "workflow vidéo : 4 à 10 s, images 17k+5 à 24 i/s ; aucune prise ne commence après la fin effective",
    check: (o, i) => {
      const end = dureeEffectiveSecondes(i.dureeSecondes);
      return shotsOf(o.detailed_description ?? "").filter((s) => s.time !== null && s.time >= end).map((s) => `[Shot ${s.n}] commence après la fin du clip (${end} s)`);
    },
  },
  {
    id: "prises-conservees",
    category: "contrat",
    source: "le traducteur ne décide pas du découpage : une prise par plan reçu, aux mêmes instants",
    check: (o, i) => {
      const shots = shotsOf(o.detailed_description ?? "");
      if (shots.length !== i.plans.length) return [`${shots.length} prise(s) écrite(s) pour ${i.plans.length} plan(s) reçu(s)`];
      return i.plans.slice(1).flatMap((p, k) => {
        const time = shots[k + 1]!.time;
        return time !== null && Math.abs(time - p.debut) <= 0.05 ? [] : [`[Shot ${k + 2}] devrait commencer à ${timecode(p.debut)}`];
      });
    },
  },
  {
    id: "valeur-de-plan",
    category: "contrat",
    source: "le traducteur garde la valeur de plan reçue, avec le terme fermé du lexique (SKILL.md) ; défaut observé sur 1379 (sonde vidéo du 2026-11-30) : « plan rapproché » rendu « close-up »",
    check: (o, i) => {
      const blocks = shotBlocks(o.detailed_description ?? "");
      if (blocks.length !== i.plans.length) return [];
      return i.plans.flatMap((p, k) => {
        const term = SHOT_SIZES[p.valeur.trim().toLowerCase()];
        if (!term) return [];
        return term.test(blocks[k]!) ? [] : [`[Shot ${k + 1}] : « ${p.valeur} » n'est pas rendu par le terme du lexique`];
      });
    },
  },
  {
    id: "repliques-mot-pour-mot",
    category: "contrat",
    source: "les répliques sont reprises mot pour mot, dans leur langue, en <d>[Langue] …</d> (ref-en.txt §5.1, §5.4) ; aucune n'est ajoutée",
    check: (o, i) => {
      const written = [...(o.detailed_description ?? "").matchAll(/<d>\[([^\]]+)\]\s*([\s\S]*?)<\/d>/g)].map((m) => ({ language: m[1]!, text: bare(m[2]!) }));
      const expected = i.plans.flatMap((p) => p.repliques);
      const missing = expected.filter((r) => !written.some((w) => w.text === bare(r.texte))).map((r) => `réplique absente ou modifiée : « ${r.texte} »`);
      const added = written.filter((w) => !expected.some((r) => bare(r.texte) === w.text)).map((w) => `réplique ajoutée : « ${w.text} »`);
      return [...missing, ...added];
    },
  },
  {
    id: "musique-du-cadre",
    category: "contrat",
    source: "la musique vient de l'entrée : N/A quand il n'y en a pas, jamais N/A quand il y en a une",
    check: (o, i) => {
      const na = (o.non_diegetic_music ?? "").trim() === "N/A";
      if (i.musique === null && !na) return ["musique écrite alors que l'entrée n'en a pas"];
      if (i.musique !== null && na) return ["N/A alors que l'entrée a une musique"];
      return [];
    },
  },
  {
    id: "longueur-de-la-description",
    category: "pratique",
    source: "ref-en.txt §5.2 : « normalement 350 à 500 mots » pour une génération ; indication, pas une limite",
    check: (o) => {
      const words = (o.detailed_description ?? "").split(/\s+/).filter(Boolean).length;
      return words < 350 || words > 500 ? [`description de ${words} mots (indication du guide : 350 à 500)`] : [];
    },
  },
];

/** Mechanical corrections: only what has a single right answer, each with the defect that justified it (one rule per proven defect).
 *
 * - `etiquettes-entre-chevrons` (moteur, ref-en.txt §2): labels are written `<Subject N>` / `<Picture N>`. Observed in the P1 run of
 *   2026-11-30 (10-58-16): the 24 first answers, with and without reasoning, wrote some labels without their angle brackets; each cost a
 *   resend. With this correction, all 24 first answers pass every blocking rule. */
const REPAIRS = [
  {
    id: "etiquettes-entre-chevrons",
    category: "moteur" as Category,
    source: "ref-en.txt §2 ; défaut observé sur 24 premières réponses sur 24 (essai P1 du 2026-11-30)",
    apply: (text: string) => text.replace(/(?<!<)\b(Subject|Picture) (\d+)\b(?!>)/g, "<$1 $2>"),
  },
];

export function repairTranslation(output: unknown, input?: unknown): { output: unknown; repairs: string[] } {
  const o = output as Record<string, unknown>;
  const repairs = new Set<string>();
  const fixed = Object.fromEntries(
    Object.entries(o).map(([k, v]) => {
      if (typeof v !== "string") return [k, v];
      const after = REPAIRS.reduce((text, r) => {
        const next = r.apply(text);
        if (next !== text) repairs.add(r.id);
        return next;
      }, v);
      return [k, after];
    }),
  );
  const lines = ((input as TranslatorInput | undefined)?.plans ?? []).flatMap((p) => p.repliques);
  if (typeof fixed.detailed_description === "string" && lines.length > 0) {
    const after = withLineLanguages(fixed.detailed_description, lines);
    if (after !== fixed.detailed_description) {
      fixed.detailed_description = after;
      repairs.add("langue-des-repliques");
    }
  }
  return { output: fixed, repairs: [...repairs] };
}

/** `langue-des-repliques` (moteur, ref-en.txt §5.4: `<d>[Language] words</d>`): a line written without its language gets the one the input
 * gives it, found by its words (one right answer). Observed in the P2 run of 2026-11-30 (15-56-52): the 7 clips with dialogue of Cabine 7
 * wrote `<d>Vous saviez.</d>`, and the resend did not fix it. A line not found in the input is left alone (the contract rule reports it). */
function withLineLanguages(description: string, lines: Replique[]): string {
  return description.replace(/<d>(?!\s*\[)([\s\S]*?)<\/d>/g, (whole, words: string) => {
    // Without its language (`<d>Vous saviez.</d>`), or with it but without the brackets (`<d>French Vous saviez.</d>`).
    const line = lines.find((l) => bare(l.texte) === bare(words) || bare(`${l.langue} ${l.texte}`) === bare(words));
    return line ? `<d>[${line.langue}] ${line.texte.trim()}</d>` : whole;
  });
}

/** What the code says about a translation. Pure. */
export function checkTranslation(output: unknown, input: unknown): { blocking: string[]; signals: string[] } {
  const o = output as TranslatorOutput;
  const i = input as TranslatorInput;
  const found = RULES.map((r) => ({ r, messages: r.check(o, i).map((m) => `${r.id} : ${m}`) }));
  return {
    blocking: found.filter((f) => BLOCKING.includes(f.r.category)).flatMap((f) => f.messages),
    signals: found.filter((f) => !BLOCKING.includes(f.r.category)).flatMap((f) => f.messages),
  };
}

registerMission({ skill: "h3-traducteur", label: "Traducteur MiniMax H3 (P1)", check: checkTranslation, repair: repairTranslation });
