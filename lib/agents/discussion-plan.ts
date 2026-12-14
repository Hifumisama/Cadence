import { and, eq } from "drizzle-orm";
import { db } from "../../db";
import { agentConversations, plans } from "../../db/schema";
import type { Tx } from "../clips/clip-order";
import { creerRun } from "./runs";
import { ouvrirConversation } from "./service-conversation";
import { ERR, refusSiTacheActive } from "./service-shared";
import type { MessageConversation, Resultat } from "./types";
import { entreeIterationPlan } from "./context";
import { traiterSortieDiscussion, type ContexteTourDiscussion } from "./discussion-output";

export const SKILL_DISCUSSION_PLAN = "discussion-plan";
export type OptionsTourDiscussion = { essaiNumero?: number; montrerEssai?: boolean };
type MessageDiscussion = MessageConversation & { discussion?: { contexte: ContexteTourDiscussion; carte?: ReturnType<typeof traiterSortieDiscussion>["carte"] } };
const MAX_MESSAGE = 4_000;
const MAX_HISTORIQUE = 8_000;

function historiqueDiscussion(messages: MessageDiscussion[]) {
  const historique: { role: string; contenu: string; carte?: unknown }[] = [];
  let total = 0;
  for (const message of [...messages].reverse()) {
    const tour = { role: message.role, contenu: message.content, ...(message.discussion?.carte ? { carte: message.discussion.carte } : {}) };
    total += JSON.stringify(tour).length;
    if (total > MAX_HISTORIQUE) break;
    historique.unshift(tour);
  }
  return historique;
}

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

export async function nouvelleDiscussionPlan(planId: number): Promise<Resultat<{ conversationUuid: string }>> {
  const ouverte = await ouvrirDiscussionPlan(planId);
  if (!ouverte.ok) return ouverte;
  return db.transaction(async (tx) => {
    const [fil] = await filDiscussion(tx, ouverte.conversationUuid);
    if (!fil) return ERR("Discussion introuvable.");
    const refus = await refusSiTacheActive(fil.id, "Un tour est déjà en cours. Attends la réponse.", ["tour"], tx);
    if (refus) return refus;
    await tx.update(agentConversations).set({ messages: [], updatedAt: new Date() }).where(eq(agentConversations.id, fil.id));
    return { ok: true, conversationUuid: fil.uuid };
  });
}

export async function envoyerTourDiscussion(uuid: string, texte: string, options: OptionsTourDiscussion = {}): Promise<Resultat<{ runUuid: string }>> {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uuid)) return ERR("Discussion introuvable.");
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
    const message = { role: "user", content, at: new Date().toISOString() } satisfies MessageConversation;
    const precedent = fil.messages as MessageDiscussion[];
    const historique = historiqueDiscussion(precedent);
    const contexte = await entreeIterationPlan(tx, fil.projectId, plan.uuid, content, null, options.montrerEssai === true, { essaiNumero: options.essaiNumero });
    if ("erreur" in contexte) return ERR(contexte.erreur);
    const sources: ContexteTourDiscussion = {
      sources: contexte.contexte,
      omissions: [...contexte.omissions, ...(historique.length < precedent.length ? ["Les messages les plus anciens ont été omis."] : [])],
      essaiNumero: contexte.essaiNumero,
    };
    const run = await creerRun(tx, {
      skill: SKILL_DISCUSSION_PLAN, but: "tour", projectId: fil.projectId, conversationId: fil.id,
      entree: { ...contexte.entree, retourVisionnage: undefined, historiqueDiscussion: historique, message: content },
      options: { contexteDiscussion: sources },
      libelleSousTache: "Discussion du plan",
    });
    await tx.update(agentConversations).set({ messages: [...precedent, message], updatedAt: new Date() }).where(eq(agentConversations.id, fil.id));
    return { ok: true, runUuid: run.uuid };
  });
}

export async function enregistrerTourDiscussion(tx: Tx, run: { conversationId: number; entree: unknown; options: unknown }, sortie: unknown, vignettes?: number) {
  const { reponse, carte } = traiterSortieDiscussion(sortie, run.entree);
  const [fil] = await tx.select({ messages: agentConversations.messages }).from(agentConversations)
    .where(and(eq(agentConversations.id, run.conversationId), eq(agentConversations.profondeur, "discussion"))).for("update");
  if (!fil) return;
  const contexte = (run.options as { contexteDiscussion?: ContexteTourDiscussion } | null)?.contexteDiscussion;
  const message: MessageDiscussion = {
    role: "assistant", content: reponse, at: new Date().toISOString(),
    ...(contexte ? { discussion: { contexte: { ...contexte, vignettes }, carte } } : {}),
  };
  await tx.update(agentConversations).set({ messages: [...(fil.messages as MessageDiscussion[]), message], updatedAt: new Date() })
    .where(eq(agentConversations.id, run.conversationId));
}
