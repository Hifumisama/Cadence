/** P5 (refonte des fondations): the directing vision of a film (02-architecture-cible.md §3.3: dramaturgy, one line per scene, frame; not
 * the prose). The découpage receives its choices, scene by scene.
 *
 * Checks: `contrat` (blocking): one entry per scene received, same titles, same order, since the code hands each scene its own entry;
 * `pratique` (signal): much longer than asked. */

import { registerMission } from "../mission";
import { sameName } from "../world";

export type VisionInput = {
  cadre: { style: string; langue: string; musique: string | null };
  film: { titre: string; propos: string };
  scenes: { titre: string; fonction: string; resume: string; ambiance: string; dureeSecondes: number; notesAuteur?: string }[];
};
export type VisionOutput = { partiPris: string; fils: string[]; scenes: { titre: string; rythme: string; camera: string; son: string }[] };

const MAX_WORDS = 300;

export function checkVision(output: unknown, input: unknown): { blocking: string[]; signals: string[] } {
  const o = output as VisionOutput;
  const expected = (input as VisionInput).scenes.map((s) => sameName(s.titre));
  const written = (o.scenes ?? []).map((s) => sameName(s.titre));
  const blocking = expected.join("\u0000") === written.join("\u0000") ? [] : [`une-entree-par-scene : attendu « ${expected.join(" », « ")} », écrit « ${written.join(" », « ")} »`];
  const words = [o.partiPris, ...(o.fils ?? []), ...(o.scenes ?? []).flatMap((s) => [s.rythme, s.camera, s.son])].join(" ").split(/\s+/).filter(Boolean).length;
  return { blocking, signals: words > MAX_WORDS ? [`longueur : ${words} mots (demandé : environ 200)`] : [] };
}

registerMission({ skill: "vision-realisation", label: "Vision de réalisation (P5)", check: checkVision });
