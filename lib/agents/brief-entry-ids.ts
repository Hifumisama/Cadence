import { slugifyCode } from "../assets/assetCode";

/** Identity of the brief's entries (ADR 0003, `.scratch/identifiants/`): every entry of `personnages`, `lieux` and `elements` carries an `id`
 * (uuid) set by the CODE, never by a model, and kept for life (a renamed entry keeps its id). An asset stores the id of the entry it comes
 * from (`assets.brief_entree_id`): the link no longer goes through a name. Pure (no database); usable on the client side too. */

export const BRIEF_ENTRY_SECTIONS = ["personnages", "lieux", "elements"] as const;
export type BriefEntrySection = (typeof BRIEF_ENTRY_SECTIONS)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isEntryId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

const newId = (): string => globalThis.crypto.randomUUID();

const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const nameKey = (v: unknown): string => slugifyCode(typeof v === "string" ? v : "");
const LINK_WORDS = new Set(["le", "la", "les", "l", "un", "une", "des", "de", "du", "d", "et"]);
const words = (v: unknown): string[] => nameKey(v).split("_").filter((w) => w.length >= 3 && !LINK_WORDS.has(w));

/** The section of the brief an asset type's entry lives in (`null`: this type has no brief entry). */
export function sectionOfAssetType(type: string): BriefEntrySection | null {
  if (type === "personnage") return "personnages";
  if (type === "decor") return "lieux";
  if (type === "prop" || type === "vfx") return "elements";
  return null;
}

/** One section's entries with an id each. An entry that already carries a (valid, not yet seen) id keeps it. An entry without one (a section
 * rewritten by a model, a draft rebuilt from the notes sheet, a form that dropped it) takes back the id of the entry it rewrites in `previous`:
 * same position and same name, then same name anywhere, then same position with a name sharing a word (« Naya — Braise Noire » → « Naya »).
 * Otherwise a new id. Each previous id is given once. */
function sectionWithIds(next: unknown[], previous: unknown[]): unknown[] {
  const prev = previous.map(record).filter((p) => isEntryId(p.id));
  const used = new Set<string>();
  const out = next.map((e) => {
    const r = record(e);
    if (!e || typeof e !== "object" || Array.isArray(e)) return { entry: e, id: null as string | null };
    const id = isEntryId(r.id) && !used.has(r.id) ? r.id : null;
    if (id) used.add(id);
    return { entry: e, id };
  });
  const take = (i: number, p: Record<string, unknown> | undefined) => {
    if (!p || used.has(p.id as string)) return false;
    used.add(p.id as string);
    out[i]!.id = p.id as string;
    return true;
  };
  const free = (i: number) => out[i]!.id === null && typeof out[i]!.entry === "object" && out[i]!.entry !== null;
  const prevAt = (i: number) => {
    const p = record(previous[i]);
    return isEntryId(p.id) ? p : undefined;
  };
  // 1. Same position, same name.
  out.forEach((o, i) => {
    const p = prevAt(i);
    if (free(i) && p && nameKey(p.nom) && nameKey(p.nom) === nameKey(record(o.entry).nom)) take(i, p);
  });
  // 2. Same name, anywhere.
  out.forEach((o, i) => {
    const k = nameKey(record(o.entry).nom);
    if (free(i) && k) take(i, prev.find((p) => !used.has(p.id as string) && nameKey(p.nom) === k));
  });
  // 3. Same position, a name sharing a meaningful word (a rename that keeps the proper name).
  out.forEach((o, i) => {
    const p = prevAt(i);
    if (!free(i) || !p || used.has(p.id as string)) return;
    const mine = new Set(words(record(o.entry).nom));
    if (words(p.nom).some((w) => mine.has(w))) take(i, p);
  });
  return out.map((o) => {
    if (!o.entry || typeof o.entry !== "object" || Array.isArray(o.entry)) return o.entry;
    const r = o.entry as Record<string, unknown>;
    const id = o.id ?? newId();
    return r.id === id ? r : { ...r, id };
  });
}

/** The brief content with an id on every entry of `personnages`, `lieux`, `elements` (see `sectionWithIds`); `previous`: the stored content it
 * replaces, whose ids the rewritten entries take back. Every write of `briefs.contenu` goes through here. A copy; the rest is untouched. */
export function withEntryIds<T>(contenu: T, previous?: unknown): T {
  if (!contenu || typeof contenu !== "object" || Array.isArray(contenu)) return contenu;
  const c = contenu as Record<string, unknown>;
  const before = record(previous);
  let copy: Record<string, unknown> | null = null;
  for (const section of BRIEF_ENTRY_SECTIONS) {
    const list = c[section];
    if (!Array.isArray(list)) continue;
    const withIds = sectionWithIds(list, Array.isArray(before[section]) ? (before[section] as unknown[]) : []);
    if (withIds.every((e, i) => e === list[i])) continue;
    copy ??= { ...c };
    copy[section] = withIds;
  }
  return (copy ?? contenu) as T;
}

/** A section's value with the ids of `previous` (same rules): for a manual edit or a proposal that writes ONE section. */
export function sectionWithEntryIds(section: string, value: unknown, previous: unknown): unknown {
  if (!(BRIEF_ENTRY_SECTIONS as readonly string[]).includes(section) || !Array.isArray(value)) return value;
  return sectionWithIds(value, Array.isArray(previous) ? previous : []);
}

export type BriefEntryRef = { type: string; briefEntreeId: string | null | undefined };

/** THE way to find an asset's brief entry: by the id the asset keeps (`assets.brief_entree_id`), in the section of its type. Null without a link
 * (an asset created by hand, a state, a power) or when the entry has left the brief. Never by a name. Pure. */
export function findBriefEntry(contenu: unknown, asset: BriefEntryRef): { section: BriefEntrySection; index: number; entree: Record<string, unknown> } | null {
  const section = sectionOfAssetType(asset.type);
  if (!section || !isEntryId(asset.briefEntreeId)) return null;
  const list = record(contenu)[section];
  if (!Array.isArray(list)) return null;
  const index = list.findIndex((e) => record(e).id === asset.briefEntreeId);
  return index < 0 ? null : { section, index, entree: record(list[index]) };
}

/** A copy without the entries' ids, recursively: what a model reads never carries them (noise, and a model must not write them). Only an `id`
 * holding a uuid next to a `nom` is dropped: the brief's entries, nothing else. Use as a `JSON.stringify` replacer (`llmJson`) or on a value. */
export function withoutEntryIds<T>(value: T): T {
  if (Array.isArray(value)) return value.map(withoutEntryIds) as T;
  if (!value || typeof value !== "object") return value;
  const o = value as Record<string, unknown>;
  const drop = isEntryId(o.id) && typeof o.nom === "string";
  return Object.fromEntries(Object.entries(o).filter(([k]) => !(drop && k === "id")).map(([k, v]) => [k, withoutEntryIds(v)])) as T;
}

/** `JSON.stringify` for a model's input: the brief entries' ids are left out (`withoutEntryIds`). */
export function llmJson(value: unknown, space?: number): string {
  return JSON.stringify(withoutEntryIds(value), null, space);
}
