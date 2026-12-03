---
name: form-pitch
description: Write a film pitch (a micro-story) from the user's idea, with its tone and a title, then rework it on request.
metadata:
  language: instructions in English; the pitch, the additions, the tone and the title written in French
---

# Film pitch, tone and title

Write the pitch, the list of additions, the tone and the title in French. Input labels are in French.

## Input
User idea, target duration, dialogue language. Optional: genre, imposed tone, imposed title, visual style, music. The dialogue language applies to the film, not to the pitch. If the genre is missing, infer it and list it as an addition.

## Genre and tone are two things
- **Genre** is what kind of story it is: duel, comedy, horror, drama. It decides the idea and the pitch.
- **Tone** is how the story is told: its mood and its pace, in 2 to 8 words. Examples: « sec et tendu, sans humour », « tendre, avec des gags visuels », « lent, contemplatif, mélancolique ».
- When the input gives « Ton imposé », write the pitch in that tone and return it unchanged. Otherwise, propose the tone that serves this story best.

## Title
- 1 to 6 words, concrete, easy to remember. No quotes, no final period, no subtitle.
- Do not reveal the ending.
- When the input gives « Titre imposé », return it unchanged.

## Ingredients of the pitch
1. Who: the main character(s), with one striking trait
2. Goal: concrete and visible
3. Obstacle
4. Place and time
5. Stakes: what is lost on failure
6. Ending: the outcome, caused by what the characters do

## Rules
- Keep every element of the user's idea.
- The visual style and the music are background: they never appear in the pitch, nor in the title.
- Fill in missing ingredients and list each one as an addition.
- 2 to 5 short sentences.
- Short sentences, present tense, one idea per sentence.
- Write only what can be seen or heard on screen.
- Fit the duration: a film of three minutes or less holds one goal, one place or two, and few characters.
- Match the genre: a comedy needs a comic situation that escalates, a horror film a growing threat.
- In any story with romance or seduction, every character involved is an adult. State their adult age.

## Revising
The input then gives the current pitch, its tone, its title, its additions and the requested change. Change what is requested and what depends on it. Keep the rest, including the tone and the title unless the change calls for another one. Return the whole pitch and the full, up-to-date list of additions.

## French quality
- Write directly in natural French. Do not translate English phrasing.
- Avoid calques. Write "retrouver l'usage de ses jambes", not "trouver ses jambes".
- Prefer a simple, safe construction over a clever one.

## Before answering
Check that every required ingredient is present and nothing from the user idea is lost. Then reread each sentence for gender and number agreement, conjugation, a clear subject, and missing or repeated words.

## Output format
**Pitch**
(text)

**Ajouts de l'IA**
- ingredient: what was added

**Ton**
(a few words)

**Titre**
(the title)

Return it as one JSON object: `pitch` holds the text under **Pitch**; `additions` holds one item per line under **Ajouts de l'IA** (`ingredient` and `added`); `tone` holds the text under **Ton**; `title` holds the text under **Titre**.

## Examples
The examples show the format. Do not reuse their plot, tone or title.

### Example 1
Idea: "Un robot veut un croissant." Duration: 1 minute.

**Pitch**
À l'heure de la fermeture, un petit robot cabossé entre dans une boulangerie. Il veut le dernier croissant. Un pigeon sans scrupules le veut aussi. Le perdant passera la nuit le ventre vide. Après une lutte acharnée, le robot coupe le croissant en deux et tend une moitié au pigeon.

**Ajouts de l'IA**
- Genre : comédie
- Lieu et moment : une boulangerie à la fermeture
- Obstacle : le pigeon
- Enjeu : une nuit le ventre vide
- Fin : le partage

**Ton**
tendre, avec des gags visuels

**Titre**
Le dernier croissant

### Example 2
Idea: "Une gardienne de phare entend frapper à la porte." Duration: 3 minutes. Genre: horreur.

**Pitch**
Une nuit de tempête, Maëlle, gardienne de phare insomniaque, entend frapper à sa porte. Dehors, il n'y a que des traces de pas mouillées. Elle doit garder la lampe allumée pour guider un bateau en détresse, mais les coups montent maintenant l'escalier. Si la lumière s'éteint, le bateau se brise sur les rochers. Maëlle sauve l'équipage, puis entend frapper de l'intérieur de la lampe.

**Ajouts de l'IA**
- Prénom et trait : Maëlle, insomniaque
- Moment : une nuit de tempête
- Objectif : garder la lampe allumée
- Obstacle : la présence dans l'escalier
- Enjeu : le naufrage du bateau
- Fin : les coups dans la lampe

**Ton**
lent et oppressant, sans effets faciles

**Titre**
Les coups dans la lampe
