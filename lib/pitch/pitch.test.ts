import assert from "node:assert/strict";
import { test } from "node:test";
import { addVersion, buildIdeaInput, buildPitchInput, editByHand, reasoningOptions } from "./pitch";

const FRAME = { duration: "2 min", visualStyle: "anime", genre: " ", dialogue: "Sans dialogue", music: "présente" };

test("retouche à la main : une seule version de plus, la version écrite reste accessible", () => {
  const written = addVersion([], { pitch: "Texte écrit", additions: [{ ingredient: "Fin", added: "le partage" }] });
  const typed = editByHand(editByHand(written, "Texte écri"), "Texte écrit par moi");
  assert.deepEqual(typed.map((v) => v.pitch), ["Texte écrit", "Texte écrit par moi"]);
  assert.equal(typed.at(-1)!.byHand, true);
  assert.deepEqual(typed.at(-1)!.additions, written[0]!.additions);
  assert.deepEqual(editByHand([], "Mon pitch"), [{ pitch: "Mon pitch", additions: [], byHand: true }]);
  assert.equal(Array.from({ length: 30 }).reduce<typeof written>((v) => addVersion(v, written[0]!), []).length, 20);
});

test("réflexion : rien n'est ajouté à la requête quand elle est voulue, elle est coupée sinon", () => {
  assert.deepEqual(reasoningOptions(true), { corps: {}, maxTokens: 16_000 });
  assert.deepEqual(reasoningOptions(false), { corps: { chat_template_kwargs: { enable_thinking: false } } });
});

test("entrée d'une idée : le genre en tête, puis le cadre et les idées à ne pas reprendre", () => {
  assert.match(buildIdeaInput({ ...FRAME, genre: " Western " }), /^Genre et ton : Western\nDurée cible : 2 min\n/);
  assert.doesNotMatch(buildIdeaInput({ ...FRAME, genre: "Western" }), /déjà proposées/);
  assert.match(buildIdeaInput({ ...FRAME, genre: "Western" }, ["Une idée.", "Une autre."]), /déjà proposées[^\n]*:\n- Une idée\.\n- Une autre\.$/);
});

test("entrée du pitch : l'idée et le cadre, puis le texte, ses ajouts et la retouche quand il y en a une", () => {
  const first = buildPitchInput(" Un duel au sommet. ", FRAME);
  assert.match(first, /^Idée : « Un duel au sommet\. »\nDurée cible : 2 min\nStyle visuel : anime\nLangue des dialogues/);
  assert.doesNotMatch(first, /Genre et ton|Pitch actuel/);
  assert.match(buildPitchInput("Un duel", { ...FRAME, genre: "épique" }), /\nGenre et ton : épique\n/);
  const current = { pitch: "Deux rivaux…", additions: [{ ingredient: "Fin", added: "le partage" }] };
  assert.match(buildPitchInput("Un duel", FRAME, { current, change: " de nuit " }), /Pitch actuel : Deux rivaux…\nAjouts de l'IA actuels :\n- Fin : le partage\n\nRetouche demandée : de nuit$/);
});
