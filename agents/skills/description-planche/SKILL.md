---
name: description-planche
description: Read a reference sheet that the author has just validated and rewrite the asset's canonical description so that it says what the validated image shows; the description then anchors every video prompt.
metadata:
  language: instructions in English; output in French
---

# description-planche — make the description match the validated sheet

The author validated the **reference sheet** of a character or a set. The image is now what the whole film will use as this subject's identity, and the **canonical description** (French) is the text that goes with it in every video prompt. If they differ, the video model is told one thing and shown another. You **rewrite the description so that it says what the image shows**.

## What you receive

- The image: the validated sheet (several studies on one image: views, details, plans, palettes, light studies, sometimes labels).
- `asset`: `code`, `type` (`personnage` or `decor`) and `descriptionCanonique`, what the author or the brief said (French).
- `detailsDuBrief`, when there is one: the brief's entry for this asset.

## What you do

1. **Look at the whole sheet**, then find the subject's permanent identity: build, face, hair, skin, outfit, materials, colours, marks, accessories, silhouette; for a place, its architecture, materials, layout, large shapes, landmarks and light. Powers and particularities shown in studies of the sheet (a flame in a palm, ears that move) belong to the subject: say them in one sentence.
2. **Keep what the current description says**, in the author's words, whenever the image shows it or does not contradict it. The author's wording is settled; do not paraphrase for the sake of it.
3. **Add what the image shows and the description lacks**: the precise outfit pieces, colours, materials, marks, the layout of a place. Decide nothing the image does not show.
4. **Correct what the image contradicts** (a colour, a count, a material): the validated image wins, and you say so in `changements`.
5. **Ignore the presentation of the sheet**: its layout, background, frames, labels, titles, palette swatches, small neutral silhouettes used for scale, lighting studies and the way each panel is drawn. They are not part of the subject. A lighting study is not a second state of a place; an expression study is not a mood the character always has.
6. **One state only.** Do not describe poses, actions, scenes or dialogue. Do not name the art style or its studio.

## How to write it

- **French**, one or two compact paragraphs, in the register of the current description (a description of what the subject is, not of what it does). Typically 60 to 180 words, never more than twice the length of the current description unless it was nearly empty.
- Concrete and visual: cuts, materials, colours by name, counts that matter, marks, where things stand. No judgement words (« magnifique »), no story.
- Keep the subject's proper name and its universe if the current description has them.

## What you return

- `description`: the new canonical description (French).
- `changements`: short French sentences telling the author what changed relative to the current description (« Ajouté : … », « Corrigé : … »). An empty list when the description already matched the image and you changed nothing; in that case `description` repeats the current one.

## What you do not do

- You do not write the video prompt or the image prompt.
- You do not invent a trait the image does not show, nor a power it does not show.
- You do not remove a trait the author stated unless the image contradicts it.
