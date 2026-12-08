/**
 * Entry point of the standalone validator (`skills/topaidrama-script-import/scripts/validate-import.mjs`).
 *
 * It is NOT run directly: `tools/export-from-product.ts` bundles it with esbuild together with the product's real
 * parser (`parseScriptImportForUpload`, the same function the Import script page runs live; it only accepts the script + shots format) and its
 * own issue messages, into one dependency-free `.mjs`. So "passes here" means "passes the importer's format check".
 *
 * The `@/` imports resolve against the product repo at bundle time; `product-messages/` is aliased to its `messages/` folder.
 */
import { readFileSync } from 'node:fs'
import { summarizeClips } from '@/lib/script-import/clip-plan'
import { parseScriptImportForUpload } from '@/lib/script-import/declared-limits'
import { detectImportVariant } from '@/lib/script-import/detect'
import { formatIssue, type IssueTranslator } from '@/lib/script-import/issue-text'
import type { ParsedScript, ScriptImportIssue } from '@/lib/script-import/types'
import en from 'product-messages/en/scriptImport.json'
import zh from 'product-messages/zh/scriptImport.json'

// Stamped by esbuild `define` in tools/export-from-product.ts
declare const __SKILLS_VERSION__: string
declare const __PRODUCT_COMMIT__: string
declare const __BUILT_ON__: string

type Lang = 'en' | 'zh'
const MESSAGES: Record<Lang, unknown> = { en, zh }

function translator(lang: Lang): IssueTranslator {
  const lookup = (key: string): string | undefined => {
    let node: unknown = MESSAGES[lang]
    for (const part of key.split('.')) {
      if (node && typeof node === 'object' && part in (node as Record<string, unknown>)) node = (node as Record<string, unknown>)[part]
      else return undefined
    }
    return typeof node === 'string' ? node : undefined
  }
  return {
    has: (key) => lookup(key) !== undefined,
    t: (key, values = {}) => (lookup(key) ?? key).replace(/\{(\w+)\}/g, (m, name) => (name in values ? String(values[name]) : m)),
  }
}

const TEXT: Record<Lang, Record<string, string>> = {
  en: {
    title: 'TopAIDrama import check',
    pass: 'PASS: the importer will accept this file',
    fail: 'FAIL: {n} error(s) the importer would reject',
    errors: 'Errors (fix all of these)',
    warnings: 'Warnings (the importer accepts the file; review them)',
    advisory: 'Advisory (not enforced by the importer)',
    fix: 'fix',
    pacing: 'Episode {ep}: {same} of {total} shots are {sec} s long. Same-length shots read flat: give slow beats longer shots and fast beats the shortest.',
    usage: 'Usage: node validate-import.mjs <file|-> [--lang en|zh] [--json] | --version',
  },
  zh: {
    title: 'TopAIDrama 导入检查',
    pass: '通过：导入器会接受这份文件',
    fail: '未通过：有 {n} 处导入器会退回的错误',
    errors: '错误（必须全部修改）',
    warnings: '提醒（导入器会接受，请自行复核）',
    advisory: '建议（导入器不强制）',
    fix: '怎么改',
    pacing: '第 {ep} 集：{total} 个分镜里有 {same} 个都是 {sec} 秒。分镜时长一样会显得很平：慢的段落给长一点，快的段落给最短档。',
    usage: '用法：node validate-import.mjs <文件|-> [--lang en|zh] [--json] | --version',
  },
}

function pacingAdvisories(script: ParsedScript): { episode: number; same: number; total: number; sec: number }[] {
  const out: { episode: number; same: number; total: number; sec: number }[] = []
  for (const ep of script.episodes) {
    const secs = (ep.clips ?? []).flatMap((c) => c.shots.map((s) => s.endSec - s.startSec))
    if (secs.length < 6) continue
    const counts = new Map<number, number>()
    for (const s of secs) counts.set(s, (counts.get(s) ?? 0) + 1)
    const [sec, same] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
    if (same / secs.length >= 0.8) out.push({ episode: ep.number, same, total: secs.length, sec })
  }
  return out
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in values ? String(values[k]) : m))
}

function main(argv: string[]): number {
  if (argv.includes('--version')) {
    console.log(`topaidrama-skills ${__SKILLS_VERSION__} · import format from TopAIDrama src/lib/script-import @ ${__PRODUCT_COMMIT__} · built ${__BUILT_ON__}`)
    return 0
  }
  const langIdx = argv.indexOf('--lang')
  const langArg = langIdx >= 0 ? argv[langIdx + 1] : undefined
  const file = argv.find((a, i) => (a === '-' || !a.startsWith('--')) && !(langIdx >= 0 && i === langIdx + 1))
  const json = argv.includes('--json')
  if (!file) {
    console.error(TEXT.en.usage)
    return 2
  }
  let text: string
  try {
    text = readFileSync(file === '-' ? 0 : file, 'utf8')
  } catch (e) {
    console.error(`Cannot read ${file}: ${(e as Error).message}`)
    return 2
  }
  const cjk = (text.match(/[一-鿿]/g) ?? []).length
  const lang: Lang = langArg === 'zh' || langArg === 'en' ? langArg : cjk > text.length / 10 ? 'zh' : 'en'
  const tr = translator(lang)
  const T = TEXT[lang]

  const result = parseScriptImportForUpload(text)
  const variant = detectImportVariant(text)
  const script = result.script
  const advisories = script ? pacingAdvisories(script) : []

  if (json) {
    console.log(JSON.stringify({ ok: result.errors.length === 0, variant, errors: result.errors, warnings: result.warnings, advisories }, null, 2))
    return result.errors.length ? 1 : 0
  }

  const render = (i: ScriptImportIssue) => {
    const f = formatIssue(i, tr)
    return `  - ${f.where}: ${f.rule}${f.fix ? `\n      ${T.fix}: ${f.fix}` : ''}`
  }
  const lines: string[] = [`${T.title}: ${file === '-' ? 'stdin' : file}`]
  lines.push(result.errors.length ? `✗ ${fill(T.fail, { n: result.errors.length })}` : `✓ ${T.pass}`)
  if (script) {
    // a parsed script is always the script + shots format: the importer reports CLIPS_REQUIRED (an error) otherwise
    lines.push(tr.t('check.detectedB'))
    lines.push(
      tr.t('check.summary', {
        characters: script.characters.length,
        looks: script.characters.reduce((n, c) => n + c.looks.length, 0),
        locations: script.locations.length,
        props: script.props.length,
        skills: script.skills.length,
        episodes: script.episodes.length,
        chars: script.episodes.reduce((n, e) => n + e.bodyChars, 0),
      }),
    )
    const clips = summarizeClips(script)
    if (clips) lines.push(tr.t('check.clipSummary', clips))
  }
  if (result.errors.length) lines.push('', `${T.errors}:`, ...result.errors.map(render))
  if (result.warnings.length) lines.push('', `${T.warnings}:`, ...result.warnings.map(render))
  if (advisories.length) {
    lines.push('', `${T.advisory}:`, ...advisories.map((a) => `  - ${fill(T.pacing, { ep: a.episode, same: a.same, total: a.total, sec: a.sec })}`))
  }
  console.log(lines.join('\n'))
  return result.errors.length ? 1 : 0
}

process.exitCode = main(process.argv.slice(2))
