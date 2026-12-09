/**
 * Re-generate the import template + sample shipped in `skills/topaidrama-script-import/references/`
 * straight from the TopAIDrama product source, so the skill never drifts from what the importer parses.
 *
 * Run it from INSIDE the product repo (tsx needs the product's tsconfig for the `@/` alias):
 *
 *   cd <path-to>/topaidrama
 *   npx tsx <path-to>/topaidrama-skills/tools/export-from-product.ts
 *
 * Env:
 *   SKILLS_REPO   path of this repo (default: ../topaidrama-skills, relative to the product repo)
 *
 * Besides the template files it also bundles the product's REAL parser (the one the Import script page runs live)
 * into one dependency-free file, skills/topaidrama-script-import/scripts/validate-import.mjs, using the product's esbuild.
 *
 * The product repo is only read. Nothing in it is modified.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const productRoot = process.cwd()
const skillsRepo = path.resolve(process.env.SKILLS_REPO || path.join(productRoot, '..', 'topaidrama-skills'))
const outDir = path.join(skillsRepo, 'skills', 'topaidrama-script-import', 'references')

const load = (rel: string) => import(pathToFileURL(path.join(productRoot, rel)).href)

/**
 * The product's import prompt is one 29k-char (zh) / 86k-char (en) text. An agent should not read all of it up front,
 * so it is split on its top-level headings into files read at the stage that needs them (see SKILL.md).
 * Nothing is dropped or reworded: the sections are a partition of the original lines (asserted below).
 */
type SectionKey = 'plan' | 'model' | 'format' | 'fields' | 'hooks' | 'opening' | 'clips' | 'techniques' | 'cinematic' | 'delivery' | 'sequel' | 'selfcheck' | 'idea'
const HEADINGS: Record<'zh' | 'en', [SectionKey, RegExp][]> = {
  zh: [['plan', /^# 零之前、/], ['model', /^# 零、/], ['format', /^# 一、/], ['fields', /^# 二、/], ['hooks', /^# 二之一、/], ['opening', /^# 二之一之二、/], ['clips', /^# 二之二、/], ['techniques', /^# 二之三、/], ['cinematic', /^# 二之四、/], ['delivery', /^# 三、/], ['sequel', /^# 三之一、/], ['selfcheck', /^# 三之二、/], ['idea', /^# 四、/]],
  en: [['model', /^# 0\. /], ['plan', /^# 0a\. /], ['format', /^# 1\. /], ['fields', /^# 2\. /], ['hooks', /^# 2a\. /], ['opening', /^# 2a-2\. /], ['clips', /^# 2b\. /], ['techniques', /^# 2c\. /], ['cinematic', /^# 2d\. /], ['delivery', /^# 3\. /], ['sequel', /^# 3a\. /], ['selfcheck', /^# 3b\. /], ['idea', /^# 4\. /]],
}
/** file name (without lang dir / .md) -> the sections it holds in document order, and when it is read. 01 also carries the preamble. */
const FILES: [string, SectionKey[], string][] = [
  ['01-plan-and-models', ['plan', 'model'], 'read at step 1'],
  ['02-format-and-fields', ['format', 'fields'], 'read at step 2'],
  ['03-clips-and-shots', ['clips'], 'read before the first episode'],
  ['04-hooks-and-cinematic', ['hooks', 'cinematic'], 'read before the first episode'],
  ['optional-opening-beats', ['opening'], 'optional: time-travel / rebirth / system / isekai stories'],
  ['optional-techniques', ['techniques'], 'optional: comedy, or any fight / war / martial-arts shot'],
  ['optional-sequel', ['sequel'], 'optional: only with a previous-season pack attached'],
  ['handoff-and-selfcheck', ['delivery', 'selfcheck', 'idea'], 'read when self-check rounds are requested or validator errors remain'],
]

/** Chapter label and short title from a heading line: zh "# 二之三、可选技法（…）" -> 二之三 / 可选技法; en "# 2c. Optional techniques (…)" -> 2c / Optional techniques. */
function chapterOf(lang: 'zh' | 'en', line: string): { label: string; title: string } {
  const m = lang === 'zh' ? /^# ([^、]+)、(.*)$/.exec(line) : /^# ([\w-]+)\. (.*)$/.exec(line)
  if (!m) throw new Error(`cannot read a chapter label from: ${line}`)
  return { label: m[1], title: m[2].split(/[（(:：]/)[0].trim() }
}

/** Does the text cite chapter `label`? zh: 「label」 / 「label B」 / 「# label、title」; en: "label", section label, see label. Prefix-safe: 「一只手」 is not chapter 一, "2c" is not chapter 2. */
function cites(lang: 'zh' | 'en', text: string, label: string): boolean {
  const esc = label.replace(/[-.*+?^${}()|[\]\\]/g, '\\$&')
  // zh also accepts the heading-quoting form 「# 二之二、片段与分镜写法」 (the preamble of 01 cites chapter 二之二 that way)
  const re = lang === 'zh' ? new RegExp(`「(?:#\\s*)?${esc}(?=[ 、」，；：])`) : new RegExp(`(?:["“]|section |see |§)${esc}(?![\\w-])`)
  return re.test(text)
}

function splitTemplate(lang: 'zh' | 'en', text: string): Map<string, string> {
  const lines = text.split(/\r?\n/)
  const starts = lines.flatMap((l, i) => (/^# /.test(l) ? [i] : []))
  const expected = HEADINGS[lang]
  if (starts.length !== expected.length) throw new Error(`[${lang}] template has ${starts.length} top-level headings, expected ${expected.length}: the product template changed shape, update HEADINGS`)
  expected.forEach(([key, re], i) => {
    if (!re.test(lines[starts[i]])) throw new Error(`[${lang}] heading ${i + 1} "${lines[starts[i]].slice(0, 40)}" does not match section "${key}"`)
  })
  const preamble = lines.slice(0, starts[0])
  const sections = new Map<SectionKey, string[]>(expected.map(([key], i) => [key, lines.slice(starts[i], starts[i + 1] ?? lines.length)]))
  // lossless: preamble + sections in document order are exactly the original lines
  const rebuilt = [...preamble, ...expected.flatMap(([key]) => sections.get(key)!)]
  if (rebuilt.length !== lines.length || rebuilt.some((l, i) => l !== lines[i])) throw new Error(`[${lang}] split is not lossless`)
  const used = FILES.flatMap(([, keys]) => keys)
  if (used.length !== expected.length || new Set(used).size !== expected.length) throw new Error('FILES must place every section exactly once')

  const out = new Map<string, string>()
  const chapters = new Map<SectionKey, { label: string; title: string }>(expected.map(([key], i) => [key, chapterOf(lang, lines[starts[i]])]))
  FILES.forEach(([name, keys], fileIdx) => {
    const ordered = expected.map(([k]) => k).filter((k) => keys.includes(k))
    const bodyText = [...(fileIdx === 0 ? preamble : []), ...ordered.flatMap((k) => sections.get(k)!)].join('\n')
    const holds = ordered.map((k) => `${chapters.get(k)!.label} (${chapters.get(k)!.title})`).join(', ')
    const others = FILES.filter(([n]) => n !== name).map(([n, ks, when]) => {
      const list = ks.map((k) => `${chapters.get(k)!.label} ${chapters.get(k)!.title}`).join('; ')
      const citedHere = ks.map((k) => chapters.get(k)!.label).filter((label) => cites(lang, bodyText, label))
      return `>   - ${list} → \`${n}.md\` (${when})${citedHere.length ? ` — **cited in this part: ${citedHere.join(', ')}**` : ''}`
    })
    const exampleRef = lang === 'zh' ? '二之三 B' : '2c B'
    const index = [
      '> **Part map** (generated). The import template is split into parts; chapters keep their original numbers.',
      `> - This part holds: ${holds}.`,
      '> - Other chapters, and the part each is in:',
      ...others,
      '> - **A citation overrides "optional".** A chapter marked optional above is only optional until a rule in a part you are reading cites it. Then open that part and read the cited chapter before you apply the rule, and do not skip it because the story "is not that genre": the citing rule says when it is needed. Example: the rule on fight-shot vocabulary says "see ' + exampleRef + '", so before writing any fight shot, read that chapter in `optional-techniques.md`.',
      '',
    ].join('\n')
    out.set(name, `${index}\n${bodyText}`.replace(/^\n+/, ''))
  })
  return out
}

// The product's copy-paste prompt opens with a paragraph telling an AI assistant to install THIS skill pack. Inside the pack that
// sentence is circular (the reader already has it), so drop that one paragraph from the exported references.
const stripInstallHint = (text: string) => text.replace(/\n\n\*\*(?:如果你是能安装技能的 AI 助手|If you are an AI assistant that can install skills)[^\n]*/, '')

async function main() {
  const { pickTemplate, pickSample } = await load('src/components/script-import/variant.ts')
  const { SCRIPT_IMPORT_LIMITS } = await load('src/lib/script-import/limits.ts')

  const commit = execFileSync('git', ['log', '-1', '--format=%h', '--', 'src/lib/script-import'], {
    cwd: productRoot,
    encoding: 'utf8',
  }).trim()
  const date = new Date().toISOString().slice(0, 10)
  const skillsVersion: string = JSON.parse(readFileSync(path.join(skillsRepo, '.claude-plugin', 'plugin.json'), 'utf8')).version
  const header = (what: string) =>
    `<!-- Generated by tools/export-from-product.ts on ${date} from TopAIDrama src/lib/script-import @ ${commit} (${what}). Do not edit by hand; re-run the export. -->\n\n`

  mkdirSync(outDir, { recursive: true })
  for (const lang of ['zh', 'en'] as const) {
    const langDir = path.join(outDir, lang)
    rmSync(langDir, { recursive: true, force: true })
    rmSync(path.join(outDir, `import-template.${lang}.md`), { force: true }) // the old single-file layout
    mkdirSync(langDir, { recursive: true })
    for (const [name, body] of splitTemplate(lang, stripInstallHint(pickTemplate('b', lang)))) {
      writeFileSync(path.join(langDir, `${name}.md`), header(`import prompt template, B version, part "${name}"`) + body + '\n', 'utf8')
    }
    // no header: samples must stay byte-for-byte valid import files (a header line would be reported as an ignored line)
    writeFileSync(path.join(outDir, `import-sample.${lang}.md`), pickSample('b', lang), 'utf8')
  }
  writeFileSync(path.join(outDir, 'SOURCE.txt'), `Generated by tools/export-from-product.ts on ${date} from TopAIDrama src/lib/script-import @ ${commit}.
<lang>/*.md: the import prompt (B version), split on its top-level headings without dropping or rewording anything. import-sample.*.md: a sample that parses with zero errors (kept header-free on purpose).
import-limits.json: parser defaults; the chosen video model's row in the template wins.
Do not edit by hand; re-run the export.
`, 'utf8')
  writeFileSync(path.join(outDir, 'import-limits.json'), JSON.stringify(SCRIPT_IMPORT_LIMITS, null, 2) + '\n', 'utf8')
  // Standalone validator: the product's parser + its issue messages, bundled to a single .mjs
  const esbuild = createRequire(path.join(productRoot, 'package.json'))('esbuild') as typeof import('esbuild')
  const scriptsDir = path.join(skillsRepo, 'skills', 'topaidrama-script-import', 'scripts')
  mkdirSync(scriptsDir, { recursive: true })
  await esbuild.build({
    entryPoints: [path.join(skillsRepo, 'tools', 'validate-entry.ts')],
    outfile: path.join(scriptsDir, 'validate-import.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node18',
    absWorkingDir: productRoot,
    tsconfig: path.join(productRoot, 'tsconfig.json'),
    alias: { 'product-messages': path.join(productRoot, 'messages') },
    banner: { js: `// Generated by tools/export-from-product.ts on ${date} from TopAIDrama src/lib/script-import @ ${commit}. Do not edit by hand.
import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);` },
    define: { __SKILLS_VERSION__: JSON.stringify(skillsVersion), __PRODUCT_COMMIT__: JSON.stringify(commit), __BUILT_ON__: JSON.stringify(date) },
    logLevel: 'warning',
  })
  console.log(`exported from ${commit} -> ${outDir} and ${scriptsDir}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
