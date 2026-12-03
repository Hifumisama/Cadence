import { construireCode, PREFIXE_PAR_TYPE, slugifyCode, type TypeAsset } from "./assetCode";

/** The one way to go from a name (of a brief character, a place…) to a registry asset: its label first (the code does not change
 * when a name does, and a name in a non-latin script has no readable code), then its code. Pure. */

export type NamedAsset = { code: string; label?: string | null; type?: string };

/** Case, spaces and latin accents aside (other marks are kept: they tell letters apart in other scripts). */
export const normalizeName = (name: string): string =>
  name.normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

/** Whether the name's code is built on its rank: nothing readable can be made of it (« 美咲 », « Анна 2 »). */
function needsFallback(name: string): boolean {
  const slug = slugifyCode(name);
  return !slug || (!/[a-z]/.test(slug) && /\p{L}/u.test(name));
}

/** The code an asset of this name gets. `rank` (from 1, in the list the name comes from) makes the fallback code (`CHAR_p1`) of a
 * name that gives none; without it such a name keeps whatever its slug gives. "" for an empty name. */
export function assetCodeForName(type: string, name: string, rank?: number): string {
  if (!/[\p{L}\p{N}]/u.test(name)) return "";
  if (rank && needsFallback(name)) return `${PREFIXE_PAR_TYPE[type as TypeAsset] ?? ""}p${rank}`;
  return slugifyCode(name) ? construireCode(type, name) : "";
}

/** The asset this name designates, or null. Among `assets`: the one labelled so (assets of another type are not read by their label),
 * otherwise the one holding the name's code. A fallback code only designates an asset without a label: a labelled one is someone else. */
export function findAssetByName<A extends NamedAsset>(type: string, name: string, assets: readonly A[], rank?: number): A | null {
  const wanted = normalizeName(name);
  if (!wanted) return null;
  const code = assetCodeForName(type, name, rank).toLowerCase();
  const labelled = assets.filter((a) => (a.type === undefined || a.type === type) && normalizeName(a.label ?? "") === wanted);
  if (labelled.length) return labelled.find((a) => a.code.toLowerCase() === code) ?? labelled[0]!;
  if (!code) return null;
  const found = assets.find((a) => a.code.toLowerCase() === code);
  if (!found) return null;
  return rank && needsFallback(name) && found.label?.trim() ? null : found;
}
