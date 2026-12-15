# Picture-quality layer (hand-written; sits on top of the product's import template)

> This is not part of the product template; this skill pack adds it. **Where it conflicts with `references/en/`, the template and the validator win on format** (field names, references, durations, vocabulary). This layer only adds to what the template leaves open or merely suggests. Example: the template says to aim for a shot Visual of 140 characters or fewer, "the shorter the better"; that is a writing tip, and the importer only warns above 240. Rule 3 below aims for roughly 140 to 220 characters on purpose.
>
> Why it exists: the same script was produced with this skill and with a director-style skill, and the latter's footage was clearly better. The gap is not the number of fields, it is **how much useful information goes into the free-text cells (scene description, visual)**. The importer silently ignores unknown fields (light, blocking, prohibitions), so everything has to be said inside the cells it reads.

## 1. Know what the platform does with your text

From the product source as read on 2026-12-07; re-check if the product changes:

| You write | The platform uses it for |
| --- | --- |
| Scene `Description` (and `English description`, Chinese files) | The **scene reference image** prompt. The English description wins when present. Numbers (colour temperature, sizes) are not cleaned and mean little to an image model. **Not sent to the video prompt.** |
| Scene `Summary` | The "keep…" line in the video prompt: leading clauses of the summary, at most 28 characters in total, and only if the scene already has a reference image. **The only text channel from a scene into the video.** |
| Shot `Visual` | Goes into the video prompt **verbatim**, never truncated (the limit is a warning only). |
| Clip to clip | One clip = one video task. **Clips are independent; there is no first/last-frame hand-off.** |

## 2. Scenes: state the light once

- In `Description`, after the furnishings, add a **key-light** sentence: where it comes from, hard or soft, what colour the shadows take, "no flat lighting". "Warm lamplight" alone gives flat lighting.
- Give 3 to 5 **placement anchors** (door at the right rear, screen at the left rear, low table in the middle) so shots have something to refer to.
- Write the key-light sentence in the **English description** too, if the file has one: the image is drawn from it.
- Skip "3200K" and "eight centimetres"; write "warm gold", "a hand's width high".
- Start `Summary` with a short lighting phrase ("warm gold key light from the right rear, wet stones carrying a bright streak"), then the usual note on what the scene is for. **Spend the first 28 characters on looks only, no story bookkeeping** ("Episode 1 opening", "where the back door is"): the leading clauses become the video prompt's "keep…" line verbatim. Checked by compiling locally, two ways to fail: the original summary was bookkeeping throughout; a rewrite put light first but used only a dozen characters on it, and the remaining budget let "episode 1 opening" slip in. The safest rule is to **leave the story use out of the summary altogether**: only light and two or three physical traits (the story use does not affect the image or the video anyway). In a third test the agent followed "fill the 28 characters or put the use note after them": the light came first every time, yet three scene summaries still carried a trailing note like "where he listens to the zither", which the leftover budget then admitted.
- **The same goes for a prop's `Summary`**: its opening also becomes "keep…". The original gave "the Gu family's old thing, carried for ten years"; open with looks instead ("blackened seven-string zither, scorched notch at the tail, fine cracks") and put the story use after. Characters do not have this problem: theirs comes from the opening of `Appearance`.
- If one place looks very different by day and by night, make two scene entries (name carries the time of day) so each has one lighting set-up. Each extra scene uses a reference-image slot, so watch the limit.

## 3. Visual: a 60-character budget, four beats

The limit is 60 characters (the validator warns above it) and drafts usually stop around 42 — **a quarter of the field empty, so the model fills it and fills it differently every shot**. Write each shot as four short beats:

1. **Action**: who does what, including which side ("standing under the eave on the left").
2. **Light**: where it falls, what it leaves ("warm light raking across, a bright streak on the wet flagstones"). Light as a change only; do not restate the key light or colour temperature shot by shot.
3. **Sound**: what this shot hears ("rain on the tiles", "the bell's last echo", "the crack of a string"). **This model generates audio natively, so a visual that names no sound plays silent** — there is no audio field, the sound lives inside these 60 characters.
4. **One concrete object** that really exists in this scene (the threshold stone, the front-left foot of the low table, the copper basin). It is the anchor that keeps backgrounds from drifting between shots.

- Old: "Shen Yanqiu stands under the wooden eave holding the zither, the hem of her robe dripping." (action only)
- New: "Rain falls in a curtain; Shen Yanqiu stands under the eave on the left holding the zither, hem dripping; warm light rakes out of the door crack at the right rear, a bright streak on the wet flagstones." (four beats in one line)

- Close-ups and inserts are short by nature; they show one detail and need no padding (20 characters is enough).
- The template's other rules still apply: only what is visible, no psychology, no camera terms, names exactly as defined, listener off screen, lines copied verbatim.
- **To get a prop on screen, name it in `Visual` by its defined name**: the platform attaches a prop's reference image only when a visual names it. Checked by compiling locally: a clip declared the zither but its visuals only said "plucks" and "the string", so the compiled prompt had no zither reference, although the snapped string was the key image of that clip.
- **Do not leak another scene into a clip**: if the clip is set on the street, the shoe must not step onto the hall's tiles. A new scene starts a new clip.
- **A shot with dialogue needs something visible to perform with**: the visual goes into the video prompt verbatim, so "she says" leaves the model with a character standing and reciting. One cue is enough — eyes, gaze, hands, fingers, jaw, throat, shoulders, breath ("his throat moves before he speaks", "her fingers tighten on the table edge"). The lint reports this as L12.

## 4. Camera: choose on purpose

The template says "no camera written means static", and scripts often end up 85% static. For every non-close-up shot, choose a move once: push in (pressure, information), pull out (reveal, isolate), follow (travel), slide (look along something), pan (a glance), handheld (panic, tension). A "slow" / "fast" prefix is accepted by the importer but is stripped when the video prompt is compiled (checked locally: slow push → push), so put the pace into the action in `Visual` instead. Close-ups are always static. Keep static shots to 70% of the file or less, **and keep any single move under about 30%, never three of the same in a row**. Checked on an agent-written file: told "not everything static", it turned nearly every dialogue shot into a push (25 of 55 shots), trading one monotony for another. Dialogue shots can simply stay static; move only for a clear reason (closing in, revealing). No reason, stay static.

## 4.5 Angle and close-ups: two dims nobody spends

`Angle` has six values and "eye level" is what you get by not writing anything — drafts leave 70% or more of their shots at eye level and never use top-down, ground level or dutch. Angle is the one thing you can change without touching a word of story: low angle gives pressure (a stronger man closing in, a court, a blade at the throat), high angle gives weakness (kneeling, being searched, a secret seen), dutch gives unease (the line where a lie lands), ground level gives isolation (an empty street, one person waiting), top-down gives geometry (how the room is laid out, who stands on which side), eye level gives a plain statement. Swapping one line of dialogue to a dutch or low angle changes what it means. The lint reports an eye-level share above 65% as L11.

Close-ups carry the emotion and information beats of a short drama and **per clip** take 25–40% of the shots — both ends matter. Below 25%, that stretch never lands an emotion and the audience stays far from the characters; above 40%, faces go cheap, the rhythm fragments, and the one close-up that mattered stops mattering. A close-up or extreme close-up must stay static (the vocabulary says so, and L02 gates it); an extreme close-up is eyes, hands, part of a prop only. Do not convert narrative shots to raise the share — go close where the story already wants it: the face before a hard line, the instant of recognition, the hand letting go. The five places that earn one: emotional turn, key prop, eye memory, dialogue stress, reaction. The lint reads the band per clip as L10 (falling back to the whole file when no clip has 5 shots).

## 4.6 Fights: write who takes the blow, not only who throws it

The same exchange, two ways to write it:

- A result: "the blade presses down the sword's spine; she steps back half a pace" — a displacement, so the model plays "took a step".
- A force: "her wrist is pressed down, grip tightening, the red cord biting into her fingers, her sleeve dragged up" — the **receiving body part plus its reaction**, which is what a model needs to play "was hit".

| Intensity | What the receiver does |
| --- | --- |
| Probe / light | A clear landing point and a small reaction: forearm jolts, one slide back |
| Medium | Landing point and visible deformation: ribs fold, footing stumbles |
| Heavy | Landing point, big deformation and displacement: head snaps back, thrown into the wall |
| Aftermath | The room takes it: a ring of dust, splinters bursting, a table going over |

Give every attack or parry at least one receiving body part and what it does (wrist, grip, shoulders, knee, footing); it fits in the character limit. **Avoid** "sent flying" and "knocked down" with no force in between, and do not cram swings and strides into a close-up (it must stay static anyway).

**Platform moderation blocks realistic gore**: explicit wounds, broken bones and blood can get the whole shot rejected. Keep the impact and dodge the block by **writing consequences as force and displacement, and lethality as air and parry**:

| Do not write | Write instead |
| --- | --- |
| breaks his bones, crushes organs | a heavy fist sinks in, shoulders drop hard, feet slide back |
| face covered in blood | a dark scrape at the corner of the mouth, sweat and rain flung in an arc |
| runs him through, splits his skull | the blade skims past his face, is caught and shudders, a sleeve splits open |
| rivers of blood, blown to pieces | flagstones crack outward, loose stone pushed aside by the force |

Lint rule L16 fires when a clip has at least three attack or parry shots and fewer than 60% of them say who takes the blow. It looks for a body part plus a load verb (wrist sinks, grip tightens, shoulders lose balance); a handheld camera, a crate knocked askew and a shuddering blade do not count.

## 4.7 Expression and tone: write what can be seen, not a label

A video model cannot render "complex look", "calm expression" or "steely gaze" — there is nothing to draw, and the face comes out empty. Replace the label with **one visible action**:

- complex look → her gaze moves from the zither to his hand, her jaw tightens, then loosens
- calm expression → eyelids still, breath kept shallow
- steely gaze → eyes fixed on his throat, no blink

Lint rule L17 lists the label words used in each clip.

**Tone of a line** has no field of its own, and the line itself must match the body text exactly, so **tone can only go into the visual**, in the speaker's own shot: force, pace and feeling, one short phrase each — "holding back anger, slow, low". It is the only place besides the `Line` field that tells the model how to say it; do not put a bracketed tone inside the line itself (the validator reports "line must match the body text exactly").

**Several lines by the same character get a tone each.** The voice style only gives the character a baseline ("slow, held-in"); how each line comes out depends on the visual of the shot it sits in. Write the first as clipped and pressed, the second as heavy and slow, the third as a voice that cracks — each in its own visual (breath, throat, the state of the voice), not one shared baseline for all three.

## 4.8 Sound and prop state: where to write them

- **Sound**: in the shot's visual, one clause is enough ("a boot grinds through the puddle", "steel on steel"). There is no `Sound:` field (a line like that is ignored whole and the validator says so). You may close every visual with a fixed tail such as "; sound: rain on bricks", but **that is your own writing convention, the platform does not parse it**; do not squeeze out the action or the light to fit it. The visual stays within 60 characters, and sound shares that budget with the action.
- **A prop that changes state** (covered → cloth corner lifted → empty): write the change in the visual of **the shot where it happens**, and **state it again in the first shot of the next clip** (clips have no tail-frame hand-off, the model does not know the cloth is already lifted). **Do not write it into the prop's description**: that description is what the reference image is generated from, and a state change there gets you a reference picture of a half-lifted cloth.

## 4.9 Axis, camera reason, prohibitions: three things and where each goes

These come from a public finished script (EP001), which carries "axis / camera side / screen direction", "why the camera moves" and "negative constraints" as document sections repeated per shot. Copying the layout does nothing here: the importer only reads the fields it knows, and these lines would be dropped whole. The **judgement** behind them can go into the cells that do reach the model.

- **Axis and screen direction (required for any clip with two people in one frame).** A clip is one video, and the model decides who stands left and who faces where. In **the first shot that holds both**, say it once: "A at frame left facing right, B at frame right facing left" (about 20 characters). **Later shots only repeat the facing words when the person appears**; they do not restate the whole blocking. In a reverse shot the two people swap screen **position**, which is right, but not **facing**: A keeps facing right, B keeps facing left. Write **facing** for the body ("facing right") and the **eye-line** separately ("looks to the off-screen back left"); do not mix them: lint L20 compares only "facing", never the eye-line. If someone really turns, write "turns" or "looks back" in that shot so L20 does not read it as crossing the axis.
- **Why the camera moves.** The camera field takes vocabulary values only; `static | reason` makes the **whole** move fall out as "not in the vocabulary" (checked locally, even "static" is lost). So the reason does **not** go in the import file, it goes on the shooting sheet's "Camera reason" line. Writing it is itself a check: a moving shot should have a motive you can say (push for pressure, pull to reveal, follow a walker); if you cannot say one, hold still. A clip that holds still all the way says why (e.g. the clenched hand in an extreme close-up is pressure enough, a still camera is steadier). The reason is for whoever edits the clip next and **never reaches the video prompt**.
- **Negative constraints.** The video compile has no negative-prompt channel and the platform's shared style block already says no subtitles, no watermark. The prohibitions that help per clip are two kinds, and only a **positive sentence in the visual** reaches the model: **duplicates** ("one glass and one laptop on the desk", not "no duplicate glass") and **who or what must not be there** ("only the two of them in frame"). **Take the era from the story:** the sheet now decides whether to write "no modern objects" from the characters' Era and the genre, and adds it for period pieces only. In a modern drama the laptop, the glass and the roller blind are the content, and that line would tell the model to blur them. The sheet line is never imported; it is a draft for whoever pastes into a prompt by hand.

## 4.10 One generation is one video: how many cuts, who speaks, is the mouth in frame

The sections above say how to write one shot. This one is about the clip layer, which decides what a failed generation costs.

- **The cut count is the re-run radius.** A clip is one generation: every cut in it is re-run together. At five shots or more, one bad shot re-runs the whole stretch including the good ones. Split where you can — **2–3 shots per clip** — and a failure costs seconds. A long single take is the exception, not the default. The shooting sheet prints a **re-run price** line on any clip with 5+ shots or 25+ seconds; when you see it, ask whether the clip can be split first.
- **A line from someone outside the frame makes the model invent a mouth.** A hand close-up carrying an off-screen line has no face in it: the model either lip-syncs the hand or drops in a speaking person. Either put the speaker in that shot, give the line to someone on camera, or **write the voice-over into the visual** ("voice only, no face in frame" — phone, speaker, broadcast). That is what L21 reads: whether the shot's visual names the speaker. It does not judge intent, so a deliberate voice-over quietens it by saying so.
- **An inner monologue must not make the mouth move.** `Speaker: X (inner)` is narration, not dialogue; the model does not reliably separate "thinking" from "saying". Keep the monologue shot on hands, a back or an empty frame (no mouth in it), or write "lips still". Likewise, do not put an off-screen voice on a shot that reads as "this person is talking" (frontal medium close-up, mouth in frame).
- **If you cannot see the compiled prompt, do not guess.** A local script knows what the file says, not what the platform compiles, and never whether `Camera: static` became "the camera does not move". Each clip block therefore carries one blank — the **compiled prompt**, pasted back from the product clip page. That paste is the only evidence in the whole loop that a field reached the model; it is worth more than ten more rules.

## 4.11 The dense-beat fight tier: carry the source's beats over, do not compress them

**When to use it**: the user's source **already carries a shot-by-shot timeline** ("S01 0-2 s ... S12 28-30 s", "shot 3 (4-6 s)"), or this is one continuous set-piece showdown, **and the chosen video model's "minimum shot length" is 2 s** (Seedance 2.5; the numbers listed in rule 5 of `references/en/03-clips-and-shots.md` are authoritative). MiniMax H3 and "not sure" floor at 4 s and **cannot use this tier**; follow rules 2 and 3 of the template. This tier **overrides** the character-count advice in §3 and "one action per shot", and the template's "6 s by default" and "at most a quarter on the shortest tier".

**Why it exists**: written only to "5-7 shots, at least 4 s each, one action per shot", a 12-beat 30-second fight is squeezed into 7 shots of 4 s each, and **beats are merged and time shares distorted**: a 2-second strike beat becomes 4 s, three consecutive hits become one shot. The result reads like a summary, not like the scene.

**How, in order**:

1. **List the beats first, write no shot yet.** Take the source timeline beat by beat: number, seconds, share of the whole, one key action. Count N beats. **Shots = N, same order.** Run `node scripts/beat-map.mjs <source> <import file>` to compare beat count, merges and time-share drift (it only reads time ranges with an "s / sec / 秒" unit and says so when it finds none).
2. **Keep each beat's time share, in whole seconds** (the importer rejects decimal seconds; 2.5 is a hard error). If rounding leaves a gap, put it on the longest beat, not spread across the early ones.
3. **2-3 seconds per shot, one beat filled in the visual, about 280-440 characters in English (70-110 in Chinese; the validator's warning line is 480 / 120)**: **contact point** (the back of the blade slaps the inside of the wrist) + **the receiving side's displacement or posture** (fingers forced open, the spear spins away) + **the main effect's shape, color and light source** + **one minor feedback** (sparks, spray, debris, air burst) + **one sound clause** (a ring of steel on steel). One beat may hold consecutive actions of the same move (strike -> hit -> environment reaction), but **never a second move, a new target or a camera change**.
   - Example: the iron ruler flicks up under the opponent's wrist, fingers jerk open, the spear spins away to frame right; a string of blue-white sparks scrapes off the ruler, puddle water fans out in a sheet, steel rings on steel.
4. **Write speed and slow-motion as words inside the visual**: "blindingly fast", "the frame stutters on impact", "a slow-motion freeze" go into a visual clause (give the slow-down a duration, see §4.13); the camera field still takes vocabulary words only. **Frame rate and film grain have no field, and a millimetre number written inside the visual is not read as a lens** (the platform's style block already carries focal range and tone), so do not spend characters on them. **Focal length has its own optional field, `Focal length:`** (a shot field next to size and camera, a number plus mm only, e.g. `24mm` or `14mm to 50mm`); it is compiled into that shot's camera header (`Wide shot, low angle, push, 焦段14mm到50mm.`). **There is no evidence the video model follows the millimetres**, so treat it as a wide / long-lens tendency: write it where the source timeline gives a focal length per shot, and do not invent one for a shot that has none.
5. **Restate a move's form in the shots where it is released.** The "Skills" section text does **not** reach the video prompt (clip mode does not compile moves); to get a "three-layer concentric sword array", a "water dragon" or "blood qi", write its layers, order, colors and landing point in those shots' visuals, still without the move name.
6. **Write series-wide hard constraints as positive sentences, inside the shots that need them.** The grip ("two hands on the blade, right hand in front"), color separation ("blue light runs only along the blade, red light seeps only from the beast's eye sockets"), form ("solid straight ice blades", not "no dragon shapes"), lasting damage ("the crack from the last beat is still there"). The video prompt has no negative field, and a negative sentence in the visual risks being drawn.
7. **The project info's art style decides the look.** If the source says "hyper-realistic" and the project style is 3D fantasy, the video's style block follows the project style ("must not become live action"); writing "hyper-realistic" in a visual only fights it. For a hyper-realistic result, pick that style in the project info before you write.
8. **Longer than the model's single-task limit means a new clip, split on a beat boundary**, and the next clip's first shot carries one concrete element of the previous last shot (§5).
   **When the scene changes in place inside the take** (a space-shift, a dream cut-in) and you want it generated in one go, **do not split the clip**: add one "Scene: Name" line to the shot where the scene changes (the importer reads it since 0.8.0; later shots keep it, shots without the line keep the previous shot's scene, and the first shot keeps the clip header's). The cost: each extra scene takes one more reference-image slot, and characters + scenes + props together still stay within the model's reference-image limit. A scene change that does not need to be generated in one go is still a new clip.
9. **If you must merge or drop a beat, name it in the hand-over message**: "beats 4 and 5 became shot 4 because...". An unnamed merge is a silent compression.

**What lint does**: a clip with 8+ shots averaging 3.5 s or less is exempt from L22 automatically (cutting that fast is the design); L04 (uniform lengths) and L10 (close-up share) still speak as advice, so decide by the story and never rewrite a fight just to silence them.


## 4.12 Render look and whole-film prohibitions: "Render look:" and "Avoid:" in the project info (since 0.8.1)

Sources often carry a whole paragraph on how to render and what must never appear: hyper-real cinematic CG, path tracing, PBR materials, 24fps, slow-motion on key hits, and bans on a plastic look, overexposure, dragon-shaped energy. The import format used to have **nowhere to write these**, so they shrank into one "Art style" label and the footage fell back to that style's default look (observed: "Chinese 3D hyper-real CG" came out as game-like 3D). The project info now takes two optional lines:

- **Render look:** (up to 300 characters) render method, materials, frame rate, slow-motion for the whole film. The platform **substitutes it for the "imaging base" entry of every clip's unified style block** (a substitution, not an addition, so it cannot fight the style's default "semi-realistic"). Write the method and materials first, then frame rate and slow-motion, e.g. `hyper-real cinematic CG, path tracing and PBR materials, fine skin, hair, coarse linen and bronze patina, 24fps film look, brief 120fps slow-motion on key hits`. It **must not contradict "Art style"** (a 3D style cannot become live action or hand-drawn here) and need not repeat the style name.
- **Avoid:** (up to 200 characters) things that must never appear anywhere, e.g. `plastic look, overexposure, dragon-shaped energy, cartoonish, teleporting, damage that heals between shots`. The platform's style block already says no subtitles, watermark, logo, background music, no clones: **do not repeat those**. Write noun phrases separated by commas, not whole sentences like "do not show ...".

When to write them: **if the source or the user's request says anything about rendering, imaging, frame rate or prohibitions, you must write them**; do not drop them to keep the file shorter. If the source says nothing, omit the lines; never invent them. When unsure where a requirement belongs: slow-motion that holds for **one shot** ("240fps at the finisher's core") goes in that shot's camera move "slow-motion" plus a phrase in its visual; only what holds for **the whole film** goes in the render look. Over 300 / 200 characters the validator reports FIELD_TOO_LONG instead of truncating silently; to shorten, keep nouns and numbers and cut modifiers.

Lint L23 speaks when the file mentions path tracing, PBR, hyper-real, 24fps or slow-motion words but the project info has no "Render look:" (INFO, never blocks). When the script is updated the two lines travel with the export and are not erased.

## 4.13 Fight method add-ons: causal chain, a first blow that fails, audible, giant-beast set pieces (since 0.8.2)

Adapted from `action-fight-prompt` in the open-source `kangarooking/director-skills` (MIT). That skill writes a final video prompt of at most 15 seconds in one go; we write an import file that gets compiled, so only the method is borrowed, not the format. In the template's "2c B" these are the sub-items of rule 3 and the new rules 15 and 16.

1. **Causal chain: every beat picks up the last beat's result.** Self-check: read two neighbouring fight shots back to back; they hold only if you can fill in "because (the last shot's result), (this shot's action)". If it does not read, it is an isolated action, the root of teleporting and clipping. Put the linking phrase in the first half-clause of Visual ("using the beast's lunge to slide sideways", "the blade is knocked aside half an inch, so he raises it by the pommel", "the hoof smashed the snow into a hollow, which is why he can slide through it"); no need to write "because ... so ..." literally. **Before hand-over, read the fight shots start to finish against that fill-in and merge or rewrite any that fail**; lint cannot see this, only a reader can.
2. **When the strength gap is huge, the first blow fails.** A person against a giant beast, heavy armor or a far stronger opponent: the first all-out strike is knocked aside, jams or does not bite: sparks at the contact point, the recoil travelling back along the weapon into the arm (arm thrown wide, gripping hand numb, the fighter driven back), a curled or chipped edge, plus one reaction in the same shot (pupils tighten, the grip closes); only a change of method breaks the defense. Never write "it cut in". Write the failure as cracks, a curled edge or numbness, never blood (see the compliance table in §4.6).
3. **Give slow-motion a duration.** "For about 0.3 seconds at impact the frame slows, then snaps back to speed", at most once per clip; writing only "slow motion" leaves the model to decide how slow. The "0.3 seconds" inside Visual is not a shot duration and the validator does not read it as a decimal second.
4. **Fights must be audible.** The video model generates sound in sync (the platform's style block already says "no background music", so you **do not need to, and should not,** write "no music"); in every fight shot's Visual put half a clause of sound after the action; across the whole fight all three layers appear: force (a dull thud, the air tearing, a shockwave), material (steel on steel, an ice wall cracking, bone armor grinding), creature (a roar, ragged breathing, a bronze bell). Never the same sound in three shots in a row. Sound shares the Visual character budget with the action, so half a clause is enough. Lint's L15 only checks that a sound is written, not the three layers.
5. **A fight clip that does not end the episode leaves a hook for the next round inside its result frame** (a weapon with a curled edge, armor that did not break, the opponent getting back up), in the same shot with no extra shot. In a crowd, write two or three visible differences (hairstyle, clothing color, build) so a row of people does not share one face and no one looks like the protagonist.
6. **Person against a giant beast / energy-scale set pieces**: open the shot sizes up one step at a time (ground-hugging pass -> orbit -> hovering medium shot while it gathers power -> close dive -> extreme long shot), with the extreme long shot placed in the shot where the destruction happens and **not as the clip's last shot** (the last shot is still the result frame); write the scale in comparable terms ("shoulder height about eight times a person"); show gathering power by distorted surroundings (mist warping, fine snow hanging in the air, ice crystals peeling away and rising), not by "glow"; write the aftermath as a list (rings of snow, falling debris, the air slackening) and end on where the protagonist is frozen.

## 5. Between clips

Clips are generated independently, so **the first shot of every clip must say for itself who stands where, what they hold, whether they are wet**; do not rely on the previous clip. For adjacent clips in one scene (**including the last clip of one episode and the first clip of the next**, which the audience watches back to back), match the position and prop state at the previous clip's last shot. **Do not write "freeze frame" on a last shot to give the platform a tail frame**: nothing uses it and the clip just ends stiffly.

**A seam needs a carried element.** Blocking only stops people jumping; it does not make the cut feel designed. For adjacent clips in the same scene, let the next clip's first shot **pick up one concrete element from the previous clip's last shot**, even by a single phrase:

- the same object: the last shot shows a notched bronze seal → the first shot's drawn blade has a notch too
- the same shape: ripples at the edge of a water mark → the same ripple on the floor tiles
- the same sound: a bell swinging → a string humming, the ring carrying on
- the same movement continued: a blade stopped at a neck → the same blade going into its sheath

This only makes the seam designed (a hard cut with a reason); it cannot make it continuous at pixel level, because each clip is generated on its own and the model never sees the previous one. Lint rule L18 fires when adjacent clips in one scene share no concrete element between the previous last shot and the next first shot; words that appear all over the file (rain, lamp, planks) do not count.

## 6. Before you hand over

Run the validator first (`validate-import.mjs`, must pass), then the picture-quality advice:

```bash
node scripts/lint-import.mjs <file> --gate
```

It never blocks an import. Only a few deterministic must-fix items (■: a moving close-up, a prop declared but never named) make the exit code 1 under `--gate`, and those must be fixed before hand-over; everything else (▲) is advice, and any you leave needs one line of reason in your hand-over message. What it reports: thin visuals, moving close-ups, too many static shots, monotonous camera (one move too often, or three in a row), identical shot lengths, another scene's objects inside a clip, scenes without a key light, scene and prop summaries that open with story notes, props declared but never named. Four more ask whether a dim was spent at all — all INFO, none can gate: a close-up share outside the 25–40% band, read per clip (L10), an eye-level share above 65% (L11), a speaking shot with nothing visible to perform with (L12), and a clip that continues the previous clip's scene without re-stating blocking in its first shot (L13). Two read the visual field as a budget: L14 when the average visual leaves more than a fifth of the 60-character limit unused, L15 when fewer than 30% of shots name a sound. Three more arrived in 0.7.0, also INFO and never gating: a fight clip that does not say who takes the blow (L16), an abstract expression label (L17), and a seam between adjacent same-scene clips that carries no concrete element (L18). **Since 0.7.3**, L19 (INFO): the first shot of a clip that opens a new scene, or the first clip in the file, names no position. It is the same test the shooting sheet uses for its "(to fill)" blocking line, so a file with no L13 / L19 leaves no blank there. **It does not check dialogue density, and you should not rewrite the drama to silence it.**
