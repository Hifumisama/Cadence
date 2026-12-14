# Writing for MiniMax H3 Singularity v2 in Cadence

Cadence uses **reference generation**. The six sections and label syntax follow the Cadence workflow. The staging examples below are writing techniques to choose from as the scene requires.

Write the six sections in English. Keep the original language only for spoken lines inside `<d>` and for text visibly present in the scene.

## The six sections, in order

| Section | Purpose |
| --- | --- |
| `subject_definitions` | Defines each referenced subject and its label |
| `summary` | One short paragraph: task type, target video, main reference relationships |
| `retention_analysis` | How each subject is kept, and where it appears |
| `detailed_description` | Visuals, actions, shots, sound and dialogue in playback order |
| `overall_soundscape` | Ambience and physical sounds across the video |
| `non_diegetic_music` | Music audible only to the audience |

## Labels

- `<Subject N>` identifies a person, creature, object, place or effect in the video. Define it once and keep its meaning in every section. Use its actual picture number wherever it has a reference.
- `<Picture N>`: the reference image number N. When an image only defines a subject, cite it inside that subject's definition rather than on its own line.

```text
<Subject 1> is the young woman in <Picture 1>, with long dark hair, a blue cardigan, and a thin silver necklace.
<Subject 2> is the rooftop garden in <Picture 2>, with wooden planters, string lights and a low brick parapet.
```

Keep definitions stable. Describe the look of a prop or effect here and put its movement, onset and disappearance in `detailed_description`. For example, if a picture supplies the texture of a glow that appears only on contact, cite the picture inside the definition and introduce the glow at contact. Only use a standalone `<Picture N>` as a composition or timing anchor when the author explicitly assigns that role. Say which frame or moment it governs.

## `summary`

Starts with `[reference generation]`, then one short paragraph using the labels already defined, never new ones.

```text
[reference generation] The target video shows <Subject 1> crossing <Subject 2> at dusk and stopping at the parapet as the city lights come on.
```

## `retention_analysis`

One line per subject. List the shots in which it actually appears and name the traits kept. Use `fully_preserved` for intact identity (the normal case), `partially_preserved` when only some traits remain, `attribute_transfer` when traits pass to another subject, `weak_reference` for loose guidance or `newly_generated` for a subject the plan requires with no reference inheritance. A new pose or action alone leaves identity intact. No `(Sx)` here.

```text
<Subject 1> (appears in [Shot 1], [Shot 2]): fully_preserved - her face, hair, cardigan and necklace are retained.
```

## `detailed_description`

The body of the prompt. Make it detailed and explicit: for each shot, the composition, each subject's appearance and position, the environment and light, actions and state changes, camera movement, the sound of that moment, and where each reference appears. Never reduce it to a plot summary or a list of references.

- One or two English sentences establish the look **before** `[Shot 1]`.
- `[Shot 1]` has no timestamp. Each later shot starts with a strictly increasing cut time inside the video: `[Shot 2] At 00:03.500, the camera cuts to ...`.
- A cut brings new information (subject, space, state, viewpoint, time). If only the distance or a slight angle changes, prefer a camera move.
- At a subject's first clear appearance, describe its referenced traits, its place in the frame and its action. Later, keep using the same label without redefining it.
- Usually 350 to 500 words. A single shot does not justify a shorter text; spread the detail by information load.

### Make the action readable

Start with the shot size, viewpoint and positions in depth. Give the main gesture room. When several things move, make their order clear with cues such as *as her foot lands* or *once the fabric settles*. For an action spanning a cut, show the next phase immediately. Carry forward which hand holds what, weight on the supporting foot, wetness, damage and drifting particles until something changes them.

- **Crossing paths.** Give both people a path and an exit position. For example, `She plants her left foot and slides screen right across his foreground, clearing his shoulder. She brakes at the rail on the right while he stays by the door on the left.`
- **Distant movement.** If the figures must keep walking, specify the whole interval. `In the far background the two walkers keep stepping evenly to screen right throughout the shot, one pace apart, even as the foreground comes into focus.`
- **Acting.** Pick details the framing can show. In a close-up, `Her gaze flicks to the latch. Her lips press together and she holds her breath.` In a wide shot, show the hesitation through a foot held above the threshold or a shift of weight.

### Choose the camera by what must stay visible

Give the starting height and angle, move, direction, pace, extent and target in one natural description. Distinguish travel (push in, pull back, truck, rise, arc) from rotation (pan, tilt, roll) and a change of focal length (zoom). Say what stays framed or comes into focus as the action unfolds. A locked camera can let the subject do all the moving.

```text
From a waist-high medium profile, the camera tracks right at her running pace for three strides, holding her on the left third with the doorway ahead in sharp focus.
In a locked low wide shot, the walkers approach from the far bank. As they reach the bridge, focus shifts from the wet rail to their faces.
```

### Effects, light and materials

For an intended effect, connect its trigger to its point of origin, shape, direction, spread and decay. Choose a visible consequence that fits the force and the surroundings. Give light a source and direction, then show how a surface catches, scatters or loses it. Reserve motion blur for fast movement and keep the decisive contact legible.

```text
As her fingertips meet the glass, a thin blue ring spreads out from the contact point. Its reflection sweeps across the polished counter and a soft blue wash climbs her sleeve. The high chime fades as the ring thins and the warm sidelight returns.
```

### Speakers and dialogue

- Each subject who speaks receives a stable ID `(S1)`, `(S2)`… in the order of the first vocal events, reused at every vocal event. A subject who never speaks gets no ID.
- A referenced subject who speaks: `<Subject 2> (S1) turns toward her and says, <d>[English] Last summer, I went to my grandfather's house.</d>`
- At the first vocal event, give the voice an identity outside `<d>` (age, gender, pitch, timbre, pace, emotion).
- Inside `<d>` keep only the language tag and exact words including their supplied punctuation. Time the visible speaker's mouth movement to that line. Keep each line in one block, even if the voice carries across a cut.
- For voice-over, identify the voice and its ID before the words, e.g. `The narrator (S1) says in an off-screen voiceover, <d>[French] Enfin.</d>` If the speaker is visible, specify that their lips remain closed. An unseen narrator needs no invented on-screen subject.
- For speech continuing across a cut, mark both connecting points with `<scenetrans>` outside the verbatim dialogue and state that the voice continues. Reserve `<cutoff>` for an intentional interruption at the end of the clip.

### On-screen text

Only text actually visible in the scene, in English double quotes, verbatim, in its original language, inside the sentence that places it: `A red neon sign reading "OPEN" glows above the door.` In Cadence, write it when the plan asks for it, and keep double quotes for it alone: any double quote may be lettered on screen.

## `overall_soundscape`

One paragraph of one to four sentences. Gather the ambience, physical sounds and non-verbal human sounds heard in the shots. Use the same timing cues as the action, including what continues or dies away across a cut. Keep dialogue in `detailed_description` and score in `non_diegetic_music`. Use `N/A` when there is no ambience or physical sound.

## `non_diegetic_music`

Copy `film.musique` as supplied, including `N/A` when there is no score.

## Two shots, one gesture (condensed example)

```text
subject_definitions:
<Subject 1> is the coffee shop in <Picture 1>, with an exposed brick wall, an orange tufted sofa and a tall window.
<Subject 2> is the young blonde woman in <Picture 2>, with long blonde hair and a light-pink button-down shirt with rolled-up sleeves.

summary:
[reference generation] Inside <Subject 1>, a dog lunges for a cookie. <Subject 2> pulls it out of reach and relaxes into a smile.

retention_analysis:
<Subject 1> (appears in [Shot 1], [Shot 2]): fully_preserved - the brick wall, orange sofa and window are retained.
<Subject 2> (appears in [Shot 1], [Shot 2]): fully_preserved - her identity, long hair and pink shirt are retained.

detailed_description:
Warm daylight from the left window picks out the nap of the orange upholstery.
[Shot 1] A locked medium shot at cushion height frames the sofa against the brick wall of <Subject 1>. On the right, <Subject 2> leans forward, blonde hair falling over her pink collar, a cookie pinched in her right hand at knee level. A white dog lunges in from screen left. Its claws scrape the boards as it pushes off. Her eyes snap down and she tucks her elbow in, drawing the cookie up past her chest.
[Shot 2] At 00:03.000, cut closer on the same axis. The cookie reaches her right shoulder as the dog's nose peaks below it on the left. The camera tilts up a few degrees with her hand and settles on her face against the orange sofa. Two soft thumps sound as the front paws land. Still looking down to the left, <Subject 2> (S1) exclaims in a bright, breathless young voice, <d>[English] Hey! Watch your dog!</d> Her shoulders drop and the corners of her mouth lift, the cookie still high in her right hand.

overall_soundscape:
Soft coffee-shop room tone continues across the cut. Claws scrape the boards at takeoff and two soft thumps mark the landing.

non_diegetic_music:
N/A
```
