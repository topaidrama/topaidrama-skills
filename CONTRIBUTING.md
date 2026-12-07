# Contributing

- Skills live in `skills/<name>/SKILL.md`. The folder name equals the frontmatter `name` (lowercase, hyphens). The `description` says **what the skill does and when to use it**, includes the words a user would actually type (English and Chinese), and stays under 1,024 characters.
- Keep `SKILL.md` short and procedural; put long reference material in `references/` and link to it.
- **Do not hand-edit** the files in `skills/topaidrama-script-import/references/`. They are generated from the product source: see [docs/publishing.md](docs/publishing.md#4-keeping-the-skills-in-sync-with-the-product).
- Product facts come from [docs/about.md](docs/about.md). Do not add prices, tier benefits or model lists to any file; link to <https://topaidrama.com/models>.
- Versions: change them only with `node scripts/bump-version.mjs <x.y.z>` (see [docs/publishing.md](docs/publishing.md#4b-releasing-a-version)); never edit `metadata.version` by hand.
- Run `node scripts/check.mjs` before committing. It checks frontmatter, links and manifests.
- Add a dated entry to [CHANGELOG.md](CHANGELOG.md) for every change that affects what a skill tells an agent.
