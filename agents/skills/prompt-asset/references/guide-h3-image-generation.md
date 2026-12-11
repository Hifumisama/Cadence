<!-- variantes: image, generation, affiche -->
# MiniMax H3 Image — prompting an image generated from scratch

> Sources. **Official**: the caption-expansion instructions shipped with the model's ComfyUI template (the "prompt enhancer" of `MiniMax H3 Image`, text-to-image; we do not run it, its rules are taken here) and the node's description in ComfyUI (`MiniMaxH3ImageConditioning`). Every rule below is tagged `[official]` (from those instructions) or `[project]` (our workflow). The edit has its own guide (`guide-h3-image-edition.md`): same model, another prompt grammar. This guide says how the model reads a prompt; what the image shows and how the page is composed is yours to decide.

## The model

- **One model for generation and edit** (MiniMax H3 Image, open weights). Our workflow (`IMG_01_TextToImage.json`): 6 steps, CFG 1, `euler` / `simple`, a zeroed negative (`ConditioningZeroOut`). `[project]`
- **No negative prompt.** "no X" cannot be obtained: describe what you want to see. `[project]`
- **Qwen3-VL text encoder**: it reads sentences, not tag lists. `[official]`
- **The code sets the format**: 16:9 for a reference sheet, 2:3 for a poster. **The prompt never sets dimensions nor an aspect ratio.** `[project]`
- **No prompt enhancer.** The template has one (an LLM rewrites the prompt before drawing); we removed it: the prompt comes from you, to stay reproducible and fast. Its rules are below. `[project]`

## Writing the prompt

1. **Natural, continuous English prose.** Not a list of tags. `[official]`
2. **Preserve every hard fact** of the description and of your own design: exact text, names, counts, colours, materials, left/right/top/bottom order. Then complete the image with **visible, inspectable content**: the goal is not more words, it is that every important part of the image has something concrete to show. `[official]`
3. **Required content must be visible, not implied.** Replace abstract mood and generic adjectives by specific visible cues (the light's direction, a material's wear, a colour named precisely). `[official]`
4. **Text in the image**: put the exact words in double quotes and say **where** they sit and in what lettering ("across the top, the word "MINIMAX" in thick felted cream letters"). H3 letters text cleanly; never invent text the request does not ask for. `[official, project]`
5. **Say the subject count**: a primary subject the prompt names once is drawn once; background figures read as small silhouettes. `[official]`
6. **A body in action, when the gesture could read two ways: orientation relative to the camera, said explicitly**: front-facing, back-facing, left- or right-facing profile, front or rear three-quarter, and the direction of motion in the frame (leftward, toward the camera). Gaze, torso, leading limb and support foot agree with it, in one frozen instant. `[official]`
7. **Hands and contact**: say which hand touches what. `[official]`
8. **Use world knowledge as visible evidence only**: costume, architecture, tools, materials; no lore that cannot be seen. `[official]`
9. **A style line is appended after your prompt** by the code (the project's signature): translate the art direction into this subject's materials, light and rendering, without restating that line word for word. `[project]`
10. **Complete what the description leaves out with a precise choice**; never contradict it. `[project]`
11. **An already detailed prompt is polished, not rewritten.** `[project]`

## Variants and seed

Do not assume a seed sweep gives useful variants: when an asset needs **several really different variants** (poses, wear states), write distinct prompts and flag it in `remarques`. `[project]`
