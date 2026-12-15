#!/usr/bin/env node
/**
 * beat-map.mjs (0.8.0): did the import file keep the source's beats?
 *
 *   node scripts/beat-map.mjs <source.txt> <import.md> [--clip N] [--json] [--lang en|zh]
 *
 * <source.txt> is the story the user handed over when it already carries a shot-by-shot timeline ("S01 0-2s ...",
 * "镜头3（4–6秒）...", "[00:08-00:11] ...", a Markdown table with a time column). The script lists the timed beats it finds,
 * lines them up with the shots of the import file (all clips concatenated; --clip N for one clip) on a shared 0..1 time axis,
 * and reports what a shot-count or time-share distortion looks like:
 *   - fewer shots than source beats (beats were merged or dropped),
 *   - one shot covering two or more beats (a merge, named),
 *   - a beat whose share of the running time moved by more than 8 percentage points.
 * It is advice, never a gate: exit code 0 unless --strict. It reads nothing but the two files and judges nothing about
 * wording; the decision to merge a beat is the writer's, but it has to be named in the hand-over message.
 * Not exact: it only reads time ranges that carry a unit (s / 秒 / sec) or a mm:ss form, so "85mm-135mm" is never a beat.
 */
import { readFileSync } from 'node:fs'
import { parseImport } from './lib/import-structure.mjs'

const argv = process.argv.slice(2)
const flag = (n) => argv.includes(n)
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined }
if (flag('--version')) { console.log('beat-map 1'); process.exit(0) }
const files = argv.filter((a, i) => !a.startsWith('--') && !['--clip', '--lang'].includes(argv[i - 1]))
if (files.length < 2) {
  console.error('Usage: node beat-map.mjs <source.txt> <import.md> [--clip N] [--json] [--strict] [--lang en|zh] | --version')
  process.exit(2)
}
const read = (f) => { try { return readFileSync(f, 'utf8') } catch (e) { console.error(`cannot read ${f}: ${e.message}`); process.exit(2) } }
const sourceText = read(files[0])
const importText = read(files[1])

// ---------------------------------------------------------------- source beats
const NUM = '(\\d{1,3}(?:\\.\\d{1,2})?)'
const SEP = '\\s*[-–—~～至到]\\s*'
const RANGE_UNIT = new RegExp(`${NUM}${SEP}${NUM}\\s*(?:s\\b|sec\\b|seconds?\\b|秒)`, 'gi')
const RANGE_UNIT_LEFT = new RegExp(`${NUM}\\s*(?:s|秒)${SEP}${NUM}\\s*(?:s\\b|sec\\b|seconds?\\b|秒)`, 'gi')
const RANGE_CLOCK = /(\d{1,2}):(\d{2})(?:\.\d+)?\s*[-–—~～至到]\s*(\d{1,2}):(\d{2})(?:\.\d+)?/g

function collectRanges(rawText) {
  // pasted tables often glue the shot index to the time ("S010.0-2.0s" = S01 + 0.0-2.0s): put the space back
  const text = rawText.replace(/\bS(\d{2})(?=\d{1,3}(?:\.\d{1,2})?\s*[-–—~～至到]\s*\d)/g, 'S$1 ')
  const found = []
  for (const m of text.matchAll(RANGE_UNIT)) found.push([Number(m[1]), Number(m[2]), m.index, m[0].length])
  for (const m of text.matchAll(RANGE_UNIT_LEFT)) found.push([Number(m[1]), Number(m[2]), m.index, m[0].length])
  for (const m of text.matchAll(RANGE_CLOCK)) found.push([Number(m[1]) * 60 + Number(m[2]), Number(m[3]) * 60 + Number(m[4]), m.index, m[0].length])
  // scan the whole text in reading order (a pasted table row can be broken across lines or glued to the previous row)
  found.sort((x, y) => x[2] - y[2])
  const out = []
  let lastPos = -1
  for (const [start, end, pos, len] of found) {
    if (end <= start || pos < lastPos) continue
    lastPos = pos + len
    const lineNo = text.slice(0, pos).split('\n').length
    out.push({ line: lineNo, start, end, label: text.slice(Math.max(0, pos - 4), pos + len + 28).replace(/\s+/g, ' ').trim().slice(0, 48) })
  }
  return out
}

let beats = collectRanges(sourceText)
// a whole-clip range ("0-30s" in the overview) contains the others: drop it
if (beats.length > 2) {
  const total = Math.max(...beats.map((b) => b.end))
  const whole = beats.filter((b) => b.start === 0 && b.end === total)
  if (whole.length && beats.length - whole.length >= 2) beats = beats.filter((b) => !whole.includes(b))
}
// keep an ordered, non-overlapping run (a later summary table repeating the same times is ignored)
const run = []
for (const b of beats) {
  const last = run[run.length - 1]
  if (!last || b.start >= last.end - 0.01) run.push(b)
}
beats = run

// ---------------------------------------------------------------- import shots
const parsed = parseImport(importText)
const msgLang = opt('--lang') === 'en' || opt('--lang') === 'zh' ? opt('--lang') : parsed.fileLang
const zh = msgLang === 'zh'
const only = opt('--clip') ? Number(opt('--clip')) : null
const shots = []
let offset = 0
parsed.clips.forEach((c, idx) => {
  const clipNo = idx + 1
  const clipEnd = c.shots.length ? c.shots[c.shots.length - 1].end : 0
  if (only === null || only === clipNo) {
    for (const s of c.shots) shots.push({ clip: clipNo, n: s.n, start: offset + s.start, end: offset + s.end, visual: s.visual || '' })
    if (only === null) offset += clipEnd
  }
})

if (!beats.length) {
  console.log(zh ? '原稿里没有找到带「秒 / s」单位的逐镜时间线，不对照（这不是问题：没有时间线就没有可丢的拍点）。' : 'No shot-by-shot timeline with a seconds unit found in the source; nothing to compare (not a problem: no timeline, no beats to lose).')
  process.exit(0)
}
if (!shots.length) {
  console.error(zh ? '导入文件里没有读到任何分镜。' : 'No shots found in the import file.')
  process.exit(2)
}

// ---------------------------------------------------------------- compare on a shared 0..1 axis
const srcTotal = beats[beats.length - 1].end - beats[0].start
const impTotal = shots[shots.length - 1].end - shots[0].start
const norm = (t, t0, total) => (t - t0) / total
const rows = beats.map((b, i) => {
  const mid = norm((b.start + b.end) / 2, beats[0].start, srcTotal)
  const shot = shots.find((s) => mid >= norm(s.start, shots[0].start, impTotal) - 1e-9 && mid < norm(s.end, shots[0].start, impTotal) + 1e-9) || shots[shots.length - 1]
  return {
    beat: i + 1, srcStart: b.start, srcEnd: b.end, srcShare: (b.end - b.start) / srcTotal,
    shot: shot.n, clip: shot.clip, impStart: shot.start, impEnd: shot.end, impShare: (shot.end - shot.start) / impTotal,
    label: b.label,
  }
})
const shotUse = new Map()
for (const r of rows) { const k = `${r.clip}:${r.shot}`; shotUse.set(k, (shotUse.get(k) || []).concat(r.beat)) }
const merged = [...shotUse.values()].filter((v) => v.length > 1)
const drift = rows.filter((r) => shotUse.get(`${r.clip}:${r.shot}`).length === 1 && Math.abs(r.impShare - r.srcShare) > 0.08)
const findings = []
if (shots.length < beats.length) findings.push({ kind: 'fewer', beats: beats.length, shots: shots.length })
for (const v of merged) findings.push({ kind: 'merged', beats: v })
for (const r of drift) findings.push({ kind: 'drift', beat: r.beat, from: Math.round(r.srcShare * 100), to: Math.round(r.impShare * 100) })

if (flag('--json')) {
  console.log(JSON.stringify({ beats: beats.length, shots: shots.length, sourceSeconds: srcTotal, importSeconds: impTotal, rows, findings }, null, 2))
} else {
  const pct = (x) => `${Math.round(x * 100)}%`
  console.log(zh ? `拍点对照：原稿 ${beats.length} 拍 / ${srcTotal} 秒，导入文件 ${shots.length} 镜 / ${impTotal} 秒${only ? `（仅片段 ${only}）` : ''}` : `Beat map: source ${beats.length} beats / ${srcTotal} s, import ${shots.length} shots / ${impTotal} s${only ? ` (clip ${only} only)` : ''}`)
  console.log(zh ? '\n拍 | 原稿时段 | 占比 | → 镜 | 导入时段 | 占比 | 原稿首句' : '\nbeat | source sec | share | → shot | import sec | share | source line')
  for (const r of rows) console.log(`${r.beat} | ${r.srcStart}-${r.srcEnd} | ${pct(r.srcShare)} | → ${r.clip}.${r.shot} | ${r.impStart}-${r.impEnd} | ${pct(r.impShare)} | ${r.label}`)
  console.log('')
  for (const f of findings) {
    if (f.kind === 'fewer') console.log(zh ? `▲ 镜数比拍数少（${f.shots} < ${f.beats}）：有拍点被合并或丢掉。高密度打戏档要求「一拍一镜」；确要合并，交付说明里点名哪几拍并成哪一镜、为什么。` : `▲ fewer shots than beats (${f.shots} < ${f.beats}): beats were merged or dropped. The dense-fight tier is one beat per shot; if a merge is deliberate, name it in the hand-over message (which beats became which shot, and why).`)
    if (f.kind === 'merged') console.log(zh ? `▲ 第 ${f.beats.join('、')} 拍落在同一个分镜里（被合并）。` : `▲ beats ${f.beats.join(', ')} fall into one shot (merged).`)
    if (f.kind === 'drift') console.log(zh ? `· 第 ${f.beat} 拍的时间占比从 ${f.from}% 变成 ${f.to}%（偏移超过 8 个百分点）：别把前几拍拉长、把后几拍压没。` : `· beat ${f.beat}'s share of the running time moved from ${f.from}% to ${f.to}% (more than 8 points): do not stretch early beats and squeeze later ones away.`)
  }
  if (!findings.length) console.log(zh ? '拍数、顺序与时间占比都与原稿对得上。' : 'Beat count, order and time shares match the source.')
}
process.exit(flag('--strict') && findings.some((f) => f.kind !== 'drift') ? 1 : 0)
