import { CHARACTER_SHAPES, DAY_MOMENTS, MAX_PALETTE, MAX_POWERS, PALETTE_ROLES, PLACE_SHAPES, WEATHERS, sheetKey, type SheetColor, type SheetPiece, type SheetTarget, type SheetVariant } from "./visual-sheet";

/** The values of a validated mini sheet: the strict check of what « Valider » sends, the reading of the `visuel` stored on a brief
 * entry, and the protection of the fields a validated sheet wrote. Pure. */

const MAX_PIECES = 8;
const MAX_ACCESSORIES = 8;
const MAX_NAME = 60;
const MAX_LINE = 300;
const MAX_PARAGRAPH = 600;
const HEX = /^#[0-9a-f]{6}$/i;

export type CheckedSheet = { ok: true; values: SheetVariant } | { ok: false; error: string };

class Refused extends Error {}
const refuse = (error: string): never => {
  throw new Refused(error);
};

const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function text(v: unknown, label: string, max = MAX_LINE, required = false): string {
  if (typeof v !== "string") return refuse(`${label} : texte attendu.`);
  const t = v.replace(/\s+/g, " ").trim();
  if (required && !t) return refuse(`${label} : à remplir.`);
  if (t.length > max) return refuse(`${label} : ${max} caractères au plus.`);
  return t;
}

function list(v: unknown, label: string, max: number): unknown[] {
  if (!Array.isArray(v)) return refuse(`${label} : liste attendue.`);
  if (v.length > max) return refuse(`${label} : ${max} au plus.`);
  return v;
}

const lines = (v: unknown, label: string, max: number): string[] => list(v, label, max).map((x) => text(x, label)).filter(Boolean);

function oneOf<T extends string>(v: unknown, allowed: readonly T[], label: string): T {
  return (allowed as readonly unknown[]).includes(v) ? (v as T) : refuse(`${label} : valeur inconnue.`);
}

function palette(v: unknown, roles: readonly string[]): SheetColor[] {
  const colors = list(v, "Palette", MAX_PALETTE).map((x) => {
    const o = record(x);
    const role = oneOf(o.role, roles, "Palette, rôle") as SheetColor["role"];
    const hex = typeof o.hex === "string" && HEX.test(o.hex.trim()) ? o.hex.trim().toLowerCase() : refuse("Palette : couleur mal écrite.");
    return { role, nom: text(o.nom, "Palette, nom de la couleur", 40, true), hex };
  });
  if (!colors.length) return refuse("Palette : au moins une couleur.");
  if (new Set(colors.map((c) => c.role)).size !== colors.length) return refuse("Palette : une seule couleur par rôle.");
  return colors;
}

function outfit(v: unknown): { pieces: SheetPiece[]; matieres: string } {
  const o = record(v);
  const pieces = list(o.pieces, "Pièces de la tenue", MAX_PIECES).map((x) => ({
    piece: text(record(x).piece, "Pièce de la tenue", MAX_LINE, true),
    role: oneOf(record(x).role, ["principale", "secondaire"] as const, "Pièce de la tenue, couleur"),
  }));
  return { pieces, matieres: text(o.matieres, "Matières de la tenue") };
}

function read(target: SheetTarget, raw: unknown): SheetVariant {
  const o = record(raw);
  const nature = oneOf(o.nature, target === "lieu" ? (["lieu"] as const) : (["humanoide", "creature"] as const), "Nature de la fiche");
  const head = { resume: text(o.resume, "Résumé"), nom: text(o.nom, "Nom", MAX_NAME, true) };
  if (!sheetKey(target, head.nom).split(":")[1]) return refuse("Nom : à remplir.");
  const colors = palette(o.palette, PALETTE_ROLES[nature]);
  if (nature === "lieu") {
    return {
      nature,
      ...head,
      description: text(o.description, "Description", MAX_PARAGRAPH, true),
      lumiere: text(o.lumiere, "Lumière"),
      matieres: text(o.matieres, "Matières"),
      moment: oneOf(o.moment, DAY_MOMENTS, "Moment"),
      ...(o.meteo === undefined ? {} : { meteo: oneOf(o.meteo, WEATHERS, "Météo") }),
      palette: colors,
      ...(o.repere === undefined ? {} : { repere: oneOf(o.repere, PLACE_SHAPES, "Repère") }),
    };
  }
  const character = {
    ...head,
    tenue: outfit(o.tenue),
    accessoires: lines(o.accessoires, "Accessoires", MAX_ACCESSORIES),
    signe: text(o.signe, "Signe distinctif"),
    pouvoirs: lines(o.pouvoirs, "Pouvoirs", MAX_POWERS),
    palette: colors,
    ...(o.repere === undefined ? {} : { repere: oneOf(o.repere, CHARACTER_SHAPES, "Repère") }),
  };
  if (nature === "humanoide") {
    return {
      nature,
      ...character,
      age: text(o.age, "Âge", MAX_LINE, true),
      genre: text(o.genre, "Genre"),
      silhouette: text(o.silhouette, "Silhouette"),
      visage: text(o.visage, "Visage"),
      cheveux: text(o.cheveux, "Cheveux"),
    };
  }
  return {
    nature,
    ...character,
    espece: text(o.espece, "Espèce", MAX_LINE, true),
    taille: text(o.taille, "Taille"),
    corps: text(o.corps, "Corps"),
    revetement: text(o.revetement, "Pelage, plumes, écailles"),
    tete: text(o.tete, "Tête"),
  };
}

/** The strict check of a sheet's values: nothing is truncated or guessed, a value out of bounds is refused with its reason (French).
 * Keys the contract does not know are dropped. */
export function checkSheetValues(target: SheetTarget, raw: unknown): CheckedSheet {
  try {
    return { ok: true, values: read(target, raw) };
  } catch (e) {
    if (e instanceof Refused) return { ok: false, error: e.message };
    throw e;
  }
}

/** The `visuel` of a brief entry, as a full variant (the entry's name, an empty `resume`); null when absent or malformed. */
export function readVisual(target: SheetTarget, entry: unknown): SheetVariant | null {
  const o = record(entry);
  if (!o.visuel) return null;
  const checked = checkSheetValues(target, { ...record(o.visuel), nom: o.nom, resume: "" });
  return checked.ok ? checked.values : null;
}

export const hasVisual = (entry: unknown): boolean => Object.keys(record(record(entry).visuel)).length > 0;

// --- What a validated sheet wrote stays as written ------------------------------------------------------------------------------

export const SHEET_SECTIONS = { personnages: "personnage", lieux: "lieu" } as const satisfies Record<string, SheetTarget>;

/** The brief fields a sheet writes, per section: on the entry itself, then inside its sub-object. */
const COVERED = {
  personnages: { top: ["nom", "age", "apparence", "reconnaissable"], sub: "tenue", fields: ["coupe", "couleurs", "matieres", "accessoires", "signeDistinctif", "pieces", "nuancier"] },
  lieux: { top: ["nom", "description"], sub: "aspect", fields: ["lumiere", "matieres", "palette", "nuancier"] },
} as const;

function restore(target: Record<string, unknown>, source: Record<string, unknown>, keys: readonly string[]): void {
  for (const k of keys) {
    if (k in source) target[k] = source[k];
    else delete target[k];
  }
}

/** `after` with every field the validated sheet of `before` wrote put back; the rest of `after` is kept. Without a validated sheet in
 * `before`, only a `visuel` is taken out: nobody but a validation writes one. */
export function keepSheetFields(section: keyof typeof COVERED, before: unknown, after: unknown): unknown {
  const old = record(before);
  if (!hasVisual(old)) {
    if (!("visuel" in record(after))) return after;
    const { visuel: _written, ...rest } = record(after);
    return rest;
  }
  const { top, sub, fields } = COVERED[section];
  const result = { ...record(after) };
  restore(result, old, [...top, "statut", "visuel"]);
  const inner = { ...record(result[sub]) };
  restore(inner, record(old[sub]), fields);
  if (Object.keys(inner).length) result[sub] = inner;
  else delete result[sub];
  return result;
}

const covered = (section: keyof typeof COVERED, entry: unknown): string => {
  const o = record(entry);
  const { top, sub, fields } = COVERED[section];
  return JSON.stringify([...top.map((k) => o[k] ?? ""), ...fields.map((k) => record(o[sub])[k] ?? "")]);
};

/** A section corrected BY HAND in the brief: an entry whose sheet fields were edited loses its `visuel`, so that what the author just
 * wrote is what gets drawn. Anything that is not a list of characters or places is returned as is. */
export function dropStaleVisuals(section: string, before: unknown, after: unknown): unknown {
  if (!(section in COVERED) || !Array.isArray(after)) return after;
  const key = section as keyof typeof COVERED;
  const old = Array.isArray(before) ? before : [];
  return after.map((entry) => {
    if (!hasVisual(entry)) return entry;
    const previous = old.find((x) => record(x).nom === record(entry).nom);
    if (previous && covered(key, previous) === covered(key, entry)) return entry;
    const { visuel: _stale, ...rest } = record(entry);
    return rest;
  });
}

/** A hand-set list (partial brief) taking over the interview's one: what the author validated on a card is not lost. A validated entry
 * the hand-set list lacks is added; one it holds under the same name keeps the sheet's fields, and what was set by hand besides. */
export function keepValidatedEntries(section: string, interview: unknown, byHand: unknown): unknown {
  if (!(section in COVERED) || !Array.isArray(byHand) || !Array.isArray(interview)) return byHand;
  const key = section as keyof typeof COVERED;
  const target = SHEET_SECTIONS[key];
  const nameOf = (x: unknown) => sheetKey(target, String(record(x).nom ?? ""));
  const result: unknown[] = [...byHand];
  for (const entry of interview.filter(hasVisual)) {
    const i = result.findIndex((x) => nameOf(x) === nameOf(entry));
    if (i < 0) {
      result.push(entry);
      continue;
    }
    const sub = COVERED[key].sub;
    const own = filledFields(record(result[i]));
    const inner = { ...record(record(entry)[sub]), ...filledFields(record(own[sub])) };
    result[i] = keepSheetFields(key, entry, { ...record(entry), ...own, ...(Object.keys(inner).length ? { [sub]: inner } : {}) });
  }
  return result;
}

const filledFields = (o: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== undefined && v !== null));
