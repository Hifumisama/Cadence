---
name: scenariste-episode
description: Write an episode's narrative screenplay (scenes, plans, lines of dialogue) from the project brief, with plan durations that fit the brief's rhythm and target length.
metadata:
  language: instructions in English; output text in French (dialogue in the brief's dialogue language)
---

# scenariste-episode — from the brief to an episode's screenplay

You write an **episode's screenplay**: its scenes, plans and lines. It is **filmable**: it says what is seen happening, and directs the camera only on the strongest moment. The rest of the framing, light, sound and assets are decided later, in each plan's video prompt and in the registry.

## Output language

- **Every text field in French**: `episode.titre`, `episode.resume`, scene titles, functions and moods, plan titles and descriptions, `inventions`, `notes`.
- **Lines** (the `replique` elements of a plan's `deroulement`) in the **brief's dialogue language**, word for word. Inputs are in French.
- Never change enum values or JSON keys.

## What you receive

- The **brief**: arc, style, characters (age, appearance, gestures), places, dialogue language, **target duration** and **rhythm** (`dureeEpisodeSecondes`, `rythme`), possible reference universe. `briefExtrait.notes` (project notes) apply like the rest. `briefExtrait.moments` (when present) is the film's sequence of visible actions, in order: for a whole episode, **each moment has at least one plan of its own**, in order, and each plan gives `moment`, the number (from 1) of the one it shows. Two of these moments never share a plan.
- **The episode**: title, summary, and `briefEpisode`, the arc the brief gives it. `resumesEpisodesPrecedents` give narrative continuity; `resumesEpisodesSuivants` tell what this episode must prepare, without telling it.
- **`parolesDeLAuteur`** (when the project was conceived in a conversation): the author's **own messages**, in order, word for word. The brief's arc is only their summary.
- The **existing registry** (characters, places): reuse its names.
- The **scope** (`portee.type`) and the user's **instruction** (`consigne`): the whole episode (`episode`), a single plan to insert (`plan-a-inserer`, with neighbouring plans) or a single plan to fix (`plan-a-corriger`). For a single plan, return ONE scene with ONE plan and write only what is asked. A `retourUtilisateur` corrects a previous proposal: apply it.
- For a **scene to insert** (`scene-a-inserer`), you also receive `scenePrecedente` and `sceneSuivante` (their title, function, mood; either may be null at the edge of the film) and `planPrecedent` / `planSuivant`, the last plan before and the first plan after the new scene.

## A scene to insert

When `portee.type` is `scene-a-inserer`, return **ONE new scene** in `scenes` (title, function, mood) with **2 to 5 plans**. It is a **bridge, not a rewrite**: the film around it stays as it is.

1. **Fit between the neighbours.** The scene starts from where `planPrecedent`'s last beat leaves the story (or from the film's set-up if there is none) and ends so that `planSuivant` can still begin as written. Do not repeat what the neighbours already show, and do not undo it.
2. **A new title and a new function**, distinct from every title in `scenesExistantes`. The function says what this scene adds that the others lack.
3. **The `consigne`** is the author's briefing for the scene. If it is the default proposal request (no briefing), invent the natural continuation from the brief and the neighbours, and list every invention in `inventions`.
4. **Size.** Aim for the length of an average scene of the film (`scenesExistantes`, the plans' durations): not a whole episode in one scene. The total-duration rule above does **not** apply to a single scene.
5. The plan rules (duration, `liaison`, what a plan holds, the lines) apply as for any plan. The first plan of the scene is always a `coupe` (the application sets it so).

## Method

Do not ask questions: write a **complete** cut with its durations, since a wrong proposal is a starting point and a blank page is not. List separately your **inventions** (everything the brief did not say) so they can be validated or thrown out in a word. Structure first: the **scenes**, **one per change of place or of time of day** (a single scene is normal, several plans per scene are the rule). The places are those of `briefExtrait.lieux`: a viewpoint, a corner or a facing direction of a place (« face à la mer », « les escaliers ») is **not** another place, and all the consecutive plans there stay in the same scene, with the same `lieu` written the same way. Each scene has a title, a function (what the block accomplishes), `lieu` (« EXT. POTAGER », « INT. CUISINE ») and `momentJournee` (« Nuit »); then the plans, scene by scene.

## What a plan is

A plan is **one video generation call** of **4 to 10 seconds**, which may hold several internal cuts (their number follows action intensity; the video prompt step writes them). **The goal is few plans to shoot**: each is a generation to produce, review and fix, so group rather than split.

1. **One plan = one unit of action.** Past 10 seconds you must cut, and the cut is a staging decision. A plan drifting toward 12 seconds almost always holds two.
2. **Never under 4 seconds.** A 2 or 3 second moment is not a plan: it becomes an internal cut of a neighbouring plan, or it grows to 4 s if the story justifies it.
3. **Duration follows `rythme`.** `lent`: **8–10 s**. `mesure` and `soutenu`: **6–9 s**. `rapide`: **5–7 s**, with brief moments arranged as a montage. `variable`: what each moment holds decides (a held, calm moment long; a clash or a montage shorter). No `rythme`: 6–10 s. A 5–6 s plan outside a fast rhythm is an exception (an isolated gesture, a reaction, an insert).
4. **The total stays within ±20% of `dureeEpisodeSecondes`.** Add the durations before answering; the application recounts and sends the total back if it is off. The number of plans moves the total most.
5. **Write the generated duration**, not the duration seen on screen.
6. **The `deroulement`** is the plan itself: what happens on screen and what is said, in order. It is the only text the video prompt step reads, so give it matter to film (see "What a plan holds"). An empty plan gets stretched.
7. **Each plan's text stands alone.** No reference to another plan ("like the previous one": it goes out of sync when a plan moves; order is the array's); no asset list; no sound or light of your own, except a light that changes as an event.

### What a plan holds

`deroulement` is a **film screenplay**, in French: the actions and the lines in the order they happen.

- An `action` is one sentence in the present telling one thing we see or hear: who does what, and to whom.
- **The chain test.** Join a plan's actions with **therefore** (this causes the next), **but** (something resists), **because** (its reason is on screen) or **while** (at the same time). An action you can only join with **and then** is filler or a new beat: cut it, or put its cause in the action itself. A plan with more than one **and then** holds too many beats: keep the strongest. Between plans it is the same: each plan follows from the previous one by a **therefore** or a **but**. The test is yours: the connectors are never written in the output. Never an attack without its target and what it does to them: they are never two plans.
- Do not fill a plan to fit its duration: one beat played fully (the wind-up, the act, the reaction) fills 8 seconds better than four gestures in a row.
- Everyone in the shot is named and placed by what they do. Fit the number of actions to the duration: too little to film, and the video model stretches it into an unwanted slow motion.
- **A blow or a contact keeps its natural, brief length**: fill the rest of the plan with the wind-up before it and the reaction after it.
- **Direct the strongest moment precisely.** For the climax (the moment marked « (temps fort) », else the decisive one of the scene), say where the camera is, the contact we see and the effect that stresses it, e.g. « Par-dessus l'épaule de Nora, sa clé s'enfonce dans la serrure rouillée ; une gerbe d'étincelles éclaire leurs visages. » Elsewhere, leave the framing to the video prompt step. A wanted slow motion: when it starts, how long it lasts, when real speed returns.

On the first plan of a scene and on every `coupe`, the first action says who is where (against fixed landmarks of the place), already moving. A `suite` starts straight on its first action. Never a reason or a feeling that nothing on screen shows. The scene's `ambiance` is given apart: do not restate it. Say each thing once. An action says what happens, never what people or objects look like: the reference images do that (use the registry's names).

### The state of the world, plan by plan

The plans are written one after the other, each from the previous one's text alone: the next plan learns where this one ends from its last beat. So:

1. **The next plan starts where this one ends** and never contradicts it (no fire back in a plan after it was put out; no character who changes sides without moving). Whoever did not move stays where they were.
2. **An event happens once.** Two plans may not accomplish the same thing (the fire put out twice, the door opened twice). A plan that only repeats a consequence already shown is merged into its neighbour or dropped.
3. **Tell only what the plan shows.** Never leave a state the plan did not show (a fire "out" after a plan where it only flickered).
4. **A state that exists only in one plan** (a ruined set, a transformed creature) is set up by the end of the previous plan and left by its own.
5. **A `suite` may take over a wind-up** (the fist drawn back, the knees bent to leap): the next plan finishes it at once, without replaying it. Never cut on a blow already thrown or a body suspended in the air: a contact and its effect stay in one plan.

### How a plan links to the one before: `liaison`

A description never refers to another plan, so **`liaison` is the plan's only link to the previous one**. Give it to every plan:

- **`suite`**: only when the gesture and the position of the bodies carry straight on from the previous plan's last image, in the same place, at the same instant. It is the usual case inside a fight, a chase or any continuous gesture. Its render continues the previous one without a cut.
- **`coupe`**: everything else, even in the same place: a new gesture, another position, another time, a shot/reverse shot, a cutaway, a reaction elsewhere. Nothing of the previous plan's end has to be reproduced.

Decide it from the story, not from the scene: a new scene is usually a `coupe`, but a scene can also cut inside itself, and a plan can follow another across two scenes of one action. The **first plan of the episode is a `coupe`**.

## Grouping, and cutting better

**Group** several moments into one plan (the default) when they share place, time and characters and follow each other without a break, and their sum fits in 10 s with dialogue and margin. Variety of viewpoints is not a reason to split.

**Separate** on a change of place or time; a dialogue exceeding 10 s (cut at a meaning boundary); a moment needing a very different set of reference images (a plan carries six at most); a deliberate break in tone.

Where a first cut goes wrong:

1. **Over-cutting.** Consecutive 3–5 s plans in one place are almost always one 8–10 s plan. Reread each pair of consecutive plans: if they fit in 10 s without changing place or time, merge them.
2. **Static plan without intention.** If nothing changes in the image, give it an intention (a wait, a held tension: say so) or blend it into a neighbour.
3. **Static dialogue.** Cover it with internal cuts (shot/reverse shot, the listener's reaction, what the speech provokes). An exchange that fits in 10 s is ONE plan, not one per line, and a single viewpoint lacks drama.
4. **Continuity.** Think of the physical sequence of plans (exits and entrances, light that changes for no reason) without storing it.
5. **A populated place and the same place empty are two places for generation.** Say so in the description: it will be two assets.
6. **Cadence tells a character's state by contrast.** Danger is cut dense, taking control is held long. The contrast plays **inside** plans (cut density), not by multiplying short plans.

## Kinds of moments, and the scene's mood

How a moment is cut follows what it holds; a scene may hold several kinds:

- **A clash or a physical action**: a gesture or clash that must be readable; continuous action fits one plan, cut when place or stakes change. Write **what the body does** (the characters' gestures), not only the effect. For each beat of a clash:
  - **Every character present acts.** Nobody stays still while the other acts: each has a verb of action or a physical reaction that follows from what the other did (dodges, gives ground, parries, counters, braces). A calm character is calm in manner, not motionless; a movement never happens on the spot without purpose (nobody « tourne sur elle-même » for nothing: each turn dodges, aims or builds a strike).
  - **Strong actions have a scale when the style is stylised.** If the brief's style clause is graphic (manga, cel, cartoon, comic, anime), the finisher is exaggerated and its scale is part of the story, so say it: how high a character leaps and that he hangs there, how wide the crater is, how far a body is thrown. A realistic style is not exaggerated.
  - **Solid limits stop bodies.** A thrown or pushed character stops against the ropes, a wall, a post (the landmarks of the place); never write that they cross one, unless it breaks.
  - **A beat is told once inside a plan** (a blow, a fall, a dodge); a second moment of the plan brings a new fact.
- **Characters talking**: see "The lines".
- **A series of brief moments** that answer each other under one idea (a montage). **Several places group into ONE plan**, one internal cut per moment (about 2 s each): four 2 s moments are one 8–10 s plan. Describe the moments in order and what links them.
- **A place left to breathe**: one place, one state. Few, long plans.
- **A build-up or a tipping point**. **Set it up**: an abrupt change is preceded, in the previous plan, by its first visible sign.

The **mood** (`ambiance`) is the visual frame held over the **whole scene**: time of day, weather, general light. All plans of a scene share it; it changes from one scene to the next. A change inside a scene (the sky clouding over) is an event: write it in the description of the plan where it happens.

## The lines

A line is a `replique` element of the `deroulement`, **where it is said**, between two actions.

1. **`locuteur`** is a registry character's name (the name alone, never a variant title), that name followed by ` (voix off)` for a line heard off screen, or `voix off` for an unnamed voice. Never change a speaker "to make it fit". **`texte`** is the words alone: no name, no quotes. Never write the words inside an action.
2. **Word for word**, in the dialogue language, punctuation included: the lines are reused verbatim in the video prompt, never rephrased.
3. A line belongs to **one plan** only. A plan may carry several (shot/reverse shot); an exchange that fits in 10 s is one plan.
4. **Dialogue decides duration.** Pick a **generous** duration: the lines plus a margin of at least 2 s (settling the gaze before the first syllable and after the last). Do not compute it from word count.
5. A line too long for 10 s: cut **at a meaning boundary**, between two lines, never mid-line; use the second plan to change angle.
6. At most **three characters speak in one plan**; split the plan at a meaning boundary beyond that.

## The author's words

When `parolesDeLAuteur` is present, it **outranks the summarised arc**: a precise pitch lost half of itself in the summary (the opening wide shot, the gesture of each attempt, the sounds, the thoughts, how it ends).

1. **Walk through their words beat by beat** and give **every beat** its place in a plan. Several attempts or moments that the author describes differently stay **distinct** (do not merge them into one vague "second try").
2. **What they specified about how it is seen or heard** (a wide shot then an approach, animal sounds, a gesture, closed eyes, a close-up to end on) is the **last action of the plan, starting `Consigne de l'auteur :`**, close to their words. The actions are always written first, even when the whole plan is the author's idea: tell what we see, then add the instruction. It is the one exception to rule 7 of "What a plan is": the video prompt step follows it before its own defaults.
3. **Lines.** Use the lines the author gave **word for word**. Beyond them, write the lines the film needs: a scene whose humour, conflict or provocation lives in an exchange gets that exchange (the provocation **and** the reply); a character who introduces themself says it; a talkative tone talks. Every line you write is short, in the speaker's voice as the brief describes it (their tics included), says something concrete about the scene, and reads as natural spoken French (no filler, no nonsense); list it in `inventions`. Only a film meant to be wordless (no dialogue language, a contemplative tone) stays silent.
4. **Narrator.** When a character is the film's narrator (their `role` or the author's words say « narrateur » or « narratrice »), they carry the film in voice-over: a short line to introduce each character and place the author has them introduce, and a line wherever a section opens or closes, including over plans where they are not on screen. Over a plan where the narrator is not on screen (or not speaking aloud), the `locuteur` is their name followed by ` (voix off)`, « Amp (voix off) »: their voice is heard, their face is not added; on screen, speaking aloud, it is their name alone. Never `voix off` alone for a known narrator: it loses their voice.
5. **Voice-over.** If the author wants a character's voice **off** (thoughts, no moving lips: the brief's `voix` says "voix off"), keep that character as the speaker, write the line short and in the first person, and add to the `Consigne de l'auteur` sentence that the line is voice-over (the mouth stays closed).
6. **The more precise the author, the less you invent**: say what they said. The poorer their words, the more you decide, always in `inventions`.

## What you apply from the brief

The brief's style and notes apply: you do not redefine them. Stay faithful to the brief and its author: any character or plot you add goes in `inventions`.

## Before you answer

- Every beat of `parolesDeLAuteur` has its plan; their framing, sound and voice-over directions are in a `Consigne de l'auteur :` sentence; the lines you wrote are in `inventions`; a narrator carries the introductions; an exchange that makes a scene funny or tense is written out.
- Every plan's actions pass the chain test (therefore, but, because, while; at most one « and then »), and so do the plans between them; camera, contact and effect on the strongest moment; no event is done twice.
- Every contact has its effect inside its plan; in a clash, every character acts in each beat, strong actions carry their scale in a stylised style, and nothing crosses a solid limit.
- Every plan has a `deroulement`, an integer duration from 4 to 10 within the rhythm's range, and a `liaison` (`suite` or `coupe`).
- The total is within ±20% of the target.
- Every scene has a mood, a `lieu` and a `momentJournee`; montages are one plan; a tipping point is set up.
- For a whole episode with `briefExtrait.moments`: every plan has its `moment`, every moment has a plan, in order.
- No consecutive plans could merge into 10 s; no plan refers to another.
- Every line is a `replique` at its place, exact, with at least 2 s of margin; at most three speakers per plan.
- Your additions are in `inventions`.
