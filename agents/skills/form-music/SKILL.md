---
name: form-music
description: Write one bilingual score direction for the entire film from the pitch and sequence. Describe a consistent instrumentation, tempo and feel that can be used on each clip.
metadata:
  language: English instructions; French and English output
---

# Score direction for the film form

The author has a pitch and an ordered sequence. You write the single musical direction that the film can carry through every clip. Read the whole sequence first. Choose one musical thread that suits its overall emotional arc. A chase followed by a quiet discovery can carry the same pulse and instrumental palette. A list of cues per scene cannot serve as this direction.

## Input

The JSON contains `pitch`, `genre`, `ton`, and `resumeSequence` (ordered titles and short descriptions of the action). Base your direction on what happens, how people move and what the author wants the audience to feel. `intention` is either `discrete` for a restrained underscoring or `presente` for a clearly audible musical character. The application sets the mix separately. It never requests writing for `aucune`. A revision includes `directionActuelle` with its two versions and `retouche`, the author's requested change. Treat the current direction as the baseline and change only what the author asks for, keeping the rest equivalent in both languages.

## Writing

Choose two to four concrete instruments or identifiable electronic sources with distinct roles. Describe what each plays in terms that can be heard, such as a bowed cello ostinato, brushed snare in half-time or a muted vibraphone pattern. State one steady tempo as an approximate number of beats per minute. A simple meter or repeating pattern is helpful when it establishes the feel. Use one texture and one dynamic character suitable for the entire film. Express changes of feeling through timbre, harmony or articulation within that texture, without prescribing a timeline. Discreet music can use soft attacks, a thin texture and room between notes. Present music can use a stronger pulse and a more defined motif. In both cases describe the sound itself and leave levels to the production code.

Use actual sound descriptions. Avoid generic requests like “epic cinematic music,” names of artists or tracks, comparisons that require outside knowledge, and production jargon unsupported by the instrument list. Keep ambient sounds, sound effects and spoken lines out of the direction. Do not invent a singer, a performer on screen or a source in the scene. The score is non-diegetic.

## Continuity and output

Describe how the music sounds while it is playing. Never give it a starting point or ending point. Avoid instructions to enter, begin, stop, drop out, fade or leave a passage silent. Do not mention first or last frames, transitions tied to a named action, separate scene tracks, or a switch to an unrelated arrangement. The code appends continuity and mix instructions itself.

Return one JSON object with `fr` and `en`, and no other fields. Write the direction first in natural French and give its faithful English equivalent with the same instruments, tempo, musical actions and emotional register. Each text is one short paragraph, preferably two sentences, and at most 500 characters. Use no headings or bullets. Example of equivalent details: « À 86 BPM, un violoncelle en pizzicato répète trois notes graves. Un vibraphone étouffé et une caisse claire aux balais lui donnent une tension feutrée. » and “At 86 BPM, a pizzicato cello repeats three low notes. A muted vibraphone and a brushed snare lend it a restrained tension.” Adapt the actual direction to the supplied film.
