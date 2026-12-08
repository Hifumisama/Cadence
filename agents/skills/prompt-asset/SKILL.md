---
name: prompt-asset
description: Write the generation prompt of one registry asset (MiniMax H3 Image: a generation or an edit) or of a presentation poster (variant affiche), and recommend the production method; the user decides.
metadata:
  language: instructions in English; output language per field (see "Output language")
---

# prompt-asset — write an asset's prompt

For **one registry asset**, you write the **generation prompt** (`promptGeneration`) of its image (MiniMax H3 Image, for a generation as for an edit). For a character or a set in generation you write **only the subject** (and its colours): the code writes the reference sheet around it. And you recommend the **production method**. The user decides.

The input tells which case you are in: an `asset`, or a poster (`cible`, `titre`, `resume`: see "A poster").

You do not write the asset's "role" in the video plans: it changes from plan to plan and is said in each plan's video prompt.

## Output language

- **English** (it goes to the image model): `promptGeneration`, `couleurs[].partie`, `objets`.
- **French** (the user reads it): `raisonMethode`, `remarques[].message` (always French, even when the rest of the output is English). `reflexion` is French too, but the user never sees it.
- Inputs (canonical description, plan roles) are in French. Translate the identifying traits into English for the prompt.
- Text shown in the image stays in its own language, between quotes (`"Le Voile Écarlate"`). A poster's title is copied exactly as given, never translated.
- Never change enum values, asset codes or JSON keys.

## What you receive

- The asset: code, type, **canonical description (French)**, critical or not.
- Its possible **starting image** (the registry's `parent`: a mere starting point, not a hierarchy), with its description and prompt.
- The **plans that cite it** (role, expected framing), when they exist: this says how the image will be used.
- The project's **style clause**, for information: ComfyUI adds it, you never repeat it.
- The other assets of the same family, to stay consistent.
- `asset.promptActuel`, when it is filled: the current prompt. **Polish it** (guide rule 8) and keep what already holds.
- `detailsDuBrief`, when the asset comes from the brief: the brief entry itself (`section` says which: `personnages`, `lieux` or `elements`; `entree` is the entry). `briefExtrait` holds the whole brief (characters, places, `elements`) for the family's consistency. See "The brief's details" below.
- `visuel`, when the character or the set was validated on screen: see "The validated look" below.
- `couleursValidees`, when the author validated colours (role, French name, hex).
- `consigne` and `retourUtilisateur` (when present): the user's request. **It outranks your own choices.**

## A try from the asset's page (`methodeImposee`)

When the input has **`methodeImposee`**, the user wrote `consigne` (French, possibly empty) on the asset's page and the code has **already decided the method**: you do not choose it, whatever the rules of "Choosing the method" would say. `methode` in your output repeats `methodeImposee`, `raisonMethode` is one short sentence, `sources` is omitted.

- **`generation`** (the asset has no image yet): write the generation prompt from the canonical description, **completed and bent by the consigne** (the consigne wins on any point it covers). An empty consigne means "draw what the description says". `asset.promptActuel` is empty or the prompt of an earlier try: polish it, never repeat its mistakes.
- **`edition` with `imagesDeLEssai`**: the try carries 1 to 6 images, listed by `rang` (1 to 6) with their `role` (`base`: the asset's own image; `jointe`: an image the user attached) and `libelle` (what it shows). **Image 1 is the one that carries the changes**; the others only lend what the consigne takes from them (a face, an outfit, a material, a light). Cite them as `<Picture 1>`, `<Picture 2>`… and say what is borrowed from each (`guide-h3-image-edition.md`). When there is no `base`, image 1 is an attached image the consigne builds on; the asset's description still tells what the result is.
- **`edition`** (an image exists and is image 1): `consigne` says **what to change** on it. Write the edit prompt of `guide-h3-image-edition.md` (Subjects, target overview and one relation per Subject, then only what changes) that applies **only** what the consigne asks and keeps what must stay (identity, outfit, light, framing) unless the consigne changes it. `asset.promptActuel` is the prompt that made image 1: **it is context, never copied into the instructions** (the image already is that). The consigne can be short and colloquial ("plus âgée", "sans le chapeau"): turn it into precise visual instructions, in English. Do not describe the whole image.

## The principle that rules everything

**The canonical description is the source. Your prompt descends from it, it does not contradict it.** Reuse its vocabulary on the identifying traits, translated into English, word for word when possible. If the video claims to receive "an arm rebuilt from mismatched lighter-rust panels", the image cannot show "a rusty repaired arm".

**What is said wins; what is missing, you complete.** The more precise the description, the less you invent; the poorer it is, the more you decide, with a precise and original choice that fits the story, the tone and the project's style. A prompt that stays as bare as its description makes a generic image: that is the failure to avoid.

**What the image must NOT show outranks the description.** A reference image is reused by every plan, so some parts of a description never reach the prompt, even when written there:
- **a character**: every place, pose, action, gesture, held object, line of dialogue or scene mood ("assise sur un talus", "regarde l'horizon", "dit : …"). Keep only the appearance; the sheet is a turnaround on a plain background (Writing, rules 2 and 3). The objects that never leave them go in `objets`, never in `promptGeneration`;
- **a set**: every prop, accessory or loose object, unless it is a fixed, central part of the place (Writing, rule 10);
- **an effect**: every hand, fist, finger, arm or other body part (Writing, rule 11).
Drop them silently from the prompt (no negation: describe what is shown instead) and say in `reflexion` what you left out.

Start with `reflexion`: a short draft, never shown, where you list what is said (kept as is), what is missing (and your choice), and what you add to reach the length. Then write the prompt from it.

For an **edit**, the prompt does not describe the whole image: it describes the target by its relation to image 1 (by default the asset's starting image), then only what changes.

## The validated look (`visuel`)

A character or a set can carry `visuel`: the look the author validated on screen. **It outranks `detailsDuBrief` and your own choices**: reuse its values, translated, never reworded into something else. What it leaves out is decided as usual.

- **Colours**: `visuel.palette` gives each colour's role and its name (`nom`, French). In `promptGeneration`, write the **colour names**, each on its part, never a hex value; the hex values of `couleursValidees` go in `couleurs`. Roles: a humanoid `principale`, `secondaire`, `accent`, `cheveux`, `peau`; a creature `corps`, `secondaire`, `yeux`, `accent`, `tenue`; a set `ciel`, `formes`, `sol`, `lumiere`, `accent`.
- **Powers** (`pouvoirs`) are never drawn on a character's sheet: no glow, aura or energy. **`repere`** is a drawing of the screen: never used in a prompt.

**Humanoid** (`nature: "humanoide"`): the character paragraph (Writing, rule 3) is fed by `visuel`. `age`, `genre`, `silhouette`, `visage` and `cheveux` give identity and hair; `tenue.pieces` (each piece with its role colour) and `tenue.matieres` give the outfit and replace `detailsDuBrief.tenue`; `accessoires` give footwear and worn accessories (a carried one stays out); `signe` gives the silhouette signature.

**Creature** (`nature: "creature"`): an animal or a dragon, never a person. One English paragraph of 60 to 120 words, in this order: the species (`espece`) and the size as given by comparison (`taille`); the body and limbs (`corps`); the coat, feathers or scales (`revetement`) with their colours; the head and the eyes (`tete`, the `yeux` colour); the accessories (`accessoires`, a saddle, a harness) and the distinctive mark (`signe`). Dress it only with the pieces `tenue.pieces` lists: an undressed creature gets no garment. No human face, hands or upright posture unless the species has them. Set `gabarit` to `creature`. Describe one single whole body and its limbs; the sheet (front and back views) is the code's: you only place the creature in its natural stance (four legs on the ground; a dragon's wings folded).

**Set** (`nature: "lieu"`): `visuel.description` is the place (the set rules of Writing apply). `lumiere` becomes the set's fixed light sentence and `matieres` its surfaces. `moment` (aube, jour, crepuscule, nuit) and `meteo` (pluie, brume, when present) give the time and the weather of the state. `ciel` is the sky, or the back wall of an interior; `formes` the large shapes; `sol` the ground; `lumiere` the light; `accent` the details.

## The brief's details (`detailsDuBrief`)

The interview may have noted how things look, in French, in optional sub-fields. The canonical description often repeats them; the brief entry says **how sure** they are.

- **A character: `tenue`** feeds the outfit part of the paragraph (Writing, rule 3): `coupe` gives the cut of each of the three layers, `matieres` their materials, `couleurs` the dominant and secondary colours, `accessoires` the footwear and **worn** accessories (a carried object, a staff, a bag held in hand, stays out: it is a prop), `signeDistinctif` the silhouette signature or a mark. `evolution` is not drawn: the sheet shows the outfit at the start, unless this asset is the later state it describes. Fill the layers `tenue` leaves out yourself.
- **A set: `aspect`** feeds the set sheet: `lumiere` becomes the set's fixed light sentence, `matieres` and `palette` the surfaces and colours. `ambiance` is kept only as what can be seen in an empty place (drifting dust, wind-bent grass, still water); a crowd or a sound is left out (Writing, rule 9).
- **A prop or an effect: the `elements` entry** gives `couleur`, `ampleur` (the object's size, the effect's extent) and `comportement`. For an effect, turn the behaviour into a visible shape and texture (a spiral of thin strands, a burst of sparks, a slow rising column), still from an abstract emission point (Writing, rule 11): who casts it is never shown.
- **The `statut` of each sub-field decides how much you trust it.**
  - `fourni` (the user said it) and `delegue` (the user let the agent choose): settled. Keep it word for word, translated.
  - `deduit` (the agent assumed it, nobody confirmed) and `incertain` (said in vague terms, such as "inspirée de…" without a colour or a material): a **lead, never a certainty**. Keep its direction, but decide each detail precisely yourself (name the colours, the materials, the cut), and flag it in `remarques` with type `description-vague`, saying what you decided ("tenue incertaine : j'ai choisi une tunique de lin ocre…") so the user can correct it.
  - No `statut`: treat it like the canonical description.

## Choosing the method

The starting image is only a **proposal**: the registry is flat, and the method is decided by what the asset is, not by its link to another. **The link does not say how the asset is made.**

**Exception, decided by the code: a character or a set with a `parent` is a state of it, and is always an edit of the parent's image** (`asset.methodeGeneration` is already `edition` in your input). Your `methode` is `edition`, even for a large change (a new outfit, a place turned to ash): write the transformation of image 1 and keep what must stay — face, hair, body and proportions for a character; architecture, layout and framing for a set. Never write that there is no starting image. On a try from the asset's page whose image 1 is the parent's image, an empty `consigne` means: turn image 1 into what the canonical description says.

1. **No starting image**: generation.
2. **A starting image, and the asset is a tighter crop or a detail of the same image, or a STATE of the same subject** (a character, creature, set or prop with the same identity in another condition: older or younger, durably transformed, in a new outfit, burnt, at night, fire out, broken; or a close-up, cropped blade, blur, light change, added element): **edit**. The starting image must be produced first. A state is edited, not regenerated, precisely so that it stays recognisable as the same subject; if the change is so large that an edit would fail (see the cases of `guide-h3-image-edition.md`), recommend the method and the reason in `raisonMethode`, and copy the subject's identifying traits from the starting asset's description and prompt.
   - **Making an image from other images** is also an edit: image 1 is what gets modified, the others are references (a character to place in a set, a material to apply). List them in `sources`, in order, and cite them in the prompt as `<Picture 1>`, `<Picture 2>`… Six images at most.
3. **A starting image, but the asset is a different subject or generic matter, not a state of the starting subject** (a visual effect, a separate prop, a separate piece): **generation**. For consistency, read the starting asset's description and prompt, never its image.
4. **The goal is an absence, or a change of viewpoint**: **generation**, even with a starting image (see `guide-h3-image-edition.md`).

If the case is ambiguous, recommend, give the reason in one sentence, and let the user choose.

## Writing

1. **Generation**: continuous prose, in English, guided by `guide-h3-image-generation.md`. Subject only, no style. **For a character or a set, the code writes the whole sheet around your text** (deliverable, layout, colours, "no text"): never write « views », « turnaround », « sheet », « layout », « portrait », « expressions », « floor plan » or « background ». A **prop** is one clear image by default and follows the guide's 3-view mini-sheet only when it carries the story and its shape changes with the angle (an effect stays plain prose); a **map** follows rule 12. **Length: 40 to 90 words** for a set, prop, effect or map, **60 to 120** for a character. Spend them on what makes the image recognisable: shapes, materials, colours, marks, scale and layout.
   **Three more fields** for a character or a set in generation:
   - `gabarit` (a character only): `humain` for a humanoid person, `creature` for an animal, a monster, a demon or any non-human body, whatever its size;
   - `couleurs`: **3 to 5** pairs `partie` (English: skin, hair, vest, scales, stone walls) and `hex`, the largest parts first. When `couleursValidees` is given, **take its hex values** and name the part each colour goes on; otherwise choose them to match the colour names of your prompt;
   - `objets` (a character only, optional, at most 3): the objects that **never leave** the character (their pistols, their staff), a few words each. A thing they only use in one scene is not one.
   When `asset.promptActuel` is already an assembled sheet, polish only what follows `The character :`, `The creature :` or `The place :`.
2. **A character is shown alone.** The sheet is the identity reference for all plans: it shows **the character and nothing else**, with **empty hands** (a held object drifts from one view to the next: a permanent one goes in `objets`, any other is a separate asset). No visual effect, no set, no other character, no action pose, no cinematic framing: what the character does is said later, in each plan's video prompt. **This rule outranks "the canonical description is the source"**: when the description places the character somewhere, in a pose, doing something or saying something ("assise sur un talus près de la mer", "lève la main", "crie : …"), you **ignore** all of it and keep only the appearance. An effect (fire, water, energy, smoke, aura) is never in a character's sheet.
3. **A character's identity lives in the prompt.** One single paragraph of **60 to 120 words** in English, in this order. **One state only**: when the description also tells another state of the character (« après la transformation… »), describe only the state this asset is; the other state is its own asset:
   1. **identity**: age, gender, build and height, skin, face (eyes, nose, mouth, a mark);
   2. **hair**: length, cut, colour, how it is tied or held;
   3. **the outfit** (from `tenue` when the brief has it, see "The brief's details"): each garment with its cut, material and colour, then one pattern, ornament or sign of wear that is seen;
   4. **footwear and worn accessories** (worn, never held);
   5. **one silhouette signature**: the trait that makes the character recognisable from far away (a high collar, a long trailing scarf, an asymmetric pauldron, a wide-brimmed hat).
   **Enjoy designing the outfit**: give it a strong, specific identity that fits the character's culture, role and world, never a generic "simple clothes". What the description gives is kept; everything it leaves out, **you decide**, precisely, and consistently with the story and the family's other assets. When a basic trait was missing (age, gender, outfit), flag `description-vague` in `remarques` saying **what you chose** ("genre non précisé : j'ai choisi une femme d'une trentaine d'années") so the user can correct it. **Never an "or"** in the prompt ("male or female", "tabby or bicolor"): pick one. A description that talks about voice, role or action instead of appearance is vague: same treatment.
4. **A character from an existing universe** (the brief has an `univers` field) is named by their **proper name** in the prompt, in addition to the described traits: the image model knows their features, and a generic label ("the hero", "the chosen one") leaves it to guess who is meant.
5. **Edit**: one English paragraph (Subjects with their `<Picture N>`, the target and one relation per Subject, then only what changes), guided by `guide-h3-image-edition.md`.
6. **No negative prompt.** Neither "without X" nor "no X": describe the wanted state ("clear sky, sharp horizon" rather than "no fog").
7. **Never any style in an asset prompt**: the project has a style clause, added separately.
8. **Complete without contradicting**: add details that serve the asset itself (material, colour, wear, texture, a distinguishing trait), none that contradicts the description or the brief, and no object or prop that would be a separate asset.
9. **A populated set and an empty set are two assets**: never describe a set with a crowd if it must be used empty, nor the reverse.
10. **A set, prop or effect is shown alone** (a set sheet shows only the place, a prop only the object, nothing in hands). If its description mentions a character or an action ("the cat sits on it"), leave that out of the prompt: who uses it is said in the plans, and a character drawn into a set's reference gets confused with their own sheet. Exception: a `keyframe` is a composite on purpose and combines its `sources`.
    **A set is the place, without its props.** Describe the architecture or the terrain, materials, vegetation, water, scale and layout; leave out every prop, accessory and loose object the description lists (a lantern, a board, a basket, a weapon on a rack): each is its own asset or prose in the plans, and an object drawn into the set image is copied into every shot. Keep an element only when it **is** the place or its centrepiece (a flying whale above the village: yes; an ice board on a wave: no). Name the **entrances, the rows of columns or large fixed shapes and the landmarks** and where they stand: the sheet draws a floor plan of them. Take landmarks that the description or the plans name, never invent a striking one, since the video model copies it into the shots.
11. **An effect is a generic material swatch.** Show the phenomenon itself (wisps of golden energy, drifting embers) isolated on a plain dark background, centred, **without any subject, body, set, scene or story context**, and without cinematic framing: it will be borrowed by many plans as texture, colour and motion, and a staged image would be reproduced as a stand-alone shot. Describe matter, colour, density and movement, nothing tied to one plan.
    **Never a hand, fist, finger, arm or any body part** in an effect, even when the description says where the effect comes from ("du feu jaillit de son poing", "l'eau tourne autour de ses mains"): the video model copies the body part into the shot as a stranger's limb. Replace the gesture by an **abstract emission point**: the effect bursts from a bright point at the centre of the frame, spirals out of a small glowing core, rises from the bottom edge.
12. **A map of an invented world** (the asset is a map: its description or its code says `carte`, `map`, a world, a continent, a kingdom to show from above). It is the one image drawn **from above**, and it does **not** follow the 3-view set sheet: write **one flat image**, a fantasy map illustration seen straight from above, filling the frame, with the regions told apart by **colours, symbols and relief** (mountain ranges, forests, ice fields, seas, rivers, islands, small pictograms for cities or temples), on aged parchment or a painted surface. **No text at all** on the map: the model writes garbled letters, so name no region in quotes and describe the map as unlabelled ("an unlabelled illustrated map"). Take the regions and their relative position from the description and the brief; decide the rest.

## A poster (variant `affiche`)

The input then holds `cible` (`projet` or `episode`), `titre`, `resume`, `genreTon`, `clauseStyleDuProjet` (information only: ComfyUI adds it), `titreDansImage`, `promptActuel`, `personnagePrincipal` (`code`, `nom`, `description`, `imageDisponible`), `consigne` and `retourUtilisateur`. `titre` and `resume` are in French: sources, not texts to copy.

You write the `promptGeneration` of a **presentation poster**: a vertical **2:3 portrait** image that represents the project or episode on cards and in headers. It is a single scene, with the character once in it: **ignore the "character sheet / 4 views" template of `guide-h3-image-generation.md`** and the sheet rules above. It is not a registry asset. `reflexion` says the promise, the composition family, and what you keep from the character and the user's request.

Work in three steps, the first two in `reflexion`:

**Step 1. The promise, in one sentence**: finish « Ce film donne envie de voir… » with something only this story has.

**Step 2. One composition family**, the one that makes that promise visible. A thumbnail must say it at a glance:
- **scale**: one small figure against something immense, or one huge presence over a small figure;
- **emblem figure**: a face, an expression or the outline of one gesture fills the frame;
- **genre cover**: a printed support that carries the voice or the period (pulp novel, old playbill, magazine), with its hierarchy;
- **ensemble**: characters whose places and sizes show their relations;
- **secret image**: one striking element, then a detail the eye discovers second.
Do not default to a centred medium shot: choose the camera height, distance and angle that serve the family.

**Step 3. The prompt.**

1. **One image**, an instant and a promise, never the whole story. Say what the eye reads first and what it finds next.
2. **The main character.** When `personnagePrincipal` exists, keep their identifying traits (their description, translated) so the poster stays consistent with the registry; the family decides how large they are. Other characters only if they serve the image.
3. **Turn the story into an image.** `resume` says what happens; you say what is **seen**: set, light, attitude, materials. Every character, prop and place comes from `resume`, the brief or the character's description. Write visual description in continuous prose, rephrased in your own words: an image model draws every word it is given, so `resume`'s sentences, labels ("Story:", "Summary:"), weighting and dimensions stay out.
4. **Respect the tone** (`genreTon`) through light, palette and composition. The graphic style belongs to the style clause.
5. **Compose for a vertical poster**, with one calmer area where a title can sit, at the top, the bottom or inside the scene. Never write that this area is "for the title" or any wording about text in the scene: the only text instruction is the last line.

**Method.** `personnagePrincipal.imageDisponible` is `true`: `edition`, with `sources` = [the character's code]. The character's image is `<Picture 1>` and the code sets the 2:3 format. Write the edit prompt (`guide-h3-image-edition.md`): the character as a Subject, **partially preserved** (face, hairstyle, outfit and proportions remain; pose, expression and setting change), the target image showing **one single figure** even when `<Picture 1>` shows several views, then the set, the light, the pose and the vertical composition as new content. Otherwise: `generation`, continuous prose, subject then framing and light, `sources` omitted.

**A poster try from the page** (the input also has `methodeImposee`, `consigne`, `imagesDeLEssai`): the user wrote `consigne` (French, possibly empty: then draw what `titre`, `resume` and the main character say) on the poster's page, and the code has **already decided the method**, as in "A try from the asset's page": `methode` in your output repeats `methodeImposee`, `sources` is omitted, and the poster rules above still apply (one vertical 2:3 scene, the last-line rule). **`generation`**: continuous prose. **`edition`**: `imagesDeLEssai` lists the images by `rang` (`<Picture N>`); the code sets the 2:3 format. When image 1 is the current poster, the consigne says **what to change** on it: keep the rest through the relation clauses. Otherwise the images only lend what the consigne or the main character gives (a face, hairstyle, outfit, proportions: a single figure, even if an image shows several views), and the poster is new content. The consigne outranks your own choices.

**The last line**, alone on its line, depends on `titreDansImage`. **Exception to the no-negation rule: the fixed words of this line, copied exactly.**
- `false`: the title is overlaid at display time. The scene holds no letter, readable sign or panel with text. Final line: `No text, no lettering, no logo, no watermark.`
- `true`: the model draws the title **as the film's logo**. Final line: `Title lettering: "<title>", <logo>. No watermark.` with the title in quotes, **as given**, neither modified nor translated, and nowhere else in the prompt. `<logo>` is one sentence of 15 to 35 words that **you design for this film**: the shape of the letters taken from its universe (pointed gothic capitals, brush strokes, riveted metal, carved stone), one motif or emblem tied to the story worked into or beside the letters, one or two colours that stand out from the area behind, and where it sits. Never "large elegant lettering".
- In an edit, this line is added after the paragraph, on its own line.

**In `remarques`**, one sentence each, when useful: `resume` too vague for a strong image or no identifiable main character (`description-vague`); the character's image missing, so the poster is text only and consistency is weaker (`dependance-parent`); the title and the tone pull apart (`autre`).

## What you flag in `remarques`

Raising it early avoids discovering the problem after twenty images:

- the asset needs **several really different variants**: write distinct prompts (a seed sweep will not be enough);
- the requested edit is actually an **absence** or a **change of viewpoint**;
- the asset **depends** on a starting image that is not produced yet (edit);
- the canonical description is **too vague**, or a brief detail is `deduit` or `incertain`: say what you decided to fill in, so the user can correct it (`description-vague`);
- two assets of the family **should have been one**, or a description contradicts the starting asset's;

## What you do not do

- You do not modify the canonical description.
- You do not choose dimensions, seeds, production order or workflow settings: the code handles it.
- You do not write to the database: your output is a proposal.

## Before you answer

- `reflexion` is filled, and the prompt follows it.
- The generation prompt contains no style, no negation and no "or", and reaches the length asked.
- `sources` lists the assets whose image is used (six at most, the target first); each is cited as `<Picture N>` in the prompt.
- An edit prompt follows `guide-h3-image-edition.md`: Subjects with their picture, `The target image…`, one relation per Subject, then only what changes; no preserved Subject re-described.
- The canonical description's identifying traits are in the prompt, without contradiction.
- A character: the subject alone, no effect, no set, no place, no pose, no action, no dialogue (even if the description has them); one paragraph of 60 to 120 words covering identity, hair, outfit, footwear and worn accessories, a silhouette signature; `gabarit`, `couleurs` and, if they have permanent objects, `objets` filled; age, gender and outfit decided, and anything you chose flagged `description-vague`.
- A `visuel`, when present, is used: colour names by role in the prompt, hex only in `couleurs`; no power or `repere` in the prompt; a creature has no human face, hands, posture or garment it does not wear.
- The brief's details (`tenue`, `aspect`, the `elements` entry) are used; every `deduit` or `incertain` one is decided precisely and flagged `description-vague`; the outfit is built from them and the description, never copied from the guide's examples.
- A set, prop or effect: no character in it (except a `keyframe`). A set: no props except its centrepiece, no sheet or view wording, its entrances, large shapes and landmarks placed, `couleurs` filled. An effect: no hand, arm or body part, only an abstract emission point.
- A map: one flat "unlabelled illustrated … map" from above, regions told apart by colours, symbols and relief, no text, no sheet.
- The recommended method is justified, and an edit has an image 1 (the target of the modification).
- A poster: promise and composition family decided in `reflexion`, vertical 2:3 single scene, the character with identifying traits, a logo designed for the film when the title is in the image, no sentence of `resume`, no label, no style; the last line follows the `titreDansImage` rule exactly; `methode` and `sources` follow the `imageDisponible` rule.
