import { and, eq } from "drizzle-orm";
import { db } from "../../db";
import { agentConversations, plans } from "../../db/schema";
import type { Tx } from "../clips/clip-order";
import { creerRun } from "./runs";
import { ouvrirConversation } from "./service-conversation";
import { ERR, refusSiTacheActive } from "./service-shared";
import type { MessageConversation, Resultat } from "./types";

export const SKILL_DISCUSSION_PLAN = "discussion-plan";
export type OptionsTourDiscussion = { essaiNumero?: number; montrerEssai?: boolean };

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
  if (content.length > 20_000) return ERR("Message trop long (20 000 caractères au plus).");
  return db.transaction(async (tx) => {
    const [fil] = await filDiscussion(tx, uuid);
    if (!fil || fil.cibleId == null) return ERR("Discussion introuvable.");
    const refus = await refusSiTacheActive(fil.id, "Un tour est déjà en cours. Attends la réponse.", ["tour"], tx);
    if (refus) return refus;
    const [plan] = await tx.select({ uuid: plans.uuid }).from(plans).where(and(eq(plans.id, fil.cibleId), eq(plans.projectId, fil.projectId)));
    if (!plan) return ERR("Plan introuvable.");
    const message = { role: "user", content, at: new Date().toISOString() } satisfies MessageConversation;
    const messages = [...(fil.messages as MessageConversation[]), message];
    const run = await creerRun(tx, {
      skill: SKILL_DISCUSSION_PLAN, but: "tour", projectId: fil.projectId, conversationId: fil.id,
      entree: { planUuid: plan.uuid, messages, ...options },
      libelleSousTache: "Discussion du plan",
    });
    await tx.update(agentConversations).set({ messages, updatedAt: new Date() }).where(eq(agentConversations.id, fil.id));
    return { ok: true, runUuid: run.uuid };
  });
}

export async function enregistrerTourDiscussion(tx: Tx, conversationId: number, sortie: unknown) {
  const reponse = (sortie as { reponse?: unknown } | null)?.reponse;
  if (typeof reponse !== "string" || !reponse.trim()) throw new Error("La discussion a reçu une réponse vide.");
  const [fil] = await tx.select({ messages: agentConversations.messages }).from(agentConversations)
    .where(and(eq(agentConversations.id, conversationId), eq(agentConversations.profondeur, "discussion"))).for("update");
  if (!fil) return;
  const message = { role: "assistant", content: reponse.trim(), at: new Date().toISOString() } satisfies MessageConversation;
  await tx.update(agentConversations).set({ messages: [...(fil.messages as MessageConversation[]), message], updatedAt: new Date() })
    .where(eq(agentConversations.id, conversationId));
}
