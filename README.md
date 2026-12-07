# TopAIDrama Skills: agent skills for the AI anime video generator

[简体中文](README.zh-CN.md) · [Website](https://topaidrama.com) · [Install](INSTALL.md) · [For agents](AGENTS.md)

**TopAIDrama** is an AI anime video generator for creators who want a whole series, not a single clip. Describe a story idea and an AI agent carries it through script, storyboard, images, video and final cut on one platform: <https://topaidrama.com>.

This repository holds the **agent skills** that let an LLM agent (Claude Code, or any agent that reads `SKILL.md` folders) work with TopAIDrama: write a script in the exact format TopAIDrama's importer parses, prepare a finished script for upload, and answer product questions accurately. It also keeps the public product facts and the SEO / GEO notes for the project.

## Skills

| Skill | Use it when | What the agent does |
| --- | --- | --- |
| [`topaidrama-script-import`](skills/topaidrama-script-import/SKILL.md) | You want a story turned into a ready-to-generate script **with clips and shot-by-shot storyboard** | Writes one file in the platform's strict structured format, self-checks the rules that make the importer reject a file, and tells you how to import it (no diamonds spent on importing) |
| [`topaidrama-source-script-prep`](skills/topaidrama-source-script-prep/SKILL.md) | You already have a finished script, novel chapters or a screenplay and want it filmed as written | Fixes episode headings, length and file format so **Upload script** splits it into the right episodes, without touching the story |
| [`topaidrama-guide`](skills/topaidrama-guide/SKILL.md) | You (or your users) ask what TopAIDrama is, how its workflow, assets, models and billing work | Answers from verified facts, avoids quoting prices from memory, links to the live pages |

The import template inside `topaidrama-script-import` is generated from the TopAIDrama product source, not hand-written, and the skill ships a **validator** (`scripts/validate-import.mjs`) that is the product's real import parser bundled into one dependency-free file: the agent checks its output the way the Import script page would, with line numbers, before handing it over (see [tools/export-from-product.ts](tools/export-from-product.ts)). Next to it sits a hand-written **picture-quality layer** (`guides/picture-quality.*.md`, which text the platform really uses for the scene image and the video, and how to spend it) an optional **shooting sheet** generator (`scripts/make-shooting-sheet.mjs`, a second file for people with the reference images each clip will get, scene light and clip openings/closings), and an advisory **lint** (`scripts/lint-import.mjs`): the validator tells you whether the importer accepts the file, the lint tells you whether the footage is likely to look flat.

## Install

Tell your agent:

> Install the TopAIDrama skills from `https://github.com/topaidrama/topaidrama-skills` and use them to turn my story into a TopAIDrama import file.

Or do it yourself, with Claude Code:

```text
/plugin marketplace add topaidrama/topaidrama-skills
/plugin install topaidrama@topaidrama
```

Or with Node.js, from a clone of this repository:

```bash
git clone https://github.com/topaidrama/topaidrama-skills topaidrama-skills
cd topaidrama-skills
node scripts/install.mjs            # copies the skills into ~/.claude/skills
```

Other agents, project-level installs and manual copy: see [INSTALL.md](INSTALL.md).

## How the pieces fit

```text
 idea only ───────────────► TopAIDrama home page (the Agent asks the questions)
 finished script ─────────► topaidrama-source-script-prep ─► Upload script
 idea / story to be shot ─► topaidrama-script-import ───────► Import script (script + shots, no diamonds)
 any question about it ───► topaidrama-guide
```

## About TopAIDrama

The pipeline has five steps: write a story or import a script; generate characters, locations and props; smart storyboard; video generation; edit into the final cut. Characters stay consistent through approved styling images, a shared project art style and assets reused across projects. The interface supports Simplified Chinese, Traditional Chinese, English, Japanese and Korean. Creators can publish finished works to a Theater where viewers preview some episodes free or unlock the whole work. More in [docs/about.md](docs/about.md).

## FAQ

**What is TopAIDrama?** An AI anime video generator for whole series: story idea to script, storyboard, images, video and final cut on one platform.

**What are agent skills?** Folders with a `SKILL.md` that teach an AI agent a specific task. The agent loads a skill only when the task matches its description.

**Do I need an account to use these skills?** The skills only help you prepare files and answer questions. Importing the result and generating video happens on <https://topaidrama.com>, which needs an account.

**Does importing a script cost diamonds?** No. Generating images and video spends diamonds according to the model used. For current prices see <https://topaidrama.com/models>.

**Which agents work?** Claude Code natively. Any agent that reads the `SKILL.md` folder format works by copying the folders to its skills directory; for agents without skills support, paste a skill's `SKILL.md` and its `references/` into the conversation.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Run `node scripts/check.mjs` before committing.

## License

[MIT](LICENSE). TopAIDrama is a product name of its respective owner.
