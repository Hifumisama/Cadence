import { lireReplique } from "../clips/dialogue-line";
import { VOIX_OFF_DU_LOCUTEUR, trouverPersonnage } from "../h3ir/brief";

/** « Au film » (ticket 05): for each clip of the episode, whether a character is on screen, only heard (voice-over) or absent. PURE: the reads
 * are in appearances-db.ts. */

export type PresenceAuPlan = "ecran" | "voix_off" | "absente";

export type PlanDeLEpisode = { planId: number; uuid: string; episodeId: number; position: number; titre: string; description: string | null };

export type CasePlan = {
  planId: number;
  uuid: string;
  episodeId: number;
  /** Rank in the episode, from 1. */
  position: number;
  titre: string;
  presence: PresenceAuPlan;
  /** On screen AND heard in voice-over in the same clip. */
  aussiVoixOff: boolean;
  /** The character's lines in the clip, as written (« … »), or "". */
  replique: string;
  /** The reference lines that cite the asset in this clip (to unlink it), empty when it does not. */
  refIds: number[];
  /** The last render is older than the asset's image. */
  perime: boolean;
};

/** On screen: the clip cites the asset (`plan_refs`). Voice-over: a line `Nom (voix off)`, or any line of a character whose brief says the voice is
 * a voice-over (`codesEnVoixOff`). Absent: neither. */
export function calculerAuFilm(
  plans: readonly PlanDeLEpisode[],
  refs: readonly { planId: number; refId: number }[],
  personnage: { code: string; label?: string | null },
  enVoixOff: boolean,
  perimes: ReadonlySet<number>,
): CasePlan[] {
  return plans.map((p) => {
    const refIds = refs.filter((r) => r.planId === p.planId).map((r) => r.refId);
    const lignes: { texte: string; horsChamp: boolean }[] = [];
    for (const ligne of (p.description ?? "").replace(/\r\n?/g, "\n").split("\n")) {
      const r = lireReplique(ligne);
      if (!r) continue;
      const horsChamp = VOIX_OFF_DU_LOCUTEUR.exec(r.nom.trim());
      if (!trouverPersonnage(horsChamp ? horsChamp[1]! : r.nom, [personnage])) continue;
      if (r.texte.trim()) lignes.push({ texte: r.texte.trim(), horsChamp: !!horsChamp || enVoixOff });
    }
    const voixOff = lignes.some((l) => l.horsChamp);
    const ecran = refIds.length > 0;
    return {
      planId: p.planId,
      uuid: p.uuid,
      episodeId: p.episodeId,
      position: p.position,
      titre: p.titre,
      presence: ecran ? "ecran" : voixOff ? "voix_off" : "absente",
      aussiVoixOff: ecran && voixOff,
      replique: lignes.map((l) => `« ${l.texte} »`).join(" "),
      refIds,
      perime: perimes.has(p.planId),
    };
  });
}
