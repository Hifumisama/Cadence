import { construireCode, libelleCourt, slugifyCode } from "../assets/assetCode";
import { BRIEF_ENTRY_SECTIONS, isEntryId, sectionOfAssetType } from "./brief-entry-ids";
import { shortSuffix } from "./registry";
import { ressemblant } from "./similar-codes";

/** Attaching the assets that have no brief entry yet (`assets.brief_entree_id` null) to the entry they were made from: once, when the entry gets
 * its id (the migration of 2026-12-16, a draft brief written after the interview's mini sheets created their assets, an entry added to the brief
 * for an asset made by hand). The rules are those of the old name matching, applied ONE time and stored: same code as the registry builds from
 * the entry's name, then (objects and effects) a code sharing its words, then the asset's label equal to the entry's short name. A tie or nothing
 * leaves the asset unattached: listed, never guessed. Pure. */

export type AssetToAttach = { id: number; code: string; type: string; label: string | null; deriveDeId: number | null; briefEntreeId: string | null };

type Entry = { id: string; type: string; nom: string };

/** The brief's entries that can carry an asset, with the asset type they give (an element: its nature). */
function entriesOf(contenu: unknown): Entry[] {
  const c = (contenu && typeof contenu === "object" ? contenu : {}) as Record<string, unknown>;
  const out: Entry[] = [];
  for (const section of BRIEF_ENTRY_SECTIONS) {
    const list = Array.isArray(c[section]) ? (c[section] as Record<string, unknown>[]) : [];
    for (const e of list) {
      if (!e || typeof e !== "object" || !isEntryId(e.id) || typeof e.nom !== "string") continue;
      const type = section === "personnages" ? "personnage" : section === "lieux" ? "decor" : e.nature === "prop" || e.nature === "vfx" ? e.nature : null;
      if (type) out.push({ id: e.id, type, nom: e.nom });
    }
  }
  return out;
}

/** The registry's suffix of a name: without a leading article for an element, cut between words (`candidatsRegistre`). */
function registrySuffix(nom: string, type: string): string {
  const name = type === "prop" || type === "vfx" ? nom.trim().replace(/^(?:(?:le|la|les|un|une|des)\s+|l['’])/i, "") : nom;
  return shortSuffix(slugifyCode(name));
}

/** The codes an entry's asset may bear: the registry's (short suffix, no article) and the plain one (`construireCode(type, nom)`). */
function codesOf(e: Entry): Set<string> {
  const codes = new Set<string>();
  if (slugifyCode(e.nom)) codes.add(construireCode(e.type, e.nom));
  const s = registrySuffix(e.nom, e.type);
  if (s) codes.add(construireCode(e.type, s));
  return codes;
}

const sameLabel = (label: string | null, e: Entry): boolean => {
  const l = slugifyCode(label ?? "");
  return !!l && l === slugifyCode(libelleCourt(e.nom, e.type));
};

/** The links to store, asset id → entry id. Entries already held by an asset are not given again; each rule, in order, links only what it
 * matches one to one (two assets for an entry, or two entries for an asset: neither is linked by that rule). A state (`deriveDeId`) is only
 * linked by its exact code (`CHAR_x_agee` never is: no entry builds it). */
export function linksToStore(contenu: unknown, assets: AssetToAttach[]): Map<number, string> {
  const entries = entriesOf(contenu);
  const held = new Set(assets.flatMap((a) => (isEntryId(a.briefEntreeId) && entries.some((e) => e.id === a.briefEntreeId) ? [a.briefEntreeId] : [])));
  const links = new Map<number, string>();
  const open = () => assets.filter((a) => !isEntryId(a.briefEntreeId) && !links.has(a.id) && sectionOfAssetType(a.type));
  const free = (a: AssetToAttach) => entries.filter((e) => e.type === a.type && !held.has(e.id));

  const rule = (pool: AssetToAttach[], match: (a: AssetToAttach, candidates: Entry[]) => Entry[]) => {
    const found = pool.map((a) => ({ a, m: match(a, free(a)) })).filter((x) => x.m.length === 1);
    const claims = new Map<string, number>();
    for (const x of found) claims.set(x.m[0]!.id, (claims.get(x.m[0]!.id) ?? 0) + 1);
    for (const x of found) {
      if (claims.get(x.m[0]!.id) !== 1) continue;
      links.set(x.a.id, x.m[0]!.id);
      held.add(x.m[0]!.id);
    }
  };

  rule(open(), (a, c) => c.filter((e) => codesOf(e).has(a.code)));
  const masters = () => open().filter((a) => a.deriveDeId == null);
  rule(masters().filter((a) => a.type === "prop" || a.type === "vfx"), (a, c) => {
    const suffix = a.code.includes("_") ? a.code.slice(a.code.indexOf("_") + 1) : a.code;
    const codes = c.map((e) => ({ code: construireCode(e.type, registrySuffix(e.nom, e.type)), type: e.type, e }));
    const close = ressemblant(a.type, suffix, codes);
    return close ? codes.filter((x) => x.code === close).map((x) => x.e) : [];
  });
  rule(masters(), (a, c) => c.filter((e) => sameLabel(a.label, e)));
  return links;
}
