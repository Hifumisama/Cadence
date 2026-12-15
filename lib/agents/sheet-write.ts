import { detailKey, stampDetails, type Fiche } from "./sheet";
import { sansHex } from "./palette";
import { SHEET_SECTIONS } from "./sheet-values";
import { colorOf, isDressed, lightText, lookText, outfitColors, pieceColor, piecesList, placeColors } from "./sheet-text";
import { sheetKey, type CharacterVariant, type PlaceVariant, type SheetTarget, type SheetValidation, type SheetVariant } from "./visual-sheet";

/** The CODE writes a validated mini sheet into the film sheet: the `visuel` of the entry, and the brief's text fields filled from it
 * so that everything downstream keeps reading them. Pure. */

type Item = Record<string, unknown>;
type ValidationHistory = readonly { role: string; validationFiche?: SheetValidation }[];

const record = (v: unknown): Item => (v && typeof v === "object" && !Array.isArray(v) ? (v as Item) : {});
const string = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** The names a validated sheet has left behind (« L'Élève », once validated as « Kaori ») → the name it goes by now. */
function formerNames(history: ValidationHistory, target: SheetTarget): Map<string, string> {
  const names = new Map<string, string>();
  for (const m of history) {
    if (m.role !== "user" || !m.validationFiche || m.validationFiche.cible !== target) continue;
    const before = sheetKey(target, m.validationFiche.nom);
    const now = m.validationFiche.valeurs.nom;
    const after = sheetKey(target, now);
    for (const [k, v] of names) if (sheetKey(target, v) === before) names.set(k, now);
    names.delete(after);
    if (before !== after) names.set(before, now);
  }
  return names;
}

/** The notes' output with the former name of a validated sheet replaced by its current one, so that it does not come back as a second
 * entry. A former name the sheet holds again (another character took it) is left alone. */
export function renameToValidated(output: unknown, history: ValidationHistory, sheet: Fiche): unknown {
  const o = record(output);
  const modifications = { ...record(o.modifications) };
  let details = o.details;
  let changed = false;
  for (const [section, target] of Object.entries(SHEET_SECTIONS)) {
    const held = new Set((Array.isArray(sheet.contenu[section]) ? (sheet.contenu[section] as unknown[]) : []).map((x) => sheetKey(target, string(record(x).nom))));
    const names = new Map([...formerNames(history, target)].filter(([former]) => !held.has(former)));
    if (!names.size) continue;
    const current = (nom: string) => names.get(sheetKey(target, nom));
    const patch = modifications[section];
    if (Array.isArray(patch)) {
      modifications[section] = patch.map((x) => {
        const nom = current(string(record(x).nom));
        if (!nom) return x;
        changed = true;
        return { ...record(x), nom };
      });
    }
    const family = target === "lieu" ? "lieu" : "tenue";
    if (Array.isArray(details)) {
      details = details.map((x) => {
        const key = string(record(x).detail);
        const nom = key.startsWith(`${family}:`) ? current(key.slice(family.length + 1)) : undefined;
        if (!nom) return x;
        changed = true;
        return { ...record(x), detail: `${family}:${nom}` };
      });
    }
  }
  return changed ? { ...o, modifications, ...(details === undefined ? {} : { details }) } : output;
}

/** The stored `visuel`: the variant without its name (the entry's) nor its one-line summary. */
function storedVisual(values: SheetVariant): Item {
  const { nom: _nom, resume: _resume, ...visual } = values;
  return visual;
}

const chart = (values: SheetVariant): Item[] => values.palette.map(({ nom, hex, role }) => ({ nom, hex, role }));

/** The object without its empty strings and empty lists. */
const filled = (o: Item): Item => Object.fromEntries(Object.entries(o).filter(([, v]) => !(v === "" || v === undefined || (Array.isArray(v) && v.length === 0))));

function characterEntry(before: Item, v: CharacterVariant): Item {
  const dressed = isDressed(v);
  const { evolution, statut } = record(before.tenue);
  const tenue = filled({
    coupe: dressed ? sansHex(piecesList(v)) : "",
    couleurs: dressed ? outfitColors(v) : "",
    matieres: dressed ? sansHex(v.tenue.matieres) : "",
    accessoires: sansHex(v.accessoires.join(", ")),
    signeDistinctif: sansHex(v.signe),
    evolution,
    statut,
    pieces: dressed ? v.tenue.pieces.map((p) => filled({ piece: p.piece, couleur: pieceColor(v, p.role) })) : [],
    nuancier: chart(v),
  });
  return {
    ...before,
    nom: v.nom,
    role: string(before.role),
    // The brief requires an age and a look on every character; a creature's sheet has no age field.
    age: v.nature === "humanoide" ? v.age : string(before.age) || "non précisé",
    apparence: lookText(v) || string(before.apparence) || [v.nature === "humanoide" ? v.age : v.espece, colorOf(v.palette, "principale")].filter(Boolean).join(", "),
    reconnaissable: sansHex(v.signe) || string(before.reconnaissable),
    tenue,
    statut: "fourni",
    visuel: storedVisual(v),
  };
}

function placeEntry(before: Item, v: PlaceVariant): Item {
  const { ambiance, statut } = record(before.aspect);
  return {
    ...before,
    nom: v.nom,
    description: sansHex(v.description),
    aspect: filled({ lumiere: lightText(v), matieres: sansHex(v.matieres), palette: placeColors(v), ambiance, statut, nuancier: chart(v) }),
    statut: "fourni",
    visuel: storedVisual(v),
  };
}

export type WrittenSheet = { ok: true; fiche: Fiche } | { ok: false; error: string };

/** The film sheet once `validation` (values already checked) is written into it: the entry of the same name (or of the name the sheet
 * went by) is filled, created when absent, and its section and detail are settled as said by the user. `history`: the conversation
 * before this validation. */
export function writeSheet(fiche: Fiche, validation: SheetValidation, history: ValidationHistory): WrittenSheet {
  const { cible, nom, valeurs } = validation;
  const section = cible === "personnage" ? "personnages" : "lieux";
  const family = cible === "personnage" ? "tenue" : "lieu";
  const list = Array.isArray(fiche.contenu[section]) ? [...(fiche.contenu[section] as unknown[])] : [];
  const find = (name: string) => list.findIndex((x) => sheetKey(cible, string(record(x).nom)) === sheetKey(cible, name));
  let index = find(formerNames(history, cible).get(sheetKey(cible, nom)) ?? nom);
  if (index < 0) index = find(nom);
  const homonym = find(valeurs.nom);
  if (index < 0) index = homonym;
  else if (homonym >= 0 && homonym !== index) return { ok: false, error: `« ${valeurs.nom} » existe déjà dans la fiche du film : choisis un autre nom.` };

  const before = index < 0 ? {} : record(list[index]);
  const entry = valeurs.nature === "lieu" ? placeEntry(before, valeurs) : characterEntry(before, valeurs);
  if (index < 0) list.push(entry);
  else list[index] = entry;

  const details = { ...(fiche.details ?? {}) };
  const keys = new Set([nom, string(before.nom), valeurs.nom].filter(Boolean).map((n) => sheetKey(cible, n)));
  for (const k of Object.keys(details)) if (k.startsWith(`${family}:`) && keys.has(sheetKey(cible, k.slice(family.length + 1)))) delete details[k];
  details[detailKey(family, valeurs.nom)] = "fourni";

  return {
    ok: true,
    fiche: { contenu: stampDetails({ ...fiche.contenu, [section]: list }, details), statuts: { ...fiche.statuts, [section]: "fourni" }, details, ...(fiche.nommes ? { nommes: fiche.nommes } : {}) },
  };
}
