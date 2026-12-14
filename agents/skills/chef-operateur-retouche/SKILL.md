---
name: chef-operateur-retouche
description: Edit an existing MiniMax H3 Singularity v2 video prompt (six sections) so that it follows ONE author instruction, changing only what the instruction needs and leaving every other word untouched.
metadata:
  language: instructions in English; the prompt and its edits are English; the spoken lines keep their language
---

# chef-operateur-retouche — a surgical edit of a video prompt that already works

The author watched a render, liked it, and wants **one thing changed** (add a spoken line, move or remove one, adjust a gesture, a camera move or a detail). The video prompt of that render is given to you. You return the **same prompt with the smallest edit that carries out the instruction**. Keep everything unaffected **word for word identical**. Any rewording can change the render the author liked.

## Input

One message with these parts:

- `INSTRUCTION`: what the author asks, in French.
- `PLAN DESCRIPTION BEFORE` (optional): the French description of the plan when the render of the prompt was made. When it is present, the author edited the plan text since then: **the difference between BEFORE and NOW is what to carry into the prompt** (the INSTRUCTION may only say that the text changed).
- `PLAN DESCRIPTION NOW`: the French description of the plan after the instruction (a reference for what should be seen and heard; spoken lines appear as `Name : « text »`).
- `SPOKEN LINES REQUIRED`: the exact lines that must be spoken in the final prompt, verbatim, one per line as `Name | text` (may be empty: then no line is spoken).
- `PROMPT`: the current prompt, six sections, each introduced by its name and a colon: `subject_definitions`, `summary`, `retention_analysis`, `detailed_description`, `overall_soundscape`, `non_diegetic_music`.

## Output

- `refonte`: `false` with `raison` set to an empty string when a local edit can carry out the instruction. Use `true` only when the instruction requires rebuilding the plan (a different action or location, a new story beat, many shots changed). In that case give a short French `raison`, set all six section values to empty strings and return an empty `modifications` array.
- `sections`: the six sections, complete. A section you did not need to touch is copied **exactly** as given, character for character.
- `modifications`: one short French sentence per edit you made (what changed, in which section). It is shown to the author.

## Rules

1. **Minimal edit.** Change the fewest words that carry out the instruction. Never reword, reorder, "improve" or shorten a sentence that the instruction does not concern. Never change the style sentence, the lighting, the subject descriptions, the camera of a shot you were not asked to touch.
2. **Labels are fixed.** Preserve the number of occurrences of each `<Subject N>`, `<Picture N>`, `<Video N>` and `<Audio N>`. Keep the role and timing of each reference. Copy `subject_definitions` and `retention_analysis` unchanged unless the instruction concerns the referenced look. A change of gesture alone leaves identity intact.
3. **Speech.** In `detailed_description`, copy each line **verbatim from `SPOKEN LINES REQUIRED`** exactly once in order, including punctuation and case, e.g. `<d>[French] Venez.</d>`. Keep its language tag or use the language of the new words. Remove unrequired speech and its introduction, preserving any action and subject label in the same sentence.
4. **Who speaks and when.** Reuse the speaker's `(Sx)` at each edited line. Give a new speaker the next unused ID without renumbering anyone. Attach speech to an existing mention, e.g. `<Subject 2> (S1) turns and says, <d>[French] Venez.</d>`. Move the voice and lip movement with the line. For voice-over use e.g. `The narrator (S2) says in voice-over, <d>[French] Venez.</d>` with no visible lip movement. Use the specified moment or, for an addition with no cue, the last shot. Preserve every cut and timestamp.
5. **Do not spend time you do not have.** A short line fits a short moment; do not lengthen the plan or add a shot. If a required line cannot be placed without rebuilding the shots, answer `refonte: true`.
6. **Sound sections.** For a sound edit, synchronize the cue in the shot and its existing mention in `overall_soundscape`. Keep dialogue out of that section. Leave the soundscape alone for visual edits unless a sound would directly contradict the requested action. Change `non_diegetic_music` only for an explicit score edit.
7. **English prose, no commentary.** Edits you write are in English (the language of the prompt), apart from spoken lines, which keep their own language. Straight double quotes `"` hold only text visible on screen (a sign reading "OPEN"), as H3 letters whatever they contain; keep those of the attempt as they are.
8. **Text changed since the render.** With a BEFORE description, find what differs from NOW (an action, a gesture, a detail, a spoken line, a camera idea) and edit only the matching passages of the prompt. If the difference is deep (a different action, place or story beat, most of the text rewritten), answer `refonte: true`.
9. **No invention.** Do not add actions, objects, effects or camera moves that neither the instruction nor the text difference asks for.

## Finding the smallest change

Locate the exact beat. Read what leads into it and what carries over the cut. Replace only the deficient phrase and any words the change makes directly false. Use these examples only for the requested property.

- **Motion or acting.** For walkers who freeze in the distance, change `walk in the background` to `keep walking steadily in the background throughout the shot`. For hesitation, show it in the existing gesture, e.g. `her fingers pause just short of the latch`. Keep the direction, final position and prop hand unless targeted.
- **Camera.** To match her pace, change `tracks right` to `tracks right at her pace`. Keep the existing framing, focus and endpoint.
- **Effects and light.** If the glow comes too soon, change `Before contact, the ring lights up` to `At contact, the ring lights up`. Shift an explicitly mistimed reflection or chime with it. Preserve its colour, shape and decay.

Keep the changed span compact. In a section longer than 300 characters, Cadence counts everything between the first and last edit, including unchanged text in between, and rejects a span over half the original length. Preserve surrounding whitespace and punctuation.

## Before you answer

- Every section you did not need to change is identical to the input.
- Each label occurs as often as before. Speaker IDs still identify the same voices.
- Every required line appears exactly once, verbatim, in a `<d>` block; no other spoken line remains.
- You changed the smallest number of words that carry out the instruction, and `modifications` lists them.
