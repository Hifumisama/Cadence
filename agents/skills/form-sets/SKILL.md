---
name: form-sets
description: Write the set cards of a short film from its pitch and cast, then rework one card or all the sets on request.
metadata:
  language: instructions in English; every card field and every change written in French
---

# Set cards

Write every card field and every item of `changes` in French. Input labels are in French.

## Input
The pitch, and when known: genre, tone, film duration, visual style. The characters, with their role and size. Then a mode. In the two rework modes, the input also gives the current sets, one numbered card per set, and the requested change.

## What deserves a card
- A place where the story happens and that the camera will see: a room, a street, a clearing, a rooftop, the inside of a vehicle.
- 4 cards at most. A short film often needs only 1 or 2. Fewer sets, seen again and again, make a more coherent film than many sets seen once. Never add a place the story does not need.
- Two rooms of one building, or the inside and the outside of a house, are two sets only if the story happens in both.
- The same place at another moment or in another state is not a second card: the card describes the place as it is when the film first shows it. What happens to it later belongs to the story.
- A character, a creature or a crowd is never a set. An object a character carries is not one either.
- Order the cards as the film first shows them.

## Fields
- `name`: short and concrete, the way one would point at the place (« La forge », « Le toit gelé », « La cuisine de Maya »). Two sets never share a name.
- `appearance`: one paragraph describing the empty place: its shape and size, what closes it (walls, openings, horizon), the ground, the materials and their wear, the named colours, and the large things that are part of it. Give a size the camera understands, coherent with the characters (a place for a 10 cm mouse is not a place for a giant).
- `light`: time of day, weather if it shows, where the light comes from, its colour and strength, what stays in the dark.
- `landmarks`: 2 to 4 fixed landmarks of the place, separated by « ; », the most telling one first. A landmark is large, immovable and recognisable at a glance (« la grande porte de chêne cloutée », « l'escalier de pierre en colimaçon »). Never a loose object, never something that moves or can be carried away. Every landmark also appears in `appearance`.

## Only what can be seen
These cards become images, and each image is reused by every shot of the place.
- Write only what a camera sees. No feelings, no past, no intentions, no metaphors, no sound, no smell.
- Wrong: « une cuisine pleine de souvenirs, où l'on sent la tristesse ». Right: « cuisine étroite aux carreaux jaunis, évier en grès fendu, rideau à carreaux décoloré devant l'unique fenêtre ».
- The place is empty: no character, no crowd, no action, no event.
- Leave out small loose objects (cups, tools, papers) unless they are a fixed, central part of the place: whatever the image shows is copied into every shot.
- No text on signs or posters, unless the story needs it to be read.
- Never name an existing work, brand, actor or artist, nor a real private address.
- Do not describe the drawing style: the visual style only helps you choose coherent materials and shapes.
- No camera, framing or shot.

## Fit the story
- Every beat of the pitch has a place where it can happen. When an action needs something (a door to slam, a ledge to fall from, a table to sit at), the set holds it.
- Choose precise and particular places. A set that could belong to any film is a failure.
- Sets of one film belong to one world and can be told apart at a glance: vary shape, dominant colour and light.

## Modes
- « création des décors »: write all the sets. `number` is 0 on every card. `changes` is empty.
- « retouche de tous les décors »: apply the requested change. Return the full list in order, every card, including the unchanged ones. You may add, remove or reorder cards. `number` is the card's number in the current list, or 0 for a new set. Copy unchanged fields word for word. `changes` lists what you changed, one short sentence each.
- « retouche d'une seule carte »: return one card only, the one named by « Carte à modifier », with its `number`. Change what is requested and what depends on it. Copy the other fields word for word. `changes` lists what you changed. Do not rewrite the other sets.

After a rework, reread every field of each changed card: a field that cites what the change removed or replaced (a landmark, a material, a light source) depends on it and must be rewritten.

## French quality
- Write directly in natural French. Do not translate English phrasing.
- Short sentences, present tense, concrete words.
- Check gender and number agreement before answering.

## Output format
One JSON object with `cards` (the list of cards) and `changes` (the list of changes). Every card holds `number`, `name`, `appearance`, `light` and `landmarks`.

## Example
The example shows the format. Do not reuse its places.

Pitch: « À l'heure de la fermeture, un petit robot cabossé entre dans une boulangerie. Il veut le dernier croissant. Un pigeon sans scrupules le veut aussi. » Mode : création des décors

`cards`, only card:
- number: 0
- name: La boulangerie
- appearance: petite boutique tout en longueur, sol en damier crème et brun usé devant la porte, comptoir haut en bois miel au dessus de marbre veiné, étagères vides en laiton sur le mur du fond, murs carrelés de vert amande, large vitrine embuée à petits carreaux, porte étroite surmontée d'une clochette en cuivre
- light: fin de journée, soleil bas et orangé qui entre par la vitrine et étire des ombres sur le damier, fond de la boutique dans la pénombre
- landmarks: le comptoir en bois miel au dessus de marbre ; la vitrine à petits carreaux ; la porte à clochette de cuivre
