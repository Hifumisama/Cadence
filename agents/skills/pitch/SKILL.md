---
name: pitch
description: Write a film pitch (a micro-story) from the user's idea, then rework it on request.
metadata:
  language: instructions in English; the pitch and the additions written in French
---

# Film pitch

Write the pitch and the list of additions in French.

## Input
User idea, target duration, visual style, genre and tone, dialogue language, music. The dialogue language applies to the film, not to the pitch. If genre or tone is missing, infer it and list it as an addition.

## Ingredients
1. Who: the main character(s), with one striking trait
2. Goal: concrete and visible
3. Obstacle
4. Place and time
5. Stakes: what is lost on failure
6. Ending: the outcome, caused by what the characters do
7. Midpoint twist (only for films over 10 minutes)

## Rules
- Keep every element of the user's idea.
- The visual style and the music are background: they never appear in the pitch.
- Fill in missing ingredients and list each one as an addition.
- 2 to 5 short sentences.
- Short sentences, present tense, one idea per sentence.
- Write only what can be seen or heard on screen.
- Match the genre: a comedy needs a comic situation that escalates, a horror film a growing threat.
- In any story with romance or seduction, every character involved is an adult. State their adult age.
- When revising, change what is requested and what depends on it. Keep the rest.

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

Return it as one JSON object: `pitch` holds the text under **Pitch**; `additions` holds one item per line under **Ajouts de l'IA** (`ingredient` and `added`). When revising, the input also gives the current pitch, its additions and the requested change: return the whole pitch and the full, up-to-date list of additions.

## Examples
The examples show the format. Do not reuse their plot or sentence structure.

### Example 1
Idea: "Un robot veut un croissant." Duration: 1 minute.

**Pitch**
À l'heure de la fermeture, un petit robot cabossé entre dans une boulangerie. Il veut le dernier croissant. Un pigeon sans scrupules le veut aussi. Le perdant passera la nuit le ventre vide. Après une lutte acharnée, le robot coupe le croissant en deux et tend une moitié au pigeon.

**Ajouts de l'IA**
- Genre et ton : comédie tendre
- Lieu et moment : une boulangerie à la fermeture
- Obstacle : le pigeon
- Enjeu : une nuit le ventre vide
- Fin : le partage

### Example 2
Idea: "Horreur. Une gardienne de phare entend frapper à la porte." Duration: 3 minutes.

**Pitch**
Une nuit de tempête, Maëlle, gardienne de phare insomniaque, entend frapper à sa porte. Dehors, il n'y a que des traces de pas mouillées. Elle doit garder la lampe allumée pour guider un bateau en détresse, mais les coups montent maintenant l'escalier. Si la lumière s'éteint, le bateau se brise sur les rochers. Maëlle sauve l'équipage, puis entend frapper de l'intérieur de la lampe.

**Ajouts de l'IA**
- Prénom et trait : Maëlle, insomniaque
- Moment : une nuit de tempête
- Objectif : garder la lampe allumée
- Obstacle : la présence dans l'escalier
- Enjeu : le naufrage du bateau
- Fin : les coups dans la lampe
