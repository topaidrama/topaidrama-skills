# Shooting sheet (optional, a second file beside the import file)

> Make it only when the user asks for a "shooting sheet" or "director pack", or offer it in one line after handing over the import file. **The sheet is never imported**; the import file stays the only thing to upload.

## Why it exists

The importer silently ignores fields it does not know, so blocking, camera side, prohibitions and clip-to-clip continuity cannot live in the import file. They are still useful when someone edits one clip's video prompt by hand, regenerates, or takes the project over. The sheet is where they live.

## How to produce it

```bash
node scripts/make-shooting-sheet.mjs <import-file>            # writes <title>-shooting-sheet.md
node scripts/make-shooting-sheet.mjs <import-file> --stdout   # print only
```

The script **derives** the following from the import file; do not copy it by hand, it would drift:

- **Scene key light**: the key-light sentence copied verbatim from the scene description. If none is found, the scene description lacks a key light: fix that first (lint L06).
- **Reference images (estimate)**: which images each clip gets, in which order (characters, scene, props), the "keep…" line each becomes, what is dropped over the limit, and declared characters and props that no visual names. On the test files the order matched the product's real compile clip by clip, but it remains an estimate: the product's clip page is authoritative, and it also depends on whether a character already has its look image.
- **Opening / closing**: size, camera and visual of the first and last shot. For adjacent clips in the same scene it shows the previous clip's last shot, to remind you that the opening must match it (clips are independent, no tail-frame hand-off).
- **Camera sequence**, dialogue count, duration.
- **Shot design table** (0.7.6, one per clip, one row per shot): size / angle / move, plus a **lens reference** read off the size (close-up 85mm, medium close-up 50–85mm, medium 35–50mm, wide 28–35mm, long 24mm) and a **motive draft** read off the move (push = close in on feeling or information, pull = reveal the room or isolate a person, static = hold and let the face and the line speak). **For the person designing the shots only**: a reason field is dropped on import, so the model never sees it; the **focal length** reaches the prompt only when the file gives that shot a `Focal length:` line (0.8.0), and that cell then shows what you wrote. To make the model follow, write an **effect** ("shallow depth of field", "compressed background") into that shot's visual, and do not put millimetres into the camera field (tried in 0.7.3: the whole move is dropped). The table adds no "(to fill)"; the camera reason stays one line per clip.
- **Axis / screen direction** (0.7.4, only for a clip where two characters share a shot): the axis is the two characters of the first shot that holds both; the direction is read from the "facing…" and "looks…" words in the visuals. If no facing is written the line says so, and the fix is in the first shot's visual, not on the sheet (picture-quality §4.9; lint L20 reports contradictions).
- **Prohibitions**: no longer one fixed sentence. "No modern objects" is written only when the characters' Era is ancient (or none is given and the genre is period / xianxia / wuxia / palace); modern or future clips do not get it. Each declared prop gets a "no duplicated X". The basis is printed at the end of the line, so a wrong guess is visible.

## What you fill in (per clip)

What the script cannot know is marked "(to fill)":

> A "(to fill)" on the Blocking line means the first shot names no position — lint rules L13 (same-scene continuation) and L19 (a new scene, or the first clip in the file) report the same test. **Fix the first shot, not only the sheet**: the sheet is never imported, so the model never sees it.

- **Camera reason** (0.7.4, one line per clip, required): why the moving shots move, or why the whole clip holds still. A move you cannot give a reason for should probably be static. It is for people only: it is not imported and not in the video prompt (writing `| reason` after the camera value drops the whole move).
- **Blocking**: who is on which side of the frame, facing which way, how far apart. Example: Shen Yanqiu under the eave at frame left facing right; Old Zhou half a step inside the door facing left; one and a half steps apart. Keep it consistent with the sides written in `Visual`; do not invent a second layout.
- **Camera side / fixed visible anchor**: which side of the axis the camera sits on, and one or two objects always in view (the bell above the lintel, the threshold stone), as coordinates for continuing and regenerating.
- **Prohibitions**: the script drafts them from the era and the declared props; check them and add what is unique to this clip (a person who must not appear, stray background music). Only what is relevant to this clip, not a generic list. For the model to actually see one, write it as a positive sentence in the visual (picture-quality §4.9).

**No blanks at hand-over:** run `node scripts/make-shooting-sheet.mjs --check <sheet>`; it exits 1 while any "(to fill)" remains, and you hand the sheet over only at exit 0 (unless the user asked for a skeleton to fill themselves, and then say so plainly). Regenerating never overwrites an existing sheet without `--force`, so what is filled is not lost.

Afterwards check the blocking against the `Visual` lines and against the neighbouring clips of the same scene. On a contradiction the import file wins; edit the sheet.

## Deliberately not provided

- **Image-prompt books (four-panel character sheets, five-panel scene boards, prop sheets) and image-number wiring tables.** Those exist for users who attach images to a video model by hand. In TopAIDrama the platform generates the look images and three-views and attaches reference images by name; there is no manual wiring step, so nobody would use them. The useful part of a wiring table (which images each clip gets, which cannot be attached) is already the "Reference images (estimate)" block of the sheet.
- **Voice tone and timbre tags**: the importer's speaker slot only takes a character name; voice goes into the character's "Voice prompt" and "Voice style".
