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

## What you fill in (per clip)

The script cannot know these, so they are marked "(to fill)":

> A "(to fill)" on the Blocking line means the first shot names no position — lint rules L13 (same-scene continuation) and L19 (a new scene, or the first clip in the file) report the same test. **Fix the first shot, not only the sheet**: the sheet is never imported, so the model never sees it.

- **Blocking**: who is on which side of the frame, facing which way, how far apart. Example: Shen Yanqiu under the eave at frame left facing right; Old Zhou half a step inside the door facing left; one and a half steps apart. Keep it consistent with the sides written in `Visual`; do not invent a second layout.
- **Camera side / fixed visible anchor**: which side of the axis the camera sits on, and one or two objects always in view (the bell above the lintel, the threshold stone), as coordinates for continuing and regenerating.
- **Prohibitions**: what must not appear in this clip's picture or sound (subtitles, watermarks, modern elements, stray background music). Only what is relevant to this clip, not a generic list.

**No blanks at hand-over:** run `node scripts/make-shooting-sheet.mjs --check <sheet>`; it exits 1 while any "(to fill)" remains, and you hand the sheet over only at exit 0 (unless the user asked for a skeleton to fill themselves, and then say so plainly). Regenerating never overwrites an existing sheet without `--force`, so what is filled is not lost.

Afterwards check the blocking against the `Visual` lines and against the neighbouring clips of the same scene. On a contradiction the import file wins; edit the sheet.

## Deliberately not provided

- **Image-prompt books (four-panel character sheets, five-panel scene boards, prop sheets) and image-number wiring tables.** Those exist for users who attach images to a video model by hand. In TopAIDrama the platform generates the look images and three-views and attaches reference images by name; there is no manual wiring step, so nobody would use them. The useful part of a wiring table (which images each clip gets, which cannot be attached) is already the "Reference images (estimate)" block of the sheet.
- **Voice tone and timbre tags**: the importer's speaker slot only takes a character name; voice goes into the character's "Voice prompt" and "Voice style".
