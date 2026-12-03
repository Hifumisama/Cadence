import { CAST_SPEC } from "./cast";

/** Contradictions between the fields of a character card (first real run, 2026-12-03: « une tête de moins que sa mère » 3 cm under
 * her, and a recognisable sign still on the jacket the change had replaced). Only what the code can tell for sure. Pure: it sends the
 * model back once, and the screen says the same under the card. */

type Fields = Record<string, string>;

const plain = (s: string): string => s.toLowerCase().replace(/œ/g, "oe").normalize("NFD").replace(/[̀-ͯ]/g, "");
const has = (text: string, word: string): boolean => new RegExp(`(?<![\\p{L}])${word}s?(?![\\p{L}])`, "u").test(plain(text));

/** Things worn or carried on the body, which a field cannot keep citing once the appearance has let them go. */
const WORN = ["veste", "manteau", "pull", "chemise", "robe", "cape", "cagoule", "capuche", "chapeau", "casquette", "echarpe", "chale", "foulard", "gilet", "blouson", "tunique", "armure", "tablier", "jupe", "pantalon", "botte", "bottine", "gant", "lunette", "cravate", "collier", "sac", "ceinture", "masque", "casque", "tresse", "chignon", "barbe", "moustache"];
const WORN_NAMES: Record<string, string> = { echarpe: "écharpe", chale: "châle" };
/** The fields that describe the same body as the appearance. */
const ON_THE_BODY = ["recognisable", "movement"] as const;

const label = (key: string): string => CAST_SPEC.fields.find((f) => f.key === key)!.label;

function leftOvers(fields: Fields, appearanceBefore: string): string[] {
  const gone = WORN.filter((w) => has(appearanceBefore, w) && !has(fields.appearance ?? "", w));
  return ON_THE_BODY.flatMap((key) =>
    gone.filter((w) => has(fields[key] ?? "", w)).map((w) => `« ${label(key)} » cite encore « ${WORN_NAMES[w] ?? w} », que l'apparence ne porte plus.`),
  );
}

/** A height written in metres or centimetres (« 1 m 65 », « 1,65 m », « 45 cm »), in centimetres. */
export function heightOf(size: string): number | null {
  const metres = /(\d+)\s*m(?:\s*(\d{1,2}))?(?![\p{L}\d])/u.exec(size) ?? null;
  const decimal = /(\d+)[.,](\d{1,2})\s*m(?![\p{L}])/u.exec(size);
  if (decimal) return Number(decimal[1]) * 100 + Number(decimal[2]!.padEnd(2, "0"));
  if (metres) return Number(metres[1]) * 100 + Number((metres[2] ?? "0").padEnd(2, "0"));
  const centimetres = /(\d+)\s*cm(?![\p{L}])/u.exec(size);
  return centimetres ? Number(centimetres[1]) : null;
}

/** A head is about 20 cm: under this difference, « une tête de plus » is not true. */
const HEAD_MIN_CM = 12;

/** Who « sa mère » or « Maya » is: the card of that name, or the only other card whose role starts with that word. */
function designated(words: string, others: readonly Fields[]): Fields | null {
  const wanted = plain(words).replace(/^(sa|son|ses|le|la|les|l['’])\s*/, "").split(/[^\p{L}\p{N}]+/u)[0] ?? "";
  if (!wanted) return null;
  const byName = others.filter((o) => plain(o.name ?? "") === wanted);
  if (byName.length === 1) return byName[0]!;
  const byRole = others.filter((o) => new RegExp(`^(le |la |l['’])?${wanted}(?![\\p{L}])`, "u").test(plain(o.role ?? "").trim()));
  return byRole.length === 1 ? byRole[0]! : null;
}

function heightContradiction(fields: Fields, others: readonly Fields[]): string[] {
  const size = fields.size ?? "";
  const said = /une t[êe]te (de plus|de moins) qu[e'’]\s*([^,;.()]+)/iu.exec(size);
  if (!said) return [];
  const other = designated(said[2]!, others);
  const mine = heightOf(size.slice(0, said.index));
  const theirs = other ? heightOf(other.size ?? "") : null;
  if (!other || mine == null || theirs == null) return [];
  const difference = said[1]!.toLowerCase() === "de plus" ? mine - theirs : theirs - mine;
  return difference >= HEAD_MIN_CM ? [] : [`« ${label("size")} » dit « ${said[0].trim()} », mais ${mine} cm contre ${theirs} cm pour ${other.name?.trim() || "l'autre personnage"}.`];
}

/** `others`: the other cards of the cast. `appearanceBefore`: the appearance of the version before, when there is one. */
export function cardFindings(fields: Fields, others: readonly Fields[], appearanceBefore?: string): string[] {
  return [...(appearanceBefore ? leftOvers(fields, appearanceBefore) : []), ...heightContradiction(fields, others)];
}
