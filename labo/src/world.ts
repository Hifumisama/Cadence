/** P4 (refonte des fondations): the consolidation of the world, in code (02-architecture-cible.md §2.1, computed states). No simulation:
 * only simple facts (who holds an object, where it lies, an outfit, an injury, an object's state), replayed in story order from the
 * envelopes of the beats, and the contradictions the code can be sure of:
 * - an object seen in a beat while it lies in another place (source: P2, 264-s1, a bag put down on the beach then held in the forest);
 * - an object seen while held by someone absent from the beat;
 * - an object given to someone absent from the beat.
 * Names are compared the way a reader would (case, apostrophes, spaces). Pure. */

export type Kind = "personnage" | "lieu" | "objet";
export type StateChange = { entite: string; attribut: string; valeur: string };
export type Beat = { lieu: string; participants: string[]; changementsEtat: StateChange[] };

export const sameName = (s: string) => s.normalize("NFC").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

const NOBODY = "personne";

/** The world after the beats, from an entry state, and the contradictions met on the way (`where` names each beat). */
export function consolidate(entry: StateChange[], beats: Beat[], kinds: Map<string, Kind>, where: (k: number) => string = (k) => `temps ${k + 1}`): { state: StateChange[]; contradictions: string[] } {
  const state = new Map<string, Map<string, string>>();
  const display = new Map<string, string>();
  const set = (e: string, a: string, v: string | null) => {
    const key = sameName(e);
    if (!display.has(key)) display.set(key, e);
    const own = state.get(key) ?? new Map<string, string>();
    if (v === null) own.delete(a);
    else own.set(a, v);
    state.set(key, own);
  };
  const get = (e: string, a: string) => state.get(sameName(e))?.get(a);
  const kind = (e: string) => kinds.get(sameName(e));
  for (const c of entry) set(c.entite, c.attribut, c.valeur);

  const contradictions: string[] = [];
  beats.forEach((b, k) => {
    const present = new Set(b.participants.map(sameName));
    for (const p of b.participants) {
      if (kind(p) !== "objet") continue;
      const holder = get(p, "tenu_par");
      const lies = get(p, "lieu");
      if (holder && sameName(holder) !== NOBODY) {
        if (!present.has(sameName(holder))) contradictions.push(`${where(k)} : « ${p} » est vu, mais il est tenu par « ${holder} », absent`);
      } else if (lies && sameName(lies) !== sameName(b.lieu)) {
        contradictions.push(`${where(k)} : « ${p} » est vu à « ${b.lieu} », mais il a été laissé à « ${lies} »`);
      }
      // An object never put down nor moved has no place: carried from the start, or part of the set, it may be seen anywhere (P4, 2026-11-30:
      // placing it where it was first seen flagged a bag held all along, a hatch seen from the roof, clocks seen from the street).
    }
    for (const c of b.changementsEtat) {
      if (c.attribut === "tenu_par") {
        if (sameName(c.valeur) === NOBODY) {
          set(c.entite, "tenu_par", null);
          set(c.entite, "lieu", b.lieu);
        } else {
          if (!present.has(sameName(c.valeur))) contradictions.push(`${where(k)} : « ${c.entite} » passe à « ${c.valeur} », absent du temps`);
          set(c.entite, "tenu_par", c.valeur);
          set(c.entite, "lieu", null);
        }
      } else if (c.attribut === "lieu" && kind(c.entite) === "objet") {
        set(c.entite, "tenu_par", null);
        set(c.entite, "lieu", c.valeur);
      } else set(c.entite, c.attribut, c.valeur);
    }
    // A character is where the beat happens.
    for (const p of b.participants) if (kind(p) === "personnage") set(p, "lieu", b.lieu);
  });

  const out: StateChange[] = [];
  for (const [key, attrs] of state) for (const [a, v] of attrs) out.push({ entite: display.get(key)!, attribut: a, valeur: v });
  return { state: out, contradictions };
}
