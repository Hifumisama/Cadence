/** The canonical description of a character or a set is rewritten from its sheet once the author has validated it (2026-12-09): the image is
 * what the film uses, the description is the text that goes with it in every video prompt, and the sheet's studies add traits the brief never
 * said. A task attached to the project, without a conversation, like the prompt of a sheet (sheet-prompt.ts). PURE rules; the reads and
 * writes are in sheet-description-db.ts. */

/** `agent_runs.but` (varchar(12)). */
export const BUT_DESCRIPTION = "decrit-asset";
export const SKILL_DESCRIPTION = "description-planche";

/** Only the assets that are drawn as a reference sheet. */
const TYPES_DECRITS = new Set(["personnage", "decor"]);

export type AssetADecrire = {
  id: number;
  code: string;
  type: string;
  description: string | null;
  fichier: string | null;
  fichierAt: Date | null;
  valide: boolean;
};

/** What the task was given (`agent_runs.options`). `empreinte` names the image: a new image (or the same one validated again) is a new fingerprint
 * only when the file changes, so a description the author then corrects by hand is never rewritten by a second validation. */
export type OptionsDescription = { assetId: number; code: string; empreinte: string; description: string };

export type RunDescription = { statut: string; options: unknown };

const options = (r: RunDescription): Partial<OptionsDescription> => (r.options ?? {}) as Partial<OptionsDescription>;

/** The image's identity: its file name and the date it was written. */
export function empreinteImage(a: Pick<AssetADecrire, "fichier" | "fichierAt">): string {
  return `${a.fichier ?? ""}@${a.fichierAt?.getTime() ?? 0}`;
}

/** Whether a task must be posted: a validated sheet with a description to correct, not yet described for this image. */
export function descriptionALancer(asset: AssetADecrire, dernier: RunDescription | null): boolean {
  if (!asset.valide || !asset.fichier || !TYPES_DECRITS.has(asset.type)) return false;
  if (!asset.description?.trim()) return false;
  if (!dernier || options(dernier).empreinte !== empreinteImage(asset)) return true;
  return dernier.statut === "echoue" || dernier.statut === "annulee";
}

/** The result is written only if nothing has moved since the task was posted: same image, still validated, description untouched. */
export function descriptionEcrivable(asset: AssetADecrire | null, o: Partial<OptionsDescription>): boolean {
  return !!asset && asset.valide && !!asset.fichier && empreinteImage(asset) === o.empreinte && (asset.description ?? "") === o.description;
}

export type SortieDescription = { description: string; changements: string[] };

/** The text to store, or null when there is nothing to write (empty, or identical to what is there). */
export function descriptionAEcrire(sortie: { description?: unknown }, actuelle: string | null): string | null {
  const texte = typeof sortie.description === "string" ? sortie.description.trim() : "";
  if (!texte || texte === (actuelle ?? "").trim()) return null;
  return texte;
}
