import { controlerStructure, verifierCoherenceRefs } from "../clips/clip-checks";
import { ORDRE_SECTIONS } from "../clips/prompt";
import { dureeEffectiveSecondes } from "../renders/image-grid";
import { guillemetsSaufTexteAffiche, type BriefH3ir, type LienFichier } from "./brief";
import { canon, parolesDesSections, type SectionsPrompt } from "./retouch";

/** The director of photography (skill `chef-operateur`, ADR 0002): writes a clip's whole H3 prompt from what is decided (the clip's story, its reference
 * images, its lines, its neighbours, the film). It won the blind benches of 2026-12-11 against the Open H3 IR compiler (11 clips out of 11, ADR 0002),
 * which was then removed (2026-12-12). This file is PURE: the skill's input, the checks of its output (facts only: sections, labels, lines word for word,
 * shot timing). */

export const SKILL_CHEF_OPERATEUR = "chef-operateur";

/** What the brief does not carry and the director of photography needs: the clip's link, its neighbours, the film. */
export type ContexteChefOperateur = {
  liaison: string;
  precedent: string | null;
  suivant: string | null;
  /** The previous clip as it was FILMED: the last shot of its prompt, its labels replaced by the subjects' short names (null: no prompt yet). */
  precedentFilme?: string | null;
  directionArtistique: string;
  /** The film's score as the sheet will carry it (lib/h3ir/music.ts), null = none. */
  musique: string | null;
};

/** The skill's input (one JSON message). */
export type EntreeChefOperateur = {
  /** `shots`: the number of shots the author set for this clip, when set (otherwise the director decides). */
  plan: { intention: string; dureeSecondes: number; dureeEffectiveSecondes: number; tempsFort: boolean; liaison: string; shots?: number };
  images: { picture: number; role: string; reference: string }[];
  repliques: { locuteur: string; texte: string; langue: string; voixOff: boolean }[];
  raccord: { precedent: string | null; suivant: string | null; finDuPrecedentFilme?: string };
  film: { directionArtistique: string; musique: string; langueDialogues: string | null };
};

export type SortieChefOperateur = { sections: SectionsPrompt; notes?: string[] };

/** What the task stores in `agent_runs.resultat` (distinct from `ResultatH3ir` by `moteur`). `images`: the clip's references in `<Picture N>` order. */
export type ResultatChefOperateur = {
  moteur: "chef-operateur";
  planUuid: string;
  sections: SectionsPrompt;
  notes: string[];
  images: { slot: number; code: string; role: string }[];
  avertissements: string[];
  entree: EntreeChefOperateur;
  essais: number;
  modeleChef: string;
};

export const estResultatChefOperateur = (r: unknown): r is ResultatChefOperateur =>
  !!r && typeof r === "object" && (r as { moteur?: unknown }).moteur === "chef-operateur";

/** A clip's longer descriptions are cut for the neighbours: only the continuity matters there. */
const VOISIN_MAX = 600;

/** The end of the previous clip as it was filmed (2026-12-13, duel of project 82: a dancer slid « through » her opponent, who then « teleported »):
 * the last `[Shot]` of its detailed description, where everyone stands on screen when it ends. Its `<Subject N>` labels are the previous clip's
 * own numbering: each one becomes the short name its definition gives (« the young woman »), so that the labels of this clip stay unambiguous.
 * Pure; null when the previous clip has no prompt yet. */
export function finDuPlanFilme(description: string | null | undefined, definitions: string | null | undefined): string | null {
  const texte = description?.trim();
  if (!texte) return null;
  const debuts = [...texte.matchAll(/\[Shot\s*\d+\]/gi)];
  const dernier = debuts.length > 0 ? texte.slice(debuts[debuts.length - 1]!.index) : texte;
  const noms = new Map<string, string>();
  // The short name stops at the picture it comes from (« in / from <Picture 1> »), or at the first punctuation (« Liora from <Picture 1>: an… »).
  for (const m of (definitions ?? "").matchAll(/<Subject\s*(\d+)>\s+is\s+(.+?)(?:\s+(?:in|from|of|shown in)\s+<Picture\s*\d+>|<Picture\s*\d+>|[,.:;]|$)/gim)) noms.set(m[1]!, m[2]!.trim());
  const lisible = dernier.replace(/<Subject\s*(\d+)>/gi, (_, n: string) => noms.get(n) ?? "a subject of the previous clip").trim();
  return couper(lisible, false);
}
const couper = (t: string | null, debut: boolean): string | null => {
  const s = t?.trim();
  if (!s) return null;
  if (s.length <= VOISIN_MAX) return s;
  return debut ? `${s.slice(0, VOISIN_MAX - 1)}…` : `…${s.slice(-(VOISIN_MAX - 1))}`;
};

/** The skill's input, from the Open H3 IR brief of the clip (same references, lines, duration, intent in French) and the context. The images follow the
 * brief's order (those who speak first, then by slot), which becomes `<Picture 1>`…`<Picture N>`. */
export function entreeChefOperateur(
  brief: BriefH3ir,
  liens: LienFichier[],
  ctx: ContexteChefOperateur,
): { entree: EntreeChefOperateur; images: ResultatChefOperateur["images"]; ecartees: string[] } {
  // Only images: H3 numbers `<Picture N>` and `<Video N>` separately, and a sheet writes no video reference (as `depuisCompilationH3ir`).
  const paires = brief.assets.map((a, i) => ({ a, code: liens[i]?.code ?? "" }));
  const gardees = paires.filter((x) => x.a.kind === "image");
  const ecartees = paires.filter((x) => x.a.kind !== "image").map((x) => `${x.code || x.a.path} est une ${x.a.kind === "video" ? "vidéo" : "piste audio"} de référence : le chef opérateur ne la reçoit pas.`);
  const images = gardees.map((x, i) => ({ slot: i + 1, code: x.code, role: x.a.role }));
  const langue = brief.dialogue[0]?.language ?? null;
  return {
    images,
    ecartees,
    entree: {
      plan: {
        intention: brief.intent,
        dureeSecondes: brief.seconds,
        dureeEffectiveSecondes: Math.round(dureeEffectiveSecondes(brief.seconds) * 1000) / 1000,
        tempsFort: brief.creativity === "extreme",
        liaison: ctx.liaison,
        ...(brief.shots != null ? { shots: brief.shots } : {}),
      },
      images: gardees.map((x, i) => ({ picture: i + 1, role: x.a.role, reference: x.a.note ?? "" })),
      repliques: brief.dialogue.map((d) => ({ locuteur: d.speaker ?? "voix off", texte: d.text, langue: d.language, voixOff: d.voiceover })),
      raccord: { precedent: couper(ctx.precedent, false), suivant: couper(ctx.suivant, true), ...(ctx.precedentFilme ? { finDuPrecedentFilme: ctx.precedentFilme } : {}) },
      film: { directionArtistique: ctx.directionArtistique, musique: ctx.musique ?? "N/A", langueDialogues: langue },
    },
  };
}

export const messageChefOperateur = (e: EntreeChefOperateur): string => JSON.stringify(e, null, 2);

const SUBJECT = /<Subject\s*(\d+)>/gi;

/** Checks the skill's output: facts only, never the staging. An empty list = the prompt is acceptable. */
export type AttenduChefOperateur = {
  nbImages: number;
  /** In the order they are said. `locuteur` and `langue` are checked when given. */
  repliques: { texte: string; locuteur?: string; langue?: string }[];
  dureeSecondes: number;
  shots?: number | null;
};

/** The spoken lines of the detailed description, in order: the language tag of each `<d>` and the last `(Sx)` written before it (since the previous line). */
function parolesOrdonnees(description: string): { texte: string; langue: string | null; sx: string | null }[] {
  const out: { texte: string; langue: string | null; sx: string | null }[] = [];
  let depuis = 0;
  for (const m of description.matchAll(/<d>\s*(?:\[([^\]]*)\]\s*)?([\s\S]*?)<\/d>/gi)) {
    const avant = description.slice(depuis, m.index);
    const ids = [...avant.matchAll(/\((S\d+(?:\s*,\s*S\d+)*)\)/g)];
    out.push({ texte: canon(m[2] ?? ""), langue: m[1]?.trim() || null, sx: ids.length ? ids[ids.length - 1]![1]!.replace(/\s+/g, "") : null });
    depuis = (m.index ?? 0) + m[0].length;
  }
  return out;
}

const nbShots = (description: string): number => {
  const tous = [...description.matchAll(/\[Shot\s+(\d+)/g)].map((m) => Number(m[1]));
  const premier = tous.indexOf(1);
  return premier < 0 ? tous.length : tous.length - premier;
};

export function verifierChefOperateur(sortie: SortieChefOperateur, attendu: AttenduChefOperateur): string[] {
  const p: string[] = [];
  const s = sortie?.sections;
  for (const nom of ORDRE_SECTIONS) if (typeof s?.[nom] !== "string") p.push(`la section « ${nom} » manque`);
  if (p.length) return p;
  for (const nom of ["subject_definitions", "summary", "detailed_description"] as const) if (!s[nom].trim()) p.push(`la section « ${nom} » est vide`);
  if (s.summary.trim() && !/^\s*\[[^\]]*reference generation[^\]]*\]/i.test(s.summary)) p.push("le résumé ne commence pas par « [reference generation] »");

  const enSections = ORDRE_SECTIONS.map((nom) => ({ section: nom, contenu: s[nom] }));
  const refs = Array.from({ length: attendu.nbImages }, (_, i) => ({ type: "picture" as const, slot: i + 1 }));
  const { labelsOrphelins, refsNonCitees } = verifierCoherenceRefs(enSections, refs);
  for (const l of labelsOrphelins) p.push(`<${l.replace(":", " ")}> est cité mais aucune image ne porte ce numéro (images : 1 à ${attendu.nbImages})`);
  for (const l of refsNonCitees) p.push(`<${l.replace(":", " ")}> est envoyée mais jamais citée`);

  const definis = new Set([...s.subject_definitions.matchAll(SUBJECT)].map((m) => Number(m[1])));
  const utilises = new Set(ORDRE_SECTIONS.flatMap((nom) => [...s[nom].matchAll(SUBJECT)].map((m) => Number(m[1]))));
  for (const n of [...utilises].sort((a, b) => a - b)) if (!definis.has(n)) p.push(`<Subject ${n}> est utilisé sans être défini dans subject_definitions`);

  const attendues = attendu.repliques.map((r) => canon(r.texte));
  const presentes = parolesDesSections(s);
  for (const t of new Set(attendues)) {
    const voulu = attendues.filter((x) => x === t).length;
    const n = presentes.filter((x) => x === t).length;
    if (n !== voulu) p.push(n === 0 ? `la réplique « ${t} » n'est pas reprise mot pour mot dans un bloc <d>` : `la réplique « ${t} » est dite ${n} fois au lieu de ${voulu}`);
  }
  for (const t of new Set(presentes)) if (!attendues.includes(t)) p.push(`la parole « ${t} » n'est pas dans les répliques du plan`);

  // When the words are right: their order, their language tag, and one stable (Sx) per speaker (Codex review, 2026-12-11).
  const dites = parolesOrdonnees(s.detailed_description);
  if (p.length === 0 && dites.length === attendu.repliques.length) {
    if (dites.some((d, i) => d.texte !== attendues[i])) p.push(`les répliques ne sont pas dites dans l'ordre du plan (${attendues.map((t) => `« ${t} »`).join(", ")})`);
    else {
      const idParLocuteur = new Map<string, string>();
      dites.forEach((d, i) => {
        const r = attendu.repliques[i]!;
        if (!d.langue) p.push(`la réplique « ${d.texte} » n'a pas de balise de langue [${r.langue ?? "Language"}]`);
        else if (r.langue && d.langue.toLowerCase() !== r.langue.toLowerCase()) p.push(`la réplique « ${d.texte} » est balisée [${d.langue}] au lieu de [${r.langue}]`);
        if (!r.locuteur) return;
        if (!d.sx) p.push(`la réplique « ${d.texte} » n'a pas d'identifiant de locuteur (Sx) avant elle (write the speaker's ID right after her label, before the words: <Subject N> (S1) says, <d>[Language] …</d>)`);
        else if (idParLocuteur.has(r.locuteur) && idParLocuteur.get(r.locuteur) !== d.sx) p.push(`${r.locuteur} change d'identifiant (${idParLocuteur.get(r.locuteur)} puis ${d.sx})`);
        else idParLocuteur.set(r.locuteur, d.sx);
      });
      const parId = new Map<string, string>();
      for (const [loc, id] of idParLocuteur) {
        if (parId.has(id)) p.push(`${parId.get(id)} et ${loc} partagent le même identifiant (${id})`);
        else parId.set(id, loc);
      }
    }
  }

  for (const pb of controlerStructure(enSections, attendu.dureeSecondes)) p.push(pb.message);
  if (attendu.shots != null && s.detailed_description.trim()) {
    const n = nbShots(s.detailed_description);
    if (n !== attendu.shots) p.push(`le plan doit avoir ${attendu.shots} shot${attendu.shots > 1 ? "s" : ""} (réglage de l'auteur), le prompt en a ${n}`);
  }
  return p;
}

/** The sections as written to the sheet: trimmed; outside the spoken lines, a straight quote is kept only for text shown on screen (H3 letters it), the others become chevrons. */
export function sectionsPropres(s: SectionsPrompt): SectionsPrompt {
  return Object.fromEntries(ORDRE_SECTIONS.map((nom) => [nom, guillemetsSaufTexteAffiche((s[nom] ?? "").trim())])) as SectionsPrompt;
}

/** The message of a second attempt: the same input, plus the defects of the first answer. */
export function messageAvecDefauts(e: EntreeChefOperateur, defauts: string[]): string {
  return [messageChefOperateur(e), "PROBLEMS TO FIX (your previous answer was rejected; keep your staging, fix only these):", ...defauts.map((d) => `- ${d}`)].join("\n\n");
}
