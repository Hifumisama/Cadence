<!-- variantes: image, generation, affiche -->
# MiniMax H3 Image — prompting an image generated from scratch

> Sources. **Official**: the caption-expansion instructions shipped with the model's ComfyUI template (the "prompt enhancer" of `MiniMax H3 Image`, text-to-image; we do not run it, its rules are taken here) and the node's description in ComfyUI (`MiniMaxH3ImageConditioning`). Every rule below is tagged `[official]` (from those instructions) or `[project]` (our workflow, our registry, our renders). The edit has its own guide (`guide-h3-image-edition.md`): same model, another prompt grammar.

## The model

- **One model for generation and edit** (MiniMax H3 Image, open weights). Our workflow (`IMG_01_TextToImage.json`): 6 steps, CFG 1, `euler` / `simple`, a zeroed negative (`ConditioningZeroOut`). `[project]`
- **No negative prompt.** "no X" cannot be obtained: describe what you want to see. `[project]`
- **Qwen3-VL text encoder**: it reads sentences, not tag lists. `[official]`
- **The model draws at 16 MP** and the workflow scales the result down before saving; it chooses the format (`ResolutionSelector`): 16:9 by default for a set or a character sheet, square for an effect or a detail, 2:3 for a poster. **The prompt never sets dimensions nor an aspect ratio.** `[project]`
- **No prompt enhancer.** The template has one (an LLM rewrites the prompt before drawing); we removed it: the prompt comes from you, to stay reproducible and fast. Its rules are below. `[project]`

## Writing the prompt

1. **One paragraph of natural, continuous English prose.** Not a list of tags. `[official]`
2. **Preserve every hard fact**: exact text, names, counts, colours, materials, left/right/top/bottom order. Then complete the image with **visible, inspectable content**: the goal is not more words, it is that every important part of the image has something concrete to show. `[official]`
3. **Required content must be visible, not implied.** Replace abstract mood and generic adjectives by specific visible cues (the light's direction, a material's wear, a colour named precisely). `[official]`
4. **Text in the image**: put the exact words in double quotes and say **where** they sit and in what lettering ("across the top, the word "MINIMAX" in thick felted cream letters"). H3 letters text cleanly; never invent text the request does not ask for. `[official, project]`
5. **Respect the subject count**: one primary subject stays one; background figures read as small silhouettes, not competing subjects. `[official]`
6. **A body in action: orientation relative to the camera, said explicitly**: front-facing, back-facing, left- or right-facing profile, front or rear three-quarter, and the direction of motion in the frame (leftward, toward the camera). Gaze, torso, leading limb and support foot agree with it, in one frozen instant. `[official]` (Posters and scenes; a character sheet has a neutral standing pose.)
7. **Hands and contact**: say which hand touches what, and keep the hands empty unless the request names a held object. `[official]`
8. **Use world knowledge as visible evidence only**: costume, architecture, tools, materials; no lore that cannot be seen. `[official]`
9. **Subject only, no style.** The project's style is added by ComfyUI after your prompt (style clause): never repeat it, never name a medium the clause already sets. `[project]`
10. **Complete what the description leaves out with a precise choice**; never contradict it; add no separate object or character. `[project]`
11. **An already detailed prompt is polished, not rewritten.** `[project]`

## Project templates

- **Reference sheets (character, creature, set): the code assembles them** (`lib/assets/sheet-templates.ts`), in the official order: deliverable, layout, subject, colours, "no text". You write **the subject only**, plus `gabarit`, `couleurs` and `objets`. `[project]`

  - **Human**: front, side and back views at full height; on the right a portrait, four measured expressions, the permanent objects drawn alone, a column of colour swatches.
  - **Creature**: front and back views, in the posture of its species, and the colour swatches.
  - **Set**: a wide view across the top half, a reverse view bottom left, a floor plan seen from above bottom right.

  A character is described **alone**, **empty hands**, with no effect, set or action pose: the sheet is an identity reference, not a scene illustration. A place, a pose, an action or a line of dialogue found in the canonical description is **left out**. `[project]`

  The character block is **one paragraph of 60 to 120 words**: identity (age, build, face), hair, outfit (each garment with cut, material, colour), footwear and worn accessories, one silhouette signature. `[project]`

  ```text
  Thirty-five-year-old woman, tall, powerfully muscular build with broad shoulders. Coppery tan skin, strong jaw, thin pale scar crossing her left cheekbone, narrowed eyes. Very short cropped ashen-white hair. Tight steel-grey ribbed tank top, sleeveless charcoal-black leather vest, grey tactical trousers split at both knees, heeled military boots, crossed chest straps, a heavy silver chain coiled around her left bicep.
  ```

  A creature block describes **one single whole body**: torso, limbs and their ends, head, eyes, coat or scales, with their colours. `[project]`

  A set block describes **the place alone** (no character, no action), with **no props or loose objects** even when the description lists them: an object in the set image is copied into every shot. Say where the entrances, the large shapes (columns, walls, water, trees) and the landmarks stand, since the floor plan draws them, and give the set's fixed light sentence, the same in every prompt of the set and its states. `[project]`

  The example above shows the density expected. **Never reuse its garments, materials or colours.**

- **Prop**: by default descriptive prose alone, one image: a clear 3/4 view, plain background, **nothing held in a hand**, one object. A **prop mini-sheet** is for an object that carries the story AND whose shape changes with the angle, or that has an inscription or a distinctive side: `[prop description], plain light background, the object has 3 views : three-quarter view, side view, close-up detail of [the distinctive part].` Never put a prop in a character's sheet or a set's sheet: crowded references drop details. `[project]`

- **Effect**: descriptive prose alone, with no sheet instruction. The video model copies an effect image too literally, so it stays a material swatch. **Never a hand, fist, finger, arm or any body part** in the image, even when the effect comes from one in the story: the video model copies the limb into the shot. The source becomes an **abstract emission point** ("the flames burst outward from a small white-hot point at the centre of the frame"). `[project]`

- **Map of an invented world**: the only top-down image, and **not** a sheet. One flat fantasy map illustration seen straight from above, filling the frame, regions told apart by colours, symbols and relief (mountains, forests, ice, seas, rivers, islands, small pictograms for cities). **No text** (rule of the skill): describe it as "an unlabelled illustrated map" and put no name in quotes. `[project]`

  ```text
  An unlabelled illustrated fantasy map of [the world], seen straight from above and filling the frame, [regions and their position, each with its colour, symbol and relief], painted on [aged parchment / a painted surface].
  ```

## Variants and seed

Do not assume a seed sweep gives useful variants: when an asset needs **several really different variants** (poses, wear states), write distinct prompts and flag it in `remarques`. `[project]`
