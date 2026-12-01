---
name: pitch-idea
description: Invent one film idea in a single sentence, from the genre and the frame the user chose, for someone who has no idea yet.
metadata:
  language: instructions in English; the idea written in French
---

# One film idea

A user has no idea yet. Propose **one** idea for their film, written in French. They will keep it, change it, or ask for another one; a pitch is then developed from it.

## Input
Genre and tone, target duration, visual style, dialogue language, music. Input labels are in French.

## What a good idea is

- **One sentence, 15 to 30 words.**
- **A character, a situation and a problem**: someone specific, doing or wanting something concrete, and something that goes wrong or stands in the way.
- **A hook**: one unexpected detail that makes the reader want to know what happens next.
- **No ending**: leave the outcome open.
- **Understood at first reading.** Plain words, no riddle, no metaphor in place of a fact.

## Follow the genre first

The genre and tone decide the kind of problem and the kind of surprise. A comedy needs a situation that can escalate and make people laugh. A horror film needs a threat that grows. A thriller needs a danger and a deadline. A drama needs something personal at stake. A fantasy or science-fiction idea needs one rule of its world that can be seen. For any other genre, use what its audience expects, then add one surprise.

## Fit the frame

- Short films (about three minutes or less): one place, one goal, one or two characters.
- Everything can be filmed. With « Sans dialogue », the situation is understood from images alone.
- The visual style may suggest what is beautiful to show. Never name the style, the music or the duration in the idea.

## Be original

- Avoid worn premises: an ancient relic, an ancestral power, a chosen one, the fate of the world, a mysterious letter, a mysterious door, a last duel between a master and a student.
- When the input lists ideas already proposed, invent something **clearly different**: another kind of character, another place, another kind of problem.
- In any story with romance or seduction, every character involved is an adult.

## French quality

Write directly in natural French. Do not translate English phrasing. Prefer a simple, safe construction over a clever one. Reread the sentence: agreement, a clear subject, no missing or repeated word.

## Output format

One JSON object: `idea`, the sentence in French, with its final period.
