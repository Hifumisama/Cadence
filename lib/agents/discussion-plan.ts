import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { agentConversations, agentRuns, demandes, jobs, plans } from "../../db/schema";
import type { Tx } from "../clips/clip-order";
import { creerRun } from "./runs";
import { conversationParUuid, ouvrirConversation, type ConversationRow } from "./service-conversation";
import { ERR, refusSiTacheActive } from "./service-shared";
import type { MessageConversation, Resultat } from "./types";
import { entreeIterationPlan } from "./context";
import { traiterSortieDiscussion, type ContexteTourDiscussion } from "./discussion-output";
import { ajouterCarteDiscussion, CARTE_PERIMEE, carteAvecDemande, relireEtatPlanDiscussion, transitionAcceptation, type CarteDiscussion, type EtatPlanDiscussion } from "./discussion-card";
import { lancerDemandeIteration } from "../tasks/requests-iteration";
import { lireContexte, type LigneDemande } from "../tasks/requests-shared";
import { MAX_VIGNETTES_ITERATION } from "./iteration-clip";

export const SKILL_DISCUSSION_PLAN = "discussion-plan";
export type OptionsTourDiscussion = { essaiNumero?: number; montrerEssai?: boolean };
export type EssaiMontreDiscussion = { renduId: number; numero: number; maxVignettes: number };
type MessageDiscussion = MessageConversation & {
  discussion?: { contexte: ContexteTourDiscussion; carteId?: string };
  essaiMontre?: EssaiMontreDiscussion | null;
};
export type VueDiscussionPlan = {
  uuid: string;
  messages: (MessageDiscussion & { essaiRetire?: boolean })[];
  cartes: (CarteDiscussion & { renduId?: number; numeroRendu?: number })[];
  tour: { statut: typeof agentRuns.$inferSelect["statut"]; erreur: string | null } | null;
};
export type SuiviCarteDiscussion = Pick<CarteDiscussion, "id" | "etat" | "erreur"> & {
  uuidDiscussion: string;
  demandeId: number;
  renduId?: number;
  numeroRendu?: number;
};
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_MESSAGE = 4_000;
const MAX_HISTORIQUE = 8_000;

/** The recent exchange, newest first within the cap. `resume` says how a card shows up in it (the asset discussion shortens its long prompt). */
export function historiqueDiscussion<C extends { id: string }>(
  messages: (MessageConversation & { discussion?: { carteId?: string } })[],
  cartes: C[],
  resume: (carte: C) => unknown,
) {
  const historique: { role: string; contenu: string; carte?: unknown }[] = [];
  let total = 0;
  const cartesParId = new Map(cartes.map((carte) => [carte.id, carte]));
  for (const message of [...messages].reverse()) {
    const carteId = message.discussion?.carteId;
    const carte = carteId ? cartesParId.get(carteId) : undefined;
    const tour = { role: message.role, contenu: message.content, ...(carte ? { carte: resume(carte) } : {}) };
    total += JSON.stringify(tour).length;
    if (total > MAX_HISTORIQUE) break;
    historique.unshift(tour);
  }
  return historique;
}

const resumeCartePlan = (carte: CarteDiscussion) => ({ decisions: carte.decisions, raisons: carte.raisons, etat: carte.etat });

export async function ouvrirDiscussionPlan(planId: number) {
  const [plan] = await db.select({ projectId: plans.projectId }).from(plans).where(eq(plans.id, planId));
  if (!plan) return ERR("Plan introuvable.");
  return ouvrirConversation(plan.projectId, "plan", { id: planId }, "discussion");
}

function filDiscussion(tx: Tx, uuid: string) {
  return tx.select().from(agentConversations).where(and(
    eq(agentConversations.uuid, uuid),
    eq(agentConversations.portee, "plan"),
    eq(agentConversations.profondeur, "discussion"),
  )).for("update");
}

function derniereCarteAcceptee(cartes: CarteDiscussion[]) {
  return cartes.slice().reverse().find((carte) => carte.demandeId != null);
}

export async function nouvelleDiscussionPlan(planId: number): Promise<Resultat<{ conversationUuid: string }>> {
  const ouverte = await ouvrirDiscussionPlan(planId);
  if (!ouverte.ok) return ouverte;
  return db.transaction(async (tx) => {
    const [fil] = await filDiscussion(tx, ouverte.conversationUuid);
    if (!fil) return ERR("Discussion introuvable.");
    const refus = await refusSiTacheActive(fil.id, "Un tour est déjà en cours. Attends la réponse.", ["tour"], tx);
    if (refus) return refus;
    const carte = derniereCarteAcceptee(fil.cartesDiscussion);
    await tx.update(agentConversations).set({ messages: [], cartesDiscussion: carte ? [carte] : [], updatedAt: new Date() }).where(eq(agentConversations.id, fil.id));
    return { ok: true, conversationUuid: fil.uuid };
  });
}

export async function envoyerTourDiscussion(uuid: string, texte: string, options: OptionsTourDiscussion = {}): Promise<Resultat<{ runUuid: string }>> {
  if (!UUID.test(uuid)) return ERR("Discussion introuvable.");
  const content = texte.trim();
  if (!content) return ERR("Le message est vide.");
  if (content.length > MAX_MESSAGE) return ERR("Message trop long (4 000 caractères au plus).");
  if (options.essaiNumero != null && (!Number.isSafeInteger(options.essaiNumero) || options.essaiNumero < 1 || options.essaiNumero > 2_147_483_647)) return ERR("Numéro d’essai invalide.");
  return db.transaction(async (tx) => {
    const [fil] = await filDiscussion(tx, uuid);
    if (!fil || fil.cibleId == null) return ERR("Discussion introuvable.");
    const refus = await refusSiTacheActive(fil.id, "Un tour est déjà en cours. Attends la réponse.", ["tour"], tx);
    if (refus) return refus;
    const [plan] = await tx.select({ uuid: plans.uuid }).from(plans).where(and(eq(plans.id, fil.cibleId), eq(plans.projectId, fil.projectId)));
    if (!plan) return ERR("Plan introuvable.");
    const precedent = fil.messages as MessageDiscussion[];
    const historique = historiqueDiscussion(precedent, fil.cartesDiscussion, resumeCartePlan);
    const contexte = await entreeIterationPlan(tx, fil.projectId, plan.uuid, content, null, options.montrerEssai === true, { essaiNumero: options.essaiNumero });
    if ("erreur" in contexte) return ERR(contexte.erreur);
    const { planche } = contexte.entree as { planche?: { jobId: number; maxVignettes: number } };
    const message: MessageDiscussion = {
      role: "user", content, at: new Date().toISOString(),
      essaiMontre: planche && contexte.essaiNumero != null
        ? { renduId: planche.jobId, numero: contexte.essaiNumero, maxVignettes: planche.maxVignettes }
        : null,
    };
    const sources: ContexteTourDiscussion = {
      sources: contexte.contexte,
      omissions: [...contexte.omissions, ...(historique.length < precedent.length ? ["Les messages les plus anciens ont été omis."] : [])],
      essaiNumero: contexte.essaiNumero,
    };
    const run = await creerRun(tx, {
      skill: SKILL_DISCUSSION_PLAN, but: "tour", projectId: fil.projectId, conversationId: fil.id,
      entree: { ...contexte.entree, retourVisionnage: undefined, historiqueDiscussion: historique, message: content },
      options: { contexteDiscussion: sources, observe: contexte.observe },
      libelleSousTache: "Discussion du plan",
    });
    await tx.update(agentConversations).set({ messages: [...precedent, message], updatedAt: new Date() }).where(eq(agentConversations.id, fil.id));
    return { ok: true, runUuid: run.uuid };
  });
}

export async function enregistrerTourDiscussion(tx: Tx, run: { uuid: string; conversationId: number; entree: unknown; options: unknown }, sortie: unknown, vignettes?: number) {
  const { reponse, carte } = traiterSortieDiscussion(sortie, run.entree);
  const [fil] = await tx.select({ messages: agentConversations.messages, cartes: agentConversations.cartesDiscussion }).from(agentConversations)
    .where(and(eq(agentConversations.id, run.conversationId), eq(agentConversations.profondeur, "discussion"))).for("update");
  if (!fil) return;
  const { contexteDiscussion: contexte, observe } = (run.options ?? {}) as { contexteDiscussion?: ContexteTourDiscussion; observe?: EtatPlanDiscussion };
  const proposition: CarteDiscussion | null = carte && contexte && observe
    ? { ...carte, id: run.uuid, observe, essaiNumero: contexte.essaiNumero, etat: "proposee" }
    : null;
  const message: MessageDiscussion = {
    role: "assistant", content: reponse, at: new Date().toISOString(),
    ...(contexte ? { discussion: { contexte: { ...contexte, vignettes }, carteId: proposition?.id } } : {}),
  };
  await tx.update(agentConversations).set({
    messages: [...(fil.messages as MessageDiscussion[]), message],
    ...(proposition ? { cartesDiscussion: ajouterCarteDiscussion(fil.cartes, proposition) } : {}),
    updatedAt: new Date(),
  })
    .where(eq(agentConversations.id, run.conversationId));
}

export async function accepterCarteDiscussion(uuid: string, carteId: string): Promise<Resultat<{ carte: CarteDiscussion }>> {
  if (!UUID.test(uuid)) return ERR("Discussion introuvable.");
  return db.transaction(async (tx) => {
    const [fil] = await filDiscussion(tx, uuid);
    if (!fil || fil.cibleId == null) return ERR("Discussion introuvable.");
    const stockee = fil.cartesDiscussion.find((c) => c.id === carteId);
    if (!stockee) return ERR("Cette carte n’est plus dans la discussion.");
    const [precedente] = stockee.demandeId != null ? await tx.select().from(demandes).where(eq(demandes.id, stockee.demandeId)) : [];
    const carte = carteAvecDemande(stockee, precedente);
    if (carte.etat === "perimee" || carte.etat === "remplacee") return ERR(carte.erreur ?? "Cette carte a été remplacée.");
    if (carte.etat !== "proposee" && carte.etat !== "echec") return { ok: true, carte };
    const premiereAcceptation = stockee.demandeId == null;
    if (premiereAcceptation) {
      const refus = await refusSiTacheActive(fil.id, "Un tour est déjà en cours. Attends la réponse.", ["tour"], tx);
      if (refus) return refus;
    }
    const courant = await relireEtatPlanDiscussion(tx, fil.cibleId);
    if (!courant) return ERR("Plan introuvable.");
    const apres = precedente ? lireContexte(precedente).carteDiscussion?.apres : undefined;
    const suivante = transitionAcceptation(carte, courant, apres);
    if (suivante.etat === "acceptee") {
      const { description, dureeSecondes, references, reglages } = carte.decisions;
      const resume = [
        description ? `Intention : ${description.slice(0, 200)}${description.length > 200 ? "…" : ""}` : "",
        dureeSecondes != null ? `Durée : ${dureeSecondes} s` : "",
        references?.ajouter.length ? `Ajouter ${references.ajouter.join(", ")}` : "",
        references?.retirer.length ? `Retirer ${references.retirer.join(", ")}` : "",
        reglages?.creativite ? (reglages.creativite === "extreme" ? "Temps fort" : "Mise en scène normale") : "",
      ].filter(Boolean).join(" · ");
      const raisons = Object.values(carte.raisons).join(" ");
      const relance = await lancerDemandeIteration(fil.uuid, {
        retour: `${resume}. ${raisons}`.trim().slice(0, 800),
        depuisNumero: carte.essaiNumero,
        carte: { decisions: carte.decisions, suivi: { id: carte.id, observe: carte.observe, ...(apres ? { apres, reprendreRendu: true } : {}) } },
      }, tx);
      if (!relance.ok) return relance;
      suivante.demandeId = relance.demandeId;
    }
    // Close the discussion only on a successful first launch. A retry or a duplicate click can arrive during a new discussion.
    const clore = premiereAcceptation && suivante.etat === "acceptee";
    await tx.update(agentConversations).set({
      ...(clore ? { messages: [], cartesDiscussion: [suivante] } : { cartesDiscussion: fil.cartesDiscussion.map((c) => c.id === carteId ? suivante : c) }),
      updatedAt: new Date(),
    }).where(eq(agentConversations.id, fil.id));
    if (suivante.etat === "perimee") return ERR(CARTE_PERIMEE);
    return { ok: true, carte: suivante };
  });
}

function vueCarte(carte: CarteDiscussion, demande?: LigneDemande) {
  const ctx = demande ? lireContexte(demande) : null;
  return { ...carteAvecDemande(carte, demande), renduId: ctx?.jobId, numeroRendu: ctx?.numeroRendu };
}

export async function lireSuiviCarteDiscussion(planId: number): Promise<SuiviCarteDiscussion | null> {
  const [fil] = await db.select({ uuid: agentConversations.uuid, cartes: agentConversations.cartesDiscussion })
    .from(agentConversations).where(and(
      eq(agentConversations.portee, "plan"), eq(agentConversations.profondeur, "discussion"), eq(agentConversations.cibleId, planId),
    ));
  const carte = fil ? derniereCarteAcceptee(fil.cartes) : undefined;
  if (!fil || carte?.demandeId == null) return null;
  const [demande] = await db.select().from(demandes).where(eq(demandes.id, carte.demandeId));
  const { id, etat, erreur, renduId, numeroRendu } = vueCarte(carte, demande);
  return { uuidDiscussion: fil.uuid, demandeId: carte.demandeId, id, etat, erreur, renduId, numeroRendu };
}

async function lireMessagesDiscussion(tx: Tx, fil: ConversationRow) {
  const messages = fil.messages as MessageDiscussion[];
  const envoyes = messages.filter((m) => m.role === "user");
  const anciens = envoyes.some((m) => m.essaiMontre === undefined);
  const runs = messages.length ? await tx.select({
    statut: agentRuns.statut,
    erreur: agentRuns.erreur,
    renduId: sql<number | null>`(${agentRuns.entree}->'planche'->>'jobId')::int`,
    numero: sql<number | null>`(${agentRuns.entree}->'essai'->>'numero')::int`,
    maxVignettes: sql<number | null>`(${agentRuns.entree}->'planche'->>'maxVignettes')::int`,
  }).from(agentRuns).where(and(eq(agentRuns.conversationId, fil.id), eq(agentRuns.skill, SKILL_DISCUSSION_PLAN)))
    .orderBy(desc(agentRuns.id)).limit(anciens ? envoyes.length : 1) : [];
  const dernier = runs[0];
  if (!anciens) return { messages, tour: dernier ? { statut: dernier.statut, erreur: dernier.erreur } : null };

  // Every send posts a run in the same transaction. The last N runs match the N user messages since the last reset.
  let index = envoyes.length - 1;
  const complets = messages.map((message): MessageDiscussion => {
    if (message.role !== "user") return message;
    const run = runs[index--];
    if (message.essaiMontre !== undefined || run?.renduId == null || run.numero == null) return message;
    return { ...message, essaiMontre: { renduId: run.renduId, numero: run.numero, maxVignettes: run.maxVignettes ?? MAX_VIGNETTES_ITERATION } };
  });
  return { messages: complets, tour: dernier ? { statut: dernier.statut, erreur: dernier.erreur } : null };
}

export async function lireDiscussionPlan(uuid: string): Promise<VueDiscussionPlan | null> {
  return db.transaction(async (tx) => {
    const fil = await conversationParUuid(uuid, tx);
    if (!fil || fil.profondeur !== "discussion" || fil.portee !== "plan" || fil.cibleId == null) return null;
    const ids = fil.cartesDiscussion.flatMap((c) => c.demandeId != null ? [c.demandeId] : []);
    const [lignes, { messages, tour }] = await Promise.all([
      ids.length ? tx.select().from(demandes).where(inArray(demandes.id, ids)) : [],
      lireMessagesDiscussion(tx, fil),
    ]);
    const rendus = [...new Set(messages.flatMap((m) => m.essaiMontre ? [m.essaiMontre.renduId] : []))];
    const presents = rendus.length ? await tx.select({ id: jobs.id }).from(jobs)
      .where(and(eq(jobs.planId, fil.cibleId), inArray(jobs.id, rendus), eq(jobs.statut, "termine"), isNotNull(jobs.cheminSortie))) : [];
    const disponibles = new Set(presents.map((r) => r.id));
    const parId = new Map(lignes.map((d) => [d.id, d]));
    const cartes = fil.cartesDiscussion.map((c) => vueCarte(c, c.demandeId != null ? parId.get(c.demandeId) : undefined));
    return {
      uuid, cartes, tour,
      messages: messages.map((m) => m.essaiMontre && !disponibles.has(m.essaiMontre.renduId) ? { ...m, essaiRetire: true } : m),
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

/** Authorize the requested attempt against the live thread, including turns saved before the message stored its attempt. */
export async function lireSourcePlancheDiscussion(uuid: string, renduId: number) {
  return db.transaction(async (tx) => {
    const fil = await conversationParUuid(uuid, tx);
    if (!fil || fil.profondeur !== "discussion" || fil.portee !== "plan" || fil.cibleId == null) return null;
    const { messages } = await lireMessagesDiscussion(tx, fil);
    const essai = messages.find((m) => m.essaiMontre?.renduId === renduId)?.essaiMontre;
    if (!essai) return null;
    const [rendu] = await tx.select({ cheminSortie: jobs.cheminSortie }).from(jobs)
      .where(and(eq(jobs.id, renduId), eq(jobs.planId, fil.cibleId), eq(jobs.statut, "termine")));
    return rendu?.cheminSortie ? { cheminSortie: rendu.cheminSortie, maxVignettes: essai.maxVignettes } : null;
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
