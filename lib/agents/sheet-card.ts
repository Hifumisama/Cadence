/** The `carteFiche` field of a screenwriter's turn, checked (contract: lib/agents/visual-sheet.ts). A small local model strays: a gender or a
 * colour role badly written, a missing hex value, too many powers. What can be repaired is; a card with nothing usable is dropped (null) and
 * the message stays text only. Pure. */

import { colorName } from "./color-names";
import {
  CHARACTER_SHAPES,
  DAY_MOMENTS,
  MAX_PALETTE,
  MAX_POWERS,
  MAX_VARIANTS,
  PALETTE_ROLES,
  PLACE_SHAPES,
  sheetKey,
  type CharacterShape,
  type PaletteRole,
  type PlaceShape,
  type SheetCard,
  type SheetColor,
  type SheetDecision,
  type SheetNature,
  type SheetPiece,
  type SheetTarget,
  type SheetVariant,
} from "./visual-sheet";

const MAX_NAME = 60;
const MAX_TEXT = 240;
const MAX_PIECES = 6;
const MAX_ACCESSORIES = 5;

/** The swatch of a colour the model named without a usable hex value: the NAME is what the image prompt reads, the author adjusts the swatch. */
const DEFAULT_HEX: Record<PaletteRole, string> = {
  principale: "#4a5568",
  secondaire: "#a0a4ad",
  accent: "#c9a24b",
  cheveux: "#4a2e20",
  peau: "#c99a76",
  corps: "#8a6a4a",
  yeux: "#f0b35a",
  tenue: "#46566e",
  ciel: "#7d9cc0",
  formes: "#55606e",
  sol: "#6b5a45",
  lumiere: "#f0c878",
};

const ROLE_SYNONYMS: Record<string, PaletteRole> = {
  principal: "principale",
  primaire: "principale",
  dominante: "principale",
  secondary: "secondaire",
  accents: "accent",
  accessoire: "accent",
  accessoires: "accent",
  details: "accent",
  detail: "accent",
  chevelure: "cheveux",
  carnation: "peau",
  pelage: "corps",
  plumage: "corps",
  plumes: "corps",
  ecailles: "corps",
  fourrure: "corps",
  oeil: "yeux",
  regard: "yeux",
  vetement: "tenue",
  vetements: "tenue",
  costume: "tenue",
  fond: "ciel",
  forme: "formes",
  "grandes formes": "formes",
  terre: "sol",
  halo: "lumiere",
  astre: "lumiere",
};

/** A role the model took from another nature, brought back to the nearest one of this nature. */
const NATURE_ROLES: Record<SheetNature, Partial<Record<PaletteRole, PaletteRole>>> = {
  humanoide: { tenue: "principale", corps: "peau", yeux: "accent" },
  creature: { principale: "corps", peau: "corps" },
  lieu: { principale: "formes", secondaire: "formes" },
};

const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const bare = (t: string): string => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/œ/g, "oe").trim();

/** Words the model writes to say « nothing ». */
const NOTHING = /^(aucune?|aucun accessoire|aucun pouvoir|rien|neant|non|n\/a|sans objet|-+)\.?$/;

const text = (v: unknown, max = MAX_TEXT): string => {
  const raw = Array.isArray(v) ? v.filter((x) => typeof x === "string").join(", ") : typeof v === "number" ? String(v) : typeof v === "string" ? v : "";
  const t = raw.replace(/\s+/g, " ").trim();
  return NOTHING.test(bare(t)) ? "" : t.slice(0, max).trimEnd();
};

const list = (v: unknown, max: number): string[] => {
  const items = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,;]/) : [];
  return [...new Set(items.map((x) => text(x, 120)).filter(Boolean))].slice(0, max);
};

function readTarget(raw: unknown, variants: Record<string, unknown>[]): SheetTarget {
  const t = bare(text(raw));
  if (/lieu|decor/.test(t)) return "lieu";
  if (/perso|creature|animal/.test(t)) return "personnage";
  return variants.some((v) => bare(text(v.nature)) === "lieu") ? "lieu" : "personnage";
}

function readNature(target: SheetTarget, v: Record<string, unknown>): SheetNature {
  if (target === "lieu") return "lieu";
  const n = bare(text(v.nature));
  if (/creat|anim|bete/.test(n)) return "creature";
  if (/human/.test(n)) return "humanoide";
  return text(v.espece) || text(v.corps) || text(v.revetement) ? "creature" : "humanoide";
}

function readGender(raw: unknown): string {
  const g = bare(text(raw));
  if (/^(f$|femme|femin|female|fille|elle)/.test(g)) return "Femme";
  if (/^(h$|m$|homme|mascul|male|garcon|il$)/.test(g)) return "Homme";
  return "Autre";
}

function readRole(raw: unknown, nature: SheetNature): PaletteRole | null {
  const t = bare(text(raw));
  const roles: readonly PaletteRole[] = PALETTE_ROLES[nature];
  const known = (Object.values(PALETTE_ROLES).flat() as PaletteRole[]).find((r) => r === t) ?? ROLE_SYNONYMS[t];
  if (!known) return null;
  if (roles.includes(known)) return known;
  const near = NATURE_ROLES[nature][known];
  return near && roles.includes(near) ? near : null;
}

function readHex(raw: unknown): string | null {
  const h = (typeof raw === "string" ? raw : "").trim().toLowerCase().replace(/^#/, "");
  if (/^[0-9a-f]{6}$/.test(h)) return `#${h}`;
  return /^[0-9a-f]{3}$/.test(h) ? `#${[...h].map((c) => c + c).join("")}` : null;
}

/** One colour per role, the model's names kept. `validated`: the palette of the sheet being retouched; a colour whose name did not change
 * keeps its validated swatch (the model never sees hex values), and a role the model left out keeps its validated colour. */
function readPalette(raw: unknown, nature: SheetNature, validated: readonly SheetColor[] = []): SheetColor[] {
  const res: SheetColor[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    const o = record(x);
    const role = readRole(o.role, nature);
    if (!role || res.some((c) => c.role === role)) continue;
    const hex = readHex(o.hex);
    const name = text(o.nom, 40) || (hex ? colorName(hex) : "");
    if (!name) continue;
    const before = validated.find((c) => c.role === role);
    const unchanged = before && bare(before.nom) === bare(name);
    res.push({ role, nom: name, hex: unchanged ? before.hex : (hex ?? DEFAULT_HEX[role]) });
  }
  for (const c of validated) if (!res.some((x) => x.role === c.role)) res.push(c);
  const order: readonly PaletteRole[] = PALETTE_ROLES[nature];
  return res.slice(0, MAX_PALETTE).sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role));
}

function readPieces(raw: unknown): SheetPiece[] {
  return (Array.isArray(raw) ? raw : [])
    .map((x): SheetPiece | null => {
      const o = typeof x === "string" ? { piece: x } : record(x);
      const piece = text((o as { piece?: unknown }).piece, 120);
      if (!piece) return null;
      const role = /^(sec|acc)/.test(bare(text((o as { role?: unknown }).role))) ? "secondaire" : "principale";
      return { piece, role };
    })
    .filter((p): p is SheetPiece => p !== null)
    .slice(0, MAX_PIECES);
}

const shape = <T extends string>(raw: unknown, shapes: readonly T[]): T | undefined => shapes.find((s) => s === bare(text(raw)));

function readMoment(raw: unknown): (typeof DAY_MOMENTS)[number] {
  const m = bare(text(raw));
  if (/nuit|minuit/.test(m)) return "nuit";
  if (/crepus|soir|couchant/.test(m)) return "crepuscule";
  if (/aube|aurore|matin|lever/.test(m)) return "aube";
  return "jour";
}

/** One variant, or null when it holds too little to be drawn. `base`: the validated sheet it retouches (what the model leaves out stays). */
function readVariant(raw: Record<string, unknown>, target: SheetTarget, cardName: string, base?: SheetVariant): SheetVariant | null {
  const nature = readNature(target, base && !text(raw.nature) ? { ...raw, nature: base.nature } : raw);
  const kept = base && base.nature === nature ? base : undefined;
  const given = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined && v !== null));
  const v: Record<string, unknown> = kept ? { ...kept, ...given } : given;
  const nom = text(v.nom, MAX_NAME) || cardName;
  const palette = readPalette(raw.palette, nature, kept?.palette);
  if (!nom || !palette.length) return null;
  const resume = text(v.resume);

  if (nature === "lieu") {
    const description = text(v.description, 600);
    if (!description) return null;
    const weather = bare(text(v.meteo));
    const meteo = /pluie|orage|averse/.test(weather) ? "pluie" : /brum|brouillard/.test(weather) ? "brume" : undefined;
    const repere = shape<PlaceShape>(v.repere, PLACE_SHAPES);
    return { nature, resume, nom, description, lumiere: text(v.lumiere), matieres: text(v.matieres), moment: readMoment(v.moment), ...(meteo ? { meteo } : {}), palette, ...(repere ? { repere } : {}) };
  }

  const outfit = { ...record(kept && "tenue" in kept ? kept.tenue : undefined), ...record(v.tenue) };
  const repere = shape<CharacterShape>(v.repere, CHARACTER_SHAPES);
  const common = {
    resume,
    nom,
    tenue: { pieces: readPieces(outfit.pieces), matieres: text(outfit.matieres) },
    accessoires: list(v.accessoires, MAX_ACCESSORIES),
    signe: text(v.signe),
    pouvoirs: list(v.pouvoirs, MAX_POWERS),
    palette,
    ...(repere ? { repere } : {}),
  };
  if (nature === "creature") {
    const body = { espece: text(v.espece), taille: text(v.taille), corps: text(v.corps), revetement: text(v.revetement), tete: text(v.tete) };
    if (!(body.espece || body.corps) || Object.values(body).filter(Boolean).length < 2) return null;
    return { nature, ...common, ...body };
  }
  const look = { age: text(v.age, 60), silhouette: text(v.silhouette), visage: text(v.visage), cheveux: text(v.cheveux) };
  if (Object.values(look).filter(Boolean).length + (common.tenue.pieces.length ? 1 : 0) < 2) return null;
  return { nature, ...common, ...look, genre: readGender(v.genre) };
}

type Validated = Extract<SheetDecision, { etat: "validee" }>;

/** The validated sheet a name designates: the name the sheet was proposed under, or the one the author gave it. */
const validatedSheet = (decisions: readonly SheetDecision[], target: SheetTarget, name: string): Validated | undefined =>
  decisions.filter((d): d is Validated => d.etat === "validee").find((d) => [d.nom, d.valeurs.nom].some((n) => sheetKey(target, n) === sheetKey(target, name)) && d.cible === target);

/** The card of a turn, or null when it cannot be shown. A card with a SINGLE variant of an already validated sheet is a retouch: it is read
 * over the validated values and keeps the sheet's name. The model counts `conseillee` from 1; the card stores the index in `variantes`. */
export function normaliseSheetCard(raw: unknown, decisions: readonly SheetDecision[] = []): SheetCard | null {
  const o = record(raw);
  const rawVariants = (Array.isArray(o.variantes) ? o.variantes : o.variantes ? [o.variantes] : []).map(record);
  if (!rawVariants.length) return null;
  const cible = readTarget(o.cible, rawVariants);
  const givenName = text(o.nom, MAX_NAME) || text(rawVariants[0]!.nom, MAX_NAME);
  if (!givenName) return null;
  const retouched = rawVariants.length === 1 ? validatedSheet(decisions, cible, givenName) : undefined;
  const nom = retouched?.nom ?? givenName;

  const read = rawVariants.map((v, i) => ({ i, variant: readVariant(v, cible, nom, retouched?.valeurs) })).filter((x): x is { i: number; variant: SheetVariant } => x.variant !== null);
  const kept = read.slice(0, MAX_VARIANTS);
  if (!kept.length) return null;
  const advised = kept.findIndex((x) => x.i === Number(o.conseillee) - 1);
  const raison = text(o.raison);
  return {
    cible,
    nom,
    variantes: kept.map((x) => x.variant),
    ...(kept.length > 1 && advised >= 0 ? { conseillee: advised, ...(raison ? { raison } : {}) } : {}),
  };
}
