# Changelog

## 0.3.0 (2026-12-07)

- **Picture-quality layer for `topaidrama-script-import`.** A side-by-side test (same script, same 270 s) against a director-style skill showed ours reads as a clean format converter: shot visuals averaged 22 characters (the importer allows 60), 88% of shots were "static", and scene descriptions gave no light direction. Unknown fields (light, blocking, prohibitions) are silently ignored by the importer, so the fix is to spend the cells it does read. New hand-written guide `guides/picture-quality.zh.md` / `.en.md` (read before the first episode; the template and validator still win on format): key light stated once per scene and in the English description too, a scene-summary lighting phrase, 35 to 55 character layered shot visuals with light as a change only, deliberate camera moves, self-contained clip openings.
- **Findings from the product source that shaped the guide** (read 2026-12-07): scene description goes only into the scene reference image prompt (English preferred), not into the video prompt; the scene summary's leading clauses (at most 28 characters) become the video's "keep…" line; shot visuals go into the video prompt verbatim with no truncation; imported clips have no first/last-frame hand-off, so the earlier idea of "freeze the last shot" was dropped.
- **`scripts/lint-import.mjs`**: advisory picture-quality lint, zh and en files, `--json`, `--strict`. L01 thin shot visual (per clip, close-ups allowed to be shorter), L02 moving close-up, L03 too many static shots (per clip and per file), L04 identical shot lengths, L05 another scene's name or floor material inside a clip, L06 scene description without a key light (or an English description without it), L07 a declared prop that no shot names by its defined name (so the video gets no reference image for it). Exit code is 0 unless `--strict`. Deliberately not included: dialogue density, close-up quotas, shot-length caps, reference-image and verbatim-line checks (they either force rewrites of the story, contradict the template's 4 / 6 / 8 s shot tiers, or duplicate the importer).
- **Checked by compiling both versions locally** with the product's real parser, `planClip` and `compileClipPrompt` (pure functions, no cost): the scene summary's leading clauses really do become the video prompt's "keep…" line (the original produced "keep where the back door is, episode 1 opening"); a prop only gets a reference image when a shot's visual names it (one clip lost its zither that way, found by L07); speed prefixes such as "slow push" are accepted by the importer but stripped from the video prompt (slow push → push), so the guide says to put pace into the action instead.
- `tests/lint/` fixtures and `check.mjs` assertions: the bad files must trigger the expected rules, the good file nothing, and the lint must exit 0 without `--strict`.
- The bundled validator's version label was updated to 0.3.0 by hand; its parser code is unchanged (still built from product commit 505c73ff).

## 0.2.2 (2026-12-07)

- **Fixed a missed citation flag.** The part map of zh `01-plan-and-models` did not flag chapter 二之二 as cited, although its preamble says "see 「# 二之二、片段与分镜写法」". The exporter's citation regex required `「` directly followed by the chapter label and did not accept the heading-quoting form `「# label、…」`; it now does. It was the only such case, and the most important one (the link to the clips and shots part).
- **Part maps are now audited against the text.** `scripts/audit-part-maps.mjs` re-detects every citation with a separately written scanner and fails on any disagreement with the maps (182 part-chapter pairs, 47 citations, both languages); `check.mjs` runs it. The two hand-picked canaries stay, and now also cover 01 → 03.

## 0.2.1 (2026-12-07)

- **Part map on every part of the import template.** Splitting the template broke cross-references (a rule in `03-clips-and-shots` says "see 二之三 B", which now lives in `optional-techniques`). Each part now opens with a generated map: which chapters it holds, which part holds every other chapter and when it is read, and which of those chapters this part actually cites (detected from the text, prefix-safe). It also states that a citation overrides "optional": any fight shot means reading the war / martial-arts chapter first. `SKILL.md` repeats the rule, and the optional-techniques condition now reads "comedy, or any fight / war / martial-arts shot".
- `check.mjs` fails when a part has no map, or when the clips part stops flagging `optional-techniques.md` as cited (so a broken detector cannot ship silently).

## 0.2.0 (2026-12-07)

- **Smaller reads.** The import template is no longer one 29k-character (zh) / 87k (en) file. It is split on its own top-level headings into eight parts per language (`references/zh/`, `references/en/`); the skill reads them by stage. A normal job reads about 19k characters in Chinese (was 30.6k) and about 10k before the first asset is written; comedy / martial techniques, the opening-beats module, the sequel pack and the self-check list are read only when needed. Nothing is reworded or dropped; the export asserts the split is a partition of the original lines.
- **Versions.** Every SKILL.md carries `metadata.version`, equal to `.claude-plugin/plugin.json`. `node scripts/bump-version.mjs <x.y.z>` sets all of them; `node scripts/check.mjs` fails on a mismatch; `node scripts/install.mjs --status` shows installed vs repository version per skill; `validate-import.mjs --version` prints the skills version and the product commit the import format came from.
- Narrower trigger descriptions for `topaidrama-guide` and `topaidrama-script-import`; `import-limits.json` is documented as parser defaults (the video-model table wins).
- Standalone validator `skills/topaidrama-script-import/scripts/validate-import.mjs`: the product's real import parser (`parseScriptImportWithDeclaredModel`) plus its issue messages bundled by esbuild; line-numbered errors in zh/en, `--json`, exit code, plus a pacing advisory. Source: `tools/validate-entry.ts`.

## 0.1.0 (local, never published)

- Three skills: `topaidrama-script-import`, `topaidrama-source-script-prep`, `topaidrama-guide`.
- Import template, sample and limits exported from the TopAIDrama product source (`src/lib/script-import` @ 505c73ff, 2026-12-07) by `tools/export-from-product.ts`.
- Installer (`scripts/install.mjs`) and repo check (`scripts/check.mjs`); Claude Code plugin and marketplace manifests.
- README (English, 简体中文), AGENTS.md, INSTALL.md, `llms.txt`.
- Docs: product facts (`docs/about.md`), GEO (`docs/geo.md`), SEO (`docs/seo.md`), publishing and product-integration plan (`docs/publishing.md`).
