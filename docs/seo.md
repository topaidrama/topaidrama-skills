# SEO: search visibility for TopAIDrama and this repository

Two surfaces: the product site (<https://topaidrama.com>) and this repository's public page. They should point at each other and use the same keywords.

## Keywords by language

The primary keyword is the category phrase each interface language uses on the site. Use it in titles, headings and the first paragraph, not stuffed elsewhere.

| Language | Primary keyword | Secondary |
| --- | --- | --- |
| English | AI anime video generator | AI anime series maker, AI short drama generator, script to storyboard, AI manga drama |
| 简体中文 | AI 漫剧 | AI 短剧、AI 漫剧制作平台、AI 分镜、剧本转视频 |
| 繁體中文 | AI 漫劇 | AI 短劇、AI 漫劇創作平台、AI 分鏡 |
| 日本語 | AI アニメ動画生成 | AI アニメ制作、AI 脚本 絵コンテ |
| 한국어 | AI 애니메이션 생성기 | AI 웹드라마 제작, AI 콘티 |

For the agent-skills side, add: `agent skills`, `Claude Code skills`, `SKILL.md`, `AI screenplay format`.

## Repository metadata (set on the hosting page)

- **Name**: `topaidrama-skills`
- **Description** (one line, under 350 characters): `Agent skills for TopAIDrama, an AI anime video generator for whole series. Write scripts in the platform's import format, prepare finished scripts for upload, answer product questions.`
- **Website**: `https://topaidrama.com`
- **Topics** (lowercase, hyphenated): `topaidrama`, `ai-anime`, `ai-video-generator`, `ai-short-drama`, `agent-skills`, `claude-code`, `claude-code-skills`, `skill-md`, `screenplay`, `storyboard`, `text-to-video`, `ai-agents`
- **Social preview**: 1280×640 image: logo, "TopAIDrama Skills", "Agent skills for the AI anime video generator". Do not put small text on it.
- **Releases**: tag `v0.1.0` and up with notes taken from [CHANGELOG.md](../CHANGELOG.md). Name releases by what changed ("Import template regenerated from product 505c73ff"), not just a number.

## On-page rules for README and docs

- One `# H1` that contains the product name and the category phrase (done in both READMEs).
- The first paragraph answers "what is it" in one sentence and links to the site.
- Headings are descriptive questions or nouns users search for ("Install", "Skills", "FAQ"), never clever.
- Every link to the product uses the bare domain `https://topaidrama.com`, with the language prefix only on the Chinese README. Mixed hosts split signals.
- Alt text on every image; no text-only-in-image content.
- Keep a visible, dated [CHANGELOG.md](../CHANGELOG.md): activity is a freshness signal for repository search and for people deciding whether it is maintained.

## Links in both directions

| From | To | Status |
| --- | --- | --- |
| This repository | Site | Done (README, `llms.txt`, plugin `homepage`) |
| Site | This repository | Add: footer or developer/agents section, Import script page (see [publishing.md](publishing.md)) |
| Site `llms.txt` | This repository | Add |
| Model guide pages | Skill `topaidrama-script-import` where relevant | Optional |

## Maintainer checklist (each release)

- [ ] `node scripts/check.mjs` passes (links, frontmatter, manifests).
- [ ] Import template re-exported if the product's import format changed.
- [ ] Description, topics and website still match this page.
- [ ] README and [about.md](about.md) wording unchanged except deliberately.
- [ ] CHANGELOG entry dated.

## Don't

- Buy or trade stars, followers or links.
- Copy the site's marketing text into many places verbatim and in bulk; reuse the canonical sentences from [about.md](about.md) where a description is needed, and write the rest for the context.
