import { and, eq } from "drizzle-orm";
import { db } from "../../db";
import { agentConversations, agentRuns, assets, briefs, plans, projects, propositions } from "../../db/schema";
import { horsAffiches } from "../../lib/assets/assets-visible";
import { sortieVersBrief } from "../../lib/agents/brief";
import { ecrireBrouillon } from "../../lib/agents/brief-db";
import { entreeTour, messageBriefPret } from "../../lib/agents/brief-input";
import { contenuPourLlm, normaliserSequence, sequenceValidee } from "../../lib/agents/chat-sequence";
import { applyValidatedSynopsis, normaliserSynopsis, synopsisValide } from "../../lib/agents/chat-synopsis";
import { AUCUN_RETRAIT, appliquerNotesEtRetraits, changementsDeFiche, detailsAPreciser, ficheComplete, keepSettledSections, manquesEssentiels, manquesFiche, quotedEnding, type Fiche, type Retraits } from "../../lib/agents/sheet";
import { ficheCourante, enregistrerFiche } from "../../lib/agents/sheet-db";
import { informationsFormat, verrousDeConception } from "../../lib/projects/design";
import { arretDemande, demandeAuScenariste } from "../../lib/agents/sheet";
import { isChangeDecision, isSheetAction, type SentMessage } from "../../lib/agents/card-messages";
import { renameToValidated } from "../../lib/agents/sheet-write";
import { normaliseSheetCard } from "../../lib/agents/sheet-card";
import { coveredBySheet, pendingSheet, sheetTurn, turnSheetCard } from "../../lib/agents/sheet-flow";
import type { SheetCard } from "../../lib/agents/visual-sheet";
import { carteChangement, normaliserCarteChangement, pointsCadre } from "../../lib/agents/chat-change";
import { normaliserQuestions } from "../../lib/agents/chat-questions";
import { lireConception } from "../../lib/projects/design-db";
import { creerRun } from "../../lib/agents/runs";
import { ecrireAfficheEtGenerer } from "../../lib/agents/poster-clap";
import { BUT_PROMPT_FICHE } from "../../lib/agents/sheet-prompt";
import { ecrirePromptFiche } from "../../lib/agents/sheet-prompt-db";
import { BUT_ESSAI, ecrireEssaiTraduit, terminerEssaiSansPrompt } from "../../lib/agents/asset-attempt";
import { VARIANTE_AFFICHE } from "../../lib/llm/variants";
import type { ChangementBrut } from "../../lib/agents/changes";
import {
  depuisCorrectionPlan,
  depuisPlanAInserer,
  depuisPromptAffiche,
  depuisPromptAsset,
  depuisRegistreAsset,
  depuisScenarioEpisode,
  depuisSceneAInserer,
  depuisScenarioScene,
  depuisTraitement,
  type EpisodeCourant,
  type SortiePromptAffiche,
  type SortiePromptAsset,
  type SortieScenarioEpisode,
  type SortieScenarioScene,
  type SortieTraitement,
} from "../../lib/agents/conversion";
import { mergeEpisodeLines } from "../../lib/agents/screenplay-checks";
import { writingMoments } from "../../lib/clips/moments";
import { finaliserLot, runsDuLot } from "../../lib/agents/batches";
import { PAS_ORDRE_SOUS_TACHE, episodeIdDeCle, groupeEpisode, rangSousTache, sceneIdDeCle } from "../../lib/agents/batches-pure";
import { traitementDeScene } from "../../lib/agents/treatment";
import { entreeScenarioEpisode } from "../../lib/agents/context";
import { codeDeCleAsset } from "../../lib/agents/registry";
import { enregistrerChangements } from "../../lib/agents/proposal-db";
import type { PlaceScene, Position } from "../../lib/agents/types";
import type { Tx } from "../../lib/clips/clip-order";
import { planUuidDeCle } from "../../lib/agents/sheets";
import { depuisRelecture, type EntreeRelecture, type SortieRelecture } from "../../lib/agents/review";
import { scenes } from "../../db/schema";
import { depuisInventaire, inventoryElements, type OptionsRunInventaire, type SortieInventaire } from "../../lib/agents/inventory";
import { assetsACreer, ecrireReferencesDesTaches, phraseBilan } from "../../lib/agents/inventory-db";
import { lireVueEpisode } from "../../lib/agents/view-operations/view-episode";
import { PREFIXE_SANS_ECRITURE, contexteDepuisEntree, decisionsEffectives, raisonSansEcriture, type SortieIterationPlan } from "../../lib/agents/iteration-clip";
import type { InfosExecution } from "./preparation";
import { depuisCompilationH3ir, depuisRetouche } from "../../lib/h3ir/conversion";
import { estResultatRetouche } from "../../lib/h3ir/retouch";
import { SKILL_H3IR, type ResultatH3ir } from "../../lib/h3ir/result";
import { phraseSignature, signatureDuProjet } from "../../lib/styles/signature";
import type { MessageConversation, TraceRetrait } from "../../lib/agents/types";
import { normaliserChoix } from "../../lib/agents/choice";
import { SKILL_REFERENCES_PLAN, type SortieReferencesPlan } from "../../lib/agents/references-clip";
import { brutsManquants, decisionSortieReferencesPlan } from "../../lib/h3ir/preparation";
import { registreCodesTypes } from "../../lib/h3ir/preparation-db";
import { ecrireReferencesPlan } from "../../lib/h3ir/references-write";

/** What the validated result of an agent-system task becomes, INSIDE the transaction that writes it (worker/llm.ts): a failure here cancels everything and the task is marked failed.
 * - `tour`        : either the coverage grid of a message (skill `couverture-entretien`, which then posts the agent's turn), or the agent's message, which joins the conversation (`briefPret` is decided in code);
 * - `brief`       : a DRAFT brief is written (never over a validated brief);
 * - `proposition` : the changes are built IN CODE from the skill's JSON;
 * - `affiche`     : the clap poster (lib/agents/poster-clap.ts): the written prompt launches the image generation;
 * - `prompt-fiche`: the registry asset of a validated mini sheet is written (lib/agents/sheet-prompt.ts). */

type RunAgent = typeof agentRuns.$inferSelect;
type OptionsRunAgent = { modele?: string; variante?: string; position?: Position; sceneVoisineId?: number | null; place?: PlaceScene };

export async function postTraiterRun(tx: Tx, run: RunAgent, json: unknown, execution: InfosExecution = {}): Promise<void> {
  if (!run.but) return; // call outside the agents system (npm run llm:task): nothing to do
  if (run.but === "tour") {
    if (run.skill === "notes-entretien") return postNotes(tx, run, json);
    // The screenwriter's hook (first message of a designed project) is filed like an agent turn: it opens the conversation.
    return postTour(tx, run, json as { reponse: string });
  }
  if (run.but === "brief") return postBrief(tx, run, json as Record<string, unknown>);
  // The clap poster: the prompt written by `prompt-asset` (variant `affiche`) immediately launches the generation of the project's poster (automatic adoption).
  if (run.but === "affiche") {
    if (run.projectId == null) throw new Error("Affiche sans projet.");
    return ecrireAfficheEtGenerer(tx, run.projectId, run.options, json as { affiche?: unknown });
  }
  // The prompt of a character or a set, started when its mini sheet was validated (lib/agents/sheet-prompt.ts).
  if (run.but === BUT_PROMPT_FICHE) {
    if (run.projectId == null) throw new Error("Prompt de fiche sans projet.");
    return ecrirePromptFiche(tx, run.projectId, run.options, json as { promptGeneration?: unknown });
  }
  // An attempt at an asset's sheet: the translated prompt launches the attempt in the image queue.
  if (run.but === BUT_ESSAI) return ecrireEssaiTraduit(tx, run.options, json as { promptGeneration?: unknown }, run.entree);
  if (run.but === "proposition") return postProposition(tx, run, json, execution);
}

export function processInterviewNotes(avant: Fiche, sortie: unknown, history: readonly MessageConversation[], verrous: readonly string[]) {
  const messages = history.map((m) => ({ role: m.role, content: contenuPourLlm(m) }));
  const utilisateur = messages.filter((m) => m.role === "user").map((m) => m.content);
  // The same messages with their card metadata: what the business rules (stop, request, closing) read.
  const sent = history.filter((m) => m.role === "user");
  const last = history.at(-1);
  // The card handler already applied the decision. There are no new facts for the notes to write.
  // Same for a mini sheet button: the validation was written by the service, « Plus tard » and « d'autres variantes » say nothing new.
  if (last?.role === "user" && (isChangeDecision(last) || isSheetAction(last))) {
    return { messages, utilisateur, sent, fiche: avant, changements: [], cadre: [], retraits: AUCUN_RETRAIT };
  }
  // The conversation with its choice cards: what a clicked option holds besides its label proves only the card's point.
  const spoken = history.map((m, i) => ({ ...messages[i]!, choix: m.choix, choisis: m.choisis, via: m.via }));
  // The whole conversation (the agent's questions included) bounds the delegations: « je te laisse décider » only counts for the question asked.
  // The frame of a designed project (duration, language, style, music « aucune ») has one source, the form: the notes never write it.
  sortie = renameToValidated(sortie, history, avant);
  const { fiche: notee, retraits } = appliquerNotesEtRetraits(avant, sortie, utilisateur, spoken, verrous);
  // A validation (a card's button, or a short assent under the sequence) says nothing else: no change card, and nothing settled is rewritten.
  // « Valider la séquence »: the sheet takes exactly that list, its strong moment marked, whatever the notes copied.
  const validee = sequenceValidee(history);
  if (validee) {
    const kept = keepSettledSections(avant, notee, "moments", sortie);
    const fiche: Fiche = { ...kept, contenu: { ...kept.contenu, moments: validee }, statuts: { ...kept.statuts, moments: "fourni" } };
    return { messages, utilisateur, sent, fiche, changements: [], cadre: [], retraits: AUCUN_RETRAIT };
  }
  const synopsis = synopsisValide(history);
  if (synopsis !== null) {
    const fiche = applyValidatedSynopsis(keepSettledSections(avant, notee, "arc", sortie), synopsis, quotedEnding(sortie, utilisateur, spoken));
    return { messages, utilisateur, sent, fiche, changements: [], cadre: [], retraits: AUCUN_RETRAIT };
  }
  const changements = changementsDeFiche(avant, notee, sortie, utilisateur, spoken);
  const cadre = pointsCadre(avant, sortie, verrous, utilisateur, spoken);
  return { messages, utilisateur, sent, fiche: notee, changements, cadre, retraits };
}

/** Whether the CODE closes the interview right after the notes, without a screenwriter's turn: the sheet has just become complete, and
 * nothing waits for an answer (a change card, a question or a request: the screenwriter answers first, then `postTour` publishes the
 * « prêt » state). A stop asked by the user (button or sentence) closes right away. `complete`: the sheet is complete AND no main mini
 * sheet is pending; `heldBefore`: one was pending before this message (the interview was then not closed, however complete the sheet). */
export function closesInterview(avant: Fiche, complete: boolean, utilisateur: readonly SentMessage[], hasCard: boolean, heldBefore = false): boolean {
  const dernier = utilisateur[utilisateur.length - 1] ?? "";
  return complete && (arretDemande(dernier) || (!hasCard && !demandeAuScenariste(dernier))) && (heldBefore || !ficheComplete(avant, utilisateur.slice(0, -1)));
}

/** Interview notes (skill `notes-entretien`): a short call posted BEFORE each agent turn. It returns a PATCH of the notes sheet with the quotes that prove it; the code checks the quotes, applies the patch, decides by itself what is missing
 * and when the sheet is complete (then it becomes the draft brief, without any writing call). This is where the agent's turn is posted, with the updated sheet and what remains to ask (or « c'est complet »). */
async function postNotes(tx: Tx, run: RunAgent, sortie: unknown) {
  if (run.conversationId == null) return;
  const [conv] = await tx.select().from(agentConversations).where(eq(agentConversations.id, run.conversationId));
  if (!conv) return; // conversation overwritten in the meantime
  const avant = await ficheCourante(tx, conv);
  const conception = await lireConception(tx, conv.projectId);
  const history = (conv.messages as MessageConversation[]) ?? [];
  const { messages, sent, fiche, changements, cadre, retraits } = processInterviewNotes(avant, sortie, history, verrousDeConception(conception));
  for (const r of retraits.ignores) console.warn(`[retraits] conversation ${conv.id} : « ${r.nom} » ignoré (${r.raison})`);
  // What was taken out is traced under the message that asked: « Annuler » puts it back (service-conversation.ts, annulerRetrait).
  const stored = withRetraits((conv.messages as MessageConversation[]) ?? [], retraits);
  if (stored !== conv.messages) await tx.update(agentConversations).set({ messages: stored }).where(eq(agentConversations.id, conv.id));
  // The tone or the heart that changes is applied at once (the user said it); the card can put it back (« Garder l'ancien »).
  // A main mini sheet neither validated nor put off holds the interview open, however complete the sheet.
  const complete = (await enregistrerFiche(tx, conv, fiche, sent)) && !pendingSheet(fiche, history);
  // A settled point the user just changed (the story, or the frame of a designed project): the screenwriter says it and a card under his
  // message lets the user keep the old version, take the new one or mix them (lib/agents/chat-change.ts), before anything is announced.
  const carte = carteChangement(avant, changements, cadre);
  const pourLaNote = [...cadre.map((c) => ({ cle: c.cle, libelle: c.cle, avant: String(avant.contenu[c.cle] ?? ""), apres: String(c.valeur) })), ...changements];
  if (closesInterview(avant, complete, sent, carte !== null, pendingSheet(avant, history.slice(0, -1)) !== null)) {
    // The sheet has just become complete: it is the CODE that announces it (summary, assumptions, « étape suivante » button), without an agent
    // turn. If the user carries on, the agent resumes to refine (« complète » note of entreeTour).
    const messagesStockes = [...stored, { role: "assistant", content: messageBriefPret(fiche), at: new Date().toISOString() }];
    await tx.update(agentConversations).set({ messages: messagesStockes, briefPret: true, resteADefinir: [], etape: "conversation", updatedAt: new Date() }).where(eq(agentConversations.id, conv.id));
    return;
  }
  await creerRun(tx, {
    skill: "conversation-agent",
    entree: entreeTour(
      messages,
      fiche,
      { manques: manquesEssentiels(fiche), details: detailsAPreciser(fiche, sent).filter((d) => !coveredBySheet(d.cle, history)).map((d) => d.libelle), complete, sent, history },
      conception ? informationsFormat(conception) : undefined,
      pourLaNote,
    ),
    but: "tour",
    // `sheetTurn`: what the card of the output is checked against (lib/llm/checks.ts); none expected under a change card.
    options: carte ? { changement: carte, sheetTurn: null } : { sheetTurn: sheetTurn(fiche, history) ?? undefined },
    projectId: conv.projectId,
    conversationId: conv.id,
  });
}

/** The history with the removals traced under the user's last message (the one the notes just read); the same array when there is none. */
export function withRetraits(history: MessageConversation[], retraits: Retraits): MessageConversation[] {
  const traces: TraceRetrait[] = [
    ...retraits.faits.map((r): TraceRetrait => ({ section: r.section, nom: r.nom, etat: "retire", entree: r.entree, index: r.index, details: r.details })),
    ...retraits.aConfirmer.map((r): TraceRetrait => ({ section: r.section, nom: r.nom, etat: "a_confirmer" })),
  ];
  const i = history.length - 1;
  if (!traces.length || history[i]?.role !== "user") return history;
  return history.map((m, j) => (j === i ? { ...m, retraits: traces } : m));
}

const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function visibleInterviewReply(response: string, hasCard: boolean): string {
  // A field name between backticks: the screenwriter has no reason to write one to the user.
  const fieldName = /`(?:sequence|synopsis|questions|choix|carteFiche|r[ée]ponse|reflexion|resteADefinir)`/i;
  // Numbered planning and simultaneous references to a card field and the reply field (trace 485).
  const cardField = /\bdans le champ\s+[«`"]\s*(?:sequence|synopsis|questions|choix|carteFiche)\s*[»`"]/i;
  const replyField = /[«`"]\s*r[ée]ponse\s*[»`"]/i;
  const planning = /^\s*\d+[.)]\s+(?:Je vais (?:générer|rédiger)|Ma réponse doit)\b/im;
  const leaked = fieldName.test(response) || (cardField.test(response) && replyField.test(response) && planning.test(response));
  if (!leaked) return response;
  return hasCard ? "Voici la carte pour poursuivre." : "Je n’ai pas pu formuler ma réponse. Tu peux me demander de reprendre.";
}

type TurnOutput = { reponse: string;choix?: unknown; sequence?: unknown; questions?: unknown; synopsis?: unknown; carteFiche?: unknown };

/** The screenwriter's message as stored. Under a change card, the card is alone: the user decides the change first, and what the turn
 * also proposed (answer cards, questions, sequence, synopsis, mini sheet) is dropped. A mini sheet card is alone too. Each card is optional
 * and dropped when malformed. `sheet`: the mini sheet card as the conversation allows it (lib/agents/sheet-flow.ts). */
export function turnMessage(
  sortie: TurnOutput,
  choix: ReturnType<typeof normaliserChoix>,
  changement: ReturnType<typeof normaliserCarteChangement>,
  sheet: SheetCard | null = normaliseSheetCard(sortie.carteFiche),
): MessageConversation {
  const carteFiche = changement ? null : sheet;
  const alone = Boolean(changement || carteFiche);
  const sequence = alone ? null : normaliserSequence(sortie.sequence);
  const synopsis = alone ? null : normaliserSynopsis(sortie.synopsis);
  const questions = alone ? null : normaliserQuestions(sortie.questions);
  const cards = alone ? null : choix;
  return {
    role: "assistant",
    content: visibleInterviewReply(sortie.reponse, Boolean(cards || sequence || synopsis || changement || questions || carteFiche)),
    at: new Date().toISOString(),
    ...(cards && !questions ? { choix: cards } : {}),
    ...(questions ? { questions } : {}),
    ...(sequence ? { sequence } : {}),
    ...(synopsis ? { synopsis } : {}),
    ...(changement ? { changement } : {}),
    ...(carteFiche ? { carteFiche } : {}),
  };
}

/** The « prêt » button waits while a change card is still to decide. */
export const readyAfterTurn = (complete: boolean, message: MessageConversation): boolean => complete && !(message.changement && !(message.changement as { choix?: unknown }).choix);

async function postTour(tx: Tx, run: RunAgent, sortie: TurnOutput) {
  if (run.conversationId == null) return;
  const [conv] = await tx.select().from(agentConversations).where(eq(agentConversations.id, run.conversationId));
  if (!conv) return; // conversation overwritten in the meantime: the turn is lost, without error
  // Choice cards: optional, validated here; an invalid shape is ignored and the message stays text only.
  const choix = normaliserChoix(sortie.choix);
  // The change card was built by the notes step (postNotes) and travels with this turn's task.
  const changement = normaliserCarteChangement((run.options as { changement?: unknown } | null)?.changement);
  const history = (conv.messages as MessageConversation[]) ?? [];
  const fiche = await ficheCourante(tx, conv);
  const message = turnMessage(sortie, choix, changement, turnSheetCard(sortie.carteFiche, fiche, history));
  const messages = [...history, message];
  const utilisateur = messages.filter((m) => m.role === "user");
  // « Prêt » is decided IN CODE, from the notes sheet (postNotes): the essentials and the details settled, after enough exchanges.
  // Once the screenwriter has answered, the sheet alone decides (with the pending mini sheets); the draft brief is written in the same transaction as the button.
  const complete = (await enregistrerFiche(tx, conv, fiche, utilisateur)) && !pendingSheet(fiche, history);
  const pret = readyAfterTurn(complete, message);
  // What the code notes as not said (the model's own list is no longer kept).
  const reste = manquesFiche(fiche).map(majuscule).filter((x, i, l) => l.indexOf(x) === i);
  await tx
    .update(agentConversations)
    .set({ messages, briefPret: pret, resteADefinir: reste.slice(0, 12), etape: "conversation", updatedAt: new Date() })
    .where(eq(agentConversations.id, conv.id));
}

async function postBrief(tx: Tx, run: RunAgent, sortie: Record<string, unknown>) {
  if (run.projectId == null) throw new Error("Brief sans projet.");
  await ecrireBrouillon(tx, run.projectId, sortieVersBrief(sortie));
  if (run.conversationId != null) {
    await tx.update(agentConversations).set({ etape: "brief", updatedAt: new Date() }).where(eq(agentConversations.id, run.conversationId));
  }
}

async function postProposition(tx: Tx, run: RunAgent, json: unknown, execution: InfosExecution) {
  if (run.propositionId == null) throw new Error("Tâche de proposition sans proposition.");
  const [prop] = await tx.select().from(propositions).where(eq(propositions.id, run.propositionId));
  if (!prop) return; // proposal deleted in the meantime
  if (prop.statut !== "en_generation") return; // rejected during generation: we write nothing
  const options = (run.options ?? {}) as OptionsRunAgent;
  const scope = { type: prop.portee as "projet" | "episode" | "plan" | "asset", cibleId: prop.cibleId };
  // Batch: this task is only a SUB-TASK (one episode) of a larger proposal.
  if (prop.lot) {
    if (run.skill === "prompt-asset") return postSousTacheRegistre(tx, run, prop, scope, json as SortiePromptAsset);
    if (run.skill === SKILL_H3IR) return postSousTacheFicheH3ir(tx, run, prop, scope, json as ResultatH3ir);
    if (run.skill === "relecture-scenario") return postSousTacheRelecture(tx, run, prop, scope, json as SortieRelecture);
    if (run.skill === "traitement-episode") return postSousTacheTraitement(tx, run, prop, scope, json as SortieTraitement);
    if (run.skill === "scenario-scene") return postSousTacheScene(tx, run, prop, scope, json as SortieScenarioScene);
    if (run.skill === "inventaire-assets") return postInventaire(tx, run, prop, scope, json as SortieInventaire); // a group of scenes of a long film
    return postSousTacheLot(tx, run, prop, scope, mergeEpisodeLines(json as SortieScenarioEpisode));
  }

  let bruts: ChangementBrut[] = [];
  // The presentation poster is the `affiche` variant of the `prompt-asset` skill: same output, different conversion.
  const estAffiche = run.skill === "prompt-asset" && options.variante === VARIANTE_AFFICHE;
  if (run.skill === "prompt-asset" && !estAffiche) {
    if (prop.cibleId == null) throw new Error("Proposition d'asset sans cible.");
    const [asset] = await tx.select().from(assets).where(eq(assets.id, prop.cibleId));
    if (!asset) throw new Error("L'asset visé n'existe plus.");
    bruts = depuisPromptAsset(json as SortiePromptAsset, {
      id: asset.id,
      code: asset.code,
      type: asset.type,
      methodeGeneration: asset.methodeGeneration,
      deriveDeId: asset.deriveDeId,
    });
  } else if (estAffiche) {
    if (prop.cibleId == null) throw new Error("Proposition d'affiche sans cible.");
    const [asset] = await tx.select().from(assets).where(eq(assets.id, prop.cibleId));
    if (!asset) throw new Error("L'affiche visée n'existe plus.");
    const entree = run.entree as { titre?: string; personnages?: { image?: number }[] };
    bruts = depuisPromptAffiche(json as SortiePromptAffiche, asset, {
      titre: entree.titre ?? "",
      nbImages: (entree.personnages ?? []).filter((p) => p.image).length,
    });
  } else if (run.skill === "scenario-episode") {
    const sortie = mergeEpisodeLines(json as SortieScenarioEpisode);
    if (prop.portee === "plan") {
      if (prop.cibleId == null) throw new Error("Proposition de plan sans cible.");
      const [plan] = await tx.select({ uuid: plans.uuid, titre: plans.titre }).from(plans).where(eq(plans.id, prop.cibleId));
      if (!plan) throw new Error("Le plan visé n'existe plus.");
      bruts = depuisCorrectionPlan(sortie, plan);
    } else if (prop.portee === "episode" && prop.cibleId != null) {
      if (options.place) {
        const courant = await episodeCourant(tx, prop.projectId, prop.cibleId);
        bruts = depuisSceneAInserer(sortie, { episodeId: prop.cibleId, place: options.place, titresPris: courant.scenes.map((s) => s.titre) });
      } else if (options.position) {
        bruts = depuisPlanAInserer(sortie, { episodeId: prop.cibleId, position: options.position, sceneId: options.sceneVoisineId ?? null });
      } else {
        bruts = depuisScenarioEpisode(sortie, await episodeCourant(tx, prop.projectId, prop.cibleId), { dureeCibleSecondes: await dureeCibleDuProjet(tx, prop.projectId), moments: writingMoments(run.entree) });
      }
    } else {
      throw new Error(`Portée « ${prop.portee} » non prise en charge pour le skill scenario-episode.`);
    }
  } else if (run.skill === SKILL_H3IR) {
    // The sheet of ONE clip compiled by Open H3 IR (worker/h3ir.ts): a sheet alone, with no asset to create; it is written without review (lib/tasks/requests-*.ts).
    if (prop.cibleId == null) throw new Error("Proposition de fiche sans plan.");
    const [plan] = await tx.select({ uuid: plans.uuid, titre: plans.titre }).from(plans).where(eq(plans.id, prop.cibleId));
    if (!plan) throw new Error("Le plan visé n'existe plus.");
    // « Partir de cet essai »: the attempt's prompt was retouched (worker/h3ir.ts) instead of being recompiled; the rest is the same (description, duration written with the sheet).
    bruts = estResultatRetouche(json) ? depuisRetouche(json, plan) : depuisCompilationH3ir(json as ResultatH3ir, plan, { signature: await signatureVideo(tx, prop.projectId) });
    // Recompilation from « Itérer » (lib/agents/service-clips.ts, genererReecriturePlan): the compiled decisions (description, duration, clip settings) are written
    // with the sheet, in the same application; the references follow the compilation's manifest.
    const o = (run.options ?? {}) as { descriptionNouvelle?: unknown; dureeNouvelle?: unknown; reglagesNouveaux?: { creativite?: unknown; styleCamera?: unknown } | null };
    const nouvelle = typeof o.descriptionNouvelle === "string" ? o.descriptionNouvelle.trim() : "";
    const duree = typeof o.dureeNouvelle === "number" && Number.isInteger(o.dureeNouvelle) ? o.dureeNouvelle : null;
    const rg = o.reglagesNouveaux ?? null;
    const reglages = rg ? { ...(typeof rg.creativite === "string" ? { creativite: rg.creativite } : {}), ...(typeof rg.styleCamera === "string" ? { styleCamera: rg.styleCamera } : {}) } : {};
    if (nouvelle || duree != null || Object.keys(reglages).length) {
      for (const b of bruts) {
        if (b.cibleType === "fiche") {
          b.apres = { ...(b.apres as object), ...(nouvelle ? { description: nouvelle } : {}), ...(duree != null ? { dureeGenerationSecondes: duree } : {}), ...(Object.keys(reglages).length ? { reglages } : {}) };
        }
      }
    }
  } else if (run.skill === "inventaire-assets") {
    // The assets the clips call for and that the registry does not have (creations without prompt, written afterwards), and each clip's references.
    return postInventaire(tx, run, prop, scope, json as SortieInventaire);
  } else if (run.skill === SKILL_REFERENCES_PLAN) {
    // The choice of a clip's references (preparation, wave 4a): references written right away, or missing asset creations to apply first.
    return postReferencesPlan(tx, run, prop, scope, json as SortieReferencesPlan);
  } else if (run.skill === "iteration-plan") {
    // Correction after viewing: DECISIONS (no change here), recompiled afterwards by Open H3 IR; or nothing (the diagnosis alone) with the reason.
    if (prop.cibleId == null) throw new Error("Correction de plan sans plan.");
    return postIteration(tx, run, prop, scope, json as SortieIterationPlan, execution);
  } else {
    throw new Error(`Skill « ${run.skill} » : pas de conversion en proposition.`);
  }

  await enregistrerChangements(tx, prop.id, prop.projectId, scope, bruts);
  if (prop.conversationId != null) {
    await tx.update(agentConversations).set({ etape: "proposition", updatedAt: new Date() }).where(eq(agentConversations.id, prop.conversationId));
  }
}

/** Asset inventory (a single call, or a group of scenes of a long film): the asset creations become changes; the references of the
 * clips that cite only existing assets are written RIGHT AWAY (lib/agents/inventory-db.ts), the others at application, after the creations.
 * Group of a batch: its lines replace those it had posted (re-run), what the other groups propose is not re-proposed, then the next
 * group is posted (only once), with the assets already proposed; finally the batch decides its status. */
async function postInventaire(
  tx: Tx,
  run: RunAgent,
  prop: typeof propositions.$inferSelect,
  scope: { type: "projet" | "episode" | "plan" | "asset"; cibleId: number | null },
  sortie: SortieInventaire,
) {
  const cle = prop.lot ? run.cleSousTache : null;
  if (prop.lot && !cle) throw new Error("Groupe d'inventaire sans clé de sous-tâche.");
  const registre = await tx.select({ code: assets.code, type: assets.type, description: assets.description }).from(assets).where(and(eq(assets.projectId, prop.projectId), horsAffiches));
  // The effects, objects and powers of the brief that the agent read (run input): a VFX is only accepted if it is drawn from one.
  const elements = inventoryElements((run.entree as { brief?: unknown } | null)?.brief);
  const autres = cle ? await assetsACreer(tx, prop.id, { saufSousTache: cle }) : [];
  const bruts = depuisInventaire(sortie, registre.map((a) => ({ code: a.code, type: a.type, description: a.description ?? "" })), {
    elements,
    proposes: autres,
  });
  if (cle) {
    const base = rangSousTache(await runsDuLot(tx, prop.id), cle) * PAS_ORDRE_SOUS_TACHE;
    await enregistrerChangements(tx, prop.id, prop.projectId, scope, bruts, { sousTache: cle, baseOrdre: base });
  } else {
    await enregistrerChangements(tx, prop.id, prop.projectId, scope, bruts);
  }
  // The references: written now if they cite only existing assets; a proposed asset (not refused) makes them wait for the application.
  const bilan = await ecrireReferencesDesTaches(tx, prop.projectId, [{ entree: run.entree, options: run.options, resultat: sortie }], await assetsACreer(tx, prop.id));

  if (cle) {
    const options = (run.options ?? {}) as OptionsRunInventaire;
    const [suivant, ...reste] = options.suite ?? [];
    const dejaPose = suivant ? (await runsDuLot(tx, prop.id)).some((r) => r.cle === suivant.cle) : true;
    if (suivant && !dejaPose) {
      const proposes = (await assetsACreer(tx, prop.id)).map((a) => ({ code: a.code, type: a.type, description: a.description }));
      await creerRun(tx, {
        skill: "inventaire-assets",
        entree: { ...suivant.entree, ...(proposes.length ? { assetsDejaProposes: proposes } : {}) },
        options: { plans: suivant.plans, suite: reste } satisfies OptionsRunInventaire,
        but: "proposition",
        projectId: prop.projectId,
        conversationId: prop.conversationId,
        propositionId: prop.id,
        cleSousTache: suivant.cle,
        libelleSousTache: suivant.libelle,
      });
    }
    await finaliserLot(tx, prop.id, { runTermineId: run.id });
    return;
  }
  // Nothing to add: the proposal says so (with the model's notes) rather than showing an empty list.
  const phrase = phraseBilan(bilan);
  if (bruts.length === 0 || phrase) {
    const notes = (sortie.notes ?? "").trim();
    const [p] = await tx.select({ resume: propositions.resume }).from(propositions).where(eq(propositions.id, prop.id));
    const resume = bruts.length === 0 ? `Le registre suffit : aucun asset à ajouter.${notes ? ` ${notes}` : ""}` : (p?.resume ?? "");
    await tx.update(propositions).set({ resume: [resume, phrase].filter(Boolean).join(" ") }).where(eq(propositions.id, prop.id));
  }
  if (prop.conversationId != null) {
    await tx.update(agentConversations).set({ etape: "proposition", updatedAt: new Date() }).where(eq(agentConversations.id, prop.conversationId));
  }
}

/** The episode as it is now (title, summary, scenes, clips): what the conversion compares to the skill's output. */
async function episodeCourant(tx: Tx, projectId: number, episodeId: number): Promise<EpisodeCourant> {
  const ep = await entreeScenarioEpisode(tx, projectId, episodeId, "");
  if (!ep) throw new Error("L'épisode visé n'existe plus.");
  const entree = ep.entree as { episode: { titre: string; resume: string }; scenesExistantes: { id: number; titre: string }[] };
  const lesPlans = await tx.select({ uuid: plans.uuid, titre: plans.titre, sceneId: plans.sceneId }).from(plans).where(eq(plans.episodeId, episodeId));
  return { id: episodeId, titre: entree.episode.titre, resume: entree.episode.resume, scenes: entree.scenesExistantes, plans: lesPlans };
}

/** The target duration of an episode, as the project's brief carries it (null without a brief or duration). */
async function dureeCibleDuProjet(tx: Tx, projectId: number): Promise<number | null> {
  const [b] = await tx.select({ contenu: briefs.contenu }).from(briefs).where(eq(briefs.projectId, projectId));
  const d = (b?.contenu as { dureeEpisodeSecondes?: unknown } | undefined)?.dureeEpisodeSecondes;
  return typeof d === "number" && d > 0 ? d : null;
}

/** A sub-task of a screenplay batch (one episode): its changes REPLACE those it had already posted (re-run) without touching the other
 * sub-tasks, in the same transaction as its result (idempotent: replaying the same result doubles nothing); then the batch decides its status. */
async function postSousTacheLot(
  tx: Tx,
  run: RunAgent,
  prop: typeof propositions.$inferSelect,
  scope: { type: "projet" | "episode" | "plan" | "asset"; cibleId: number | null },
  sortie: SortieScenarioEpisode,
) {
  const cle = run.cleSousTache;
  const episodeId = episodeIdDeCle(cle);
  if (!cle || episodeId == null || run.skill !== "scenario-episode") throw new Error(`Sous-tâche de lot inconnue (« ${cle ?? "?"} », skill « ${run.skill} »).`);
  const bruts = depuisScenarioEpisode(sortie, await episodeCourant(tx, prop.projectId, episodeId), {
    prefixeCle: `ep${episodeId}-`,
    groupe: groupeEpisode(episodeId),
    signalerEcrasement: true,
    dureeCibleSecondes: await dureeCibleDuProjet(tx, prop.projectId),
    moments: writingMoments(run.entree),
  });
  const base = rangSousTache(await runsDuLot(tx, prop.id), cle) * PAS_ORDRE_SOUS_TACHE;
  await enregistrerChangements(tx, prop.id, prop.projectId, scope, bruts, { sousTache: cle, baseOrdre: base });
  await finaliserLot(tx, prop.id, { runTermineId: run.id });
}

/** A sub-task of the « traitements » batch (one episode): the breakdown into scenes becomes scene creations, with their treatment. The changes of the
 * sub-task REPLACE those it had posted (re-run), then the batch decides its status. */
async function postSousTacheTraitement(
  tx: Tx,
  run: RunAgent,
  prop: typeof propositions.$inferSelect,
  scope: { type: "projet" | "episode" | "plan" | "asset"; cibleId: number | null },
  sortie: SortieTraitement,
) {
  const cle = run.cleSousTache;
  const episodeId = episodeIdDeCle(cle);
  if (!cle || episodeId == null) throw new Error(`Sous-tâche de traitement inconnue (« ${cle ?? "?"} »).`);
  const duree = await dureeCibleDuProjet(tx, prop.projectId);
  if (duree == null) throw new Error("Le brief ne donne plus de durée d'épisode : le traitement ne peut pas répartir les scènes.");
  const bruts = depuisTraitement(sortie, await episodeCourant(tx, prop.projectId, episodeId), {
    dureeEpisodeSecondes: duree,
    prefixeCle: `ep${episodeId}-`,
    groupe: groupeEpisode(episodeId),
  });
  const base = rangSousTache(await runsDuLot(tx, prop.id), cle) * PAS_ORDRE_SOUS_TACHE;
  await enregistrerChangements(tx, prop.id, prop.projectId, scope, bruts, { sousTache: cle, baseOrdre: base });
  await finaliserLot(tx, prop.id, { runTermineId: run.id });
}

/** A sub-task of the « scénarios » batch written per scene (`scene:<id>`): the clips of the scene, durations brought back to its target, on the scene as it is now.
 * Replaces what the sub-task had posted (re-run), then the batch decides its status. */
async function postSousTacheScene(
  tx: Tx,
  run: RunAgent,
  prop: typeof propositions.$inferSelect,
  scope: { type: "projet" | "episode" | "plan" | "asset"; cibleId: number | null },
  sortie: SortieScenarioScene,
) {
  const cle = run.cleSousTache;
  const sceneId = sceneIdDeCle(cle);
  if (!cle || sceneId == null) throw new Error(`Sous-tâche de scène inconnue (« ${cle ?? "?"} »).`);
  const [sc] = await tx.select({ id: scenes.id, episodeId: scenes.episodeId, titre: scenes.titre, fonction: scenes.fonction, traitement: scenes.traitement }).from(scenes).where(eq(scenes.id, sceneId));
  const t = sc ? traitementDeScene(sc.traitement) : null;
  if (!sc || !t) throw new Error("La scène n'existe plus ou n'a plus de traitement.");
  const bruts = depuisScenarioScene(sortie, await episodeCourant(tx, prop.projectId, sc.episodeId), { id: sc.id, titre: sc.titre, fonction: sc.fonction ?? "", dureeCibleSecondes: t.dureeCibleSecondes }, {
    prefixeCle: `sc${sc.id}-`,
    groupe: groupeEpisode(sc.episodeId),
    moments: writingMoments(run.entree),
  });
  const base = rangSousTache(await runsDuLot(tx, prop.id), cle) * PAS_ORDRE_SOUS_TACHE;
  await enregistrerChangements(tx, prop.id, prop.projectId, scope, bruts, { sousTache: cle, baseOrdre: base });
  await finaliserLot(tx, prop.id, { runTermineId: run.id });
}

/** A sub-task of the « relectures » batch (one episode): the screenplay corrections are translated into clip changes (handles → uuid, on the episode as it is NOW)
 * that REPLACE those the sub-task had posted (re-run). The order of the clips must be the one the model read: otherwise a handle would target another clip,
 * the sub-task fails and is re-run. Then the batch decides its status. */
async function postSousTacheRelecture(
  tx: Tx,
  run: RunAgent,
  prop: typeof propositions.$inferSelect,
  scope: { type: "projet" | "episode" | "plan" | "asset"; cibleId: number | null },
  sortie: SortieRelecture,
) {
  const cle = run.cleSousTache;
  const episodeId = episodeIdDeCle(cle);
  if (!cle || episodeId == null) throw new Error(`Sous-tâche de relecture inconnue (« ${cle ?? "?"} »).`);
  const vue = await lireVueEpisode(tx, prop.projectId, episodeId);
  if (!vue) throw new Error("L'épisode relu n'existe plus.");
  const luParLeModele = (run.options as { planUuids?: string[] } | null)?.planUuids;
  if (luParLeModele && (luParLeModele.length !== vue.plans.length || luParLeModele.some((u, i) => vue.plans[i]?.uuid !== u))) {
    throw new Error("Les plans de l'épisode ont changé (ajoutés, supprimés ou déplacés) pendant la relecture : relance-la.");
  }
  const { bruts } = depuisRelecture(sortie, vue, run.entree as EntreeRelecture, { groupe: groupeEpisode(episodeId) });
  const base = rangSousTache(await runsDuLot(tx, prop.id), cle) * PAS_ORDRE_SOUS_TACHE;
  await enregistrerChangements(tx, prop.id, prop.projectId, scope, bruts, { sousTache: cle, baseOrdre: base });
  await finaliserLot(tx, prop.id, { runTermineId: run.id });
}

/** A sub-task of the « registre » batch (a master): the asset is created if it does not exist (description from the
 * brief + prompt), otherwise its prompt is proposed. Same rule as for an episode: its changes
 * REPLACE those it had posted (re-run), idempotent, then the batch decides its status. */
async function postSousTacheRegistre(
  tx: Tx,
  run: RunAgent,
  prop: typeof propositions.$inferSelect,
  scope: { type: "projet" | "episode" | "plan" | "asset"; cibleId: number | null },
  sortie: SortiePromptAsset,
) {
  const cle = run.cleSousTache;
  const code = codeDeCleAsset(cle);
  if (!cle || !code) throw new Error(`Sous-tâche de registre inconnue (« ${cle ?? "?"} »).`);
  const entree = run.entree as { asset?: { code?: string; type?: string; descriptionCanonique?: string; promptActuel?: string } };
  const type = entree.asset?.type;
  if (!type) throw new Error("Sous-tâche de registre sans type d'asset.");
  const [existant] = await tx.select().from(assets).where(and(eq(assets.projectId, prop.projectId), eq(assets.code, code)));
  const suffixe = code.includes("_") ? code.slice(code.indexOf("_") + 1) : code;
  const bruts = depuisRegistreAsset(sortie, {
    code,
    type,
    suffixe,
    description: entree.asset?.descriptionCanonique ?? "",
    descriptionVide: existant ? !(existant.description ?? "").trim() : false,
    existant: existant
      ? { id: existant.id, code: existant.code, type: existant.type, methodeGeneration: existant.methodeGeneration, deriveDeId: existant.deriveDeId }
      : null,
  });
  // What the user types between the launch and the application is never overwritten.
  const siInchange = { description: entree.asset?.descriptionCanonique ?? "", promptGeneration: entree.asset?.promptActuel ?? "" };
  const gardes = bruts.map((c) => (c.operation === "modifier" ? { ...c, apres: { ...(c.apres as Record<string, unknown>), siInchange } } : c));
  const base = rangSousTache(await runsDuLot(tx, prop.id), cle) * PAS_ORDRE_SOUS_TACHE;
  await enregistrerChangements(tx, prop.id, prop.projectId, scope, gardes, { sousTache: cle, baseOrdre: base });
  await finaliserLot(tx, prop.id, { runTermineId: run.id });
}

/** The sentence that opens a compiled video prompt: the project's style signature, "" without one. */
async function signatureVideo(tx: Tx, projectId: number): Promise<string> {
  const [projet] = await tx.select({ clauseStyle: projects.clauseStyle, stylePromptImage: projects.stylePromptImage }).from(projects).where(eq(projects.id, projectId));
  return phraseSignature(signatureDuProjet(projet));
}

/** An Open H3 IR sub-task of a sheets batch (a compilable clip, lib/h3ir/engine.ts): its compiled sheet, filed under its episode and its scene,
 * with no asset to create. Same rule as the other batches: its changes REPLACE those it had posted (re-run), then the batch decides its status. */
async function postSousTacheFicheH3ir(
  tx: Tx,
  run: RunAgent,
  prop: typeof propositions.$inferSelect,
  scope: { type: "projet" | "episode" | "plan" | "asset"; cibleId: number | null },
  res: ResultatH3ir,
) {
  const cle = run.cleSousTache;
  const planUuid = planUuidDeCle(cle);
  if (!cle || !planUuid) throw new Error(`Sous-tâche de fiche inconnue (« ${cle ?? "?"} »).`);
  const [plan] = await tx.select({ uuid: plans.uuid, titre: plans.titre, episodeId: plans.episodeId, sceneId: plans.sceneId }).from(plans).where(and(eq(plans.uuid, planUuid), eq(plans.projectId, prop.projectId)));
  if (!plan) throw new Error("Le plan visé n'existe plus.");
  const [scene] = plan.sceneId != null ? await tx.select({ titre: scenes.titre }).from(scenes).where(eq(scenes.id, plan.sceneId)) : [];
  const bruts = depuisCompilationH3ir(res, plan, { groupe: groupeEpisode(plan.episodeId), sousGroupe: scene?.titre ?? null, signature: await signatureVideo(tx, prop.projectId) });
  const base = rangSousTache(await runsDuLot(tx, prop.id), cle) * PAS_ORDRE_SOUS_TACHE;
  await enregistrerChangements(tx, prop.id, prop.projectId, scope, bruts, { sousTache: cle, baseOrdre: base });
  await finaliserLot(tx, prop.id, { runTermineId: run.id });
}

/** The choice of a clip's references by the small `references-plan` skill (called only when the code had doubts, lib/h3ir/preparation.ts). With no asset to
 * create, the references are written RIGHT AWAY on the clip (never over references posted in the meantime, except `rechoisir`) and the proposal is
 * closed (« appliquée »); with missing ones (two at most, valid code and parent), these are asset creations that the request applies, and the
 * references (missing ones included) are written in the same transaction (lib/agents/service-proposals.ts, `appliquerSelection`). */
async function postReferencesPlan(
  tx: Tx,
  run: RunAgent,
  prop: typeof propositions.$inferSelect,
  scope: { type: "projet" | "episode" | "plan" | "asset"; cibleId: number | null },
  sortie: SortieReferencesPlan,
) {
  if (prop.cibleId == null) throw new Error("Choix des références sans plan.");
  const d = decisionSortieReferencesPlan(sortie, await registreCodesTypes(tx, prop.projectId));
  const rechoisir = (run.options as { rechoisir?: boolean } | null)?.rechoisir === true;
  const ecartes = d.ecartes.length ? ` Écarté${d.ecartes.length > 1 ? "s" : ""} : ${d.ecartes.map((e) => `${e.code} (${e.raison})`).join(", ")}.` : "";
  const notes = (sortie.notes ?? "").trim();
  if (d.manquants.length === 0) {
    await enregistrerChangements(tx, prop.id, prop.projectId, scope, []);
    const e = d.references.length ? await ecrireReferencesPlan(tx, prop.cibleId, d.references, { remplacer: rechoisir }) : null;
    const resume = e?.ok
      ? `Références écrites : ${d.references.join(", ")}.`
      : e && e.raison === "deja-des-references"
        ? "Le plan a reçu des références entre-temps : elles sont gardées."
        : "Aucune référence retenue par l'agent.";
    await tx.update(propositions).set({ statut: "appliquee", appliedAt: new Date(), resume: [resume, ecartes.trim(), notes].filter(Boolean).join(" ") }).where(eq(propositions.id, prop.id));
    if (prop.conversationId != null) await tx.update(agentConversations).set({ etape: "applique", updatedAt: new Date() }).where(eq(agentConversations.id, prop.conversationId));
    return;
  } else {
    await enregistrerChangements(tx, prop.id, prop.projectId, scope, brutsManquants(d.manquants));
    const resume = `${d.manquants.length} asset${d.manquants.length > 1 ? "s" : ""} à créer (${d.manquants.map((m) => m.code).join(", ")}) ; références : ${[...d.references, ...d.manquants.map((m) => m.code)].join(", ")}.`;
    await tx.update(propositions).set({ resume: [resume, ecartes.trim(), notes].filter(Boolean).join(" ") }).where(eq(propositions.id, prop.id));
  }
  if (prop.conversationId != null) {
    await tx.update(agentConversations).set({ etape: "proposition", updatedAt: new Date() }).where(eq(agentConversations.id, prop.conversationId));
  }
}

/** A correction after viewing (`iteration-plan`, 2026-11-09): the agent only DECIDES (intent, duration, references, settings); the proposal carries
 * NO change, its decisions are read in the diagnosis (lib/agents/queries-agents.ts) and go to Open H3 IR recompilation (lib/tasks/requests-*.ts). Without an
 * applicable decision (incoherent duration, abandonment, cause outside the clip…), the summary starts with `PREFIXE_SANS_ECRITURE` and says why: nothing is
 * recompiled. The « contexte utilisé » gains the render measurement (real duration, number of thumbnails). */
async function postIteration(
  tx: Tx,
  run: RunAgent,
  prop: typeof propositions.$inferSelect,
  scope: { type: "projet" | "episode" | "plan" | "asset"; cibleId: number | null },
  sortie: SortieIterationPlan,
  execution: InfosExecution,
) {
  // The context is what the model saw (its input), the real duration the one the worker measured.
  const ctx = { ...contexteDepuisEntree(run.entree), dureeReelleSecondes: execution.dureeReelleSecondes ?? null };
  await enregistrerChangements(tx, prop.id, prop.projectId, scope, []);
  const raison = raisonSansEcriture(sortie, ctx);
  const voulue = ctx.dureeGenerationSecondes;
  const mesure =
    execution.dureeReelleSecondes != null
      ? [{ type: "plan" as const, libelle: `Rendu mesuré : ${String(execution.dureeReelleSecondes).replace(".", ",")} s pour ${voulue} s voulues · ${execution.nbVignettes ?? "?"} vignettes regardées` }]
      : [];
  const resume = raison ? `${PREFIXE_SANS_ECRITURE} ${raison}` : decisionsEffectives(sortie, ctx) ? "Décisions de l'agent : la fiche est recompilée par Open H3 IR avec elles, puis tout s'écrit ensemble." : "";
  const maj = {
    ...(resume ? { resume } : {}),
    ...(mesure.length ? { contexte: [...((prop.contexte as unknown[]) ?? []), ...mesure] } : {}),
  };
  if (Object.keys(maj).length) await tx.update(propositions).set(maj).where(eq(propositions.id, prop.id));
  if (prop.conversationId != null) {
    await tx.update(agentConversations).set({ etape: "proposition", updatedAt: new Date() }).where(eq(agentConversations.id, prop.conversationId));
  }
}

/** Failure or cancellation of an agent task: the linked proposal will not wait indefinitely. */
export async function surEchecRun(run: RunAgent, message: string): Promise<void> {
  if (run.but === BUT_ESSAI) await terminerEssaiSansPrompt(db, run.options, "echoue", message);
  if (run.but === "proposition" && run.propositionId != null) {
    // A batch sub-task that fails does not fail the batch: it decides from all its tasks.
    const [prop] = await db.select({ lot: propositions.lot }).from(propositions).where(eq(propositions.id, run.propositionId));
    if (prop?.lot) {
      await finaliserLot(db, run.propositionId);
      return;
    }
    await db
      .update(propositions)
      .set({ statut: "echouee", erreur: message.slice(0, 2000) })
      .where(eq(propositions.id, run.propositionId));
  }
}
