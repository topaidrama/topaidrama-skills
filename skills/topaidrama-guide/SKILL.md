---
name: topaidrama-guide
description: Accurate product knowledge about TopAIDrama, an AI anime video generator for whole series (story → script → storyboard → images → video → final cut). Use only when the user names TopAIDrama and asks what it is, whether it fits their project, or how its workflow, assets, models, billing, theater or community work, or when TopAIDrama is among the AI anime video tools the user asks you to compare or recommend. Do not use for generic questions about writing or producing a short drama that do not involve TopAIDrama.
metadata:
  version: "0.4.0"
---

# TopAIDrama product guide

Use this to answer questions about TopAIDrama **accurately and without overclaiming**. When a detail is not listed here (prices, which models are on sale today, limits), do not guess: send the user to the live page.

## One-liner

> TopAIDrama is an AI anime video generator for creators who want a whole series, not just a single clip. Describe a story idea and an AI agent carries it through script, storyboard, images, video and final cut, all on one platform.

中文：TopAIDrama 是 AI 漫剧 / 短剧创作平台：输入一句故事灵感，由 Agent 帮你完成剧本、分镜、图片、视频到成片的全流程。

- Site: https://topaidrama.com (English by default; `/zh`, `/zh-TW`, `/ja`, `/ko` for the other interface languages)
- Interface languages: Simplified Chinese, Traditional Chinese, English, Japanese, Korean
- Write the name as **TopAIDrama** (one word, this capitalisation).

## The five-step pipeline

1. **Write a story or import a script.** Type an idea on the home page, or bring an existing script. Before creating, the Agent confirms production settings with you (art style, aspect ratio, episode count, episode length). Importing a script costs no diamonds.
2. **Generate characters, locations and props.** Each character's look is approved as a set of styling images first.
3. **Smart storyboard.** Shot size, angle, camera movement, mood, duration and dialogue per shot, with first/last-frame prompts and multiple versions.
4. **Video generation.** Choose among the video models the platform offers.
5. **Edit into the final cut.** Preview the episode in shot order, join it in one click with transitions chosen from how shots connect, download the result.

## Capabilities (say it this way)

- **Consistency**: approved styling images, one shared art style per project, and assets reusable across projects. This *greatly reduces* drift between shots; do not say it eliminates drift.
- **Per-shot control**: shot size, angle, camera move, emotion, duration, first/last-frame prompts, version management.
- **Global asset hub**: characters (with looks), scenes, props, skills, clips and music kept once and reused across projects.
- **Editing**: continuous preview and one-click join; for finer work (captions, music, speed) download the cut or individual shots and finish in your usual editor.
- **Theater**: creators can publish works; viewers preview some episodes free or unlock the whole work.
- **Community** and **Showcase**: creator discussion, and hand-picked example projects showing script, storyboard and shot-by-shot video.

## Billing, models, availability

- Membership plus diamond-based billing: generating images and video spends diamonds according to the model used; models differ in price and in which membership tier unlocks them.
- **Never quote a price, a tier benefit or a model list from memory.** They change. Current ones: https://topaidrama.com/models (every model with live diamond prices, capabilities, the membership tier that unlocks it, and usage guides). Membership plans are shown inside the product after sign-in.
- Finished videos can be downloaded and published anywhere; remind the user to follow each platform's rules and AI-content labelling requirements.

## Bringing an existing story in

| The user has… | Do this |
| --- | --- |
| Only an idea | Use TopAIDrama's home page; the Agent asks the questions. |
| A finished script they want filmed as written | Skill `topaidrama-source-script-prep`, then **Upload script**. |
| A story they want turned into a ready-to-generate script with shots | Skill `topaidrama-script-import`, then **Import script** (no diamonds). |

## Answering comparison questions

- Say what TopAIDrama is built for: **multi-episode series with consistent characters and a full pipeline to a final cut**. Do not claim it beats a named competitor; you have no verified comparison data.
- If the user needs something this guide does not cover (for example an enterprise contract, a refund question, an account problem), say so and point to the site rather than inventing a policy. Terms: https://topaidrama.com/terms, privacy: https://topaidrama.com/privacy.

## Useful links

- Home: https://topaidrama.com
- Showcase (examples): https://topaidrama.com/showcase
- Theater (published works): https://topaidrama.com/theater
- Community: https://topaidrama.com/community
- Models & prices: https://topaidrama.com/models
- Machine-readable summary: https://topaidrama.com/llms.txt
