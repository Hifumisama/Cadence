import { type Portee, type CibleDemandee, PORTEES, type Profondeur, type MessageConversation, type Resultat, type StatutChamp } from "./types";
import { contenuPourLlm } from "./chat-sequence";
import type { ViaMessage } from "./chat-trace";
import type { SheetSkip, SheetValidation } from "./visual-sheet";
import { dropStaleVisuals } from "./sheet-values";
import { decideOthers, decideSkip, decideSkipAll, decideValidation } from "./sheet-actions";
import { db } from "../../db";
import { projects, episodes, plans, assets, agentConversations, agentRuns, propositions, briefs } from "../../db/schema";
import { eq, and, isNull, inArray, ne } from "drizzle-orm";
import { TYPE_AFFICHE } from "../posters/posters";
import { accrocheEntretien } from "./hook";
import { type Fiche, entreeNotes, ficheVersBrief, restaurerEntree, retirerEntree } from "./sheet";
import { ecrireConception, ouvertureConcue, lireConception } from "../projects/design-db";
import { creerRun } from "./runs";
import { lancerPromptFiche } from "./sheet-prompt-db";
import { choixActif, selectionValide, formulerReponse } from "./choice";
import { enregistrerFiche, ficheCourante } from "./sheet-db";
import { choixGlobal, conceptionApresDecision, ficheApresDecision, messageDecision, normaliserCarteChangement, type CarteChangement, type ChoixChangement, type ChoixLigne } from "./chat-change";
import { ecrireBrouillon, creerBriefPartiel, synchroniserClauseStyle } from "./brief-db";
import { attachAssetsToBrief } from "./brief-asset-links-db";
import { sectionWithEntryIds } from "./brief-entry-ids";
import { estCleSection, sectionsFigees, sousSchemaSection, SCHEMA_BRIEF } from "./brief";
import { informationsFormat } from "../projects/design";
import { valider } from "../llm/validation";
import { ERR, refusSiTacheActive } from "./service-shared";
import { isChangeDecision, isSheetAction } from "./card-messages";

const MAX_MESSAGE = 20_000;

// --- targets -----------------------------------------------------------------

export type CibleResolue = { cibleId: number | null; libelle: string };

export async function resoudreCible(projectId: number, portee: Portee, cible: CibleDemandee | null): Promise<CibleResolue | { erreur: string }> {
  if (!PORTEES.includes(portee)) return { erreur: `Portée inconnue : « ${portee} ».` };
  if (portee === "projet") {
    const [p] = await db.select({ nom: projects.nom }).from(projects).where(eq(projects.id, projectId));
    return p ? { cibleId: null, libelle: `Projet · ${p.nom}` } : { erreur: "Projet introuvable." };
  }
  if (!cible) return { erreur: `La portée « ${portee} » demande une cible.` };
  if (portee === "episode" && cible.id != null) {
    const [e] = await db
      .select({ id: episodes.id, numero: episodes.numero, titre: episodes.titre })
      .from(episodes)
      .where(and(eq(episodes.id, cible.id), eq(episodes.projectId, projectId)));
    return e ? { cibleId: e.id, libelle: `Épisode ${e.numero} · ${e.titre}` } : { erreur: "Épisode introuvable dans ce projet." };
  }
  if (portee === "plan" && (cible.uuid || cible.id != null)) {
    const [p] = await db
      .select({ id: plans.id, titre: plans.titre })
      .from(plans)
      .where(and(cible.uuid ? eq(plans.uuid, cible.uuid) : eq(plans.id, cible.id!), eq(plans.projectId, projectId)));
    return p ? { cibleId: p.id, libelle: `Plan · ${p.titre}` } : { erreur: "Plan introuvable dans ce projet." };
  }
  if (portee === "asset" && (cible.code || cible.id != null)) {
    const [a] = await db
      .select({ id: assets.id, code: assets.code, type: assets.type, description: assets.description })
      .from(assets)
      .where(and(eq(assets.projectId, projectId), cible.code ? eq(assets.code, cible.code) : eq(assets.id, cible.id!)));
    return a ? { cibleId: a.id, libelle: a.type === TYPE_AFFICHE ? (a.description ?? a.code) : a.code } : { erreur: "Asset introuvable dans ce projet." };
  }
  return { erreur: "Cible mal désignée pour cette portée." };
}

/** Readable label of an already resolved target (internal id). */
export async function libelleCible(projectId: number, portee: Portee, cibleId: number | null): Promise<string> {
  const libelle = (r: CibleResolue | { erreur: string }, repli: string) => ("libelle" in r ? r.libelle : repli);
  if (portee === "projet" || cibleId == null) return libelle(await resoudreCible(projectId, "projet", null), "Projet");
  if (portee === "episode") return libelle(await resoudreCible(projectId, "episode", { id: cibleId }), "Épisode");
  if (portee === "asset") return libelle(await resoudreCible(projectId, "asset", { id: cibleId }), "Asset");
  const [p] = await db.select({ titre: plans.titre }).from(plans).where(eq(plans.id, cibleId));
  return p ? `Plan · ${p.titre}` : "Plan";
}

// --- conversation -----------------------------------------------------------

const etapeInitiale = (p: Profondeur) => (p === "courte" ? "consigne" : "conversation");
/** The agent opens the intake interview (full conversation): three very different leads for whoever has no idea (hook.ts). */
const messagesInitiaux = (p: Profondeur): MessageConversation[] => (p === "complete" ? [{ role: "assistant", content: accrocheEntretien(), at: new Date().toISOString() }] : []);
/** A conversation's opening: for the intake interview of a DESIGNED project (design.ts), the pre-filled sheet and, in place of the first
 * message, the hook request to the model (`entreeAccroche`, task posted by `lancerAccroche` once the conversation is created); otherwise
 * the three-lead hook, empty sheet. */
async function ouverture(projectId: number, portee: Portee, p: Profondeur): Promise<{ messages: MessageConversation[]; fiche: Fiche | null; entreeAccroche: object | null }> {
  if (portee === "projet" && p === "complete") {
    const o = await ouvertureConcue(db, projectId);
    if (o) return { messages: [], fiche: o.fiche, entreeAccroche: o.entreeAccroche };
  }
  return { messages: messagesInitiaux(p), fiche: null, entreeAccroche: null };
}

/** Posts the task that writes the screenwriter's hook (skill `accroche-scenariste`): a "tour" task, which the interface shows as
 * a reply in progress. Once per conversation; `relancerAccroche` serves if it failed. */
async function lancerAccroche(conversationId: number, projectId: number, entree: object) {
  await creerRun(db, { skill: "accroche-scenariste", entree, but: "tour", projectId, conversationId });
}
const profondeurParDefaut = (portee: Portee): Profondeur => (portee === "projet" ? "complete" : "courte");

export type ConversationRow = typeof agentConversations.$inferSelect;

/** The conversation for (project, scope, target). */
async function trouver(projectId: number, portee: Portee, cibleId: number | null, profondeur: Profondeur): Promise<ConversationRow | null> {
  const [c] = await db
    .select()
    .from(agentConversations)
    .where(
      and(
        eq(agentConversations.projectId, projectId),
        eq(agentConversations.portee, portee),
        profondeur === "discussion" ? eq(agentConversations.profondeur, profondeur) : ne(agentConversations.profondeur, "discussion"),
        cibleId == null ? isNull(agentConversations.cibleId) : eq(agentConversations.cibleId, cibleId),
      ),
    );
  return c ?? null;
}

export async function conversationParUuid(uuid: string, d: typeof db | Transaction = db): Promise<ConversationRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(uuid)) return null;
  const [c] = await d.select().from(agentConversations).where(eq(agentConversations.uuid, uuid));
  return c ?? null;
}

/** Stops what is running for a conversation: pending tasks are cancelled, running ones
 * receive the cancellation flag (the worker cuts the connection), proposals in
 * generation are rejected. */
export async function arreterTravaux(conversationId: number): Promise<void> {
  const maintenant = new Date();
  await db
    .update(agentRuns)
    .set({ statut: "annulee", finishedAt: maintenant })
    .where(and(eq(agentRuns.conversationId, conversationId), eq(agentRuns.statut, "en_attente")));
  await db
    .update(agentRuns)
    .set({ annulationDemandeeAt: maintenant })
    .where(and(eq(agentRuns.conversationId, conversationId), eq(agentRuns.statut, "en_cours")));
  await db
    .update(propositions)
    .set({ statut: "annulee" })
    .where(and(eq(propositions.conversationId, conversationId), inArray(propositions.statut, ["en_generation", "prete"])));
}

export async function ouvrirConversation(projectId: number, portee: Portee, cible: CibleDemandee | null, profondeur?: Profondeur): Promise<Resultat<{ conversationUuid: string; reprise: boolean }>> {
  const p = profondeur ?? profondeurParDefaut(portee);
  if (p === "discussion" && portee !== "plan" && portee !== "asset") return ERR("La discussion doit cibler un plan ou un asset.");
  const r = await resoudreCible(projectId, portee, cible);
  if ("erreur" in r) return ERR(r.erreur);
  const existante = await trouver(projectId, portee, r.cibleId, p);
  if (existante) return { ok: true, conversationUuid: existante.uuid, reprise: true };
  const ouv = await ouverture(projectId, portee, p);
  const [c] = await db
    .insert(agentConversations)
    .values({ projectId, portee, cibleId: r.cibleId, profondeur: p, etape: etapeInitiale(p), messages: ouv.messages, fiche: ouv.fiche })
    .onConflictDoNothing()
    .returning({ uuid: agentConversations.uuid });
  if (c) {
    await lancerAccrocheSiConcu(c.uuid, projectId, ouv.entreeAccroche);
    return { ok: true, conversationUuid: c.uuid, reprise: false };
  }
  const apres = await trouver(projectId, portee, r.cibleId, p);
  return apres ? { ok: true, conversationUuid: apres.uuid, reprise: true } : ERR("Conversation non créée.");
}

async function lancerAccrocheSiConcu(conversationUuid: string, projectId: number, entree: object | null) {
  if (!entree) return;
  const conv = await conversationParUuid(conversationUuid);
  if (conv) await lancerAccroche(conv.id, projectId, entree);
}

/** Re-runs the screenwriter's hook when its first write failed (the conversation then has no message). Refused as soon as a message
 * exists or a task is running: the hook is never regenerated for fun. */
export async function relancerAccroche(conversationUuid: string): Promise<Resultat> {
  const conv = await conversationParUuid(conversationUuid);
  if (!conv) return ERR("Conversation introuvable.");
  if (((conv.messages as MessageConversation[]) ?? []).length > 0) return ERR("L'entretien a déjà commencé : l'accroche ne change plus.");
  { const refus = await refusSiTacheActive(conv.id, "L'accroche est déjà en cours d'écriture.", ["tour"]); if (refus) return refus; }
  const o = await ouvertureConcue(db, conv.projectId);
  if (!o) return ERR("Ce projet n'a pas de conception : pas d'accroche à écrire.");
  await lancerAccroche(conv.id, conv.projectId, o.entreeAccroche);
  return { ok: true };
}

/** Card reply: the sent text is formulated here from the kept labels (never from the client), and only the cards of the
 * agent's LAST message still reply. */
export async function repondreAuChoix(conversationUuid: string, libelles: string[]): Promise<Resultat<{ runUuid: string }>> {
  const conv = await conversationParUuid(conversationUuid);
  if (!conv) return ERR("Conversation introuvable.");
  const choix = choixActif((conv.messages as MessageConversation[]) ?? []);
  if (!choix || !selectionValide(choix, libelles)) return ERR("Ce choix n'est plus disponible : réponds dans la zone de saisie.");
  return envoyerMessage(conversationUuid, formulerReponse(choix, libelles), libelles, undefined, "choix");
}

export async function envoyerMessage(conversationUuid: string, texte: string, choisis?: string[], decision?: "garder" | "nouveau" | "melange", via?: ViaMessage): Promise<Resultat<{ runUuid: string }>> {
  const conv = await conversationParUuid(conversationUuid);
  if (!conv) return ERR("Conversation introuvable.");
  if (conv.profondeur !== "complete") return ERR("Cette conversation est courte : donne une consigne et génère la proposition.");
  const message = texte.trim();
  if (!message) return ERR("Le message est vide.");
  if (message.length > MAX_MESSAGE) return ERR(`Message trop long (${MAX_MESSAGE} caractères au plus).`);
  return postUserMessage(conv.id, async () => ({ ok: true, message: { role: "user", content: message, at: new Date().toISOString(), ...(choisis ? { choisis } : {}), ...(decision ? { decision } : {}), ...(via ? { via } : {}) } }));
}

/** What the user does with a removal traced under their message (`MessageConversation.retraits`): « Annuler » puts the entry back as it
 * was; « Retirer » confirms the removal of a validated mini sheet, « Garder » drops it. Nothing goes to the model: the sheet changes and the
 * trace says it. Refused while a task runs (it reads the sheet), or when the entry's state has moved. */
export async function agirSurRetrait(conversationUuid: string, indexMessage: number, indexRetrait: number, action: "annuler" | "retirer" | "garder"): Promise<Resultat> {
  const found = await conversationParUuid(conversationUuid);
  if (!found) return ERR("Conversation introuvable.");
  if (found.profondeur !== "complete") return ERR("Cette conversation est courte : elle n'a pas de fiche.");
  return db.transaction(async (tx): Promise<Resultat> => {
    const [conv] = await tx.select().from(agentConversations).where(eq(agentConversations.id, found.id)).for("update");
    if (!conv) return ERR("Conversation introuvable.");
    const refus = await refusSiTacheActive(conv.id, "L'agent est déjà en train de répondre : attends sa réponse.", ["tour", "brief"], tx);
    if (refus) return refus;
    const history = (conv.messages as MessageConversation[]) ?? [];
    const trace = history[indexMessage]?.retraits?.[indexRetrait];
    const attendu = action === "annuler" ? "retire" : "a_confirmer";
    if (!trace || trace.etat !== attendu) return ERR("Ce retrait n'est plus à décider.");
    const users = history.filter((x) => x.role === "user");
    let suite: typeof trace = { ...trace, etat: action === "garder" ? "garde" : action === "annuler" ? "annule" : "retire" };
    if (action === "annuler") {
      const restored = restaurerEntree(await ficheCourante(tx, conv), { section: trace.section, nom: trace.nom, entree: trace.entree, index: trace.index ?? 0, details: trace.details ?? {} });
      if (!restored) return ERR(`« ${trace.nom} » est déjà de retour dans la fiche.`);
      await enregistrerFiche(tx, conv, restored, users);
    } else if (action === "retirer") {
      const removed = retirerEntree(await ficheCourante(tx, conv), trace.section, trace.nom);
      if (!removed) return ERR(`« ${trace.nom} » n'est plus dans la fiche.`);
      await enregistrerFiche(tx, conv, removed.fiche, users);
      suite = { ...suite, entree: removed.retrait.entree, index: removed.retrait.index, details: removed.retrait.details };
    }
    const messages = history.map((x, i) => (i === indexMessage ? { ...x, retraits: x.retraits!.map((r, j) => (j === indexRetrait ? suite : r)) } : x));
    await tx.update(agentConversations).set({ messages, updatedAt: new Date() }).where(eq(agentConversations.id, conv.id));
    return { ok: true };
  });
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Refused = { ok: false; erreur: string };
/** The user message to add, decided (and its writes done) inside the transaction, from the conversation as it is then. A refusal must
 * come before any write: the transaction commits. */
type Decide = (tx: Transaction, conv: ConversationRow, history: MessageConversation[]) => Promise<{ ok: true; message: MessageConversation } | Refused>;

/** Adds a user message to the conversation and posts its turn, in ONE transaction that locks the conversation: two clicks from two tabs
 * go one after the other, and the second one sees what the first wrote, its task included. */
async function postUserMessage(conversationId: number, decide: Decide): Promise<Resultat<{ runUuid: string }>> {
  return db.transaction(async (tx): Promise<Resultat<{ runUuid: string }>> => {
    const lire = async () => (await tx.select().from(agentConversations).where(eq(agentConversations.id, conversationId)).for("update"))[0];
    const conv = await lire();
    if (!conv) return ERR("Conversation introuvable.");
    // A turn OR the briefing's writing (the first version goes alone, and is worth waiting for) block the send.
    const refus = await refusSiTacheActive(conv.id, "L'agent est déjà en train de répondre : attends sa réponse.", ["tour", "brief"], tx);
    if (refus) return refus;
    const history = (conv.messages as MessageConversation[]) ?? [];
    const decided = await decide(tx, conv, history);
    if (!decided.ok) return decided;
    const messages = [...history, decided.message];
    await tx.update(agentConversations).set({ messages, briefPret: false, etape: "conversation", updatedAt: new Date() }).where(eq(agentConversations.id, conv.id));
    // First the notes (a short call that returns a patch of the sheet): on its return, the worker applies the patch and posts the
    // agent's turn, with the updated sheet and what is still to ask (worker/agents/postProcessing.ts, postNotes).
    const run = await creerRun(tx, {
      skill: "notes-entretien",
      entree: await entreeNotesDuProjet(tx, conv.projectId, messages, await ficheCourante(tx, (await lire())!)), // re-read: `decide` may have written it
      but: "tour",
      // A card decision or a mini sheet button says nothing new: the worker skips the call and posts the turn (worker/llm.ts).
      ...(isChangeDecision(decided.message) || isSheetAction(decided.message) ? { options: { sansAppel: true } } : {}),
      projectId: conv.projectId,
      conversationId: conv.id,
    });
    return { ok: true, runUuid: run.uuid };
  });
}

/** One mini sheet button: refused on a validated brief, which the interview never writes (a decision would reach nothing). */
async function sheetAction(conversationUuid: string, decide: Decide): Promise<Resultat<{ runUuid: string }>> {
  const found = await conversationParUuid(conversationUuid);
  if (!found) return ERR("Conversation introuvable.");
  if (found.profondeur !== "complete") return ERR("Cette conversation est courte : elle n'a pas de fiche à valider.");
  return postUserMessage(found.id, async (tx, conv, history) => {
    const [brief] = await tx.select({ statut: briefs.statut }).from(briefs).where(eq(briefs.projectId, conv.projectId));
    if (brief?.statut === "valide") return ERR("Ce projet a un brief validé : corrige le personnage ou le lieu dans le Brief.");
    return decide(tx, conv, history);
  });
}

/** « Valider » on a mini sheet card: the code checks the values and writes them into the film sheet, then the validation joins the
 * history (lib/agents/sheet-actions.ts). */
export async function validerFiche(conversationUuid: string, validation: SheetValidation): Promise<Resultat<{ runUuid: string }>> {
  const resultat = await sheetAction(conversationUuid, async (tx, conv, history) => {
    const decided = decideValidation(history, await ficheCourante(tx, conv), validation, new Date().toISOString());
    if (!decided.ok) return ERR(decided.error);
    await enregistrerFiche(tx, conv, decided.fiche, [...history, decided.message].filter((m) => m.role === "user"));
    return { ok: true, message: decided.message };
  });
  if (!resultat.ok) return resultat;
  // Once the validation is written: its image prompt starts now (sheet-prompt.ts). A failure here never undoes the validation, the
  // preparation's registry step writes what is missing.
  const conv = await conversationParUuid(conversationUuid);
  if (conv) await lancerPromptFiche(db, conv.projectId, validation.cible, validation.valeurs.nom).catch((err) => console.error("Prompt de fiche non lancé :", err));
  return resultat;
}

/** « Plus tard » on a mini sheet card: nothing is written, the point falls back to the ordinary details. Also « Garder l'ancienne » on
 * a change asked in the chat for a validated sheet: it stays validated (`sheetDecisions`), and the film sheet does not move. */
export async function ecarterFiche(conversationUuid: string, skip: SheetSkip): Promise<Resultat<{ runUuid: string }>> {
  return sheetAction(conversationUuid, async (_tx, _conv, history) => {
    const decided = decideSkip(history, skip, new Date().toISOString());
    return decided.ok ? decided : ERR(decided.error);
  });
}

/** « Plus tard pour tous » on the card of an element the author named after the main sheets: it and the others still waiting are put off. */
export async function ecarterToutesLesFiches(conversationUuid: string, skip: SheetSkip): Promise<Resultat<{ runUuid: string }>> {
  return sheetAction(conversationUuid, async (tx, conv, history) => {
    const decided = decideSkipAll(history, await ficheCourante(tx, conv), skip, new Date().toISOString());
    return decided.ok ? decided : ERR(decided.error);
  });
}

/** « Proposer d'autres variantes » on a mini sheet card: the screenwriter answers with a new card of the same name. */
export async function demanderAutresVariantes(conversationUuid: string, nom: string): Promise<Resultat<{ runUuid: string }>> {
  return sheetAction(conversationUuid, async (_tx, _conv, history) => {
    const decided = decideOthers(history, nom, new Date().toISOString());
    return decided.ok ? decided : ERR(decided.error);
  });
}

// --- brief ------------------------------------------------------------------

export async function genererBrief(conversationUuid: string): Promise<Resultat> {
  const conv = await conversationParUuid(conversationUuid);
  if (!conv) return ERR("Conversation introuvable.");
  if (conv.profondeur !== "complete") return ERR("Le brief ne se génère que dans une conversation complète.");
  const messages = (conv.messages as MessageConversation[]) ?? [];
  if (!messages.some((m) => m.role === "user")) return ERR("Parle d'abord de ton projet à l'agent.");
  const [existant] = await db.select({ statut: briefs.statut }).from(briefs).where(eq(briefs.projectId, conv.projectId));
  if (existant?.statut === "valide") return ERR("Ce projet a déjà un brief validé : modifie-le section par section.");
  { const refus = await refusSiTacheActive(conv.id, "Une réponse de l'agent est déjà en cours.", ["tour", "brief"]); if (refus) return refus; }

  // No call to the model: the brief fills up over the conversation (the notes sheet). "Passer au briefing" only
  // freezes the sheet as it is into a draft, even if incomplete (what the user did not say stays "déduit" or empty).
  const [projet] = await db.select({ nom: projects.nom }).from(projects).where(eq(projects.id, conv.projectId));
  const genere = ficheVersBrief(await ficheCourante(db, conv), projet?.nom ?? "");
  await db.transaction(async (tx) => {
    await ecrireBrouillon(tx, conv.projectId, { contenu: genere.contenu, statuts: genere.statuts as Record<string, StatutChamp> });
    await tx.update(agentConversations).set({ etape: "brief", updatedAt: new Date() }).where(eq(agentConversations.id, conv.id));
  });
  return { ok: true };
}

export async function modifierChampBrief(projectId: number, section: string, valeur: unknown): Promise<Resultat> {
  if (!estCleSection(section)) return ERR(`Section de brief inconnue : « ${section} ».`);
  if (sectionsFigees(await lireConception(db, projectId)).includes(section)) {
    return ERR("Ce choix a été fait à la conception du projet : le changer reviendrait à refaire le projet (la langue touche tous les dialogues, la durée tout le découpage).");
  }
  const [current] = await db.select({ contenu: briefs.contenu }).from(briefs).where(eq(briefs.projectId, projectId));
  valeur = dropStaleVisuals(section, (current?.contenu as Record<string, unknown> | undefined)?.[section], valeur);
  const sous = sousSchemaSection(SCHEMA_BRIEF, section);
  if (sous) {
    const v = valider({ $schema: "https://json-schema.org/draft/2020-12/schema", ...sous }, valeur);
    if (!v.ok) return ERR(`Valeur invalide pour « ${section} » : ${v.erreurs.join(" ; ")}`);
  }
  // A project without a brief: the first manual edit creates a PARTIAL brief (style, notes…),
  // the source of the style clause even when the agent has not written anything yet.
  await creerBriefPartiel(db, projectId);
  await db.transaction(async (tx) => {
    const [b] = await tx.select().from(briefs).where(eq(briefs.projectId, projectId));
    if (!b) throw new Error("Brief introuvable.");
    const avant = (b.contenu as Record<string, unknown>)[section];
    await tx
      .update(briefs)
      .set({
        // The form sends the entries back with their id; one it lost (raw JSON edited) takes back the id of the entry it rewrites.
        contenu: { ...(b.contenu as Record<string, unknown>), [section]: sectionWithEntryIds(section, valeur, avant) },
        statuts: { ...(b.statuts as Record<string, StatutChamp>), [section]: "fourni" },
        version: b.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(briefs.id, b.id));
    await synchroniserClauseStyle(tx, projectId); // no effect on a draft: not yet the reference
    await attachAssetsToBrief(tx, projectId); // an entry added for an asset made by hand
    // The film's title is the PROJECT's: correcting it in the brief renames the project (a single name, everywhere).
    if (section === "titre" && typeof valeur === "string" && valeur.trim()) await tx.update(projects).set({ nom: valeur.trim() }).where(eq(projects.id, projectId));
  });
  return { ok: true };
}

/** The `notes-entretien` input, with the frame of a designed project (the music wanted: the model writes the `musique` section from it). */
async function entreeNotesDuProjet(tx: Parameters<typeof lireConception>[0], projectId: number, messages: MessageConversation[], fiche: Fiche) {
  const conception = await lireConception(tx, projectId);
  return entreeNotes(
    messages.map((m) => ({ role: m.role, content: contenuPourLlm(m) })),
    fiche,
    conception ? informationsFormat(conception) : undefined,
  );
}

/** The user's choices on a « changement de direction » card (lib/agents/chat-change.ts), one per line, in the card's order: only on the
 * screenwriter's last message, once. A kept line puts its old value back; a taken line stays, and a taken frame line goes into the design
 * itself (the steps ribbon follows) and is settled in the sheet. The choices then join the history, and the screenwriter reads the
 * resulting sheet on the next turn. */
export async function trancherChangement(conversationUuid: string, indexMessage: number, choix: ChoixLigne[]): Promise<Resultat<{ runUuid: string }>> {
  const conv = await conversationParUuid(conversationUuid);
  if (!conv) return ERR("Conversation introuvable.");
  const messages = (conv.messages as MessageConversation[]) ?? [];
  const m = messages[indexMessage];
  const carte = normaliserCarteChangement(m?.changement);
  if (!m || indexMessage !== messages.length - 1 || m.role !== "assistant" || !carte || carte.choix) return ERR("Ce choix n'est plus disponible : réponds dans la zone de saisie.");
  if (choix.length !== carte.points.length) return ERR("Le choix ne correspond plus à la carte : recharge la conversation.");
  const global = choixGlobal(choix);
  { const refus = await refusSiTacheActive(conv.id, "L'agent est déjà en train de répondre : attends sa réponse.", ["tour", "brief"]); if (refus) return refus; }

  await db.transaction(async (tx) => {
    const fiche = ficheApresDecision(await ficheCourante(tx, conv), carte, choix);
    await enregistrerFiche(tx, conv, fiche, messages.filter((x) => x.role === "user")); // with their card metadata, as in the worker
    const conception = await lireConception(tx, conv.projectId);
    const nouvelle = conception ? conceptionApresDecision(conception, carte, choix) : null;
    if (nouvelle) await ecrireConception(tx, conv.projectId, nouvelle);
    const marques = messages.map((x, i) => (i === indexMessage ? { ...x, changement: carteTranchee(carte, choix, global) } : x));
    await tx.update(agentConversations).set({ messages: marques, updatedAt: new Date() }).where(eq(agentConversations.id, conv.id));
  });
  return envoyerMessage(conversationUuid, messageDecision(carte, choix), undefined, global);
}

/** The card as stored once decided: the choice made on each line, and its own state (all kept, all taken, or a mix). */
function carteTranchee(carte: CarteChangement, choix: readonly ChoixLigne[], global: ChoixChangement): CarteChangement {
  return { ...carte, points: carte.points.map((p, i) => ({ ...p, choix: choix[i] })), choix: global };
}
