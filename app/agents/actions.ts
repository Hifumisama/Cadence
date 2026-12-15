"use server";

/**
 * SERVER API OF THE AGENT SYSTEM — what the interface (step-by-step popup) calls.
 * Types: lib/agents/types.ts. Reads: lib/agents/queries-agents.ts. Design:
 * the proposal lifecycle: en_generation → prete → appliquee (or echouee / annulee).
 *
 * Principles (decisions of 2026-10-02):
 * - Nothing is written to the business tables without `appliquerSelection` (the code applies a proposal on its own,
 *   there is no review screen any more). Everything else writes conversations, briefs (draft) and proposals.
 * - Two depths: `courte` (Consigne → Proposition → Appliqué) and `complete`
 *   (Conversation → Brief → Proposition → Appliqué).
 * - One conversation per (project, scope, target). `ouvrirConversation` resumes,
 *   `nouvelleConversation` overwrites the previous one.
 * - Model calls are TASKS in the queue (agent_runs, single GPU resource): the actions that
 *   launch them return immediately (`runUuid`); the UI polls
 *   `lireConversation` / `lireProposition` (field `tache`) or the header panel
 *   (/api/taches) until completion. Closing the popup interrupts nothing.
 * - Each action returns `{ ok: true, ... } | { ok: false, erreur }`: never an exception
 *   for a business case.
 *
 * Typical flow — creating a project (complete depth):
 *   const { conversationUuid } = await ouvrirConversation(projectId, "projet", null, "complete");
 *   await envoyerMessage(conversationUuid, "Un phare où le sel recouvre tout…"); // task « tour »
 *   // … lireConversation(conversationUuid).tache switches to "termine", messages gets the reply;
 *   // briefPret = true → the notes sheet is complete: a brief DRAFT already exists, the UI offers « Voir le briefing »
 *   await genererBrief(conversationUuid);                    // freezes the sheet as a draft (immediate), even if incomplete
 *   // lireBrief(projectId); modifierChampBrief(projectId, "arc", "…") marks the section « fourni »
 *   const { propositionUuid } = await genererProposition(conversationUuid); // skeleton: immediate, no LLM
 *   // lireProposition(propositionUuid): groups, counters, overwrites…
 *   await appliquerSelection(propositionUuid);               // transaction: all or nothing (`ids` limits it to some changes)
 *
 * Typical flow — short iteration (asset prompt):
 *   const { conversationUuid } = await ouvrirConversation(pid, "asset", { code: "CHAR_maya" }, "courte");
 *   await genererProposition(conversationUuid, { consigne: "Regard plus dur, cheveux courts" }); // task
 *   await affiner(propositionUuid, "Garde le regard, rends les cheveux plus courts");
 *   await appliquerSelection(propositionUuid, { confirmeEcrasement: true });
 *
 * Server-side safeguards (the UI does not need to redo them, only display them):
 * - scope lock: a change outside the requested scope is refused
 *   (`refuseRaison`, warning `hors_portee`);
 * - overwriting a validated item requires `confirmeEcrasement: true`;
 * - a `bloque` change (mechanical check) is not applied until it is
 *   fixed (`corrigerChangement`);
 * - the selection is applied in ONE transaction (all or nothing), then the proposal becomes
 *   `appliquee` (changes blocked or refused outright are left out);
 * - a new proposal in the same conversation marks the previous one `annulee`;
 * - a short scope without instruction, a brief already validated, a turn already running: clear error.
 */

import { revalidatePath } from "next/cache";
import * as service from "@/lib/agents/service-conversation";
import { PORTEES, type CibleDemandee, type Profondeur, type Portee, type Resultat } from "@/lib/agents/types";
import { z } from "zod";
import { VIAS, type ViaMessage } from "@/lib/agents/chat-trace";
import { SHEET_TARGETS, type SheetSkip, type SheetValidation } from "@/lib/agents/visual-sheet";
import { idSchema, texteSchema, uuidSchema, verifier } from "@/lib/validation/args";

const cibleSchema = z.object({ id: idSchema.optional(), uuid: uuidSchema.optional(), code: z.string().max(255).optional() });

/** Writes invalidate the page cache: the popup then re-reads its data through
 * the reads of lib/agents/queries-agents.ts. */
async function rafraichir<T extends { ok: boolean }>(r: T): Promise<T> {
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

// --- Conversation -----------------------------------------------------------

/** Opens the conversation for (project, scope, target): resumes it if it exists, creates it
 * otherwise. `cible` designates the existing target (episode: `{ id }`, clip: `{ uuid }`, asset:
 * `{ code }` or `{ id }`); null for the `projet` scope. `profondeur` is only taken into account
 * at creation (default: `complete` for a project, `courte` otherwise). `reprise` says whether a
 * conversation already existed (the UI shows « conversation en cours reprise »). */
export async function ouvrirConversation(
  projectId: number,
  portee: Portee,
  cible: CibleDemandee | null,
  profondeur?: Profondeur,
): Promise<Resultat<{ conversationUuid: string; reprise: boolean }>> {
  const v = verifier(z.tuple([idSchema, z.enum(PORTEES), cibleSchema.nullable(), z.string().max(20).optional()]), [projectId, portee, cible, profondeur]);
  if (!v.ok) return v;
  return rafraichir(await service.ouvrirConversation(projectId, portee, cible, profondeur));
}

/** DESIGNED project whose screenwriter hook failed: retries it (never a regeneration of a successful hook). */
export async function relancerAccroche(conversationUuid: string): Promise<Resultat> {
  const v = verifier(uuidSchema, conversationUuid);
  if (!v.ok) return v;
  return rafraichir(await service.relancerAccroche(conversationUuid));
}

/** Complete depth: adds the user's message and starts a conversation turn
 * (task). Refused if a turn is already running on this conversation. */
export async function envoyerMessage(conversationUuid: string, texte: string, via?: ViaMessage): Promise<Resultat<{ runUuid: string }>> {
  const v = verifier(z.tuple([uuidSchema, texteSchema(), z.enum(VIAS).optional()]), [conversationUuid, texte, via]);
  if (!v.ok) return v;
  return rafraichir(await service.envoyerMessage(conversationUuid, texte, undefined, undefined, via));
}

/** Reply through a screenwriter choice card (selected labels): the text sent is formulated server-side. */
export async function repondreAuChoix(conversationUuid: string, libelles: string[]): Promise<Resultat<{ runUuid: string }>> {
  const v = verifier(z.tuple([uuidSchema, z.array(texteSchema(1000)).max(50)]), [conversationUuid, libelles]);
  if (!v.ok) return v;
  return rafraichir(await service.repondreAuChoix(conversationUuid, libelles));
}

/** Choices on a « changement de direction » card: keep or take, one per line of the card. */
export async function trancherChangement(conversationUuid: string, indexMessage: number, choix: ("garder" | "nouveau")[]): Promise<Resultat<{ runUuid: string }>> {
  const v = verifier(z.tuple([uuidSchema, z.number().int().min(0), z.array(z.enum(["garder", "nouveau"])).min(1).max(50)]), [conversationUuid, indexMessage, choix]);
  if (!v.ok) return v;
  return rafraichir(await service.trancherChangement(conversationUuid, indexMessage, choix));
}

/** « Annuler » on a removal traced under a message, or « Retirer » / « Garder » on the confirmation of a validated sheet's removal. */
export async function agirSurRetrait(conversationUuid: string, indexMessage: number, indexRetrait: number, action: "annuler" | "retirer" | "garder"): Promise<Resultat> {
  const v = verifier(z.tuple([uuidSchema, z.number().int().min(0), z.number().int().min(0), z.enum(["annuler", "retirer", "garder"])]), [conversationUuid, indexMessage, indexRetrait, action]);
  if (!v.ok) return v;
  return rafraichir(await service.agirSurRetrait(conversationUuid, indexMessage, indexRetrait, action));
}

// --- Mini sheet cards -------------------------------------------------------

const sheetRefSchema = z.object({ cible: z.enum(SHEET_TARGETS), nom: texteSchema(120) });

/** « Valider » on a mini sheet card. The values are checked in full by the service. */
export async function validerFiche(conversationUuid: string, validation: SheetValidation): Promise<Resultat<{ runUuid: string }>> {
  const v = verifier(z.tuple([uuidSchema, sheetRefSchema.extend({ valeurs: z.record(z.string(), z.unknown()) })]), [conversationUuid, validation]);
  if (!v.ok) return v;
  return rafraichir(await service.validerFiche(conversationUuid, validation));
}

export async function ecarterFiche(conversationUuid: string, skip: SheetSkip): Promise<Resultat<{ runUuid: string }>> {
  const v = verifier(z.tuple([uuidSchema, sheetRefSchema]), [conversationUuid, skip]);
  if (!v.ok) return v;
  return rafraichir(await service.ecarterFiche(conversationUuid, skip));
}

/** « Plus tard pour tous » : met de côté la fiche de la carte et celles des autres éléments nommés qui attendent. */
export async function ecarterToutesLesFiches(conversationUuid: string, skip: SheetSkip): Promise<Resultat<{ runUuid: string }>> {
  const v = verifier(z.tuple([uuidSchema, sheetRefSchema]), [conversationUuid, skip]);
  if (!v.ok) return v;
  return rafraichir(await service.ecarterToutesLesFiches(conversationUuid, { cible: skip.cible, nom: skip.nom }));
}

export async function demanderAutresVariantes(conversationUuid: string, nom: string): Promise<Resultat<{ runUuid: string }>> {
  const v = verifier(z.tuple([uuidSchema, texteSchema(120)]), [conversationUuid, nom]);
  if (!v.ok) return v;
  return rafraichir(await service.demanderAutresVariantes(conversationUuid, nom));
}

// --- Brief ------------------------------------------------------------------

/** Manually corrects a brief section (top-level key: `arc`, `style`, `lieux`…).
 * The value is validated against the brief schema; the section switches to the `fourni` status.
 * Valid on a draft as well as on the project's validated brief. */
export async function modifierChampBrief(projectId: number, section: string, valeur: unknown): Promise<Resultat> {
  const v = verifier(z.tuple([idSchema, z.string().max(80), z.unknown()]), [projectId, section, valeur]);
  if (!v.ok) return v;
  return rafraichir(await service.modifierChampBrief(projectId, section, valeur));
}

// --- Proposition ------------------------------------------------------------

