import { test } from "node:test";
import assert from "node:assert/strict";
import { descriptionPersonnage } from "../agents/registry";
import { isVoiceOver } from "../agents/voice-over";
import { compilerSchema, valider } from "../llm/validation";
import { chargerSkill } from "../llm/skills";
import { SCHEMA_BRIEF } from "../agents/brief";
import { CAST_SPEC, cardToCharacterBrief } from "./cast";
import { SKILL_FORM_CAST, buildCastRequest } from "./cast-request";
import { applyOp, applyTask, emptyDraft, startTask, taskBase, validateDocument } from "./draft";

const FIELDS = {
  name: "Ysolde",
  role: "la magicienne, orgueilleuse",
  age: "",
  size: "1 m 70",
  appearance: "Longue tresse blanche, manteau de laine bleu nuit.",
  recognisable: "un bâton givré",
  movement: "gestes amples",
  weapons: "un bâton de bois pâle",
  powers: "fait naître la glace",
  voice: "grave et lente",
};

test("cast: a card becomes the brief's character, empty optional fields left out", () => {
  assert.deepEqual(cardToCharacterBrief(FIELDS), {
    nom: "Ysolde",
    role: "la magicienne, orgueilleuse",
    apparence: "Longue tresse blanche, manteau de laine bleu nuit.",
    reconnaissable: "un bâton givré",
    taille: "1 m 70",
    gestuelle: "gestes amples",
    armes: "un bâton de bois pâle",
    pouvoirs: "fait naître la glace",
    voix: "grave et lente",
  });
  assert.deepEqual(Object.keys(cardToCharacterBrief({ name: "Bo", appearance: "rond", weapons: "Aucune.", powers: "—" })), ["nom", "role", "apparence", "reconnaissable"]);
});

test("cast: a mapped card is a valid brief character, and its image description holds size and weapons, not powers nor voice", () => {
  const p = cardToCharacterBrief(FIELDS);
  const brief = { titre: "T", source: "pitch", arc: "A.", style: { nom: "x", clause: "y" }, langueDialogues: "Français", dureeEpisodeSecondes: 90, rythme: "variable", episodes: [{ titre: "E", resume: "R" }], personnages: [p], lieux: [], inventions: [], questionsOuvertes: [] };
  const check = compilerSchema(SCHEMA_BRIEF);
  assert.ok(check(brief), JSON.stringify(check.errors));
  assert.equal(descriptionPersonnage(p), "Taille : 1 m 70. Longue tresse blanche, manteau de laine bleu nuit. un bâton givré. Armes : un bâton de bois pâle");
});

test("cast: the voice warning follows the words that make a voice-over", () => {
  const warning = CAST_SPEC.fields.find((f) => f.key === "voice")!.warning!;
  for (const v of ["une voix de pensée", "voix intérieure", "long monologue", "Voix off"]) assert.ok(warning(v) && isVoiceOver(v), v);
  assert.equal(warning("grave et lente"), null);
});

test("cast: the skill's schema and the card fields agree", () => {
  const schema = chargerSkill(SKILL_FORM_CAST).schema;
  const card = { number: 0, ...FIELDS };
  assert.deepEqual(valider(schema, { cards: [card], changes: [] }), { ok: true });
  const items = (schema as { properties: { cards: { maxItems: number; items: { properties: Record<string, { maxLength?: number }> } } } }).properties.cards;
  assert.equal(items.maxItems, CAST_SPEC.maxCards);
  for (const f of CAST_SPEC.fields) assert.equal(items.items.properties[f.key]?.maxLength, f.max, f.key);
});

function readyDraft() {
  let d = applyOp(emptyDraft(), { type: "pitchEdit", patch: { text: "Une magicienne défie un boxeur sur un toit gelé, à l'aube.", tone: "sec" } });
  d = validateDocument(d, "pitch");
  d = applyOp(d, { type: "style", style: { source: "bibliotheque", styleId: "x" } });
  return validateDocument(d, "style");
}

test("cast request: pitch, frame and style name for a creation; the current cards for a change, without reasoning", () => {
  const d = readyDraft();
  const created = buildCastRequest(d, { kind: "cards", document: "cast" }, { visualStyle: "Anime" });
  assert.ok(created.ok && created.thinking);
  assert.match(created.ok ? created.input : "", /Pitch : Une magicienne.*\nTon : sec\nDurée du film : 2 min\nLangue des dialogues : Français\nStyle visuel : Anime\n\nMode : création/s);
  assert.equal(buildCastRequest(d, { kind: "cardsRevision", document: "cast", change: "x" }, {}).ok, false, "nothing to change yet");

  const asked = startTask(d, "cast", { runUuid: "abcdefgh-1", kind: "cards", since: 0, base: taskBase(d, "cast", "cards"), source: "s" });
  const written = applyTask(asked, "abcdefgh-1", { cards: [{ number: 0, ...FIELDS }, { number: 0, ...FIELDS, name: "Bran" }], changes: [] });
  const second = written.documents.cast.current!.cards[1]!;
  const one = buildCastRequest(written, { kind: "cardRevision", document: "cast", card: second.id, change: "Plus vieux." }, {});
  assert.ok(one.ok && !one.thinking);
  assert.match(one.ok ? one.input : "", /Carte 2\n- name : Bran/);
  assert.match(one.ok ? one.input : "", /Carte à modifier : 2\nRetouche demandée : Plus vieux\./);
  assert.equal(buildCastRequest(written, { kind: "cardRevision", document: "cast", card: "gone", change: "x" }, {}).ok, false);
});
