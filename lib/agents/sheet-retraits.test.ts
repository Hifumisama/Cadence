import { test } from "node:test";
import assert from "node:assert/strict";
import { appliquerNotes, appliquerNotesEtRetraits, changementsDeFiche, restaurerEntree, retirerEntree, type Fiche } from "./sheet";
import { chargerSkill } from "../llm/skills";
import { processInterviewNotes, withRetraits } from "../../worker/agents/postProcessing";
import type { MessageConversation } from "./types";

/** The removals the notes return (`retraits`): the model understands, the code checks (quotation in the last message, one single entry). */

const vue = { nom: "Vue aérienne de Rabanastre", description: "La cité vue d'en haut", aspect: { lumiere: "aube" } };
const base: Fiche = {
  contenu: {
    personnages: [{ nom: "Vaan", role: "héros" }, { nom: "Penelo", role: "amie" }],
    lieux: [{ nom: "La place du marché", description: "Foule et étals" }, vue],
    elements: [{ nom: "Épée", nature: "prop" }],
  },
  statuts: { lieux: "fourni", personnages: "fourni" },
  details: { "lieu:vue aerienne de rabanastre": "fourni", "tenue:vaan": "delegue" },
};
const MESSAGE = "Au pire laisse tomber la vue aérienne pour l'instant !";
const retrait = (nom: string, citation: string, section = "lieux") => ({ section, nom, citation });
const run = (retraits: unknown[], message = MESSAGE, fiche: Fiche = base, modifications: Record<string, unknown> = {}) =>
  appliquerNotesEtRetraits(fiche, { modifications, sources: [], retraits }, ["Un film.", message]);
const names = (f: Fiche, section: string) => (f.contenu[section] as { nom: string }[]).map((x) => x.nom);

test("retraits : « laisse tomber la vue aérienne » retire l'entrée, sans mot-clé de regex", () => {
  const { fiche, retraits } = run([retrait("Vue aérienne de Rabanastre", "laisse tomber la vue aérienne")]);
  assert.deepEqual(names(fiche, "lieux"), ["La place du marché"]);
  assert.deepEqual(retraits.faits.map((r) => [r.section, r.nom, r.index]), [["lieux", "Vue aérienne de Rabanastre", 1]]);
  assert.deepEqual(retraits.ignores, []);
});

test("retraits : apostrophes typographiques, casse et espaces de la citation ne comptent pas", () => {
  const { fiche } = run([retrait("vue aérienne de rabanastre", "POUR  l’instant")], "Au pire laisse tomber la vue aérienne pour l'instant !");
  assert.deepEqual(names(fiche, "lieux"), ["La place du marché"]);
});

test("retraits : une citation absente du dernier message ne retire rien, et la trace dit pourquoi", () => {
  for (const citation of ["supprime la vue aérienne", "", "ok"]) {
    const { fiche, retraits } = run([retrait("Vue aérienne de Rabanastre", citation)]);
    assert.deepEqual(names(fiche, "lieux"), ["La place du marché", "Vue aérienne de Rabanastre"], citation);
    assert.match(retraits.ignores[0]!.raison, /citation/);
  }
  // The quotation of an EARLIER message does not count either: only the last one.
  const earlier = appliquerNotesEtRetraits(base, { modifications: {}, retraits: [retrait("Vue aérienne de Rabanastre", "laisse tomber la vue aérienne")] }, [MESSAGE, "Merci beaucoup."]);
  assert.deepEqual(names(earlier.fiche, "lieux"), ["La place du marché", "Vue aérienne de Rabanastre"]);
});

test("retraits : le message d'un bouton de carte ne retire rien, même si le modèle y cite des mots", () => {
  const { retraits } = appliquerNotesEtRetraits(base, { modifications: {}, retraits: [retrait("Vue aérienne de Rabanastre", "valide le synopsis")] }, ["Un film.", "Je valide le synopsis tel quel."]);
  assert.deepEqual(retraits.faits, []);
  assert.equal(retraits.ignores.length, 1);
});

test("retraits : deux homonymes ne retirent rien", () => {
  const twins: Fiche = { contenu: { personnages: [{ nom: "Camille", role: "mère" }], lieux: [{ nom: "Camille" }] }, statuts: {} };
  const { fiche, retraits } = run([retrait("Camille", "enlève Camille", "personnages")], "Enlève Camille.", twins);
  assert.deepEqual([names(fiche, "personnages"), names(fiche, "lieux")], [["Camille"], ["Camille"]]);
  assert.match(retraits.ignores[0]!.raison, /plusieurs/);
  const same: Fiche = { contenu: { personnages: [{ nom: "Camille", role: "mère" }, { nom: "Camille", role: "fille" }] }, statuts: {} };
  assert.equal(names(run([retrait("Camille", "enlève Camille", "personnages")], "Enlève Camille.", same).fiche, "personnages").length, 2);
});

test("retraits : une entrée validée en mini fiche demande une confirmation, elle n'est pas retirée", () => {
  const validated: Fiche = { ...base, contenu: { ...base.contenu, lieux: [{ ...vue, visuel: { variante: "aube" } }] } };
  const { fiche, retraits } = run([retrait("Vue aérienne de Rabanastre", "laisse tomber la vue aérienne")], MESSAGE, validated);
  assert.deepEqual(names(fiche, "lieux"), ["Vue aérienne de Rabanastre"]);
  assert.deepEqual(retraits.faits, []);
  assert.deepEqual(retraits.aConfirmer, [{ section: "lieux", nom: "Vue aérienne de Rabanastre" }]);
  // Once confirmed, the sheet takes it out and the trace allows « Annuler ».
  const confirmed = retirerEntree(validated, "lieux", "Vue aérienne de Rabanastre")!;
  assert.deepEqual(names(confirmed.fiche, "lieux"), []);
  assert.deepEqual(restaurerEntree(confirmed.fiche, confirmed.retrait), validated);
});

test("retraits : l'annulation remet l'entrée intacte, à sa place, avec ses détails suivis", () => {
  const { fiche, retraits } = run([retrait("Vaan", "laisse tomber la vue aérienne", "personnages"), retrait("Vue aérienne de Rabanastre", "laisse tomber la vue aérienne")]);
  assert.deepEqual(names(fiche, "personnages"), ["Penelo"]);
  assert.equal(fiche.details?.["tenue:vaan"], undefined, "le détail d'un personnage retiré est lâché");
  const [vaan, aerial] = retraits.faits;
  // Put back in the reverse order of the removals: each entry is where it was.
  const step = restaurerEntree(fiche, aerial!)!;
  const back = restaurerEntree(step, vaan!)!;
  assert.deepEqual(back.contenu, base.contenu);
  assert.equal(back.details?.["tenue:vaan"], "delegue");
  assert.equal(back.details?.["lieu:vue aerienne de rabanastre"], "fourni");
  assert.equal(restaurerEntree(back, vaan!), null, "une entrée déjà revenue ne se double pas");
});

test("retraits : une omission dans le patch garde l'entrée (la fusion reste additive)", () => {
  const { fiche, retraits } = run([], "Garde juste la place du marché.", base, { lieux: [{ nom: "La place du marché" }] });
  assert.deepEqual(names(fiche, "lieux"), ["La place du marché", "Vue aérienne de Rabanastre"]);
  assert.deepEqual(retraits, { faits: [], aConfirmer: [], ignores: [] });
  assert.deepEqual(names(appliquerNotes(base, { modifications: { lieux: [] } }, ["Un film.", "Plus de lieux."]), "lieux"), ["La place du marché", "Vue aérienne de Rabanastre"], "une liste vide n'efface rien");
});

test("retraits : une section figée par la conception ne perd rien", () => {
  const { fiche, retraits } = appliquerNotesEtRetraits(base, { modifications: {}, retraits: [retrait("Vue aérienne de Rabanastre", "laisse tomber la vue aérienne")] }, ["Un film.", MESSAGE], [], ["lieux"]);
  assert.deepEqual(names(fiche, "lieux"), ["La place du marché", "Vue aérienne de Rabanastre"]);
  assert.match(retraits.ignores[0]!.raison, /figée/);
});

test("retraits : « remplace X par Y » passe par la même voie, et ne rouvre pas de carte de changement", () => {
  const output = { modifications: { lieux: [{ nom: "La jungle" }] }, sources: [{ section: "lieux", origine: "dit", citation: "la jungle" }], retraits: [retrait("La place du marché", "Remplace la place du marché")] };
  const message = "Remplace la place du marché par la jungle.";
  const after = appliquerNotes(base, output, ["Un film.", message]);
  assert.deepEqual(names(after, "lieux"), ["Vue aérienne de Rabanastre", "La jungle"]);
  // The trace and its « Annuler » replace the card of change of direction.
  assert.deepEqual(changementsDeFiche(base, after, output, ["Un film.", message]).map((c) => c.cle), []);
});

test("retraits : le fil garde la trace sous le message de l'auteur, et le notes-entretien en porte le champ", () => {
  const at = "2026-12-15T10:00:00Z";
  const history: MessageConversation[] = [{ role: "user", content: "Un film.", at }, { role: "assistant", content: "Quel lieu ?", at }, { role: "user", content: MESSAGE, at }];
  const done = processInterviewNotes(base, { modifications: {}, sources: [], retraits: [retrait("Vue aérienne de Rabanastre", "laisse tomber la vue aérienne")] }, history, []);
  assert.deepEqual(names(done.fiche, "lieux"), ["La place du marché"]);
  const stored = withRetraits(history, done.retraits);
  assert.deepEqual(stored.at(-1)!.retraits?.map((r) => [r.nom, r.etat]), [["Vue aérienne de Rabanastre", "retire"]]);
  assert.equal(stored[0], history[0]);
  assert.equal(withRetraits(history, { faits: [], aConfirmer: [], ignores: [] }), history, "rien à tracer : le fil ne bouge pas");
  const schema = chargerSkill("notes-entretien").schema as unknown as { required: string[]; properties: Record<string, unknown> };
  assert.ok(schema.required.includes("retraits") && "retraits" in schema.properties);
});
