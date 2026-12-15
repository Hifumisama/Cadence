/** The moments of the film's sequence, as the clips and scenes carry them. Pure and import-free on purpose: client components read it.
 *
 * A clip stores the TEXT of its moment (`plans.moment`), never its number: nothing becomes false if the sequence changes, and the number shown is the
 * moment's position in the brief. The writing skills answer with a number, which the code turns into the text. */

const STRONG_MARK = /\s*\(temps fort\)/gi;

/** A moment as stored and shown: without the strong-moment mark. */
export const cleanMoment = (text: string): string => text.replace(STRONG_MARK, "").trim();

const key = (text: string): string =>
  cleanMoment(text)
    .normalize("NFC")
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\s+/g, " ")
    .replace(/[\s.…;,!]+$/, "");

/** The 1-based position of a moment in the brief, or null if the brief no longer has it. */
export function momentNumber(text: string, briefMoments: readonly string[]): number | null {
  const i = briefMoments.findIndex((m) => key(m) === key(text));
  return i === -1 ? null : i + 1;
}

/** The moments a writing task was given, in the order its numbers refer to: the scene's own (`scenariste-scene`), otherwise the brief's. Each takes the
 * brief's wording when it matches (a treatment may retype a moment). */
export function writingMoments(input: unknown): string[] {
  const e = (input ?? {}) as { scene?: { moments?: unknown } | null; briefExtrait?: { moments?: unknown } | null };
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const brief = list(e.briefExtrait?.moments).map(cleanMoment);
  if (!e.scene) return brief;
  return list(e.scene.moments).map((m) => {
    const n = momentNumber(m, brief);
    return n === null ? cleanMoment(m) : brief[n - 1]!;
  });
}

/** The number, among the moments a writing task was given (`writingMoments`), of the one the author marked as the film's strong moment
 * (« … (temps fort) » in the brief); null when none is marked. The mark is read on the raw moments, `writingMoments` strips it. */
export function markedMomentNumber(input: unknown): number | null {
  const e = (input ?? {}) as { scene?: { moments?: unknown } | null; briefExtrait?: { moments?: unknown } | null };
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const marked = (m: string) => /\(temps fort\)/i.test(m);
  const brief = list(e.briefExtrait?.moments);
  if (!e.scene) {
    const i = brief.findIndex(marked);
    return i === -1 ? null : i + 1;
  }
  const i = list(e.scene.moments).findIndex((m) => {
    if (marked(m)) return true;
    const n = momentNumber(m, brief);
    return n !== null && marked(brief[n - 1]!);
  });
  return i === -1 ? null : i + 1;
}

export type MomentGroup<P> =
  /** No moment to speak of (an older film): the clips as they are. */
  | { kind: "flat"; plans: P[] }
  /** Clips added by hand: attached to no moment. */
  | { kind: "added"; plans: P[] }
  /** `continued`: the scene already showed this moment, before something else. */
  | { kind: "moment"; text: string; number: number | null; continued: boolean; plans: P[] };

/** A scene's clips, cut into consecutive groups of the same moment. `filmHasMoments` false: one flat group. */
export function groupByMoment<P extends { moment: string | null }>(plans: P[], briefMoments: readonly string[], filmHasMoments: boolean): MomentGroup<P>[] {
  if (!filmHasMoments) return plans.length ? [{ kind: "flat", plans }] : [];
  const groups: MomentGroup<P>[] = [];
  const seen = new Set<string>();
  let current: string | null = null;
  for (const plan of plans) {
    const k = plan.moment ? key(plan.moment) : "";
    if (k !== current) {
      current = k;
      if (!plan.moment) groups.push({ kind: "added", plans: [] });
      else {
        const text = cleanMoment(plan.moment);
        groups.push({ kind: "moment", text, number: momentNumber(text, briefMoments), continued: seen.has(k), plans: [] });
        seen.add(k);
      }
    }
    groups[groups.length - 1]!.plans.push(plan);
  }
  return groups;
}

/** The moments a scene already shows, in the brief's order: where a clip added by hand can be attached. */
export function sceneMoments(plans: readonly { moment: string | null }[], briefMoments: readonly string[]): { number: number; text: string }[] {
  const numbers = new Set(plans.flatMap((p) => (p.moment ? [momentNumber(p.moment, briefMoments) ?? 0] : [])));
  numbers.delete(0);
  return [...numbers].sort((a, b) => a - b).map((number) => ({ number, text: cleanMoment(briefMoments[number - 1]!) }));
}

type Setting = { lieu: string | null; momentJournee: string | null };

/** « EXT. POTAGER, NUIT », or null when the scene says neither. */
export function sceneHeading({ lieu, momentJournee }: Setting): string | null {
  const parts = [lieu, momentJournee].map((v) => v?.trim()).filter(Boolean);
  return parts.length ? parts.join(", ").toUpperCase() : null;
}

/** Why this is a new scene, compared with the one before: the end of « Nouvelle scène : … ». Null when nothing can be said (first scene, missing data,
 * same place at the same time of day). */
export function newSceneReason(previous: Setting | null | undefined, current: Setting): string | null {
  const same = (a: string, b: string) => key(a) === key(b);
  const before = { lieu: previous?.lieu?.trim(), time: previous?.momentJournee?.trim() };
  const now = { lieu: current.lieu?.trim(), time: current.momentJournee?.trim() };
  const place = before.lieu && now.lieu && !same(before.lieu, now.lieu) ? now.lieu : null;
  const time = before.time && now.time && !same(before.time, now.time) ? now.time.toLowerCase() : null;
  if (place && time) return `on change de lieu (${place}) et de moment de la journée (${time}).`;
  if (place) return `on change de lieu (${place}).`;
  if (time) return `le moment de la journée change (${time})${before.lieu && now.lieu ? ", au même endroit" : ""}.`;
  return null;
}
