/** P2 (refonte des fondations): the découpage of a scene into shots, and the code's planning of those shots into clips
 * (02-architecture-cible.md §4: several short shots, same place and same moment → one clip; a shot longer than the engine → impossible, the
 * profile of the slice declares no continuation). The translator (P1) then writes each clip.
 *
 * Checks, by category (the same register as the translator):
 * - `contrat`: known identities, closed vocabulary, every line of the scene spoken once word for word and none added;
 * - `materiel`: no shot longer than a clip;
 * - `pratique` (signals): a shot under the readable minimum, a scene far from its duration, a contradiction of the scene named by the
 *   découpage (source: P2, 264-s1, a bag put down then held, repaired by an added gesture the author saw). */

import { registerMission } from "../mission";
import type { TranslatorInput } from "./h3-traducteur";
import { ANGLES, movementType, VALEURS } from "./lexicon";

type Identity = { code: string; nom: string; type: "personnage" | "decor" | "objet"; description: string };
export type DecoupageInput = {
  cadre: { style: string; langue: string; musique: string | null };
  scene: { titre: string; texte: string; ambiance: string; dureeSecondes: number };
  identites: Identity[];
  profil: { clipMaxSecondes: number; clipMinSecondes: number; planMinSecondes: number };
  /** The directing vision of the film and its choices for this scene (P5), when there is one. */
  vision?: { partiPris: string; fils: string[]; scene: { rythme: string; camera: string; son: string } };
};
type Line = { locuteur: string; texte: string; langue: string; mode?: "voix_off" };
type Shot = {
  lieu: string;
  sujets: string[];
  valeur: string;
  angle: string;
  mouvement: string;
  dureeSecondes: number;
  raccord: "continu" | "ellipse";
  action: string;
  son: string;
  repliques: Line[];
};
export type DecoupageOutput = { intention: string; plans: Shot[]; sonGlobal: string; alertes?: string[] };

/** Lines of a written scene: « NAME : « words » » (the corpus's screenplay form). Pure. */
export function linesOf(text: string): string[] {
  return [...text.matchAll(/^[^\n:«]{1,40}:\s*«\s*([\s\S]*?)\s*»/gmu)].map((m) => m[1]!);
}

const norm = (s: string) => s.normalize("NFC").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim().replace(/[\s.!?…]+$/u, "");

export function checkDecoupage(output: unknown, input: unknown): { blocking: string[]; signals: string[] } {
  const o = output as DecoupageOutput;
  const i = input as DecoupageInput;
  const blocking: string[] = [];
  const signals: string[] = [];
  const plans = Array.isArray(o.plans) ? o.plans : [];
  if (plans.length === 0) return { blocking: ["structure : aucun plan"], signals };
  const byCode = new Map(i.identites.map((id) => [id.code, id]));

  plans.forEach((p, k) => {
    const n = `plan ${k + 1}`;
    if (byCode.get(p.lieu)?.type !== "decor") blocking.push(`identites-connues : ${n}, lieu « ${p.lieu} » n'est pas un décor fourni`);
    for (const s of p.sujets ?? []) if (!byCode.has(s)) blocking.push(`identites-connues : ${n}, sujet « ${s} » inconnu`);
    for (const r of p.repliques ?? []) if (byCode.get(r.locuteur)?.type !== "personnage") blocking.push(`identites-connues : ${n}, locuteur « ${r.locuteur} » inconnu`);
    if (!VALEURS.includes(p.valeur)) blocking.push(`vocabulaire-ferme : ${n}, valeur « ${p.valeur} »`);
    if (!ANGLES.includes(p.angle)) blocking.push(`vocabulaire-ferme : ${n}, angle « ${p.angle} »`);
    if (!movementType(p.mouvement ?? "")) blocking.push(`vocabulaire-ferme : ${n}, mouvement « ${p.mouvement} » ne commence pas par un type du lexique`);
    if (!(p.dureeSecondes > 0) || p.dureeSecondes > i.profil.clipMaxSecondes) blocking.push(`plan-dans-un-clip : ${n} dure ${p.dureeSecondes} s (au plus ${i.profil.clipMaxSecondes} s, profil sans continuation)`);
    else if (p.dureeSecondes < i.profil.planMinSecondes) signals.push(`plan-lisible : ${n} dure ${p.dureeSecondes} s (moins de ${i.profil.planMinSecondes} s)`);
  });

  const expected = linesOf(i.scene.texte).map(norm);
  const written = plans.flatMap((p) => (p.repliques ?? []).map((r) => norm(r.texte)));
  if (expected.join("\u0000") !== written.join("\u0000")) {
    for (const e of expected) if (!written.includes(e)) blocking.push(`repliques-mot-pour-mot : réplique absente ou modifiée : « ${e} »`);
    for (const w of written) if (!expected.includes(w)) blocking.push(`repliques-mot-pour-mot : réplique ajoutée : « ${w} »`);
    if (expected.length === written.length && expected.every((e) => written.includes(e))) blocking.push("repliques-mot-pour-mot : répliques dans le désordre ou répétées");
  }

  const total = plans.reduce((s, p) => s + (p.dureeSecondes || 0), 0);
  if (Math.abs(total - i.scene.dureeSecondes) > 0.2 * i.scene.dureeSecondes) signals.push(`duree-de-la-scene : ${total} s pour ${i.scene.dureeSecondes} s visées`);
  for (const a of Array.isArray(o.alertes) ? o.alertes : []) signals.push(`scene-contradictoire : ${a}`);
  return { blocking, signals };
}

/** A clip planned by the code: the shots it holds and what the translator receives. */
export type PlannedClip = { shots: number[]; input: TranslatorInput; codes: string[] };

/** Plans the clips of a scene: a new clip on an ellipse, a change of place, or when the next shot would overflow the clip. A clip shorter
 * than the engine's minimum stretches its last shot (the engine renders at least `clipMinSecondes`); its length is rounded up to the second,
 * the last shot taking the difference. Pure. */
export function planClips(input: DecoupageInput, output: DecoupageOutput): PlannedClip[] {
  const groups: number[][] = [];
  output.plans.forEach((p, k) => {
    const current = groups.at(-1);
    const prev = k > 0 ? output.plans[k - 1]! : null;
    const length = current ? current.reduce((s, j) => s + output.plans[j]!.dureeSecondes, 0) : 0;
    if (!current || !prev || p.raccord === "ellipse" || p.lieu !== prev.lieu || length + p.dureeSecondes > input.profil.clipMaxSecondes) groups.push([k]);
    else current.push(k);
  });
  const byCode = new Map(input.identites.map((id) => [id.code, id]));
  return groups.map((shots) => {
    const plans = shots.map((k) => output.plans[k]!);
    const raw = plans.reduce((s, p) => s + p.dureeSecondes, 0);
    const duree = Math.min(input.profil.clipMaxSecondes, Math.max(input.profil.clipMinSecondes, Math.ceil(raw - 1e-9)));
    // Image numbers: visible characters and objects in order of appearance, then the place(s).
    const codes = [...new Set([...plans.flatMap((p) => [...p.sujets, ...p.repliques.map((r) => r.locuteur)]), ...plans.map((p) => p.lieu)])].filter((c) => byCode.has(c));
    const image = (code: string) => codes.indexOf(code) + 1;
    let t = 0;
    const out = plans.map((p, k) => {
      const debut = Math.round(t * 1000) / 1000;
      t += p.dureeSecondes;
      const fin = k === plans.length - 1 ? duree : Math.round(t * 1000) / 1000;
      return {
        debut,
        fin,
        valeur: p.valeur,
        angle: p.angle,
        mouvement: p.mouvement,
        action: p.action,
        ...(p.son?.trim() ? { son: p.son } : {}),
        repliques: p.repliques.map((r) => ({ locuteur: byCode.get(r.locuteur)?.nom ?? r.locuteur, ...(codes.includes(r.locuteur) ? { sujet: image(r.locuteur) } : {}), langue: r.langue, texte: r.texte, ...(r.mode ? { mode: r.mode } : {}) })),
      };
    });
    return {
      shots,
      codes,
      input: {
        dureeSecondes: duree,
        style: input.cadre.style,
        ambiance: input.scene.ambiance,
        sujets: codes.map((c) => ({ image: image(c), nom: byCode.get(c)!.nom, type: byCode.get(c)!.type, description: byCode.get(c)!.description })),
        plans: out,
        sonGlobal: output.sonGlobal,
        musique: input.cadre.musique,
      },
    };
  });
}

/** Mechanical correction, one right answer: a line written with the screenplay's quotation marks around it (« « Vous saviez. » ») loses
 * them. Observed in the P2 run of 2026-11-30 (cabine-7-s2, avec r2): it cost a resend. Pure. */
export function repairDecoupage(output: unknown): { output: unknown; repairs: string[] } {
  const o = output as DecoupageOutput;
  if (!Array.isArray(o?.plans)) return { output, repairs: [] };
  let changed = false;
  const plans = o.plans.map((p) => ({
    ...p,
    repliques: (p.repliques ?? []).map((r) => {
      const texte = r.texte.replace(/^\s*[«"“]\s*([\s\S]*?)\s*[»"”]\s*$/u, "$1");
      if (texte !== r.texte) changed = true;
      return { ...r, texte };
    }),
  }));
  return changed ? { output: { ...o, plans }, repairs: ["repliques-sans-guillemets"] } : { output, repairs: [] };
}

registerMission({ skill: "decoupage", label: "Découpage de scène (P2)", check: checkDecoupage, repair: repairDecoupage });
