# Publishing and product integration plan

The repository is built locally first. This file lists what remains before it is public, and the product-side change that lets TopAIDrama users hand the skills to their own agent.

## 1. Before the remote exists

Nothing here needs a remote. Install from a local clone:

```bash
node scripts/install.mjs --dry-run
node scripts/install.mjs
```

## 2. When the remote is created

1. Create the repository (suggested name `topaidrama-skills`). Public.
2. Replace the two placeholders everywhere:
   - `<REPO_URL>`: full URL, e.g. `https://github.com/<owner>/topaidrama-skills`
   - `<owner>`: account or organisation, used by `/plugin marketplace add <owner>/topaidrama-skills`

   Find them with: `grep -rn "<REPO_URL>\|<owner>" --include=*.md --include=*.txt --include=*.json .`
3. Add the `repository` field to `.claude-plugin/plugin.json`.
4. Set About, website and topics from [seo.md](seo.md).
5. Commit, tag `v0.1.0`, publish a release with the CHANGELOG text.
6. On a clean machine, try both install routes (plugin and `node scripts/install.mjs`) and the "ask your agent" prompt. Only then link it from the site.
7. Add the remote links on the site (section 3).

## 3. Product-side integration (not done yet)

Goal: on TopAIDrama's **Import script** page, next to the existing "copy the prompt template" block, offer a second path: *"Use an AI agent? Let it install the TopAIDrama skills."* with a one-click copy of an instruction to paste into Claude Code or a similar agent.

Where, in the product repository:

| What | File |
| --- | --- |
| Desktop block | `src/components/script-import/ScriptImportTemplateSection.tsx`: a collapsible section under the template card, same visual language as the existing sample block |
| Mobile block | `src/components/script-import/ScriptImportMobile.tsx` |
| Copy handler | already available as `onCopy` from the wizard; reuse it, do not add a second clipboard path |
| Text | `messages/{zh,en,zh-TW,ja,ko}/scriptImport.json`, new keys under `agentSkills.*` (title, desc, copyPrompt, copied, link). Keep zh and en identical in meaning |
| The repository URL | one constant in a small pure module (for example `src/lib/script-import/agent-skills.ts`) so the page, `llms.txt` and any docs link share one source |
| Product `llms.txt` | `src/lib/seo/llms.ts` / `src/app/llms.txt/route.ts`: add a "For agents" link to this repository |

Suggested copy (English):

- Title: "Prefer to let an AI agent do it?"
- Body: "If you use Claude Code or another agent that supports skills, give it this instruction. It installs the TopAIDrama skills, writes your story in the import format, and saves a file you can upload here."
- Copied text: `Install the TopAIDrama skills from <REPO_URL>, then use topaidrama-script-import to turn my story into a TopAIDrama import file.`

Product rules that apply (from the product repo's `CLAUDE.md` / `core.md`): `[locale]` pages use `@/i18n/navigation`; no native `alert`; zh/en copy written together; disabled states carry a reason. Do the change in the product repo as its own commit, with its own CHANGELOG entry.

This is deliberately not wired up yet: the link must point at a real, public repository.

## 4. Keeping the skills in sync with the product

`skills/topaidrama-script-import/references/` is generated from the product source by [tools/export-from-product.ts](../tools/export-from-product.ts). When any of these change in the product, re-export and release:

- `src/lib/script-import/template-text.ts`, `template-text-clips.ts`, `template-sample-clips.ts`
- `src/lib/script-import/limits.ts`, `format-spec.ts`, `validate.ts`, `clip-*.ts`, `declared-*.ts`, `video-model-table.ts` (all feed the validator)
- `src/lib/source-script/segment*.ts`, `limits.ts` (the numbers quoted in `topaidrama-source-script-prep`, which are written by hand and must be re-read)

```bash
cd <product-repo>
npx tsx <path-to>/topaidrama-skills/tools/export-from-product.ts
cd <path-to>/topaidrama-skills && node scripts/check.mjs
```

Generated files carry the product commit they came from (first line of the templates, `references/SOURCE.txt`, header of `scripts/validate-import.mjs`). The samples are deliberately header-free so they stay valid import files.

The export also rebuilds the validator `skills/topaidrama-script-import/scripts/validate-import.mjs` from the product's real parser, so it needs the product's `esbuild` (already a dependency there). The validator uses the product's built-in video-model table; limits an administrator changed in the product's database are not visible to it, so the server can still be stricter or looser on clip length for those models.

## 4b. Releasing a version

1. Decide the number and add a `## x.y.z (date)` section to [CHANGELOG.md](../CHANGELOG.md).
2. `node scripts/bump-version.mjs x.y.z`: sets `.claude-plugin/plugin.json` and every `SKILL.md` (`metadata.version`).
3. Re-run the export (section 4): it rebuilds the validator with the new number and the product commit.
4. `node scripts/check.mjs`: fails if any version disagrees or the changelog heading is missing.
5. Commit, tag `vx.y.z`.

## 5. Decisions still open

- **Licence of the generated templates.** The repository is MIT. The import templates are the product's own prompt text; confirm the owner is happy for them to be MIT-licensed, or move them to a different licence file.
- **Plugin owner and repository name** in the manifests are placeholders until the remote exists.
- **Whether to publish an English-only or bilingual set of skill descriptions.** Descriptions currently include Chinese trigger words so agents match Chinese requests.
