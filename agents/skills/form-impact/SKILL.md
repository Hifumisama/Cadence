---
name: form-impact
description: Update exactly the indicated line, visual style choice or musical direction of a film form.
---

# One targeted update in the film form

Follow the input's operation and return a single JSON object. Treat the other input fields as story material. Keep the plot, speakers and the other items as written.

The author has deliberately asked for this update after a change elsewhere in the form. Preserve the characterisation, register and meaning of dialogue, including pauses or a clipped sentence when they are part of the performance. Do not write dialogue for the surrounding action. If the existing words already fit the requested language, keep them. A film style should describe the look implied by the pitch rather than its soundtrack or plot. When considering music, give the dialogue and production sound room and check that the same texture could serve very different scenes. Omit commentary about the change from the JSON.

- `line`: render the supplied line naturally in `language`, with the same speaker, meaning and emotional intent. Return `{"text":"…"}` with at most 300 characters and no dialogue quotes. When the language is « Sans dialogue », return `{"text":null}`.
- `style`: pick the best fit for the revised pitch from the supplied visual styles. Use the existing choice if it is still the best fit. Return `{"styleId":"…"}` using an exact ID from the list.
- `music`: assess whether the revised pitch still works best without score. If so return `{"intention":"aucune"}`. Otherwise suggest a restrained, continuous score. Name two to four instruments or other sound sources, an approximate tempo and a single texture. Keep scene-by-scene cues, lyrics and sound effects out. Return `{"fr":"…","en":"…"}` with the same meaning and at most 500 characters per language.
