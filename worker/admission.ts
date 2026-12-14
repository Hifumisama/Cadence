import { DOMAINE_GENRE, type DomaineGpu } from "../lib/renders/gpu";
import { trierTaches, type TacheEnAttente } from "./scheduler";

/** Who gets the graphics card, decided in ONE place (2026-12-14; Codex review the same day). The card (16 GB) holds either the LLM
 * (Basalt, 13.7 GB) or ComfyUI (images, videos), not both: measured with a render next to four LLM calls, peak 15.8 GB of 16.3, the video
 * slowed down a lot. So the card belongs to ONE domain at a time:
 *
 * - the tasks of the owning domain start up to its capacity (4 LLM calls together, one ComfyUI task);
 * - the other domain waits; the card changes hands when the owner has nothing left to do (nothing ready and nothing running for
 *   `graceMs`, so the second between two tasks of a batch is not taken for an empty queue), or earlier:
 *   - an interactive task (the user is waiting in front of the screen: an interview turn, its notes) waits on the other side;
 *   - the other side has been waiting for more than `tenueMaxMs` (a long batch of videos or of sheets does not starve the rest);
 * - once a change is decided, no new task of the owner starts (« drainage »): the running ones finish, never cut; then the worker
 *   unloads the owner's models (~20 s) and the other domain takes the card.
 *
 * Pure: the worker reads the queues (worker/index.ts), this file decides. */

export type ReglagesAdmission = {
  /** LLM calls at the same time (`LLM_PARALLELE`, the server's `max-running`). */
  capaciteLlm: number;
  /** The owner counts as idle only after this long with nothing ready and nothing running. */
  graceMs: number;
  /** Past this wait of the other side, the owner hands over (after its running tasks). */
  tenueMaxMs: number;
};

export const REGLAGES_PAR_DEFAUT: Omit<ReglagesAdmission, "capaciteLlm"> = { graceMs: 3_000, tenueMaxMs: 10 * 60_000 };

export type EtatAdmission = {
  /** The domain that has the card; null at startup (unknown: the first switch unloads the other side out of caution). */
  proprietaire: DomaineGpu | null;
  enVol: Record<DomaineGpu, number>;
  /** Tasks started since the owner took the card. */
  servis: number;
  /** Since when the owner has had nothing ready and nothing running (last readings). */
  inactifDepuis: number | null;
  /** Since when the other domain has had a ready task, without interruption. */
  autreAttendDepuis: number | null;
};

export type MotifBascule = "demarrage" | "file-vide" | "interactif" | "tenue";

export type Decision =
  | { action: "lancer"; taches: TacheEnAttente[] }
  | { action: "basculer"; vers: DomaineGpu; motif: MotifBascule }
  /** `drainage`: a change is decided, the owner's running tasks are finishing. */
  | { action: "attendre"; drainage: { vers: DomaineGpu; motif: MotifBascule } | null };

export const etatInitial = (): EtatAdmission => ({ proprietaire: null, enVol: { llm: 0, comfyui: 0 }, servis: 0, inactifDepuis: null, autreAttendDepuis: null });

const autre = (d: DomaineGpu): DomaineGpu => (d === "llm" ? "comfyui" : "llm");
const duDomaine = (pret: TacheEnAttente[], d: DomaineGpu) => pret.filter((t) => DOMAINE_GENRE[t.genre] === d);

/** Updates the two clocks from a fresh reading of the ready tasks (to call before `decider`, at each reading). */
export function observer(etat: EtatAdmission, pret: TacheEnAttente[], maintenant: number): EtatAdmission {
  const p = etat.proprietaire;
  if (p == null) return { ...etat, inactifDepuis: null, autreAttendDepuis: null };
  const inactif = duDomaine(pret, p).length === 0 && etat.enVol[p] === 0;
  const autreAttend = duDomaine(pret, autre(p)).length > 0;
  return {
    ...etat,
    inactifDepuis: inactif ? (etat.inactifDepuis ?? maintenant) : null,
    autreAttendDepuis: autreAttend ? (etat.autreAttendDepuis ?? maintenant) : null,
  };
}

/** Why the owner should hand over now, or null. */
function motifDeBascule(etat: EtatAdmission, pret: TacheEnAttente[], maintenant: number, r: ReglagesAdmission): MotifBascule | null {
  const p = etat.proprietaire!;
  const miens = duDomaine(pret, p);
  const siens = duDomaine(pret, autre(p));
  if (siens.length === 0) return null;
  // Someone is waiting in front of the screen on the other side (and not on ours: ours goes first).
  if (siens.some((t) => t.interactif) && !miens.some((t) => t.interactif)) return "interactif";
  // At least one task served since the last switch: a switch back never happens before the new owner has done anything.
  if (etat.autreAttendDepuis != null && maintenant - etat.autreAttendDepuis >= r.tenueMaxMs && etat.servis >= 1) return "tenue";
  if (etat.inactifDepuis != null && maintenant - etat.inactifDepuis >= r.graceMs) return "file-vide";
  return null;
}

/** What to do with the card now. `pret`: the tasks that can start (eligible, server reachable, not already running). */
export function decider(etat: EtatAdmission, pret: TacheEnAttente[], maintenant: number, r: ReglagesAdmission): Decision {
  const p = etat.proprietaire;
  if (p == null) {
    if (etat.enVol.llm + etat.enVol.comfyui > 0) return { action: "attendre", drainage: null };
    const premiere = trierTaches(pret)[0];
    return premiere ? { action: "basculer", vers: DOMAINE_GENRE[premiere.genre], motif: "demarrage" } : { action: "attendre", drainage: null };
  }
  const motif = motifDeBascule(etat, pret, maintenant, r);
  if (motif) {
    const vers = autre(p);
    return etat.enVol[p] === 0 ? { action: "basculer", vers, motif } : { action: "attendre", drainage: { vers, motif } };
  }
  const place = (p === "llm" ? r.capaciteLlm : 1) - etat.enVol[p];
  const miens = duDomaine(pret, p);
  if (place > 0 && miens.length > 0) return { action: "lancer", taches: trierTaches(miens, p).slice(0, place) };
  return { action: "attendre", drainage: null };
}

/** The card has changed hands (the other side was unloaded). */
export function apresBascule(etat: EtatAdmission, vers: DomaineGpu): EtatAdmission {
  return { ...etat, proprietaire: vers, servis: 0, inactifDepuis: null, autreAttendDepuis: null };
}

export function apresLancement(etat: EtatAdmission, t: TacheEnAttente): EtatAdmission {
  const d = DOMAINE_GENRE[t.genre];
  return { ...etat, enVol: { ...etat.enVol, [d]: etat.enVol[d] + 1 }, servis: etat.servis + 1, inactifDepuis: null };
}

export function apresFin(etat: EtatAdmission, t: Pick<TacheEnAttente, "genre">): EtatAdmission {
  const d = DOMAINE_GENRE[t.genre];
  return { ...etat, enVol: { ...etat.enVol, [d]: Math.max(0, etat.enVol[d] - 1) } };
}
