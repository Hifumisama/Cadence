import { LIGNE_REPLIQUE, lireReplique } from "../clips/dialogue-line";
import { libelleAsset, slugifyCode } from "../assets/assetCode";
import { LANGUE_AUTO } from "./engine-language";
import { MAX_REFS_VISUELLES } from "../clips/clip-continuity";
import { SHOT_MIN_FICHE_SECONDES } from "../clips/clip-checks";
import { estCreativite, type Creativite } from "./settings";

/** A clip's Open H3 IR brief (step 1 of the integration plan, docs/PLAN_INTEGRATION_OPEN_H3_IR.md): the Cadence → `BriefIn` mapping, the
 * body of `POST /v1/briefs` of the `open-h3-ir` package. Pure: everything needed is already loaded (lib/h3ir/brief-clip.ts), no database or disk access.
 *
 * The service refuses any unknown key (`extra="forbid"`, 422 `unknown-field`): the brief only carries keys of the contract. The intent is in
 * FRENCH at this step (no LLM); its translation into English will come with the worker's task (step 3), because the package only spots light, framing,
 * palette, clothing, action and prohibitions in English words. */

/** Fixed resolution (decision of 2026-11-02): 0,4 megapixel, whatever the clip's setting. */
const MEGAPIXELS_H3IR = 0.4;


/** The package's ceiling on `shots` (`PINNED_SHOTS_MAX`). Its per-shot floor (`MIN_SHOT_MS` = 1200) is `SHOT_MIN_FICHE_SECONDES` (lib/clips/clip-checks.ts). The package
 * refuses a number of shots that does not fit in the NOMINAL duration (`shots-do-not-fit`, h3ir/compile.py:116): the ceiling is therefore computed on it, not on the effective duration. */
const SHOTS_MAX = 10;

/** The declared role of an image according to the asset's type. Always declared: an omitted role lets the package guess the mode (it may switch to
 * the clip's first frame, I2VA/FL2VA) and turns an audio into background music. A single constant, to adjust after the bench.
 *
 * A visual effect (`vfx`) goes as `style` (2026-11-09): a WEAK reference (`weak_reference`, without `<Subject N>`), because an effect is never
 * reused as is; only its colour, matter and movement pass onto the clip's subjects. TO BE VALIDATED ON THE RENDER BENCH. An effect to reuse as is
 * (a famous attack) does not yet have its own setting: `plan_refs.retention` is only kept for audio (always null for an image, neither written by
 * the sheet nor editable) and `plan_refs.role` is a free label. Meanwhile, typing the asset as `prop` (a visible object, hence `subject`) makes it pass as is. */
export const ROLE_PAR_TYPE: Record<string, "subject" | "environment" | "storyboard" | "style"> = {
  personnage: "subject",
  prop: "subject",
  vfx: "style",
  oth: "subject",
  decor: "environment",
  keyframe: "storyboard",
};

type AssetBrief = { path: string; kind: "image" | "video" | "audio"; role: string; note?: string };
type DialogueBrief = { text: string; language: string; speaker?: string; voiceover: boolean };

/** The request body, in the order one wants to read it. */
export type BriefH3ir = {
  intent: string;
  assets: AssetBrief[];
  seconds: number;
  megapixels: number;
  dialogue: DialogueBrief[];
  shots?: number;
  /** Absent = « balanced », the package's default; `"extreme"` = a temps fort (lib/h3ir/settings.ts). */
  creativity?: Creativite;
  effort: "standard";
  seed?: number;
};

/** A character in the registry. */
export type PersonnageEntree = {
  code: string;
  label: string | null;
};

/** A reference of the clip (`plan_refs`) with its asset. `chemin`: the file as an absolute path, null if it does not exist yet. */
export type ReferenceEntree = {
  type: "picture" | "video" | "audio";
  slot: number;
  code: string;
  label: string | null;
  typeAsset: string;
  description: string | null;
  chemin: string | null;
};

export type EntreeBrief = {
  plan: { description: string; dureeSecondes: number; seed: string | null };
  scene: { titre: string; ambiance: string | null } | null;
  /** Language of the dialogues in the engine's sense (« French »…, « Auto »), see lib/h3ir/dialogue-language.ts. */
  langueDialogues: string;
  /** Codes of the characters whose brief says « voix off » (thoughts): `codesEnVoixOff`, lib/agents/conversion.ts. */
  codesVoixOff: string[];
  personnages: PersonnageEntree[];
  references: ReferenceEntree[];
};

/** `creativity`: `balanced` (the package's default, the key is then not sent) or `extreme` (a temps fort). Resolved BEFORE from the clip (lib/h3ir/settings.ts, `creativiteDuPlan`). */
export type OptionsBrief = { shots?: number | null; creativity?: string | null };

/** Which file sent is which Cadence asset: the compiler's manifest only knows fingerprints, `liens` (with the `fichiers` of the Python bridge,
 * fingerprint → path) gives each reference back its asset (lib/h3ir/conversion.ts). `type`: that of the clip's reference (`plan_refs.type`). */
export type LienFichier = { path: string; code: string; type: "picture" | "video" | "audio" };

export type ResultatBrief = { brief: BriefH3ir | null; refus: string | null; avertissements: string[]; liens: LienFichier[] };

const ETAT_DE_FIN = /^[\s  ]*État en fin de plan/i;

/** French typography puts a space (often non-breaking) before `! ? ; :`: the package turns it into a break in its draft (h3ir/render.py:407). */
export const normaliserReplique = (texte: string): string =>
  texte
    .replace(/[\s  ]+([!?;:])/g, "$1")
    .replace(/\.{3,}/g, "…")
    .trim();

/** The narration told to Open H3 IR. The words travel apart (`dialogue`), which says nothing of WHEN they are said: a line followed by more
 * action leaves a short mention at its place. Lines grouped at the end of a description leave nothing. */
export function narrationAvecReperes(description: string): string {
  const lignes = description.replace(/\r\n?/g, "\n").split("\n");
  const suivie = (i: number) => lignes.slice(i + 1).some((l) => l.trim() && !lireReplique(l) && !ETAT_DE_FIN.test(l) && !/^\s*Consigne de l['’]auteur/i.test(l));
  const reperees = lignes.map((ligne, i) => {
    const r = lireReplique(ligne);
    if (!r || !suivie(i)) return ligne;
    const horsChamp = VOIX_OFF_DU_LOCUTEUR.exec(r.nom.trim());
    return estVoixOff(r.nom) ? "On entend la voix off." : horsChamp ? `On entend ${horsChamp[1]} en voix off.` : `${r.nom} parle.`;
  });
  return separerDescription(reperees.join("\n")).narration;
}

/** Splits a clip's description into narration (without « État en fin de plan ») and lines `{ nom, texte }`, in order. */
export function separerDescription(description: string): { narration: string; repliques: { nom: string; texte: string }[] } {
  const repliques: { nom: string; texte: string }[] = [];
  const gardees: string[] = [];
  let dansEtat = false;
  for (const ligne of description.replace(/\r\n?/g, "\n").split("\n")) {
    if (ETAT_DE_FIN.test(ligne)) dansEtat = true;
    else if (!ligne.trim()) dansEtat = false;
    if (dansEtat) continue;
    const m = LIGNE_REPLIQUE.exec(ligne);
    if (m) repliques.push({ nom: m[1]!.trim(), texte: m[2]! });
    else gardees.push(ligne);
  }
  return { narration: gardees.join("\n").replace(/\n{3,}/g, "\n\n").trim(), repliques };
}

/** A text between straight quotes « "…" » would be taken for text to display on screen (creativity.build): we use chevrons. Every text sent to
 * Open H3 IR or to H3 goes through it (intent, asset notes, English translation, retouched prompt): a compiled sheet of project 259 still read `becoming "wet"`. */
const sansGuillemetsDroits = (texte: string): string => texte.replace(/"([^"]*)"/g, "«$1»").replace(/"/g, "'");

/** The words that introduce text visible on screen in an H3 prompt (`A neon sign reading "OPEN"`, MiniMax guide §4.5). */
const AFFICHE = /\b(reading|reads|read|titled|entitled|labeled|labelled|inscribed|inscription|spelling|spells|lettered|written|says|saying|marked|caption|captioned|banner|sign)\s*:?\s*$/i;

/** For a prompt written by a skill: the spoken lines (`<d>…</d>`) are left as they are (they are compared word for word with the wanted lines), and a quote that follows a display word (« reading "OPEN" », « titled "Le Duel" ») is kept: it is text
 * the plan shows on screen (2026-12-12). Any other straight quote is still turned into chevrons, so that a stray `becoming "wet"` (project 259) is not
 * lettered. Pure. */
export const guillemetsSaufTexteAffiche = (texte: string): string =>
  texte
    .split(/(<d>[\s\S]*?<\/d>)/gi)
    .map((morceau, i) => {
      if (i % 2 === 1) return morceau;
      let sortie = "";
      let reste = morceau;
      for (let m = /"([^"\n]*)"/.exec(reste); m; m = /"([^"\n]*)"/.exec(reste)) {
        const avant = reste.slice(0, m.index);
        sortie += sansGuillemetsDroits(avant) + (AFFICHE.test(avant) ? m[0] : `«${m[1]}»`);
        reste = reste.slice(m.index + m[0].length);
      }
      return sortie + sansGuillemetsDroits(reste);
    })
    .join("");

export const estVoixOff = (nom: string) => slugifyCode(nom) === "voix_off";
/** A speaker written « Nom (voix off) »: that character, heard and not seen, for this line only. */
export const VOIX_OFF_DU_LOCUTEUR = /^(.+?)\s*\(\s*voix\s*off\s*\)$/i;

/** The registry character who bears this speaker name (label, otherwise code without prefix), or nothing. Shared with the choice of references (accessoiriste.ts). */
export function trouverPersonnage<T extends { code: string; label?: string | null }>(nom: string, personnages: T[]): T | undefined {
  const cle = slugifyCode(nom);
  if (!cle) return undefined;
  return (
    personnages.find((p) => slugifyCode(libelleAsset(p)) === cle) ??
    personnages.find((p) => slugifyCode(p.code.replace(/^[A-Z]+_/, "")) === cle)
  );
}

export function briefDepuisPlan(entree: EntreeBrief, options: OptionsBrief = {}): ResultatBrief {
  const avertissements: string[] = [];
  const refuser = (refus: string): ResultatBrief => ({ brief: null, refus, avertissements, liens: [] });

  // --- Visual references: at least one, all with their file, 6 at most ---
  const visuelles = entree.references.filter((r) => r.type !== "audio").sort((a, b) => a.slot - b.slot);
  if (visuelles.length === 0) return refuser("Le plan n'a aucune image de référence : H3 passerait en mode texte seul. Ajoute au moins une référence.");
  const sansFichier = visuelles.filter((r) => !r.chemin);
  if (sansFichier.length > 0) {
    return refuser(`Ces références n'ont pas encore de fichier : ${sansFichier.map((r) => r.label?.trim() || r.code).join(", ")}. Crée leurs images d'abord.`);
  }
  if (visuelles.length > MAX_REFS_VISUELLES) {
    return refuser(`Le plan a ${visuelles.length} références visuelles, ${MAX_REFS_VISUELLES} au plus : retires-en ${visuelles.length - MAX_REFS_VISUELLES}.`);
  }

  // --- Description: narration and lines ---
  const { narration, repliques } = separerDescription(entree.plan.description ?? "");
  if (!narration) return refuser("Le plan n'a pas de description (hors répliques) : il n'y a rien à raconter au chef opérateur.");

  const langue = entree.langueDialogues === LANGUE_AUTO || !entree.langueDialogues ? "French" : entree.langueDialogues;
  if (repliques.length > 0 && langue !== entree.langueDialogues) avertissements.push("La langue des dialogues est « Auto » : « French » est envoyé.");

  const voixOff = new Set(entree.codesVoixOff);
  const dialogue: DialogueBrief[] = [];
  const parlants: PersonnageEntree[] = [];
  for (const r of repliques) {
    const texte = normaliserReplique(r.texte);
    if (!texte) continue;
    if (estVoixOff(r.nom)) {
      dialogue.push({ text: texte, language: langue, voiceover: true });
      continue;
    }
    // « Amp (voix off) » : this line only is heard over the plan, the speaker is off screen (a narrator, project 88): their voice, not their face.
    const horsChamp = VOIX_OFF_DU_LOCUTEUR.exec(r.nom.trim());
    const nom = horsChamp ? horsChamp[1]! : r.nom;
    const perso = trouverPersonnage(nom, entree.personnages);
    if (!perso) avertissements.push(`Le locuteur « ${nom} » n'est pas au registre : sa réplique est transmise sans lien avec un personnage.`);
    else if (!horsChamp && !parlants.includes(perso)) parlants.push(perso);
    dialogue.push({ text: texte, language: langue, speaker: perso ? libelleAsset(perso) : nom, voiceover: !!horsChamp || (!!perso && voixOff.has(perso.code)) });
  }

  // --- Assets: the images of those who speak first, then the rest in slot order ---
  const rang = (r: ReferenceEntree) => {
    const i = parlants.findIndex((p) => p.code === r.code);
    return i < 0 ? parlants.length : i;
  };
  const ordonnees = [...visuelles].sort((a, b) => rang(a) - rang(b) || a.slot - b.slot);
  const assets: AssetBrief[] = ordonnees.map((r) => {
    const nom = r.label?.trim() || libelleAsset(r);
    const note = sansGuillemetsDroits([nom, r.description?.trim()].filter(Boolean).join(" — "));
    return {
      path: r.chemin!,
      kind: r.type === "video" ? "video" : "image",
      role: ROLE_PAR_TYPE[r.typeAsset] ?? "subject",
      ...(note ? { note } : {}),
    };
  });

  const liens: LienFichier[] = ordonnees.map((r) => ({ path: r.chemin!, code: r.code, type: r.type as LienFichier["type"] }));

  // --- Intent: narration, scene ambiance (in French at this step) ---
  const morceaux = [narrationAvecReperes(entree.plan.description ?? "")];
  if (entree.scene?.ambiance?.trim()) morceaux.push(`Ambiance : ${entree.scene.ambiance.trim()}`);
  // No scene title in the intent (decision of 2026-11-02, after the demos): a title is a filing word (« Styles ») that would turn up as is in the prompt.
  const intent = sansGuillemetsDroits(morceaux.join("\n\n"));

  // --- Duration, shots, staging style, seed ---
  const seconds = entree.plan.dureeSecondes;
  const brief: BriefH3ir = { intent, assets, seconds, megapixels: MEGAPIXELS_H3IR, dialogue, effort: "standard" };

  if (options.shots != null) {
    const max = Math.min(SHOTS_MAX, Math.floor(seconds / SHOT_MIN_FICHE_SECONDES));
    if (!Number.isInteger(options.shots) || options.shots < 1 || options.shots > max) {
      return refuser(`Le nombre de shots doit être un entier de 1 à ${max} pour ${seconds} s (1,2 s au plus court par shot).`);
    }
    brief.shots = options.shots;
  }
  const creativite = options.creativity?.trim();
  if (creativite) {
    if (!estCreativite(creativite)) return refuser(`Créativité inconnue : « ${creativite} ».`);
    if (creativite !== "balanced") brief.creativity = creativite;
  }
  const seed = Number(entree.plan.seed);
  if (entree.plan.seed != null && Number.isSafeInteger(seed)) brief.seed = seed;
  else avertissements.push("Le plan n'a pas de seed utilisable : le paquet prend la sienne.");

  return { brief, refus: null, avertissements, liens };
}
