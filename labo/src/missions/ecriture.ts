/** P4 (refonte des fondations): the writing of a scene in beats (temps de scène), free prose with a short envelope (02-architecture-cible.md
 * §2.1). The checks, by category:
 * - `contrat` (blocking): names known (places, characters, objects, declared new objects), a speaker is a character and is seen when the
 *   line is « à l'écran », no line in a film without dialogue, the author's lines kept word for word once and in order, every fact to
 *   reveal revealed, no fact to hide revealed, state changes on known names with valid values;
 * - `pratique` (signals): the scene far from its duration, the contradictions of the world found by the code's consolidation (world.ts),
 *   the contradictions the writer names in `alertes`. The consolidation is measured before it decides anything (P4). */

import { registerMission } from "../mission";
import { consolidate, sameName, type Kind, type StateChange } from "../world";
import { linesOf } from "./decoupage";

type Entity = { nom: string; type: Kind; description: string };
type Information = { fait: string; aReveler: boolean };
export type EcritureInput = {
  cadre: { langue: string; style: string; musique: string };
  film: { titre: string; propos: string };
  scene: { titre: string; position: string; fonction: string; resume: string; evenements: string[]; ambiance: string; dureeSecondes: number; texteAuteur?: string; notesAuteur?: string };
  entites: Entity[];
  etatsEntree: { calcules: StateChange[]; narratif: string };
  voisines: { precedente: string; suivante: string };
  informations: Information[];
};
type Line = { locuteur: string; texte: string; langue: string; mode: "ecran" | "voix_off" | "interieure" };
export type Temps = { titre: string; lieu: string; participants: string[]; prose: string; repliques: Line[]; changementsEtat: StateChange[]; revele: string[]; dureeSecondes: number };
export type EcritureOutput = { temps: Temps[]; nouveauxObjets: { nom: string; description: string }[]; etatSortie: string; resume: string; alertes: string[] };

const words = (s: string) => sameName(s).replace(/[«»"“”]/g, "").replace(/[\s.!?…]+$/u, "").trim();

/** Every name the scene may use, with its kind: the entities, then the objects the writer declared. */
export function kindsOf(input: EcritureInput, output: Pick<EcritureOutput, "nouveauxObjets">): Map<string, Kind> {
  const kinds = new Map<string, Kind>(input.entites.map((e) => [sameName(e.nom), e.type]));
  for (const o of output.nouveauxObjets ?? []) if (!kinds.has(sameName(o.nom))) kinds.set(sameName(o.nom), "objet");
  return kinds;
}

export function checkEcriture(output: unknown, input: unknown): { blocking: string[]; signals: string[] } {
  const o = output as EcritureOutput;
  const i = input as EcritureInput;
  const blocking: string[] = [];
  const signals: string[] = [];
  const temps = Array.isArray(o.temps) ? o.temps : [];
  if (temps.length === 0) return { blocking: ["structure : aucun temps"], signals };
  const kinds = kindsOf(i, o);
  const is = (name: string, kind: Kind) => kinds.get(sameName(name)) === kind;
  const silent = /sans dialogue/i.test(i.cadre.langue);

  temps.forEach((t, k) => {
    const n = `temps ${k + 1}`;
    if (!(Number(t.dureeSecondes) > 0)) blocking.push(`duree-d-un-temps : ${n} dure ${t.dureeSecondes} s : chaque temps a une durée à l'écran`);
    if (!is(t.lieu, "lieu")) blocking.push(`noms-connus : ${n}, lieu « ${t.lieu} » inconnu`);
    for (const p of t.participants) if (!is(p, "personnage") && !is(p, "objet")) blocking.push(`noms-connus : ${n}, participant « ${p} » inconnu (un objet nouveau se déclare dans nouveauxObjets)`);
    for (const r of t.repliques) {
      if (silent) blocking.push(`sans-dialogue : ${n}, réplique « ${r.texte.slice(0, 40)} » dans un film sans dialogue`);
      if (!is(r.locuteur, "personnage")) blocking.push(`noms-connus : ${n}, locuteur « ${r.locuteur} » inconnu`);
      else if (r.mode === "ecran" && !t.participants.some((p) => sameName(p) === sameName(r.locuteur))) blocking.push(`locuteur-vu : ${n}, « ${r.locuteur} » parle à l'écran sans être parmi les participants`);
    }
    for (const c of t.changementsEtat) {
      if (!kinds.has(sameName(c.entite))) blocking.push(`noms-connus : ${n}, changement sur « ${c.entite} » inconnu`);
      if (c.attribut === "tenu_par" && sameName(c.valeur) !== "personne" && !is(c.valeur, "personnage")) blocking.push(`etat-valide : ${n}, « ${c.entite} » tenu par « ${c.valeur} », qui n'est pas un personnage`);
      if (c.attribut === "lieu" && !is(c.valeur, "lieu")) blocking.push(`etat-valide : ${n}, « ${c.entite} » déplacé vers « ${c.valeur} », qui n'est pas un lieu`);
    }
  });

  const revealed = temps.flatMap((t) => t.revele.map(words));
  for (const r of revealed) if (!i.informations.some((f) => words(f.fait) === r)) blocking.push(`revelations : « ${r} » n'est pas une information donnée`);
  for (const f of i.informations) {
    const shown = revealed.includes(words(f.fait));
    if (f.aReveler && !shown) blocking.push(`revelations : « ${f.fait} » doit être révélé dans cette scène`);
    if (!f.aReveler && shown) blocking.push(`revelations : « ${f.fait} » doit rester caché dans cette scène`);
  }

  if (i.scene.texteAuteur) {
    const expected = linesOf(i.scene.texteAuteur).map(words);
    const written = temps.flatMap((t) => t.repliques.map((r) => words(r.texte)));
    if (expected.join("\u0000") !== written.join("\u0000")) {
      for (const e of expected) if (!written.includes(e)) blocking.push(`repliques-mot-pour-mot : réplique de l'auteur absente ou modifiée : « ${e} »`);
      for (const w of written) if (!expected.includes(w)) blocking.push(`repliques-mot-pour-mot : réplique ajoutée : « ${w} »`);
      if (expected.length === written.length && expected.every((e) => written.includes(e))) blocking.push("repliques-mot-pour-mot : répliques dans le désordre ou répétées");
    }
  }

  const total = temps.reduce((s, t) => s + (Number(t.dureeSecondes) || 0), 0);
  if (Math.abs(total - i.scene.dureeSecondes) > 0.2 * i.scene.dureeSecondes) signals.push(`duree-de-la-scene : ${Math.round(total)} s pour ${i.scene.dureeSecondes} s visées`);
  for (const c of consolidate(i.etatsEntree.calcules, temps, kinds).contradictions) signals.push(`continuite : ${c}`);
  for (const a of Array.isArray(o.alertes) ? o.alertes : []) signals.push(`scene-contradictoire : ${a}`);
  return { blocking, signals };
}

/** Mechanical corrections, each with a single right answer:
 * - `repliques-sans-guillemets`: a line written with the quotation marks of the screenplay around it loses them (the same defect as in the
 *   découpage, P2);
 * - `tenu-par-inverse`: « a character is held by an object » means that the character holds the object: the two names are swapped;
 * - `objet-range`: « an object is held by an object » (a brush slipped into a bag) is no change: it stays with whoever carries it.
 * Source of the last two: the three resends of the writing of 264, night of 2026-11-30, all of them on a bag. Pure. */
export function repairEcriture(output: unknown, input?: unknown): { output: unknown; repairs: string[] } {
  const o = output as EcritureOutput;
  if (!Array.isArray(o?.temps)) return { output, repairs: [] };
  const repairs = new Set<string>();
  const kinds = input ? kindsOf(input as EcritureInput, o) : new Map<string, Kind>();
  const kind = (name: string) => kinds.get(sameName(name));
  const temps = o.temps.map((t) => ({
    ...t,
    repliques: (t.repliques ?? []).map((r) => {
      const texte = r.texte.replace(/^\s*[«"“]\s*([\s\S]*?)\s*[»"”]\s*$/u, "$1");
      if (texte !== r.texte) repairs.add("repliques-sans-guillemets");
      return { ...r, texte };
    }),
    changementsEtat: (t.changementsEtat ?? []).flatMap((c) => {
      if (c.attribut !== "tenu_par" || kind(c.valeur) !== "objet") return [c];
      if (kind(c.entite) === "personnage") {
        repairs.add("tenu-par-inverse");
        return [{ entite: c.valeur, attribut: c.attribut, valeur: c.entite }];
      }
      if (kind(c.entite) !== "objet") return [c];
      repairs.add("objet-range");
      return [];
    }),
  }));
  return repairs.size ? { output: { ...o, temps }, repairs: [...repairs] } : { output, repairs: [] };
}

registerMission({ skill: "ecriture-scene", label: "Écriture de scène à enveloppe (P4)", check: checkEcriture, repair: repairEcriture });
