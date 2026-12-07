---
name: topaidrama-source-script-prep
description: Prepare an already-finished story or screenplay so it uploads cleanly to TopAIDrama's "Upload script" (原稿直拍) and splits into the right episodes. Checks and fixes episode headings, length, file format and front matter without changing the plot or dialogue. Use when the user has a finished script, novel chapters or screenplay and wants to film it as written on TopAIDrama, or mentions 上传剧本, 原稿直拍, 切集, 分集标题, source script, upload script.
metadata:
  version: "0.3.0"
---

# Prepare a finished script for TopAIDrama "Upload script"

TopAIDrama has two ways to bring an existing story in. This skill is for the lighter one:

| | **Upload script** (this skill) | **Import script** (structured) |
| --- | --- | --- |
| Input | Your finished text, as written | A file in the platform's strict structured format |
| What the platform does | Reads it, splits it into episodes, then its Agent aligns production settings with you; the script is filmed as written, with no plot or dialogue changes | Builds characters, scenes, props, episodes, clips and shots directly |
| Skill | `topaidrama-source-script-prep` | `topaidrama-script-import` |

If the user wants the AI to *write or restructure* the story into shots, use `topaidrama-script-import` instead.

## What the uploader accepts

- File types: `.txt`, `.md`, `.docx`. Old `.doc` and other formats are rejected; save as `.docx` or UTF-8 `.txt` first.
- Length: by default **500 to 100,000 characters, whitespace not counted**, file up to **5 MB**. An administrator can change these limits, so treat them as defaults and let the page's own message win.
- The text is read and split **in the browser first**; the user sees "N episodes detected" and any splitting notes before confirming.

## How episodes are split

The splitter looks for heading lines (short lines, 40 characters or fewer after decoration is stripped). Recognised headings:

- Episodes: `第3集`, `第三集`, `第 3 集：标题`, `Episode 3`, `Ep. 3`
- Chapters: `第3章` / `回` / `节` / `幕`, `Chapter 3`
- Scenes: `3-2` style numbering, `第3场`, and screenplay sluglines (`INT.` / `EXT.`)
- Chinese numerals and full-width digits are fine; brackets and bold around the heading are stripped.
- Lines like `第1集 完`, `未完待续`, `预告`, `The End`, `To be continued` are **not** treated as headings.

If it finds no headings it splits by length (about 3,000 characters per episode, a short tail is merged into the previous one) and warns. A short script (about 6,000 characters or less) is taken as a single episode.

## Workflow

1. **Read the file** and report: format, character count (without whitespace), detected headings.
2. **Fix only what blocks a clean split**, and say what you changed:
   - make episode headings consistent (one style, ascending numbers from 1, one heading per episode);
   - move a table of contents or episode outline out of the body, or leave it clearly separate — headings with almost no text under them are ignored as a contents list;
   - put cast lists and synopsis before episode 1 and keep it short (over about 3,000 characters of front matter triggers a warning, because it is not part of any episode);
   - if the file holds several seasons or parts with restarting numbers, tell the user the importer will number them in order of appearance.
3. **Never edit the story.** No rewriting dialogue, no trimming plot, no "improving" prose. If an episode looks too short (under about 180 characters) or too long (over about 6,000; over 12,000 is force-split), report it and let the user decide.
4. **Save the result** next to the original as `<name>.topaidrama.txt` (UTF-8) — never overwrite the original.
5. **Tell the user the next step**: TopAIDrama → new project → **Upload script**, confirm the detected episode count, then continue with the Agent. Replacing the script is only possible until episodes have been created from it.

## Don't

- Don't add the structured import format (`## Characters`, `#### Clip 1`, …) to an upload-script file; that belongs to the other path.
- Don't state prices or model availability; point to https://topaidrama.com/models.
