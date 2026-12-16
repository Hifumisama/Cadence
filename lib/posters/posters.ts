import { construireCode } from "../assets/assetCode";

/** Presentation posters (image of a project or an episode) — pure rules, no database or disk.
 *
 * A poster is generated with the SAME mechanism as an asset image (ComfyUI queue, candidates, « Utiliser » (use)), so it
 * relies on an asset of its own type, `affiche`. This asset is an implementation detail: it never appears in
 * the registry, does not count in the totals and is never shown to the agent (see `horsAffiches`, lib/assets/assets-visible.ts).
 * When a candidate is adopted, its image becomes the poster of the project or episode (`posterFichier`). By default the title
 * is not in the image: it is overlaid on display (components/ui/Poster.tsx); it can also be written by the model
 * (title line of the prompt) and the poster file then carries the suffix `-titre` (lib/posters/poster.ts). */

export const TYPE_AFFICHE = "affiche";

/** What a poster dresses: the project (the film) or its episode. */
export type CibleAffiche = "projects" | "episodes";

const LETTRE: Record<CibleAffiche, string> = { projects: "P", episodes: "E" };

/** Code of the poster asset: one per project, per episode. */
export function codeAffiche(cible: CibleAffiche, id: number): string {
  return `AFFICHE_${LETTRE[cible]}${id}`;
}

/** Finds what a poster code designates, or null if it is not one. */
export function cibleDeCodeAffiche(code: string): { cible: CibleAffiche; id: number } | null {
  const m = /^AFFICHE_([PE])(\d+)$/.exec(code);
  if (!m) return null;
  return { cible: m[1] === "P" ? "projects" : "episodes", id: Number(m[2]) };
}

/** Format and resolution proposed by default: all posters (project, episode) are 2:3, like the cards.
 * Editable in the generation window. */
export function formatAfficheParDefaut(): { aspect: "2:3"; megapixels: number } {
  return { aspect: "2:3", megapixels: 1.3 };
}

const LIGNE_SANS_TEXTE = "No text, no lettering, no logo, no watermark.";
/** The two lines of the lettering, as the code writes them (lib/posters/composition.ts). */
const DEBUT_ACCROCHE = "At the very top, an elegant tagline";
const DEBUT_TITRE = "In the lower third, a large cinematic title";
const FIN_CREDITS = "A discreet traditional theatrical movie credit block completes the bottom of the poster.";
const LETTRAGE_PAR_DEFAUT = "in large lettering integrated into the composition";
/** Title line of the prompts written before 2026-12-09: still read, rewritten in the current form. */
const ANCIEN_TITRE = "Title lettering:";

const sansGuillemets = (s: string): string => s.replace(/["“”]/g, "'").replace(/\s+/g, " ").trim();

/** The tagline line, or "" without a tagline. */
export function ligneAccroche(accroche: string): string {
  const texte = sansGuillemets(accroche);
  return texte ? `${DEBUT_ACCROCHE} in refined white italic serif: "${texte}"` : "";
}

/** The title line: the exact title, the emphasised word monumental on its own line, then the treatment and the credit block. */
export function ligneTitre(titre: string, lettrage?: string | null, motFort?: string | null): string {
  const nom = sansGuillemets(titre) || "Untitled";
  const mot = sansGuillemets(motFort ?? "");
  const echappe = mot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const trouve = mot ? new RegExp(`(?<![\\p{L}\\p{N}])${echappe}(?![\\p{L}\\p{N}])`, "iu").exec(nom) : null;
  const avant = trouve ? nom.slice(0, trouve.index).trim() : "";
  const apres = trouve ? nom.slice(trouve.index + trouve[0].length).trim() : "";
  const lignes = trouve ? [avant ? `"${avant}"` : "", `a monumental "${trouve[0]}"`, apres ? `"${apres}"` : ""].filter(Boolean) : [`"${nom}"`];
  const compte = lignes.length === 3 ? " in three lines" : lignes.length === 2 ? " in two lines" : "";
  const traitement = (lettrage ?? "").replace(/\s+/g, " ").replace(/^[\s,;:.]+|[\s,;:.]+$/g, "") || LETTRAGE_PAR_DEFAUT;
  return `${DEBUT_TITRE}${compte}, ${lignes.join(" above ")}, ${traitement}. ${FIN_CREDITS}`;
}

/** Is the title requested in the image? True when the prompt carries the title line. The prompt is the
 * authority (that of the candidate being adopted): no setting to store separately. */
export function titreDansPrompt(prompt: string): boolean {
  return prompt.includes(ANCIEN_TITRE) || prompt.split("\n").some((l) => l.startsWith(DEBUT_TITRE));
}

/** What a title line says besides the title: the treatment and the emphasised word. */
function lettrageDe(prompt: string): { lettrage: string; motFort: string } | null {
  for (const ligne of prompt.split("\n")) {
    if (ligne.startsWith(DEBUT_TITRE)) {
      const lettrage = ligne
        .replace(FIN_CREDITS, "")
        .replace(new RegExp(`^${DEBUT_TITRE}(?: in (?:two|three) lines)?, (?:(?:a monumental )?"[^"]*"(?: above )?)+`), "");
      return { lettrage, motFort: /a monumental "([^"]*)"/.exec(ligne)?.[1] ?? "" };
    }
    const i = ligne.indexOf(ANCIEN_TITRE);
    if (i < 0) continue;
    const lettrage = (/^Title lettering:\s*["“][^"“”]*["”](.*)$/.exec(ligne.slice(i))?.[1] ?? "")
      .replace(/\bNo (?:logo, no )?watermark\.?/gi, "")
      .replace(/^[\s,;:.—-]+/, "")
      .replace(/^(?:written )?once\b/i, "")
      .replace(/^\s*as the film['’]s title logo\b/i, "")
      .replace(/^\s*in large elegant lettering integrated into the composition\b/i, "")
      .replace(/^[\s,;:.—-]+|[\s,;:.]+$/g, "");
    if (lettrage) return { lettrage, motFort: "" };
  }
  return null;
}

/** Adds or removes the lettering of a prompt (tagline, title, credit block): active → the « sans texte » (no text) line is replaced by
 * the lettering; inactive → the reverse. The title is always the code's, word for word; the tagline and the title treatment are kept
 * from the prompt, or else from `memoire` (an earlier prompt of the same poster). The rest of the prompt is not touched. */
export function avecTitreDansImage(prompt: string, titre: string, actif: boolean, memoire = ""): string {
  const accrocheDe = (p: string) => p.split("\n").find((l) => l.startsWith(DEBUT_ACCROCHE));
  // A prompt that speaks of the tagline itself (a retouch changing it) does not get the earlier one back.
  const accroche = accrocheDe(prompt) ?? (/tagline/i.test(prompt) ? undefined : accrocheDe(memoire));
  const ancien = lettrageDe(prompt) ?? lettrageDe(memoire);
  const lignes = prompt
    .split("\n")
    .filter((l) => !l.startsWith(DEBUT_ACCROCHE) && !l.startsWith(DEBUT_TITRE))
    .map((l) => {
      // The old title sentence may be stuck at the end of a paragraph (AF-03).
      const i = l.indexOf(ANCIEN_TITRE);
      return { texte: i >= 0 ? l.slice(0, i) : l, coupee: i >= 0 };
    })
    .filter((l) => !(l.coupee && l.texte.trim() === "") && !/^\s*No text/i.test(l.texte))
    .map((l) => l.texte.trimEnd());
  while (lignes.length > 0 && lignes[lignes.length - 1] === "") lignes.pop();
  if (actif) lignes.push(...(accroche ? [accroche] : []), ligneTitre(titre, ancien?.lettrage, ancien?.motFort));
  else lignes.push(LIGNE_SANS_TEXTE);
  return lignes.join("\n");
}

/** The proposed prompt: a template filled with what the project knows about itself. The style clause is not included (the
 * workflow adds it separately). No label (« Story: ») nor quoted title outside the « title in the image » case:
 * the model would draw the words it is given. The summary is in French, so only the agent (skill `concept-artist`, `affiche` variant)
 * writes a real prompt; this template is only the starting point. */
export function promptAffiche(entree: { cible: CibleAffiche; titre: string; resume?: string | null; genreTon?: string | null; titreDansImage?: boolean }): string {
  const resume = (entree.resume ?? "").trim().replace(/\s+/g, " ");
  const ton = (entree.genreTon ?? "").trim().replace(/[.\s]+$/, "");
  const lignes = [
    `Cinematic poster key art${ton ? `, ${ton} mood` : ""}.`,
    ...(resume ? [`The scene: ${resume}`] : []),
    "Vertical poster composition, one strong focal subject, atmospheric lighting.",
  ];
  return avecTitreDansImage(lignes.join("\n"), entree.titre, entree.titreDansImage === true);
}

function normaliser(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** At most this many characters on a poster, each with its sheet as a reference. */
const MAX_PERSONNAGES_AFFICHE = 3;

/** The characters of a poster, in the brief's order (it says which ones count): each is the registry asset that keeps its entry's id
 * (ADR 0003), or else the one that bears its code, or else its name in the code or the description (a list given by name, poster-clap). Without any match, the first character asset that has an image: better a known face than none. */
export function personnagesAffiche<A extends { code: string; description: string; aImage: boolean; briefEntreeId?: string | null }>(
  personnagesBrief: { id?: string; nom: string }[],
  personnagesRegistre: A[],
): { nom: string | null; asset: A }[] {
  const pris = new Set<A>();
  const retenus: { nom: string | null; asset: A }[] = [];
  for (const p of personnagesBrief) {
    if (retenus.length === MAX_PERSONNAGES_AFFICHE) break;
    const mots = normaliser(p.nom).split(/[^a-z0-9]+/).filter((m) => m.length >= 3);
    if (mots.length === 0) continue;
    const libres = personnagesRegistre.filter((a) => !pris.has(a));
    const code = normaliser(construireCode("personnage", p.nom));
    const trouve =
      (p.id ? libres.find((a) => a.briefEntreeId === p.id) : undefined) ??
      libres.find((a) => normaliser(a.code) === code) ??
      libres.find((a) => {
        const texte = normaliser(`${a.code} ${a.description}`);
        return mots.some((m) => texte.includes(m));
      });
    if (!trouve) continue;
    pris.add(trouve);
    retenus.push({ nom: p.nom, asset: trouve });
  }
  if (retenus.length > 0) return retenus;
  const repli = personnagesRegistre.find((a) => a.aImage) ?? personnagesRegistre[0];
  return repli ? [{ nom: null, asset: repli }] : [];
}
