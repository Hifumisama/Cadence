/** LLM input for one turn of the intake conversation. The NOTES SHEET (lib/agents/sheet.ts) is the conversation's medium:
 * the agent reads it to dig into what is missing; the user's brief comes out of it, without a writing call. Pure (used by the
 * service and by the worker). */

import { DEPENDANCES_CHANGEMENT, REQUIS, fichePourAgent, demandeAuScenariste, essentielsManquants, libelleDetail, minMessagesFiche, momentsDeFiche, momentsRequis, momentsTranches, premierMessageGrosBloc, suppositions, valeurVide, type ChangementFiche, type Fiche } from "./sheet";
import { SECTIONS_BRIEF } from "./types";
import { withoutEntryIds } from "./brief-entry-ids";
import { synopsisDejaValide } from "./chat-synopsis";
import type { SentMessage } from "./card-messages";
import { compactValues, expectedSheet, type ExpectedSheet, type SheetMessage } from "./sheet-flow";
import { SHEET_SECTIONS, hasVisual } from "./sheet-values";
import { sheetDecisions, sheetKey, type SheetDecision } from "./visual-sheet";

export type MessageLlm = { role: "user" | "assistant"; content: string };

/** Markers the skills know (see their rules). */
export const MARQUE_FICHE = "[Fiche de notes";

/** A chat model wants a conversation that STARTS with the user; yet the agent opens the interview (see hook.ts). */
export function messagesPourLlm(messages: MessageLlm[]): MessageLlm[] {
  return messages[0]?.role === "assistant" ? [{ role: "user", content: "Bonjour." }, ...messages] : messages;
}

/** Compact serialization of the sheet (one-line JSON: the model re-reads it, it does not copy it word for word). The hex values of a
 * validated sheet's colours (they carry a `role`) are for the screen only: left out, like the brief entries' ids (a sheet rebuilt from a draft carries them). */
const brouillonEnTexte = (o: unknown): string =>
  JSON.stringify(withoutEntryIds(o), (_key, v: unknown) => {
    if (!v || typeof v !== "object" || !("hex" in v) || !("role" in v)) return v;
    const { hex: _hex, ...rest } = v as Record<string, unknown>;
    return rest;
  });

/** What the code tells the agent after applying the last message to the sheet: the essentials still to ask (`manques`), the
 * details to specify next (`details`, in order: costumes, sets, effects and props, continuity), or "it's complete". */
export type RappelFiche = {
  manques: string[];
  details?: string[];
  complete: boolean;
  /** The user's messages as stored (card metadata). */
  sent?: readonly SentMessage[];
  /** The whole conversation as stored: where the mini sheets stand (lib/agents/sheet-flow.ts). Without it, no sheet is asked. */
  history?: readonly SheetMessage[];
};

/** The sheet step of the note: which card this turn is about. */
function sheetNote(expected: ExpectedSheet): string {
  const { cible, nom, why } = expected;
  const field = `champ « carteFiche » (cible « ${cible} »${nom ? `, nom exact « ${nom} »` : ""})`;
  if (why === "others") return `il demande d'autres variantes. Ton sujet de ce tour : une nouvelle carte pour « ${nom} », différente des précédentes, dans le ${field}.`;
  if (expected.added) return `les mini fiches continuent. Ton sujet de ce tour : la fiche ${cible === "lieu" ? "du décor" : "du personnage"} « ${nom} », que l'auteur a nommé lui-même, dans le ${field}.`;
  const subject =
    cible === "personnage" ? (nom ? `la fiche du personnage « ${nom} »` : "la fiche du premier personnage principal du synopsis") : `la fiche du décor principal${nom ? ` « ${nom} »` : ""}`;
  const unlisted = expected.unlisted ? " Mais s'il reste un personnage principal du synopsis sans fiche, la sienne d'abord (cible « personnage »)." : "";
  return `avant la suite, les mini fiches. Ton sujet de ce tour : ${subject}, dans le ${field}.${unlisted}`;
}

const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** The fields a validated sheet wrote on its entry (lib/agents/sheet-write.ts), left out of the note's film sheet: the recap says them. */
const WRITTEN = {
  personnages: { top: ["age", "apparence", "reconnaissable", "visuel"], sub: "tenue", fields: ["coupe", "couleurs", "matieres", "accessoires", "signeDistinctif", "pieces", "nuancier"] },
  lieux: { top: ["description", "visuel"], sub: "aspect", fields: ["lumiere", "matieres", "palette", "nuancier"] },
} as const;

const without = (o: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

const isEntryOf = (d: SheetDecision, entry: unknown): d is Extract<SheetDecision, { etat: "validee" }> => {
  const nom = record(entry).nom;
  return d.etat === "validee" && typeof nom === "string" && [d.nom, d.valeurs.nom].some((n) => sheetKey(d.cible, n) === sheetKey(d.cible, nom));
};

/** The film sheet's content with every validated sheet said once, in the recap: its entry keeps what the sheet did not write. */
function withoutSheetFields(content: Record<string, unknown>, decisions: readonly SheetDecision[]): Record<string, unknown> {
  const res = { ...content };
  for (const [section, cible] of Object.entries(SHEET_SECTIONS) as [keyof typeof WRITTEN, string][]) {
    if (!Array.isArray(res[section])) continue;
    const { top, sub, fields } = WRITTEN[section];
    res[section] = (res[section] as unknown[]).map((entry) => {
      if (!hasVisual(entry)) return entry;
      if (!decisions.some((d) => d.cible === cible && isEntryOf(d, entry))) return without(record(entry), ["visuel"]);
      const kept = without(record(entry), top);
      const inner = without(record(kept[sub]), fields);
      return Object.keys(inner).length ? { ...kept, [sub]: inner } : without(kept, [sub]);
    });
  }
  return res;
}

/** What the author decided on the sheets, for the screenwriter. A sheet whose entry was since corrected by hand (it lost its `visuel`)
 * is only named: the film sheet says it. */
function sheetsRecap(fiche: Fiche, history: readonly SheetMessage[]): string {
  const decisions = [...sheetDecisions(history).values()];
  const corrected = (d: SheetDecision) => {
    const list = fiche.contenu[d.cible === "personnage" ? "personnages" : "lieux"];
    return (Array.isArray(list) ? list : []).some((x) => isEntryOf(d, x) && !hasVisual(x));
  };
  const validated = decisions.flatMap((d) => (d.etat === "validee" ? [`\n- ${d.cible} « ${d.nom} » : ${corrected(d) ? "corrigée depuis, voir la fiche de notes" : compactValues(d.valeurs)}`] : []));
  const skipped = decisions.filter((d) => d.etat === "passee").map((d) => `« ${d.nom} »`);
  return [
    validated.length ? `\n\n[Mini fiches validées par lui :${validated.join("")}]` : "",
    skipped.length ? `\n\n[Mini fiches remises à plus tard : ${skipped.join(", ")}.]` : "",
  ].join("");
}

/** Past the synopsis, an explicit request of the author is the ONLY subject of the turn: the note then names no other one. */
const REQUEST_NOTE = "Il te demande quelque chose : ton sujet de ce tour est sa demande.";
/** A request about the sequence is about the moments: their step stays announced. */
const ABOUT_MOMENTS = /s[ée]quence|moments|d[ée]roul|la suite/i;

/** Messages of one `conversation-agent` turn: the conversation, with the code's notes attached to the LAST user message (the sheet
 * as it stands after this message, what is still to ask). The stored conversation is never modified:
 * these are only call contexts. The gaps are a REMINDER, not a questionnaire: the agent leads freely.
 * The notes say where the interview stands; HOW to act on it is written once, in the skill (agents/skills/conversation-agent). */
export function entreeTour(messages: MessageLlm[], fiche: Fiche, rappel: RappelFiche, format?: string, changements: ChangementFiche[] = []): MessageLlm[] {
  const tous = messagesPourLlm(messages);
  const dernier = tous[tous.length - 1];
  if (!dernier || dernier.role !== "user") return tous;
  const history = rappel.history ?? [];
  // Under a change card the note carries no recap: the entries then keep what their sheet wrote.
  const film = withoutSheetFields(fichePourAgent(fiche), changements.length ? [] : [...sheetDecisions(history).values()]);
  let contenu = `${dernier.content}\n\n${MARQUE_FICHE} (tenue par l'application d'après la conversation : ce que tu sais déjà)]\n${brouillonEnTexte(film)}`;
  // Under a change card, the card is the only subject: the note stops there (nothing else to ask before the user has decided).
  if (changements.length) return [...tous.slice(0, -1), { role: "user", content: `${contenu}\n\n${noteChangements(changements)}` }];
  // The moments are settled only when there are enough of them: a validated but too short sequence is still to dig into.
  const tranches = REQUIS.filter((r) => (r.cle === "moments" ? momentsTranches(fiche) : fiche.statuts[r.cle] === "fourni" || fiche.statuts[r.cle] === "delegue")).map((r) => r.libelle.replace(/ \(.*\)$/, ""));
  const dejaDit = tranches.length ? ` Déjà tranché par l'utilisateur, à ne JAMAIS redemander : ${tranches.join(" ; ")}.` : "";
  const propose = suppositions(fiche)
    .filter((k) => ["style", "rythme", "genreTon", "dureeEpisodeSecondes", "langueDialogues"].includes(k))
    .map((k) => `${k === "style" ? "style visuel" : libelleSection(k)} : ${resume(fiche.contenu[k])}`);
  const dejaPropose = propose.length ? ` Déjà proposé dans la conversation et non contesté (ne le redemande pas : s'il y a lieu, fais-le confirmer d'un mot, en passant) : ${propose.join(" ; ")}.` : "";
  // Project designed before the interview: the format (a film) is not a brief section, so it is said separately.
  const formatDit = format ? ` ${format}` : "";
  // A big first message (all in one block): we do not let it close the interview; we unfold it into several exchanges.
  const utilisateur = messages.filter((m) => m.role === "user").map((m) => m.content);
  const premierBloc = utilisateur.length === 1 && premierMessageGrosBloc(utilisateur) ? " Son premier message est un gros bloc." : "";
  const details = rappel.details ?? [];
  // The film's moments (2026-11-17): when they are the next step of the order, the screenwriter proposes the missing sequence itself.
  const premier = rappel.manques[0] ?? "";
  const momentsEnTete = premier.startsWith(REQUIS.find((r) => r.cle === "moments")!.libelle);
  const vises = momentsRequis(fiche.contenu.dureeEpisodeSecondes);
  const notes = momentsDeFiche(fiche.contenu).length;
  const last = utilisateur[utilisateur.length - 1] ?? "";
  const request = demandeAuScenariste(rappel.sent?.at(-1) ?? last);
  const consigneMoments = momentsEnTete && (!request || ABOUT_MOMENTS.test(last))
    ? ` Les moments sont l'étape en cours (${notes} noté${notes > 1 ? "s" : ""}${vises ? ` ; la durée en appelle ${vises}, pas davantage` : ""}) : à toi de proposer la suite, dans le champ « sequence ».`
    : "";
  // The synopsis comes first (test feedback 2026-11-23): nothing else is dug before the user has validated one.
  const synopsisAFaire = !rappel.complete && !synopsisDejaValide(utilisateur);
  // The mini sheets come right after the synopsis, before the essentials (lib/agents/sheet-flow.ts).
  const expected = expectedSheet(fiche, history);
  if (synopsisAFaire) {
    contenu += `

[État de l'entretien : première étape, le synopsis, pas encore validé.${premierBloc}${formatDit}]`;
  } else if (expected && (expected.why === "others" || !rappel.complete)) {
    contenu += `

[État de l'entretien : ${sheetNote(expected)}${dejaDit}${formatDit}]`;
  } else if (rappel.complete) {
    const supposees = suppositions(fiche).map((k) => libelleSupposition(fiche, k));
    contenu += `

[État de l'entretien : la fiche est complète et l'utilisateur continue à l'affiner.${supposees.length ? ` Ce qui reste supposé : ${supposees.join(", ")}.` : ""}${request ? ` ${REQUEST_NOTE}` : ""}${formatDit}]`;
  } else if (rappel.manques.length > 0) {
    contenu += `

[État de l'entretien : l'histoire se construit dans cet ordre, et voici ce qui reste : ${rappel.manques.join(" ; ")}. ${request ? REQUEST_NOTE : "Ton sujet : le PREMIER point de cette liste."}${consigneMoments}${premierBloc}${dejaDit}${request ? "" : dejaPropose}${formatDit}]`;
  } else if (details.length > 0) {
    contenu += `

[État de l'entretien : l'essentiel est noté. Détails à préciser, dans cet ordre : ${details.join(" ; ")}. ${request ? REQUEST_NOTE : "Ton sujet : le premier détail de la liste, ses questions groupées (trois au plus, champ `questions`) ; quand des cartes aident (formes, palettes), une carte `choix` à la place."}${premierBloc}${dejaDit}${formatDit}]`;
  } else {
    contenu += `

[État de l'entretien : tout ce qui se demande est noté${utilisateur.length < minMessagesFiche(utilisateur) ? ", mais l'entretien est encore jeune" : ""}.${request ? ` ${REQUEST_NOTE}` : ""}${premierBloc}${dejaDit}${formatDit}]`;
  }
  if (!synopsisAFaire) contenu += sheetsRecap(fiche, history);
  return [...tous.slice(0, -1), { role: "user", content: contenu }];
}

const court = (t: string, n = 160) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/** The note that makes the screenwriter SAY a change and ask which direction to keep, then name what follows from it. Pure. */
export function noteChangements(changements: ChangementFiche[]): string {
  const lignes = changements.map((c) => `${libelleSection(c.cle)} (avant : « ${court(c.avant)} » ; maintenant : « ${court(c.apres)} »)`);
  const dependantes = [...new Set(changements.flatMap((c) => DEPENDANCES_CHANGEMENT[c.cle] ?? []))].filter((k) => !changements.some((c) => c.cle === k));
  const libelles = dependantes.map((k) => libelleSection(k).toLowerCase());
  return `[Changement de direction : son dernier message modifie ce qui était tranché : ${lignes.join(" ; ")}. Une carte s'affiche sous ton message avec l'avant, l'après${libelles.length ? ` et ce que la nouvelle idée entraîne (${libelles.join(", ")})` : ""}, et un choix par ligne : prendre la nouvelle version ou garder l'ancienne (préréglé sur « prendre »). Dis le changement en une ou deux phrases (« avant on avait…, tu proposes maintenant… »), dis ce que chaque version apporte, et invite-le à trancher avec la carte. Ne recopie pas la carte, ne pose aucune autre question dans ce tour et ne propose pas encore la version revue : une demande de changement n'est jamais une validation. Ta réponse est un simple texte d'accompagnement. Ne remplis ni « questions », ni « choix », ni « sequence », ni « synopsis » : tes questions viendront au tour suivant, après sa décision.]`;
}

const resume = (v: unknown): string => {
  const t = typeof v === "string" ? v : v && typeof v === "object" && typeof (v as { nom?: unknown }).nom === "string" ? (v as { nom: string }).nom : JSON.stringify(v);
  return t.length > 80 ? `${t.slice(0, 80)}…` : t;
};

const libelleSection = (cle: string): string => (SECTIONS_BRIEF.find((x) => x.cle === cle)?.libelle ?? cle).replace(/ \(.*\)$/, "").toLowerCase();

/** The label of an assumption (`suppositions`): a section, or a detail ("la tenue de Lina"). */
const libelleSupposition = (fiche: Fiche, cle: string): string => libelleDetail(fiche, cle)?.replace(/ \(.*\)$/, "") ?? libelleSection(cle);

/** The message the CODE posts when the sheet becomes complete: a briefing summary, what was assumed, and the hand back to the
 * user (refine, or move to the next step with the button). It is never written by the model: only the code knows that
 * the sheet is complete, so the agent cannot announce it wrongly. */
export function messageBriefPret(fiche: Fiche): string {
  const c = fiche.contenu as Record<string, unknown>;
  const texte = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const l: string[] = ["Le briefing est prêt."];
  const titre = texte(c.titre);
  const arc = texte(c.arc);
  if (titre || arc) l.push(`${titre ? `« ${titre} » : ` : ""}${arc}`.trim());
  const style = (c.style as { nom?: unknown } | undefined)?.nom;
  const fiches: string[] = [];
  if (texte(c.genreTon)) fiches.push(`ton ${texte(c.genreTon).replace(/[.\s]+$/, "")}`);
  if (texte(style)) fiches.push(`style ${texte(style)}`);
  if (typeof c.dureeEpisodeSecondes === "number") fiches.push(`durée visée ${c.dureeEpisodeSecondes} s`);
  if (texte(c.rythme)) fiches.push(`rythme ${texte(c.rythme)}`);
  if (fiches.length) l.push(fiches.join(" · ") + ".");
  const noms = (Array.isArray(c.personnages) ? c.personnages : []).map((p) => texte((p as { nom?: unknown }).nom)).filter(Boolean);
  if (noms.length) l.push(`Personnages : ${noms.join(", ")}.`);
  const supposees = suppositions(fiche).map((k) => libelleSupposition(fiche, k));
  if (supposees.length) l.push(`Ce que j'ai proposé moi-même, à relire : ${supposees.join(", ")}.`);
  // After a stop asked by the user, an essential may still be empty (the notes did not fill it): it is said, the Brief corrects it.
  // Only what is EMPTY (an assumed value is already listed above; the ending is written in the story).
  const vides = essentielsManquants(fiche)
    .filter((r) => (r.cle === "moments" ? momentsDeFiche(fiche.contenu).length === 0 : r.cle !== "fin" && valeurVide(fiche.contenu[r.cle])))
    .map((r) => r.libelle.replace(/ \(.*\)$/, ""));
  if (vides.length) l.push(`Encore à compléter dans le Brief : ${vides.join(", ")}.`);
  l.push("Veux-tu encore affiner d'autres points ? Sinon, passe à l'étape suivante avec le bouton.");
  return l.join("\n\n");
}
