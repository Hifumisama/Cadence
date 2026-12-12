# How H3 reads a video prompt (reference mode)

Condensed from the official MiniMax H3 guides (full-reference rewrite and video prompt writing). Cadence always sends reference images that define subjects: the task is **reference generation**.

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

- `<Subject N>`: a content unit used in the video (a person, a creature, an object, a place, an effect), abstracted from a reference image. Defined once, the label keeps the same meaning in every section.
- `<Picture N>`: the reference image number N. When an image only defines a subject, cite it inside that subject's definition rather than on its own line.

```text
<Subject 1> is the young woman in <Picture 1>, with long dark hair, a blue cardigan, and a thin silver necklace.
<Subject 2> is the rooftop garden in <Picture 2>, with wooden planters, string lights and a low brick parapet.
```

A style or effect reference (only its look carries over) is cited where it applies, for example inside the description of the effect it gives its colour and matter to.

## `summary`

Starts with `[reference generation]`, then one short paragraph using only the labels already defined.

```text
[reference generation] The target video shows <Subject 1> crossing <Subject 2> at dusk and stopping at the parapet as the city lights come on.
```

## `retention_analysis`

One line per subject. Markers: `fully_preserved` (the identity is kept, the normal case), `partially_preserved` (some defined traits change), `attribute_transfer` (traits pass to another subject), `weak_reference` (only style, category or atmosphere). New actions or backgrounds are not losses of fidelity. No `(Sx)` here.

```text
<Subject 1> (appears in [Shot 1], [Shot 2]): fully_preserved - her face, hair, cardigan and necklace are retained.
```

## `detailed_description`

The body of the prompt. Make it detailed and explicit: for each shot, the composition, each subject's appearance and position, the environment and light, actions and state changes, camera movement, the sound of that moment, and where each reference appears: a staged scene, shot by shot.

- One or two English sentences establish the look **before** `[Shot 1]`.
- `[Shot 1]` has no timestamp. Each later shot starts with a strictly increasing cut time inside the video: `[Shot 2] At 00:03.500, the camera cuts to ...`.
- A cut brings new information (subject, space, state, viewpoint, time). If only the distance or a slight angle changes, prefer a camera move.
- At a subject's first clear appearance, describe its referenced traits, its place in the frame and its action. Later, keep using the same label without redefining it.
- Its length follows the information load: a single shot deserves as much detail as a cut sequence.

### Camera movement: type + amplitude + speed

Types: zoom in/out (focal length), push in / pull out (camera moves), pan left/right, truck left/right, tilt up/down, pedestal up/down, arc shot, tracking shot, static shot, shake slightly/strongly, POV, roll. Amplitude (`with small amplitude`, `with large amplitude`) and speed (`at slow speed`, `at fast speed`) only when they matter. Write the move as a natural sentence inside the shot:

```text
The camera pushes in with small amplitude at slow speed toward the folded letter in her hands.
The camera arcs around the two fighters with large amplitude at fast speed, keeping both in frame.
```

### Speakers and dialogue

- Each subject who speaks receives a stable ID `(S1)`, `(S2)`… in the order of the first vocal events, reused at every vocal event. IDs belong to speaking subjects only.
- A referenced subject who speaks: `<Subject 2> (S1) turns toward her and says, <d>[English] Last summer, I went to my grandfather's house.</d>`
- At the first vocal event, give the voice an identity outside `<d>` (age, gender, pitch, timbre, pace, emotion).
- Inside `<d>`: only the language tag and the exact words, verbatim, in their own language. End statements, questions and exclamations with `.`, `?` or `!`.
- Voice-over: `says in an off-screen voiceover:` then the `<d>` block, immediately followed by `while his lips remain completely closed.`
- A line crossing a cut: `<scenetrans>` at both connecting points, and say the audio continues across the cut. A line cut by the end of the video: `<cutoff>`.

### On-screen text

Any banner, sign, label, subtitle or neon text actually visible in the scene goes in straight English double quotes, verbatim and in its original language, inside the sentence that places it: `A red neon sign reading "OPEN" glows above the doorway.` In Cadence, write it when the plan asks for it, and keep straight double quotes for this visible text alone: H3 letters on screen whatever they hold.

## `overall_soundscape`

One to four sentences, one paragraph: ambience, physical action sounds, non-verbal human sounds (wind, footsteps, fabric, impacts, breathing, laughter); dialogue lives in the detailed description. `N/A` only for complete silence.

## `non_diegetic_music`

One to three sentences: instrumentation, tempo, rhythm, dynamics, in concrete musical terms. `N/A` when there is none. (In Cadence the film's score is written here from the film's music.)

## A complete example (shape only)

```text
subject_definitions:
<Subject 1> is the coffee-shop environment in <Picture 1>, featuring an exposed brick wall, an orange tufted sofa with patterned pillows and a neon sign.
<Subject 2> is the young blonde woman in <Picture 2>, with long blonde hair and a light-pink button-down shirt with rolled-up sleeves.

summary:
[reference generation] The target video shows <Subject 2> guarding a cookie from a curious dog inside <Subject 1>, in two shots.

retention_analysis:
<Subject 1> (appears in [Shot 1], [Shot 2]): fully_preserved - the brick wall, orange sofa and neon sign are retained.
<Subject 2> (appears in [Shot 1], [Shot 2]): fully_preserved - her identity, long hair and pink shirt are retained.

detailed_description:
The target video uses a realistic multi-camera sitcom style with warm indoor lighting.
[Shot 1] A medium shot establishes <Subject 1>, the coffee shop with its exposed brick wall and glowing neon sign. <Subject 2> (S1), the young woman with long blonde hair and a light-pink shirt, sits on the orange sofa holding a chocolate-chip cookie. A white dog lunges in from the left; she jerks her hand back and exclaims in a clear youthful voice, <d>[English] Hey! Watch your dog!</d>
[Shot 2] At 00:03.000, the shot cuts to a close-up of <Subject 2>. Her annoyance softens into a smile as she raises the cookie out of reach; the camera pushes in with small amplitude at slow speed.

overall_soundscape:
Soft coffee-shop room tone continues throughout, with the scrape of claws on the floor and a short canned laugh at the end.

non_diegetic_music:
N/A
```
