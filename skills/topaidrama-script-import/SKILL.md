---
name: topaidrama-script-import
description: Write a complete AI drama script (project info, characters, locations, props, episodes, clips and shot-by-shot storyboard) in the exact structured format that TopAIDrama's "Import script" page parses, so it imports without spending diamonds and goes straight to images and video. Use when the user wants to turn a story idea or an existing story into a TopAIDrama import file, or mentions TopAIDrama script import, structured import, TopAIDrama 导入剧本, 剧本+分镜导入, 结构化导入, 一步到分镜. Do not use for general script writing that is not meant for TopAIDrama's importer.
metadata:
  version: "0.8.2"
---

# TopAIDrama script import (script + storyboard in one file)

TopAIDrama is an AI anime video generator for whole series (https://topaidrama.com). Its **Import script** page parses one structured Markdown/text file and builds the project directly: characters, locations, props, episodes, and — in this "B" version — the **clips and shots** too. The platform does no further storyboard splitting; it generates images and video from the shots you wrote. Importing a script this way costs no diamonds.

The parser is strict about structure (headings, field names, references, shot timing) and tolerant only about field-name aliases. **A file that breaks the format is sent back with line numbers**, so follow the spec exactly.

## The spec, read in stages

The authoritative spec is the product's own import prompt, shipped verbatim but **split on its own top-level headings** into files, so you read each part when you reach the step that needs it instead of loading all of it up front. Nothing is reworded or dropped (the export asserts that). Use the folder for the language you will write in: `references/zh/` or `references/en/`.

| Read it… | File (in `references/<lang>/`) | Holds | Size (zh / en characters) |
| --- | --- | --- | --- |
| Step 1, before asking anything | `01-plan-and-models.md` | What to confirm with the user; the video-model table (clip length, native audio, reference-image limit) | 3.9k / 8.5k |
| Step 2, before writing the assets | `02-format-and-fields.md` | Output format (headings, field names) and the field and writing rules | 6.1k / 16.4k |
| Step 3, before the first episode | `03-clips-and-shots.md`, `04-hooks-and-cinematic.md` | Clip and shot rules and vocabulary; hooks, pacing, cinematic language | 9.1k / 28.1k |
| Only if it applies | `optional-opening-beats.md` | Episode-1 four beats for time-travel / rebirth / system / isekai stories | 2.2k / 6.4k |
| | `optional-techniques.md` | Comedy storyboard and war / martial-arts techniques. **Also required before writing any fight shot**: the clip-and-shot rules cite it (fight-shot vocabulary) | 3.5k / 11.4k |
| | `optional-sequel.md` | Only when the user attached a previous-season pack | 1.2k / 3.3k |
| Only when the user asks for self-check rounds, or the validator reports something you cannot resolve | `handoff-and-selfcheck.md` | Delivery rules and the full self-check list | 4.5k / 13.6k |

Required reading for a normal job is the first four rows: about **19k characters in Chinese, 53k in English**, and no more than about 10k / 25k of that before the first asset is written. The three `optional-` files are read only when their condition holds, not "just in case". **Every part starts with a generated part map** saying which chapters it holds, which part holds each other chapter, and which of those this part cites. **A citation overrides "optional"**: when a rule you are following says "see 二之三 B" (or any chapter in another part), open that part and read the cited chapter before applying the rule, even if you had decided the story did not need it. In practice: any fight scene means reading `optional-techniques.md`; an episode 1 of a time-travel / rebirth / system story means `optional-opening-beats.md`.

**Picture-quality layer (hand-written, not part of the product template).** Before the first episode, also read `guides/picture-quality.zh.md` or `guides/picture-quality.en.md` (about 2k characters in Chinese). It says which text the platform really uses for the scene image and the video, and how to spend the free-text cells (scene description, shot visual) and the camera field so the footage is better: key light written once per scene and in both languages, a layered 35 to 55 character shot visual, deliberate camera moves, self-contained clip openings, and (§4.11) the **dense-beat fight tier**: when the source already carries a shot-by-shot timeline and the model's minimum shot length is 2 s, one beat becomes one 2–3 s shot instead of being squeezed into 5–7 long ones. **On format (field names, references, durations, vocabulary) the template and the validator win; the guide only adds where the template leaves room.**

Other files:

- A complete sample that parses with zero errors → `references/import-sample.zh.md` / `references/import-sample.en.md` (it shows the **format** only: its shot lengths are nearly uniform, its shot text is short, most shots are static and its scenes state no key light, so `lint-import.mjs` rightly flags it; for pacing and picture quality follow the template's pacing rules and `guides/`, not the sample). Read it only if the format is still unclear after step 2.
- Parser defaults → [references/import-limits.json](references/import-limits.json) (see "Output" for how to read it).


The template is written as a prompt for a chat model, so it talks to "me" and describes a question-and-answer round. You are an agent with a file system, so adapt only the **interaction**, never the **format rules**:

| The template says | You do |
| --- | --- |
| Ask about story / episode length / seasons / episode count, then image model and video model, **in one message** | Ask the user once, in one message, for whatever they have not already stated. Never invent these. If they say "you decide", decide and state your choice in the file's project info. |
| Deliver the script in the reply, in batches over 8 episodes | Write the script to a file on disk (see "Output") and append batches to it. The final file must be complete. |
| Offer a self-check after delivery | Run the structural self-check yourself before handing over (see "Before you hand it over"). |

Everything else in the template (field names, heading levels, clip and shot rules, the controlled shot vocabulary, hook and pacing rules, content limits) applies unchanged.

## Workflow

1. **Collect the plan.** (Read `01-plan-and-models.md` first.) Four facts about the story (story, per-episode length, one season or several, episodes per season) plus the **video model** the user will generate with (the template's table lists MiniMax H3, Seedance 2.5, Seedance 2.0 and Seedance 2.0 Fast; clip duration, native audio and reference-image limits come from the chosen model's row in that table) and whether the image model prefers English prompts (decides the optional English lines). Ask once; skip anything already answered.
2. **Write the assets first.** (Read `02-format-and-fields.md` first.) English template: `## Project`, `## Characters`, `## Scenes`, `## Props`, `## Skills`; Chinese template: 项目信息 / 角色 / 场景 / 道具 / 招式. Then `## Episodes` (剧集) after all assets. Names must be consistent everywhere; a name used in an episode but not defined above is a reference error. **If the source or the user says anything about rendering, imaging, frame rate or prohibitions** (hyper-real CG, path tracing, PBR, 24fps, slow-motion on key hits, "no plastic look / overexposure"), put it in the project info's optional `Render look:` / `质感：` and `Avoid:` / `禁止：` lines (`guides/picture-quality` §4.12); the style label alone cannot carry it, and anything left out falls back to the art style's default look.
3. **Source with a timeline? Map the beats first.** When the user's story already has a shot-by-shot timeline ("S01 0–2 s …"), do not summarise it: list the beats (number, seconds, share, one key action), write the shots one beat each where the model allows it (`guides/picture-quality` §4.11), and run `node scripts/beat-map.mjs <source> <import file>` before hand-over. A merged or dropped beat is allowed only if you name it in the hand-over message.
4. **Write the episodes in batches of 3–4.** (Read `03-clips-and-shots.md` and `04-hooks-and-cinematic.md` before the first batch, `guides/picture-quality.<lang>.md`, and any `optional-` file whose condition applies.) Per episode: full body text first, then the `#### Clip N` blocks with timed shots. Do not repeat assets and do not restate earlier episodes. Keep clip granularity identical across batches (same clip length range, same shot cap, same fields).
5. **Validate, self-check, then hand over** (below).
6. **Tell the user the next step**: open TopAIDrama → create a project → **Import script** → upload or paste the file. The page reports any problem with line numbers.

## Output

- Save as `<title>.topaidrama-import.md` in the user's working directory (UTF-8). One file, whole season.
- The file contains only the script. No preface, no summary, no code fences around it, no `#` lines inside episode body text.
- `references/import-limits.json` holds the **parser's defaults**, not the final rules. Where it conflicts with the template's video-model table, the table wins: the parser's 15-second clip ceiling is a conservative default, the real ceiling is the chosen model's row (Seedance 2.5 allows up to 30 s, so do not cut it down to 15), `clipReferenceLimit: 0` means "not checked here" (the model's reference-image limit still applies), and the native-audio flag follows the model. Other limits in it that do apply: a shot's visual line at most 60 characters (the validator only warns above 120; the 60 is a writing limit, and the dense-beat fight tier in `guides/picture-quality` §4.11 uses 70–110), an episode body at most 15,000 characters (the template recommends 600–1,500 and the importer warns outside roughly 200–6,000), at most 200 characters (roles) and 500 episodes per import. If the story needs more, split it into seasons and say so.

## Before you hand it over

**First, run the validator.** It is the product's own import parser, bundled into one file with no dependencies (needs Node.js 18+), so a pass means the importer's format check passes:

```bash
node scripts/validate-import.mjs <file>          # path relative to this skill's folder
node scripts/validate-import.mjs <file> --json   # machine-readable
```

- Exit code 1 = errors the importer would reject, each with a line number and how to fix it. Fix them all and re-run until it exits 0.
- Read the warnings: the importer accepts the file but they usually point at real mistakes (an ignored line, an unknown field). **Every warning is either fixed or named in the hand-over message** ("validate: N warning left: <why>", or "validate: no warnings"). An unknown-field warning means that line did not reach the model: move its content into the visual, or drop it.
- "Advisory" lines (for example every shot in an episode being the same length) are not enforced by the importer; act on them as taste.
- Fill in the **video model** line in the project info (`Video model:` / `视频模型：`). The validator takes the clip-length and reference-image limits from the model declared there; with no declaration it falls back to the conservative 15-second default and does not check reference images.
- No Node.js? Say so, and do the manual checks below instead.

**Then run the picture-quality advice.** It is separate from the validator and never blocks an import (exit code 0 unless `--strict`); it reads what decides how the footage will look:

```bash
node scripts/lint-import.mjs <file> --gate   # add --lang en|zh for the message language, --json for machine-readable
```

It reports: shot visuals that are too thin to carry a background and light (L01), moving close-ups (L02), too many static shots per clip and per file (L03), identical shot lengths in a clip (L04), another scene's name or floor material inside a clip (L05), scenes whose description gives no key light, or whose English description lacks it (L06), scene and prop summaries whose first 28 characters are story notes instead of looks (L08, they become the video's "keep…" line), one camera move used too often or three times in a row (L09), a declared prop that no shot names so it gets no reference image (L07). Four more look at the levers a draft leaves unspent, and all four are INFO: a close-up share outside 25–40% read per clip (L10), an eye-level share above 65% (L11 — angle is the one field with six values and a default), a speaking shot with no body or face to perform with (L12), and a clip that continues the previous clip's scene without re-stating blocking in its first shot (L13 — clips are independent, no tail-frame hand-off, so the model re-blocks and people jump between clips). **Since 0.5.2** L10 is read per clip, not per file, and from both ends: a clip below 25% or above 40% is flagged (a clip is one generated video, so its own share is what the audience feels; too many close-ups makes faces cheap). Two more rules read the visual field as a budget: L14 fires when the average visual leaves more than a fifth of the 60-character budget unused (the fix is the four-beat line — action + light + sound + one concrete object, not adjectives), and L15 fires when fewer than 30% of shots name a sound (this model generates audio natively, so an unmentioned sound is a silent shot). **Since 0.7.0**, three more INFO rules: L16 fires when a clip has three or more attack or parry shots and fewer than 60% say who takes the blow (the receiving body part and what it does — "wrist pressed down, grip tightening", not "steps back half a pace"), L17 lists abstract expression labels a video model cannot render ("complex look", "calm face"; write an eyelid, a gaze, a jaw instead), and L18 fires when adjacent clips in one scene share no concrete element across the seam (same object, shape, sound or continued movement — each clip is generated on its own, so a first shot that starts from nothing can only hard-cut). **Since 0.7.4**, L20 (INFO): the same character is written facing left in one shot and right in another of the same clip with no turn between (body facing only, "facing right"; eye-lines move on purpose and are never compared). **Since 0.7.5**, L21 (INFO): a line whose speaker the shot's visual never names — the model sees no mouth, so it invents one or lip-syncs what is in frame (内心 / 旁白 / VO exempt; a deliberate phone or speaker voice-over is settled by writing "voice only, no face in frame" into that visual). **Since 0.7.6**, L22 (INFO): a clip with 5+ shots. One clip is one generation, so one bad cut re-runs all of them; split to 2–3 shots per clip where the scene allows (a single long take or one unbroken fight is exempt in spirit, just ignore the note; a dense-beat clip of 8+ shots averaging 3.5 s or less is exempt automatically). **Since 0.7.3**, L19 (INFO): the first shot of a clip that opens a new scene, or of the first clip in the file, names no position — the same test the shooting sheet uses for its "(to fill)" blocking line. Tone of a line has no field and the line must match the body text, so write it into the speaker's visual. `guides/picture-quality` §4.6–4.7, §4.9 (axis and facing for two-person shots, where the camera reason and the prohibitions go) and §5 have the wording. **Hand-over rule:** the ■ items (a close-up that moves, a prop declared but never named) are must-fix: with `--gate` the exit code is 1 while any remain, and you do not hand the file over until it exits 0. Fix the ▲ items that are real; ignore one only when you can say why, and say it: end your hand-over message with one line, "lint: N advisory left: <reasons>", or "lint: nothing left". L10 and L11 are shares, not quotas: spend them where the story already wants to go close or off-axis, never by converting a narrative shot to silence a counter. It deliberately does not judge dialogue density.

**If the source had a shot-by-shot timeline, also run the beat map** (never blocks; `--strict` makes merged beats exit 1): `node scripts/beat-map.mjs <source file> <import file>`. It lists each source beat against the shot that covers it and reports fewer shots than beats, beats merged into one shot, and a beat whose share of the running time moved by more than 8 points. Fix what is unintended; name what is deliberate in the hand-over message ("beats 4 and 5 became shot 4 because …"). It reads only time ranges written with an s / sec / 秒 unit (or mm:ss), and says so when it finds none.

The validator does not judge story, taste or dialogue sourcing beyond what the parser checks. Then run round 1 of the template's self-check yourself for what remains (the checks that make the importer reject the file):

- every name in an episode, clip or skill `User` field exists in the matching section, character for character; optional fields with no content are omitted, never written as "none";
- only the field names the template lists; every character has an appearance, every scene/prop/skill a description; episode numbers run 1..N without gaps or repeats; every episode has a body;
- each clip has one scene that matches the Scenes section (a shot may add its own "Scene:" line where the scene changes; every name must match); shots are numbered from 1; the first shot starts at 0 s and each shot starts where the previous ended; the clip's total length is within the chosen model's single-task limit; characters + location + props in a clip stay within the reference-image limit;
- every shot's line appears verbatim in the episode body; at most one speaker and one line per shot; each shot lasts at least `max(the model's minimum shot length, ceil(chars / 4))` seconds for Chinese lines (minimum shot length: 4 s for MiniMax H3, 2 s for Seedance 2.5; see the template's table and, for English, its own rule);
- shot size, angle and camera movement use only words from the template's vocabulary.

Later self-check rounds (consistency, taste) are for when the user asks for them.

## Optional: a shooting sheet

Only when the user asks for a "shooting sheet" / "director pack" (or after handing over, offer it in one line). Read `guides/shooting-sheet.<lang>.md`, then:

```bash
node scripts/make-shooting-sheet.mjs <file>     # writes <title>-shooting-sheet.md (zh: <剧名>-拍摄单.md) next to the import file
```

The script derives the scene key light, the reference images each clip will probably get (with what is dropped or never named), each clip's opening and closing shot, and — drafted from the file, not invented — the blocking (the positions the clip's first shot actually names, plus any declared character it does not place), the camera side / fixed anchor (the scene description's own `方位：` / `positions:` clause, else "along the first shot's axis"), the axis (the two characters of the first shared shot) and each one's written facing, and a prohibition block built from the clip's era and declared props (**not** one fixed sentence: "no modern objects" is written only for period stories). One line is always blank, **the camera reason** (why the moving shots move, or why the clip holds still; it cannot be derived and never reaches the model). Since 0.7.5 a second blank follows it in every clip block: **the compiled prompt**, pasted back from the product clip page before you generate. That paste is the only evidence of what the model actually receives — whether the camera move and the prohibitions survived the compiler — and no local script can produce it; the sheet's reference images stay an estimate for the same reason. A clip with 5+ shots or 25+ seconds also prints its **re-run price** (one generation, every cut re-run together; split to <=3 shots per clip to shrink it). A character the file marks 不出镜 / 只出声 gets no reference-image slot; the sheet names it as skipped. Check the drafts, correct what is wrong, and fill only what is still blank: a `（待填）` appears exactly where the file gives nothing to derive, usually a first shot with no position — which L13 flags first, so fix the shot rather than the sheet. **Do not hand the sheet over with blanks:** run `node scripts/make-shooting-sheet.mjs --check <sheet>`; it exits 1 while any "(to fill)" remains (the sheet path is the argument after `--check` — an import path written in front is ignored, never checked as if it were the sheet), and you hand it over only at exit 0 (or after telling the user plainly that it is a skeleton they asked to fill themselves). Regenerating never overwrites an existing sheet unless `--force`, so filled blanks are not lost. The sheet is never imported. Image-prompt books and image-number wiring tables are deliberately not offered: the platform generates and attaches reference images by name.

## Don't

- Don't write a different structure "because it reads better". The parser is not an LLM.
- Don't pad with hand-held props, expressions or backgrounds inside a character's appearance line (see template rule on appearance).
- Don't promise anything about pricing, model availability or product features beyond what the template states. For current prices and models send the user to https://topaidrama.com/models.
