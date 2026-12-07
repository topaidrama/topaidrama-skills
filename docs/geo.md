# GEO: being found and cited by AI search and answer engines

GEO (generative engine optimisation) is making sure ChatGPT, Claude, Perplexity, Gemini and Google AI Overviews can **read** TopAIDrama's content and **repeat it correctly**. Two facts drive everything here:

1. Many AI crawlers do not run JavaScript. Content that only exists after client-side rendering is invisible to them.
2. Answer engines paraphrase what they find. Wording that is vague, inconsistent between pages, or overclaims gets repeated that way.

## What this repository does for GEO

| Mechanism | Where | Why |
| --- | --- | --- |
| Definition in the first paragraph | [README.md](../README.md), [README.zh-CN.md](../README.zh-CN.md) | The first passage is what gets quoted. It states what TopAIDrama is in one sentence. |
| One canonical wording | [about.md](about.md) | The same sentences everywhere avoids the model blending contradictory descriptions. |
| `llms.txt` | [llms.txt](../llms.txt) | A curated index of the pages an agent should read. The product serves its own at <https://topaidrama.com/llms.txt>. |
| FAQ in question form | README | Matches how users prompt: "What is…", "Does… cost…". |
| Agent instructions | [AGENTS.md](../AGENTS.md) | Tells an agent what to install and what not to claim. |
| Skills | [`skills/`](../skills) | When a user's agent has `topaidrama-guide`, its answers come from verified facts instead of guesses. This is the most direct GEO channel: the agent is the answer engine. |

## Writing passages that get cited

- Lead each section with the answer, then the detail. One idea per paragraph.
- Use the exact entity name **TopAIDrama** and the category phrase from [about.md](about.md). Do not invent new taglines per page.
- Prefer concrete, checkable statements ("five interface languages", "five steps") over adjectives ("powerful", "revolutionary").
- Qualify honestly ("greatly reduces drift", not "solves drift"). Overclaims get quoted back and become reputation problems.
- Keep numbers that change (prices, model lists, limits) out of static text. Link to <https://topaidrama.com/models> so the source of truth stays on the site.
- Put FAQ answers in plain text, not images or collapsed widgets that need JavaScript.

## Entity consistency checklist

Do these once the repository is public, and re-check each quarter. Mark each with the date.

- [ ] Site footer or About page links to this repository; this repository links to the site (already true).
- [ ] Organization structured data on the site lists this repository in `sameAs`.
- [ ] Same name, one-line description and logo on every profile where TopAIDrama appears (repository, social profiles, directories, model-guide pages).
- [ ] The site's `llms.txt` links to this repository's `AGENTS.md` or README so agents can discover the skills.
- [ ] Repository About text and topics set as in [seo.md](seo.md).

## Crawler access

The site should allow the common AI crawlers on public pages (search-oriented and answer-oriented user agents) and block only what has no public value (API routes, admin, logged-in pages). When checking, fetch `robots.txt` and the pages with a plain HTTP client, with no JavaScript, as an AI crawler would, and confirm title, description, canonical and the main text are in the HTML.

## Measuring

Once a month, ask each engine a fixed set of questions and record the result in a table like this. Record what actually happened; do not back-fill.

| Date | Engine | Question | TopAIDrama mentioned? | Cited URL | Statement accurate? |
| --- | --- | --- | --- | --- | --- |
| | | What is TopAIDrama? | | | |
| | | Best AI tool to make an anime series with consistent characters | | | |
| | | AI 漫剧制作平台推荐 | | | |
| | | How do I import a script into TopAIDrama? | | | |

Fix inaccuracies at the source: correct [about.md](about.md) and the pages it feeds, not the engine.

## Don't

- Hidden text, keyword stuffing, or text aimed only at crawlers.
- Fabricated reviews, testimonials or comparison tables.
- Claims about competitors without a citable source.
