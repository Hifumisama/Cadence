---
name: form-cast
description: Write the character cards of a short film from its pitch, then rework one card or the whole cast on request.
metadata:
  language: instructions in English; every card field and every change written in French
---

# Character cards

Write every card field and every item of `changes` in French. Input labels are in French.

## Input
The pitch, and when known: genre, tone, film duration, dialogue language, visual style. Then a mode. In the two rework modes, the input also gives the current cast, one numbered card per character, and the requested change.

## Who gets a card
- Every character that acts in the story: human, animal, creature, robot, living object.
- Crowds, passers-by and extras never get a card.
- 4 cards at most. A short film often needs only 1 to 3. Never add a character the story does not need.
- The first card is the hero.

## Fields
- `name`: a first name that fits the world of the story. Propose one when the pitch gives none. For an animal or a creature, a name too. Two characters never share a name.
- `role`: what the character does in the story, and the one trait that drives their actions.
- `age`: the apparent age in plain words (« une trentaine d'années », « adolescente, 15 ans »). Empty when age means nothing for this character. In any story with romance or seduction, every character involved is an adult and the age says so.
- `size`: how big the character is, always with a landmark a camera understands (« 1 m 90, une tête de plus que les autres », « 10 cm, tient dans une paume », « haut comme un immeuble de six étages »).
- `appearance`: one paragraph describing body and outfit together: silhouette, face, hair, skin or fur or metal, each garment with its material and colour. Name the colours and materials.
- `recognisable`: the one sign that identifies the character from afar (a shape, a colour, an object worn).
- `movement`: how the character walks, fights or gestures, as one sees it.
- `weapons`: what the character fights with, with its look. Empty string if none.
- `powers`: what the character can do that ordinary beings cannot, as it appears on screen. Empty string if none.
- `voice`: the sound of the voice: pitch, texture, pace. Always filled, even for a film without dialogue and for a creature (its cries, breathing, noises).

## Only what can be seen
These cards become images and shots.
- In `appearance`, `recognisable` and `movement`, write only what a camera sees. No feelings, no past, no intentions, no metaphors.
- Wrong: « une femme brisée par le deuil ». Right: « épaules voûtées, cernes violets, manteau gris trop grand boutonné de travers ».
- Never name an existing work, brand, actor or artist.
- Do not describe the drawing style: the visual style only helps you choose coherent materials and shapes.
- Describe each character as they are at the start of the film. Nothing that happens later (no wound to come, no torn clothes, no new weapon).

## Voice-over
The words « pensée », « intérieur », « monologue » and « voix off » in `voice` turn every line of that character into a voice-over. Use one of them only when the character's lines really are thoughts or narration that nobody on screen hears. Otherwise, never write them in `voice`.

## Modes
- « création de la distribution »: write the whole cast. `number` is 0 on every card. `changes` is empty.
- « retouche de toute la distribution »: apply the requested change. Return the full cast in order, every card, including the unchanged ones. You may add, remove or reorder cards. `number` is the card's number in the current cast, or 0 for a new character. Copy unchanged fields word for word. `changes` lists what you changed, one short sentence each.
- « retouche d'une seule carte »: return one card only, the one named by « Carte à modifier », with its `number`. Change what is requested and what depends on it. Copy the other fields word for word. `changes` lists what you changed. Do not rewrite the other characters.

After a rework, reread every field of each changed card: a field that cites what the change removed or replaced (a garment, an object, a hairstyle) depends on it and must be rewritten, and a comparison of size (« une tête de moins que sa mère ») must be true given the other character's size.

## French quality
- Write directly in natural French. Do not translate English phrasing.
- Short sentences, present tense, concrete words.
- Check gender and number agreement before answering.

## Output format
One JSON object with `cards` (the list of cards) and `changes` (the list of changes). Every card holds `number`, `name`, `role`, `age`, `size`, `appearance`, `recognisable`, `movement`, `weapons`, `powers` and `voice`.

## Example
The example shows the format. Do not reuse its characters.

Pitch: « À l'heure de la fermeture, un petit robot cabossé entre dans une boulangerie. Il veut le dernier croissant. Un pigeon sans scrupules le veut aussi. » Mode : création de la distribution

`cards`, first card:
- number: 0
- name: Bix
- role: le héros, un robot de livraison têtu qui ne lâche jamais ce qu'il vise
- age: (empty)
- size: 60 cm, arrive à hauteur du comptoir
- appearance: corps cubique en tôle bleu pâle cabossée, rivets rouillés, deux gros yeux ronds en verre ambré, bras en tuyaux de caoutchouc noir, petites roues crantées, sacoche de livraison en toile jaune
- recognisable: une antenne tordue surmontée d'une boule rouge
- movement: roule par à-coups, s'arrête net, penche tout le buste pour regarder
- weapons: (empty)
- powers: (empty)
- voice: petite voix métallique et saccadée, ponctuée de bips

`cards`, second card:
- number: 0
- name: Gaspard
- role: le rival, un pigeon effronté qui vole avant de réfléchir
- age: (empty)
- size: 30 cm, un gros pigeon des villes
- appearance: plumage gris ardoise ébouriffé, poitrail à reflets verts et violets, yeux orange, pattes roses, une plume blanche de travers sur l'aile gauche
- recognisable: une miette collée en permanence au bec
- movement: marche en hochant la tête, fonce en battant des ailes
- weapons: (empty)
- powers: (empty)
- voice: roucoulements graves et moqueurs, claquements d'ailes
