# Install the TopAIDrama skills

Three skills: `topaidrama-script-import`, `topaidrama-source-script-prep`, `topaidrama-guide`. Each is a folder with a `SKILL.md`, and the agent loads it only when your request matches its description.

The commands below install the skills from the repository `https://github.com/topaidrama/topaidrama-skills`.

## 1. Let your agent do it

Paste this to your agent:

> Install the TopAIDrama skills from `https://github.com/topaidrama/topaidrama-skills`. Follow AGENTS.md in that repository. Then tell me what you installed.

The agent-facing steps are in [AGENTS.md](AGENTS.md).

## 2. Claude Code plugin

```text
/plugin marketplace add topaidrama/topaidrama-skills
/plugin install topaidrama@topaidrama
```

Update later with `/plugin marketplace update topaidrama`.

## 3. Installer script (Node.js 18+)

```bash
git clone https://github.com/topaidrama/topaidrama-skills topaidrama-skills
cd topaidrama-skills

node scripts/install.mjs                            # ~/.claude/skills (all projects)
node scripts/install.mjs --target claude-project    # ./.claude/skills (this project only)
node scripts/install.mjs --target <dir>             # another agent's skills directory
node scripts/install.mjs --skill topaidrama-guide   # only one skill
node scripts/install.mjs --dry-run                  # show what would be written
```

Pull a new version with `git pull` and run the installer again; it replaces the earlier copies of these three folders and nothing else.

## 4. Manual copy

Copy the folders under `skills/` into your agent's skills directory:

| Agent | Directory |
| --- | --- |
| Claude Code, all projects | `~/.claude/skills/` |
| Claude Code, one project | `<project>/.claude/skills/` |
| Another agent that reads `SKILL.md` folders | the directory its documentation names |

An agent with no skills support can still use them: paste a skill's `SKILL.md`, then the `references/` files it tells you to read for the step you are on (the import template is split by stage, so you paste only the parts you need).

## Which version is installed?

Every `SKILL.md` carries its release in the frontmatter (`metadata.version`). To compare an installation with a clone of this repository:

```bash
node scripts/install.mjs --status                           # ~/.claude/skills
node scripts/install.mjs --target <dir> --status            # another skills directory
```

It lists each skill with the installed version, the repository version, and whether they match. Without the repository, read the `version:` line in `<skills dir>/<skill>/SKILL.md`; the validator also prints its own: `node <skills dir>/topaidrama-script-import/scripts/validate-import.mjs --version` (skills version, and the TopAIDrama commit the import format came from).

## Check it worked

Start a new session and ask: "What is TopAIDrama?" The agent should mention the five-step pipeline and link to <https://topaidrama.com>. Or ask it to write a short story as a TopAIDrama import file; it should read the plan-and-models part of the import template first and ask which video model you will use.

## Requirements

- No runtime dependencies. Node.js 18+ only for `scripts/install.mjs` and `scripts/check.mjs`.
- A TopAIDrama account (<https://topaidrama.com>) to import the files the skills produce.
