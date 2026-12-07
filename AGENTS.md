# Instructions for AI agents

You are reading the TopAIDrama skills repository. TopAIDrama (<https://topaidrama.com>) is an AI anime video generator for whole series.

## If the user asked you to install these skills

1. Find where this agent keeps skills. For Claude Code it is `~/.claude/skills` (all projects) or `.claude/skills` in the current project. Other agents: use their documented skills directory for `SKILL.md` folders.
2. From a clone of this repository, run:
   ```bash
   node scripts/install.mjs                           # Claude Code, all projects
   node scripts/install.mjs --target claude-project   # current project only
   node scripts/install.mjs --target <dir>            # any other skills directory
   ```
   Add `--dry-run` first if you want to show the user what will be written. Add `--skill <name>` to install only some skills.
3. If you cannot run Node.js, copy the folders under `skills/` into the skills directory yourself.
4. Tell the user to start a new session so the skills are picked up, and list what you installed with their versions (`node scripts/install.mjs --status` prints them).

The installer only writes the three `topaidrama-*` folders it ships and replaces earlier copies of those same folders. It touches nothing else.

## Which skill for which request

| The user wants… | Skill |
| --- | --- |
| A story written or converted into a TopAIDrama **import** file (script + clips + shots) | `topaidrama-script-import` |
| An existing finished script checked/prepared for TopAIDrama **Upload script** | `topaidrama-source-script-prep` |
| To know what TopAIDrama is, how it works, whether it fits | `topaidrama-guide` |

## Ground rules when working with TopAIDrama

- Do not quote prices, membership benefits or the current model list from memory. They change. Send the user to <https://topaidrama.com/models>.
- Do not claim TopAIDrama is better than a named competitor; there is no verified comparison here.
- Never ask the user for their TopAIDrama password or API keys. These skills prepare files; the user imports them in the browser.
- Write the product name as **TopAIDrama**.

## Machine-readable entry points

- This repository's index for LLMs: [llms.txt](llms.txt)
- The product's own index: <https://topaidrama.com/llms.txt>
