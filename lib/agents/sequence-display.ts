import { estTempsFort, sansMarqueTempsFort } from "./chat-sequence";
import { momentsDeFiche, momentsRequis, type StatutFiche } from "./sheet";
import { traitementDeScene } from "./treatment";

/** The film's moments (interview notes sheet, `moments` section), shaped for the sequence component: numbered, each with an approximate
 * position in the film, and the scenes of the treatment once it exists. Pure.
 *
 * The interview stores the moments as a flat ordered list of sentences, with no times and no acts (the treatment distributes them per scene
 * later). So the time of a moment is an even split of the duration, said to be approximate on screen. */

export type MomentView = {
  /** 1-based rank in the film. */
  number: number;
  /** The moment's sentence, without the strong-moment mark. */
  text: string;
  /** The strong moment the user kept on the sequence card (« (temps fort) » in the sheet). */
  strong: boolean;
  /** Approximate start and end in seconds (even split of the duration); null when the duration is unknown. */
  startSeconds: number | null;
  endSeconds: number | null;
};

export type SequenceView = {
  moments: MomentView[];
  /** Who settled the moments as a whole (the sheet has one status per section, not per moment). */
  status: StatutFiche | "absent";
  /** A discreet French label for that status ("" when absent). */
  statusLabel: string;
  durationSeconds: number | null;
  /** How many moments the duration calls for (0: duration unknown). */
  expected: number;
  /** How many more the duration calls for (0 when enough, or duration unknown). */
  missing: number;
};

const STATUS_LABELS: Record<StatutFiche, string> = {
  fourni: "dits par toi",
  delegue: "laissés au scénariste",
  deduit: "proposés par le scénariste, à valider",
};

const validDuration = (d: unknown): number | null => (typeof d === "number" && Number.isFinite(d) && d > 0 ? d : null);

/** "m:ss" (1:05). */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "≈ 0:20 – 0:30", or "" without times. */
export function timeLabel(m: MomentView): string {
  return m.startSeconds === null || m.endSeconds === null ? "" : `≈ ${formatTime(m.startSeconds)} – ${formatTime(m.endSeconds)}`;
}

export function buildSequence(contenu: Record<string, unknown>, status: StatutFiche | "absent"): SequenceView {
  const texts = momentsDeFiche(contenu);
  const duration = validDuration(contenu.dureeEpisodeSecondes);
  const n = texts.length;
  const moments: MomentView[] = texts.map((text, i) => ({
    number: i + 1,
    text: sansMarqueTempsFort(text),
    strong: estTempsFort(text),
    startSeconds: duration === null ? null : Math.round((i * duration) / n),
    endSeconds: duration === null ? null : Math.round(((i + 1) * duration) / n),
  }));
  return {
    moments,
    status: n === 0 ? "absent" : status,
    statusLabel: n === 0 || status === "absent" ? "" : STATUS_LABELS[status],
    durationSeconds: duration,
    expected: momentsRequis(contenu.dureeEpisodeSecondes),
    missing: Math.max(0, momentsRequis(contenu.dureeEpisodeSecondes) - n),
  };
}

/** A moment as a scene of the treatment carries it; `number` is its rank in the sequence, null when no moment of the sheet says the same. */
type SceneMoment = { number: number | null; text: string; strong: boolean };

export type SceneView = { titre: string; intention: string; dureeSecondes: number; moments: SceneMoment[] };

const bare = (text: string): string =>
  sansMarqueTempsFort(text).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The real cut of the film: the scenes that have a treatment, their moments numbered like the sequence (matched on their wording, case,
 * accents and punctuation aside; each number is used once). */
export function buildScenes(scenes: readonly { titre: string; traitement: unknown }[], moments: readonly MomentView[]): SceneView[] {
  const free = [...moments];
  return scenes.flatMap(({ titre, traitement }) => {
    const t = traitementDeScene(traitement);
    if (!t) return [];
    const own = t.moments.map((raw): SceneMoment => {
      const i = free.findIndex((m) => bare(m.text) === bare(raw));
      const found = i < 0 ? undefined : free.splice(i, 1)[0];
      return found
        ? { number: found.number, text: found.text, strong: found.strong || estTempsFort(raw) }
        : { number: null, text: sansMarqueTempsFort(raw), strong: estTempsFort(raw) };
    });
    return [{ titre, intention: t.intention, dureeSecondes: t.dureeCibleSecondes, moments: own }];
  });
}
