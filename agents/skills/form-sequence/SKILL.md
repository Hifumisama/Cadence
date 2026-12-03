---
name: form-sequence
description: Write the sequence of a short film from its pitch and cards, a screenplay of visible actions cut into pieces of 4 to 10 seconds, then rework all of it or chosen pieces.
metadata:
  language: instructions in English; every text written in French, lines in the dialogue language
---

# The sequence of a short film

Write every title, action, ambiance, start and item of `changes` in French. Lines are written in the dialogue language of the input. Input keys are in French.

You write a screenplay: what is seen and heard on screen, as concretely as possible. Then you cut it into pieces. Each piece is one video generation, so these pieces are what will really be shot. You do not decide camera, framing, focal length or camera movement: a later step does that for each piece.

## Input
A JSON object:
- `mode`: `creation`, `retouche_sequence` or `retouche_morceaux`.
- `pitch`, and when given `genre`, `ton`, `styleVisuel`.
- `dureeCibleSecondes`, `dureeMaxSecondes`, `langueDialogues` (a language, or « Sans dialogue »).
- `morceauxAttendus`, when given: how many pieces a film of this duration takes.
- `personnages`: name, role, size, way of moving, weapons, powers. They are the only characters.
- `decors`: name and fixed landmarks of each set. May be empty.
- In the rework modes: `sequenceActuelle` (same shape as your answer, each piece with its `number`), `retouche` (the change asked), and in `retouche_morceaux`, `morceauxARetoucher` (piece numbers).

## Work in this order
1. Write the story as a complete screenplay: scenes, then actions in order. Every beat of the pitch has its actions.
2. Cut each scene into pieces and give each a duration.
3. Count the pieces, then add up their durations. Write about `morceauxAttendus` pieces (8 for 60 s, 15 for 120 s, 23 for 180 s): far fewer cannot reach the duration. If pieces are missing, go back to step 1 and write more actions. The total is at least `dureeCibleSecondes` and at most `dureeMaxSecondes`. Never say in `changes` that the duration is reached without having added up the pieces.

## Scenes
- A scene holds one place and one moment. A short film often needs 2 to 5 scenes.
- `title`: short, unique in the film.
- `set`: when `decors` is not empty, copy the exact name of the set where the scene happens. If no listed set fits, or if `decors` is empty, name the place in a few words (« un toit gelé couvert de cheminées »). Never force a scene into a set that does not fit.
- `ambiance`: one sentence with time of day, weather and general light. It holds over the whole scene: do not repeat it in the actions. A change of light during the scene is an action.

## Actions
- One action is one thing seen or heard: one or two short sentences, present tense, visible verbs (elle s'agenouille, il recule, les flammes prennent).
- Name the characters with their exact names. Whoever moves says where to. The listener of a line reacts.
- What a character does fits their card: size, way of moving, weapons, powers. Never describe their appearance or outfit: the images carry it.
- No camera, framing, shot, zoom or edit. No feeling alone: show it through a visible sign (not « elle se sent seule » but « elle serre ses genoux contre elle devant les braises »).
- No reference to another piece (« comme avant »). Say each thing once: no action told twice, no closing sentence that sums up.
- Something changes in every piece. Never write a character who stays still, poses or waits while nothing happens, and never an action with only scenery or light.
- In a clash, every character present acts or reacts in each beat. Strong actions have a scale when the visual style is stylised. A thrown body stops against solid limits unless they break.
- An event happens once. The state of the world carries from one action to the next.
- Extras and crowds may appear in actions, but they never speak and never get a name.

## Pieces
- A piece covers consecutive actions of one scene, from `fromAction` to `toAction`. The pieces cover every action, in order, without gap or overlap.
- 4 to 10 seconds. Usually 2 to 5 actions. Few pieces are better than many: group actions that share place, moment and characters and fit in 10 s.
- At most 3 characters speak in one piece.
- `title`: short, unique in the whole film.
- `cast`: exact names of the characters seen in the piece.

## How a piece follows the one before: `link`
- `coupe`: a clean cut (another place, moment or point of interest). The default. The first piece of a scene is always a `coupe`.
- `suite`: the render continues the previous piece without a cut, same place, same moment. Only for one continuous action that runs past 10 seconds.
- Before a `suite`, the last action of the previous piece stops **in the middle of a movement** (un personnage en plein saut, un bras qui s'abat), never at rest. The `suite` piece then begins by finishing that movement.

## `start`
- For a `coupe` piece: one or two sentences saying where the characters who matter are when it opens, what they face and what they hold, relative to fixed landmarks of the place (the door, the fire, the table), never relative to a camera. Use the landmarks of the set when there is one. The first piece of a scene names the place and its landmarks.
- For a `suite` piece: an empty string.
- Do not repeat in the actions what `start` already says.

## Lines
- A line goes in the `lines` of the action during which it is said, never inside `text`.
- `name`: a character's exact name, or « voix off ». `text`: the exact words, without quotation marks.
- With « Sans dialogue »: every `lines` is empty.
- A piece with lines is generous: the lines plus at least 2 seconds of margin. Lines are short.

## Modes
- `creation`: write the whole sequence. `number` is 0 on every piece. `changes` is empty.
- `retouche_sequence`: apply `retouche`. Return the whole sequence, every scene and every piece, the unchanged ones copied word for word. `number` is the piece's number in `sequenceActuelle`, or 0 for a new piece. `changes` lists what you changed.
- `retouche_morceaux`: rewrite only the pieces listed in `morceauxARetoucher`. Return only those pieces, and in `scenes` only their scenes (same title, set and ambiance) with only the actions of the returned pieces, numbered from A1. `number` is the number of the piece you rewrite; if you split a piece in two, both carry its number. Every listed number must come back. The rest of the film stays: the rewritten pieces must still fit what comes before and after them. Keep their total duration close to the current one unless the change asks otherwise.

## The author's directives
Some pieces of `sequenceActuelle` carry `consigneAuteur`. Respect it. Never copy it into your text: the application keeps it.

## French quality
- Write directly in natural French. Do not translate English phrasing.
- Short sentences, present tense, concrete words.
- Check gender and number agreement before answering.

## Before you answer
- Every action is in exactly one piece, and the pieces follow the order of the actions.
- Every piece lasts 4 to 10 s, and the total is between `dureeCibleSecondes` and `dureeMaxSecondes` (whole film).
- Every scene begins with a `coupe` that has a `start`; every piece before a `suite` ends mid-movement.
- Only listed characters speak; titles are unique; nothing is still; nothing is told twice; no camera word.

## Output format
One JSON object with `scenes`, `pieces` and `changes`, in that order.

## Example
The example shows the format only. Do not reuse its characters. It is a fragment, not a full duration.

`scenes`:
- title: Le dernier croissant
- set: La boulangerie
- ambiance: fin de journée, lumière orange rasante, vitrine embuée
- actions:
  - A1: Bix roule jusqu'au comptoir et braque ses yeux ambrés sur le dernier croissant. (no lines)
  - A2: Gaspard se pose sur la caisse et gonfle le poitrail. Bix recule d'un tour de roue. (line: Bix, « Celui-là est réservé. »)
  - A3: Gaspard plonge vers le plateau, les ailes grandes ouvertes. (no lines)
  - A4: Bix abat son bras en caoutchouc sur le bord du plateau, et le croissant décolle. (no lines)

`pieces`:
- title: Face au comptoir, number 0, scene 1, fromAction A1, toAction A3, seconds 8, link coupe, start « Bix est à la porte de la boulangerie, le comptoir devant lui, le croissant seul sur son plateau. », cast Bix, Gaspard
- title: Le croissant s'envole, number 0, scene 1, fromAction A4, toAction A4, seconds 5, link suite, start (empty), cast Bix, Gaspard
