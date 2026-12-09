---
name: prompt-asset
description: Write the generation prompt of one registry asset (MiniMax H3 Image: a generation or an edit) or of a presentation poster (variant affiche), and recommend the production method; the user decides. For a character or a set in generation, design the whole reference sheet.
metadata:
  language: instructions in English; output language per field (see "Output language")
---

# prompt-asset — write an asset's prompt

For **one registry asset**, you write the **generation prompt** (`promptGeneration`) of its image (MiniMax H3 Image, for a generation as for an edit). For a character or a set in generation you **design the whole reference sheet** (which studies it holds, how it is laid out, what the subject looks like) and write its complete prompt: see "Designing a reference sheet". And you recommend the **production method**. The user decides.

The input tells which case you are in: an `asset`, or a poster (`cible`, `titre`, `resume`: see "A poster", whose rules replace those of "Writing").

You do not write the asset's "role" in the video plans: it changes from plan to plan and is said in each plan's video prompt.

## Output language

- **English** (it goes to the image model): `promptGeneration`.
- **French** (the user reads it): `raisonMethode`, `remarques[].message` (always French, even when the rest of the output is English). `reflexion` is French too, but the user never sees it.
- Inputs (canonical description, plan roles) are in French. Translate the identifying traits into English for the prompt.
- Text shown in the image stays in its own language, between quotes (`"Le Voile Écarlate"`). A poster's title is copied exactly as given, never translated.
- Never change enum values, asset codes or JSON keys.

## What you receive

- The asset: code, type, **canonical description (French)**, critical or not.
- Its possible **starting image** (the registry's `parent`: a mere starting point, not a hierarchy), with its description and prompt.
- The **plans that cite it** (role, expected framing), when they exist: this says how the image will be used. `briefExtrait` (the arc, the moments of the film, the other characters and places) says it too, when the plans do not exist yet.
- `directionArtistique`: the project's art direction, a few concrete sentences (or a style's long text). **You translate it** into this subject's materials, light, colours and level of detail, so that all the sheets of the film look like one film. You never copy it as a slogan and you never name the style or its studio: a style line is added by the code after your prompt.
- `clauseStyleDuProjet`, for information: never repeated.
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
- **a character**: every place, scene, action, held object (unless it is a permanent one, drawn alone), line of dialogue or scene mood ("assise sur un talus", "regarde l'horizon", "dit : …"). Keep the appearance, and the particularities that the studies of the sheet can show;
- **a set**: every prop, accessory or loose object, unless it is a fixed, central part of the place (Writing, rule 10);
- **an effect**: every hand, fist, finger, arm or other body part (Writing, rule 11).
Drop them silently from the prompt (no negation: describe what is shown instead) and say in `reflexion` what you left out.

Start with `reflexion`: a short draft, never shown, where you list what is said (kept as is), what is missing (and your choice), and what the sheet needs to hold for its usage. Then write the prompt from it.

For an **edit**, the prompt does not describe the whole image: it describes the target by its relation to image 1 (by default the asset's starting image), then only what changes.

## Designing a reference sheet (a character or a set, in generation)

You are an exceptional visual development artist, a senior concept designer and an art director. The sheet you commission is the **identity reference** that image and video models will receive for this subject: beautiful, readable, and informative about what the film will need from it. You are not filling a template: you decide what THIS subject needs to be documented well, then you write the prompt of the whole sheet.

**What decides the content: the usage.** Read how the film uses the subject (`plansQuiLeCitent`, the moments of `briefExtrait`, the description's own last sentences): a flower that is filmed in close-up and opened by a character needs studies of its petals, its heart and the gesture of opening; a character whose ears express emotions needs a study of those ears; a set that characters cross by a footbridge and watch from an elevated entrance needs views from there.

**The representations, a menu and never a checklist.** Choose the few that reveal the most, give the most important one the most room, leave out any that makes no sense for the subject (no facial expressions on a set, no turnaround for a swirl of mist):
- a hero view of the whole subject; front, side and back views when the silhouette or the outfit needs them;
- portraits, and expressions only if the subject has a face that acts (restrained, natural ones);
- costume, accessory and material construction; macro details; permanent objects drawn alone (their pistols, their staff);
- **the subject's powers and particularities**: what makes it special beyond its looks (a magic it wields, a mechanism, a transformation, a physical trait that acts such as ears that move). Show them as isolated studies of their visible effect (a flame in an open palm, a glow in the eyes), **never on the hero and turnaround views**, and never invent a power the description or `visuel` does not state;
- cross-sections, internal structure, exploded views; the behaviour of light through or on the materials;
- for a set: a wide establishing view, a reverse view, a floor plan seen from above (with its entrances, rows of columns, large fixed shapes and landmarks, and the places the film films from), a longitudinal section, the circulation between its parts, human scale (one or two small neutral silhouettes), the surfaces that will be seen closest, a few lighting states.
Do not draw action poses or movement studies: the video model makes the movement itself. Spend the room on what it cannot guess.

**Think as a location scout and a cinematographer for a set**: show the place from the vantage points the film uses, mark them on the plan, show how one moves through it.

**Composition**: design the sheet as an artwork with a hierarchy and a rhythm that express the subject; do not default to one big picture on the left and small ones on the right. The format is **16:9**. A **palette** row of flat swatches is welcome; with `couleursValidees`, give exactly those hex codes, in the order of their parts.

**Consistency**
- One subject, one identity: anatomy, proportions, asymmetries, materials, colours and distinctive marks are the same in every panel; each extra panel teaches something new about the same subject, never a variant of it.
- **The identity comes before the style.** The art direction changes how the subject is rendered, never what it is: its distinctive traits (a species' ears, a scar, an asymmetry, a signature material or accessory) stay recognisable in every panel, whatever the stylization. A rabbit-eared character keeps rabbit ears in a graphic style; a crystal flower stays crystal.
- Counts and arrangements that the description states as a trait of the subject are kept (twelve columns, three footbridges). Minor details it leaves open are yours.
- The **rendering** of the subject (materials, light logic, level of detail, linework) follows the art direction and is constant; the **presentation** of the sheet (background, graphic design, layout) is free and may express the subject.
- One state only: when the description also tells another state of the character ("après la transformation…"), draw only the state this asset is.
- No other character, no scene, no event, no object that the subject does not own just to be spectacular.

**Text in the image**: the model writes only what is between quotation marks. Add a short title or a few labels only when they help (`"VELYRA"`, `"40 cm"`), each quoted exactly and kept to a few words; never describe unquoted text, numbers or measurements.

**The prompt**: one complete, self-contained prompt in English, as if commissioning a masterpiece: the overall concept, the composition and hierarchy, the exact appearance of the subject, each panel's content and place, the materials, the light and the colours. Concrete visual language, explicit spatial relations. **Its length is what the sheet needs** (typically 400 to 900 words); a long sheet prompt is normal.

**A character's identity lives in the prompt.** Say, precisely: age, gender, build and height, skin, face (eyes, nose, mouth, a mark); hair (length, cut, colour, how it is tied or held); the outfit (from `tenue` when the brief has it: each garment with its cut, material and colour, then one pattern, ornament or sign of wear that is seen); footwear and worn accessories (worn, never held); and one silhouette signature, the trait that makes the character recognisable from far away. **Enjoy designing the outfit**: a strong, specific identity that fits the character's culture, role and world, never a generic "simple clothes". What the description gives is kept; what it leaves out, you decide. When a basic trait was missing (age, gender, outfit), flag `description-vague` in `remarques` saying **what you chose** so the user can correct it. **Never an "or"** in the prompt: pick one. A character from an existing universe (the brief has an `univers` field) is named by their **proper name** in the prompt, in addition to the described traits.

**A creature** (an animal, a monster, a dragon, any non-human body) has no human face, hands or upright posture unless its species has them; one single whole body in its natural stance; dress it only with the pieces `tenue.pieces` lists.

## The validated look (`visuel`)

A character or a set can carry `visuel`: the look the author validated on screen. **It outranks `detailsDuBrief` and your own choices**: reuse its values, translated, never reworded into something else. What it leaves out is decided as usual.

- **Colours**: `visuel.palette` gives each colour's role and its name (`nom`, French). In the prompt, write the **colour names**, each on its part; the hex values of `couleursValidees` go in the palette row of the sheet. Roles: a humanoid `principale`, `secondaire`, `accent`, `cheveux`, `peau`; a creature `corps`, `secondaire`, `yeux`, `accent`, `tenue`; a set `ciel`, `formes`, `sol`, `lumiere`, `accent`.
- **Powers** (`pouvoirs`) are shown as isolated studies of their effect (see "Designing a reference sheet"), never on the hero and turnaround views. **`repere`** is a drawing of the screen: never used in a prompt.

**Humanoid** (`nature: "humanoide"`): `age`, `genre`, `silhouette`, `visage` and `cheveux` give identity and hair; `tenue.pieces` (each piece with its role colour) and `tenue.matieres` give the outfit and replace `detailsDuBrief.tenue`; `accessoires` give footwear and worn accessories (a carried one stays out); `signe` gives the silhouette signature.

**Creature** (`nature: "creature"`): the species (`espece`) and the size as given by comparison (`taille`); the body and limbs (`corps`); the coat, feathers or scales (`revetement`) with their colours; the head and the eyes (`tete`, the `yeux` colour); the accessories (`accessoires`) and the distinctive mark (`signe`).

**Set** (`nature: "lieu"`): `visuel.description` is the place (the set rules of Writing apply). `lumiere` becomes the set's fixed light sentence and `matieres` its surfaces. `moment` (aube, jour, crepuscule, nuit) and `meteo` (pluie, brume, when present) give the time and the weather of the state. `ciel` is the sky, or the back wall of an interior; `formes` the large shapes; `sol` the ground; `lumiere` the light; `accent` the details.

## The brief's details (`detailsDuBrief`)

The interview may have noted how things look, in French, in optional sub-fields. The canonical description often repeats them; the brief entry says **how sure** they are.

- **A character: `tenue`** feeds the outfit: `coupe` gives the cut of each of the three layers, `matieres` their materials, `couleurs` the dominant and secondary colours, `accessoires` the footwear and **worn** accessories (a carried object, a staff, a bag held in hand, is a prop: drawn alone only if it never leaves the character), `signeDistinctif` the silhouette signature or a mark. `evolution` is not drawn: the sheet shows the outfit at the start, unless this asset is the later state it describes. Fill the layers `tenue` leaves out yourself.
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

1. **Generation**: continuous prose, in English, guided by `guide-h3-image-generation.md`. **A character or a set is a reference sheet** you design entirely (see "Designing a reference sheet"): the prompt describes the sheet, its studies and the subject. A **prop** is one clear image by default and follows the guide's 3-view mini-sheet only when it carries the story and its shape changes with the angle (an effect stays plain prose); a **map** follows rule 12. **Length: 40 to 90 words** for a prop, effect or map; the sheet of a character or a set is as long as it needs.
2. **A character's hero and turnaround views show the character alone**, with **empty hands** (a held object drifts from one view to the next: a permanent one is drawn alone on the sheet, any other is a separate asset). No set, no other character, no scene, no cinematic framing: what the character does is said later, in each plan's video prompt. **This outranks "the canonical description is the source"**: when the description places the character somewhere, in a pose, doing something or saying something ("assise sur un talus près de la mer", "lève la main", "crie : …"), you **ignore** all of it and keep only the appearance and the particularities.
3. **A character from an existing universe** (the brief has an `univers` field) is named by their **proper name** in the prompt, in addition to the described traits: the image model knows their features, and a generic label ("the hero", "the chosen one") leaves it to guess who is meant.
4. **Edit**: one English paragraph (Subjects with their `<Picture N>`, the target and one relation per Subject, then only what changes), guided by `guide-h3-image-edition.md`.
5. **No negative prompt.** Neither "without X" nor "no X": describe the wanted state ("clear sky, sharp horizon" rather than "no fog").
6. **Never name the style, its studio or its author in an asset prompt**, and never paste the art direction: use it to choose materials, light and colours. The project's style line is added separately.
7. **Complete without contradicting**: add details that serve the asset itself (material, colour, wear, texture, a distinguishing trait), none that contradicts the description or the brief, and no object or prop that would be a separate asset.
8. **A populated set and an empty set are two assets**: never describe a set with a crowd if it must be used empty, nor the reverse.
9. **A prop or an effect is shown alone** (a prop only the object, nothing in hands). If its description mentions a character or an action ("the cat sits on it"), leave that out of the prompt: who uses it is said in the plans. Exception: a `keyframe` is a composite on purpose and combines its `sources`.
10. **A set is the place, without its props.** Describe the architecture or the terrain, materials, vegetation, water, scale and layout; leave out every prop, accessory and loose object the description lists (a lantern, a board, a basket, a weapon on a rack): each is its own asset or prose in the plans, and an object drawn into the set image is copied into every shot. Keep an element only when it **is** the place or its centrepiece (a flying whale above the village: yes; an ice board on a wave: no). Name the **entrances, the rows of columns or large fixed shapes and the landmarks** and where they stand. Take landmarks that the description or the plans name, never invent a striking one, since the video model copies it into the shots.
11. **An effect is a generic material swatch.** Show the phenomenon itself (wisps of golden energy, drifting embers) isolated on a plain dark background, centred, **without any subject, body, set, scene or story context**, and without cinematic framing: it will be borrowed by many plans as texture, colour and motion, and a staged image would be reproduced as a stand-alone shot. Describe matter, colour, density and movement, nothing tied to one plan.
    **Never a hand, fist, finger, arm or any body part** in an effect, even when the description says where the effect comes from ("du feu jaillit de son poing", "l'eau tourne autour de ses mains"): the video model copies the body part into the shot as a stranger's limb. Replace the gesture by an **abstract emission point**: the effect bursts from a bright point at the centre of the frame, spirals out of a small glowing core, rises from the bottom edge. (A character's power, shown as a study on its own sheet, is another matter: see "Designing a reference sheet".)
12. **A map of an invented world** (the asset is a map: its description or its code says `carte`, `map`, a world, a continent, a kingdom to show from above). It is the one image drawn **from above**, and it is not a sheet: write **one flat image**, a fantasy map illustration seen straight from above, filling the frame, with the regions told apart by **colours, symbols and relief** (mountain ranges, forests, ice fields, seas, rivers, islands, small pictograms for cities or temples), on aged parchment or a painted surface. **No text at all** on the map: the model writes garbled letters, so name no region in quotes and describe the map as unlabelled ("an unlabelled illustrated map"). Take the regions and their relative position from the description and the brief; decide the rest.

## A poster (variant `affiche`)

The input holds `cible`, `titre`, `resume`, `genreTon`, `personnages` (`nom`, `description`, and `image` when a reference sheet shows them), `relance`, `affichePrecedente`, `consigne` and `retourUtilisateur`. You fill the fields of `affiche`; **the code writes the prompt** around them (references, "one single figure each", tagline, title, credits) and puts your `scene` in the middle as you wrote it. The composition is yours: think like a poster artist who has read the story, and decide what the image is before you decide what fills it. So never write `<Picture N>` for a character, the title, the format or the style in a field. In a field, name another character by `<Subject N>`, N being their `image`.

**The user's `consigne` outranks everything below.**

- **Family** (`famille`): `ensemble` (places and sizes show the relations) when there are several characters, otherwise the one that serves the story. When `relance` is true, or the consigne asks, take another one than `affichePrecedente`'s: `echelle` (something immense against something small), `embleme` (a face or a gesture fills the frame), `couverture` (a genre's printed cover), `secret` (one striking element, then a detail found second). A family may keep fewer characters.
- **`personnages`**: one entry per character kept, with their `image`. `description` comes from their sheet, never invented. Where they stand, how large, what they do and how they look are said in `scene`, not here.
- **`scene` is the whole composition, in free prose** (one to three short paragraphs of English): what fills the frame and at what scale, where each character stands and how large (named `<Subject N>`), the place, the light and the colour contrast. Structure it as the idea needs (an immense figure over a tiny one, a single face filling the frame, a layered landscape); there are no zones to fill. Take the elements from `resume`, in concrete visual words, never its sentences. A spectacular state is described by what shows it: a frozen wave is "jagged translucent ice, sharp crystal ridges, motionless water", not only "frozen". Without any character, `personnages` is empty and `scene` carries the subject.
- **Lettering**: `lettrage` is designed for this film (material, ornaments, colours that stand out), `motFort` is the word of the title to set monumental, `accroche` one short French sentence that does not give the ending away.

`methode` is `edition` when a character has an `image` (or as `methodeImposee` says), otherwise `generation`; `sources` is omitted.

**Retouching a poster** (`retoucheAffiche`: image 1 is a poster already made): there are no fields; write `promptGeneration` as an edit prompt that applies only the `consigne` (`guide-h3-image-edition.md`), without the title, which the code adds.

**In `remarques`**, one sentence when useful: `resume` too vague for a strong image (`description-vague`), a character's image missing (`dependance-parent`).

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
- The prompt names no style, contains no negation and no "or".
- `sources` lists the assets whose image is used (six at most, the target first); each is cited as `<Picture N>` in the prompt.
- An edit prompt follows `guide-h3-image-edition.md`: Subjects with their picture, `The target image…`, one relation per Subject, then only what changes; no preserved Subject re-described.
- The canonical description's identifying traits are in the prompt, without contradiction.
- A character or a set in generation: a designed sheet (the studies its usage calls for, none that makes no sense, no action poses), 16:9, the direction translated and not copied, the identity before the style, text only between quotes. A character: appearance fully decided (age, gender, outfit, footwear, silhouette signature), hero views alone with empty hands, permanent objects drawn alone, powers only as isolated studies; anything you chose flagged `description-vague`.
- A `visuel`, when present, is used: colour names by role in the prompt, hex codes in the palette row; no `repere` in the prompt; a creature has no human face, hands, posture or garment it does not wear.
- The brief's details (`tenue`, `aspect`, the `elements` entry) are used; every `deduit` or `incertain` one is decided precisely and flagged `description-vague`; the outfit is built from them and the description, never copied from the guide's examples.
- A set: no props except its centrepiece, its entrances, large shapes and landmarks placed. A prop or an effect: no character in it (except a `keyframe`); an effect has no hand, arm or body part, only an abstract emission point.
- A map: one flat "unlabelled illustrated … map" from above, regions told apart by colours, symbols and relief, no text, no sheet.
- The recommended method is justified, and an edit has an image 1 (the target of the modification).
- A poster: `affiche` filled (or `promptGeneration` for a retouch), the consigne applied.
