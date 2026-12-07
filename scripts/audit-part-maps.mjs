#!/usr/bin/env node
/**
 * Audit the generated "Part map" at the top of every import-template part against the text.
 *
 * The maps are produced by tools/export-from-product.ts, which detects chapter citations with one regex. This script
 * detects them again with a DIFFERENTLY written scanner and fails on any disagreement, so a detector that silently
 * misses a citation style (it once missed 「# 二之二、…」) cannot ship. The chapter labels below are deliberately
 * duplicated from the exporter: that independence is the point. Called from scripts/check.mjs.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'topaidrama-script-import', 'references')

const FILES = {
  '01-plan-and-models': ['plan', 'model'],
  '02-format-and-fields': ['format', 'fields'],
  '03-clips-and-shots': ['clips'],
  '04-hooks-and-cinematic': ['hooks', 'cinematic'],
  'optional-opening-beats': ['opening'],
  'optional-techniques': ['techniques'],
  'optional-sequel': ['sequel'],
  'handoff-and-selfcheck': ['delivery', 'selfcheck', 'idea'],
}
const LABELS = {
  zh: { plan: '零之前', model: '零', format: '一', fields: '二', hooks: '二之一', opening: '二之一之二', clips: '二之二', techniques: '二之三', cinematic: '二之四', delivery: '三', sequel: '三之一', selfcheck: '三之二', idea: '四' },
  en: { model: '0', plan: '0a', format: '1', fields: '2', hooks: '2a', opening: '2a-2', clips: '2b', techniques: '2c', cinematic: '2d', delivery: '3', sequel: '3a', selfcheck: '3b', idea: '4' },
}
const esc = (s) => s.replace(/[-.]/g, '\\$&')

const problems = []
let pairs = 0
let citations = 0
for (const lang of ['zh', 'en']) {
  for (const [part, keys] of Object.entries(FILES)) {
    const file = path.join(root, lang, `${part}.md`)
    if (!existsSync(file)) continue // check.mjs reports missing parts
    const lines = readFileSync(file, 'utf8').split(/\r?\n/)
    const mapStart = lines.findIndex((l) => l.startsWith('> **Part map**'))
    if (mapStart < 0) continue // check.mjs reports a missing map
    let mapEnd = mapStart
    while (mapEnd < lines.length && lines[mapEnd].startsWith('>')) mapEnd++
    const map = lines.slice(mapStart, mapEnd)
    const body = lines.slice(mapEnd).join('\n')
    for (const [other, otherKeys] of Object.entries(FILES)) {
      if (other === part) continue
      const mapLine = map.find((l) => l.includes(`\`${other}.md\``))
      const m = /cited in this part: ([^*]+)\*\*/.exec(mapLine || '')
      const flagged = m ? m[1].split(', ') : []
      for (const k of otherKeys) {
        const label = LABELS[lang][k]
        const re =
          lang === 'zh'
            ? new RegExp(`[「『]\\s*(?:#\\s*)?${label}(?![之一二三四五六七八九十零\\u4e00-\\u9fff])`)
            : new RegExp(`(?:["“]|\\bsection |\\bsee |§)\\s*${esc(label)}(?![\\w-])`)
        const found = re.test(body)
        pairs++
        if (found) citations++
        if (found !== flagged.includes(label)) {
          problems.push(`${lang}/${part}.md: chapter ${label} (in ${other}.md) is ${found ? 'cited in the text but not flagged' : 'flagged but not cited in the text'} in the part map`)
        }
      }
    }
  }
}

if (problems.length) {
  console.error(`✗ part-map audit: ${problems.length} disagreement(s) between the maps and the text:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
  process.exit(1)
}
console.log(`✓ part-map audit: ${pairs} (part, chapter) pairs, ${citations} citations, all maps agree with the text`)
