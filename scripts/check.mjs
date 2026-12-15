#!/usr/bin/env node
/**
 * Repo self-check, no dependencies. Run before every commit:  node scripts/check.mjs
 *
 *  - every skills/<name>/SKILL.md has frontmatter with name == folder name and a non-empty description (<= 1024 chars)
 *  - relative Markdown links in SKILL.md files and the top-level docs resolve to real files
 *  - .claude-plugin/*.json parse, and the marketplace lists exactly one plugin whose name matches plugin.json
 *  - every SKILL.md carries metadata.version, equal to .claude-plugin/plugin.json, and CHANGELOG has a heading for it
 *  - the split import template has all its parts in zh and en
 *  - llms.txt links resolve
 *  - the bundled validator exists and accepts both shipped samples (exit 0)
 *  - make-shooting-sheet.mjs derives the expected blocks on the lint fixtures;
 *  - --gate fails only on the must-fix rules; make-shooting-sheet.mjs --check fails while blanks remain and refuses to overwrite;
 *  - the picture-quality guides exist (zh, en); lint-import.mjs reports the expected rules on tests/lint/bad.*,
 *    nothing on tests/lint/good.zh.md, and exits 0 without --strict
 *  - no placeholder text left that would ship by accident ("TODO", "FIXME")
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const errors = []
const fail = (msg) => errors.push(msg)
const rel = (p) => path.relative(root, p).replaceAll('\\', '/')

function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  if (!m) return null
  const out = {}
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line)
    if (kv) out[kv[1]] = kv[2].trim()
  }
  const v = /^[ \t]+version:[ \t]*"?([^"\r\n]+?)"?[ \t]*$/m.exec(m[1])
  if (v) out.version = v[1]
  return out
}

function checkLinks(file) {
  const text = readFileSync(file, 'utf8')
  const withoutCode = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '')
  for (const m of withoutCode.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = m[1].split('#')[0]
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue
    if (!existsSync(path.resolve(path.dirname(file), target))) fail(`${rel(file)}: broken link -> ${m[1]}`)
  }
}

// skills
const skillsDir = path.join(root, 'skills')
const skillNames = readdirSync(skillsDir).filter((n) => statSync(path.join(skillsDir, n)).isDirectory())
if (!skillNames.length) fail('no skills found')
for (const name of skillNames) {
  const file = path.join(skillsDir, name, 'SKILL.md')
  if (!existsSync(file)) {
    fail(`skills/${name}: missing SKILL.md`)
    continue
  }
  const fm = frontmatter(readFileSync(file, 'utf8'))
  if (!fm) fail(`${rel(file)}: missing frontmatter`)
  else {
    if (fm.name !== name) fail(`${rel(file)}: frontmatter name "${fm.name}" != folder "${name}"`)
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64) fail(`skills/${name}: name must be lowercase-hyphen, <= 64 chars`)
    if (!fm.description) fail(`${rel(file)}: empty description`)
    else if (fm.description.length > 1024) fail(`${rel(file)}: description is ${fm.description.length} chars (max 1024)`)
  }
  checkLinks(file)
}

// versions: one number everywhere
let pluginVersion = ''
try {
  pluginVersion = JSON.parse(readFileSync(path.join(root, '.claude-plugin', 'plugin.json'), 'utf8')).version || ''
} catch {}
if (!pluginVersion) fail('.claude-plugin/plugin.json has no version')
for (const name of skillNames) {
  const file = path.join(skillsDir, name, 'SKILL.md')
  if (!existsSync(file)) continue
  const fm = frontmatter(readFileSync(file, 'utf8'))
  if (!fm?.version) fail(`${rel(file)}: frontmatter has no metadata.version (run scripts/bump-version.mjs)`)
  else if (fm.version !== pluginVersion) fail(`${rel(file)}: version ${fm.version} != plugin.json ${pluginVersion} (run scripts/bump-version.mjs ${pluginVersion})`)
}
const changelogHeads = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').split('\n').map((l) => l.trim())
if (pluginVersion && !changelogHeads.some((l) => l === '## ' + pluginVersion || l.startsWith('## ' + pluginVersion + ' '))) fail('CHANGELOG.md has no "## ' + pluginVersion + '" heading')

// split import template: every part must exist for both languages
for (const lang of ['zh', 'en']) {
  for (const part of ['01-plan-and-models', '02-format-and-fields', '03-clips-and-shots', '04-hooks-and-cinematic', 'optional-opening-beats', 'optional-techniques', 'optional-sequel', 'handoff-and-selfcheck']) {
    const p = path.join(skillsDir, 'topaidrama-script-import', 'references', lang, part + '.md')
    if (!existsSync(p)) fail(`missing ${rel(p)} (run tools/export-from-product.ts)`)
    else if (!readFileSync(p, 'utf8').includes('**Part map** (generated)')) fail(`${rel(p)} has no part map at the top (run tools/export-from-product.ts)`)
  }
}

// canaries for the generated part maps: citations known to exist in the product template must be flagged.
// [part, the part it cites]. 03 -> optional-techniques is the fight-shot vocabulary ("see 二之三 B");
// 01 -> 03 is the preamble quoting the heading of the clips chapter (zh writes it as 「# 二之二、…」).
const KNOWN_CITATIONS = [
  ['03-clips-and-shots', 'optional-techniques'],
  ['01-plan-and-models', '03-clips-and-shots'],
]
for (const lang of ['zh', 'en']) {
  for (const [part, cited] of KNOWN_CITATIONS) {
    const p = path.join(skillsDir, 'topaidrama-script-import', 'references', lang, part + '.md')
    if (!existsSync(p)) continue
    const mapLine = readFileSync(p, 'utf8').split(/\r?\n/).find((l) => l.includes(cited + '.md'))
    if (!(mapLine && mapLine.includes('cited in this part'))) fail(`${rel(p)}: part map does not flag ${cited}.md as cited (cross-reference detection broke)`)
  }
}

// full audit of every part map against the text (independent scanner; see scripts/audit-part-maps.mjs)
try {
  execFileSync(process.execPath, [path.join(root, 'scripts', 'audit-part-maps.mjs')], { stdio: 'pipe' })
} catch (e) {
  fail(String(e.stderr || e.stdout || e.message).trim())
}

// top-level docs
for (const f of ['README.md', 'README.zh-CN.md', 'AGENTS.md', 'INSTALL.md', 'CONTRIBUTING.md', ...readdirSync(path.join(root, 'docs')).map((n) => `docs/${n}`)]) {
  const p = path.join(root, f)
  if (!existsSync(p)) fail(`missing ${f}`)
  else if (f.endsWith('.md')) checkLinks(p)
}

// plugin manifests
try {
  const plugin = JSON.parse(readFileSync(path.join(root, '.claude-plugin', 'plugin.json'), 'utf8'))
  const market = JSON.parse(readFileSync(path.join(root, '.claude-plugin', 'marketplace.json'), 'utf8'))
  if (!market.plugins?.length) fail('marketplace.json lists no plugins')
  else if (!market.plugins.some((p) => p.name === plugin.name)) fail(`marketplace.json has no plugin named "${plugin.name}"`)
} catch (e) {
  fail(`.claude-plugin manifests: ${e.message}`)
}

// bundled validator must accept the shipped samples
{
  const base = path.join(root, 'skills', 'topaidrama-script-import')
  const validator = path.join(base, 'scripts', 'validate-import.mjs')
  if (!existsSync(validator)) fail('missing skills/topaidrama-script-import/scripts/validate-import.mjs (run tools/export-from-product.ts)')
  else {
    for (const lang of ['zh', 'en']) {
      try {
        execFileSync(process.execPath, [validator, path.join(base, 'references', `import-sample.${lang}.md`)], { stdio: 'pipe' })
      } catch (e) {
        fail(`validator rejects references/import-sample.${lang}.md:
${String(e.stdout || e.message)}`)
      }
    }
  }
}

// 0.7.2: a duration / word-count line inside a shot is no longer swallowed silently (the importer reports it as an unknown field)
{
  const validator = path.join(root, 'skills', 'topaidrama-script-import', 'scripts', 'validate-import.mjs')
  if (existsSync(validator)) {
    const src = readFileSync(path.join(root, 'tests', 'lint', 'good.zh.md'), 'utf8').replace('运镜：慢推', '运镜：慢推\n时长：4秒')
    try {
      const out = JSON.parse(execFileSync(process.execPath, [validator, '-', '--json'], { input: src, stdio: ['pipe', 'pipe', 'pipe'] }).toString())
      if (!out.warnings.some((w) => w.code === 'UNKNOWN_FIELD' && w.params.field === '时长')) fail('validate-import.mjs no longer reports a shot-level "时长：" line as an unknown field (re-export from the product)')
    } catch (e) {
      fail(`validate-import.mjs failed on the shot-level 时长 probe: ${String(e.stderr || e.message).trim()}`)
    }
  }
}

// picture-quality layer + lint (hand-written, not generated)
{
  const base = path.join(root, 'skills', 'topaidrama-script-import')
  for (const lang of ['zh', 'en']) {
    for (const name of ['picture-quality', 'shooting-sheet']) {
      const g = path.join(base, 'guides', `${name}.${lang}.md`)
      if (!existsSync(g)) fail(`missing ${rel(g)}`)
    }
  }
  const lint = path.join(base, 'scripts', 'lint-import.mjs')
  if (!existsSync(lint)) fail('missing skills/topaidrama-script-import/scripts/lint-import.mjs')
  else {
    const run = (name) => {
      try {
        return JSON.parse(execFileSync(process.execPath, [lint, path.join(root, 'tests', 'lint', name), '--json'], { stdio: 'pipe' }).toString())
      } catch (e) {
        fail(`lint-import.mjs failed on tests/lint/${name}: ${String(e.stderr || e.message).trim()}`)
        return null
      }
    }
    const rules = (j) => new Set(j.findings.map((f) => f.rule))
    const bad = run('bad.zh.md')
    if (bad) for (const r of ['L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L07', 'L08', 'L09']) if (!rules(bad).has(r)) fail(`lint-import.mjs no longer reports ${r} on tests/lint/bad.zh.md`)
    const good = run('good.zh.md')
    if (good && good.findings.length) fail(`lint-import.mjs reports ${good.findings.length} finding(s) on tests/lint/good.zh.md (expected none): ${[...rules(good)].join(', ')}`)
    const badEn = run('bad.en.md')
    if (badEn) for (const r of ['L01', 'L02', 'L06']) if (!rules(badEn).has(r)) fail(`lint-import.mjs no longer reports ${r} on tests/lint/bad.en.md`)
    // L10–L15: close-up band per clip, performance cues, clip-opening blocking, budget use and sound
    const monoLint = run('monotone.zh.md')
    if (monoLint) for (const r of ['L10', 'L11', 'L12', 'L13', 'L14', 'L15']) if (!rules(monoLint).has(r)) fail(`lint-import.mjs no longer reports ${r} on tests/lint/monotone.zh.md`)
    // ...and the opposite direction: a file that spends the budget, names sound and holds the band must stay clean
    const dense = run('dense.zh.md')
    // 0.7.6: dense.zh.md is one 12-shot clip (it exists to feed L14 / L15), so L22 (re-run radius) rightly speaks on it; nothing else may.
    if (dense && dense.findings.some((f) => f.rule !== 'L22')) fail(`lint-import.mjs reports findings other than L22 on tests/lint/dense.zh.md (expected none): ${[...rules(dense)].join(', ')}`)
    if (dense && !rules(dense).has('L22')) fail('lint-import.mjs no longer reports L22 on a 12-shot clip (tests/lint/dense.zh.md)')
    // 0.8.0: a deliberate dense-beat fight (8 shots, 3 s each, all attack / parry) is exempt from L22 — and nothing else may speak louder than INFO there
    const fightDense = run('fight-dense.zh.md')
    if (fightDense && rules(fightDense).has('L22')) fail('lint-import.mjs reports L22 on tests/lint/fight-dense.zh.md (a dense-beat fight is exempt)')
    // 0.8.0: a shot-level "场景：" is read: no scene-bleed (L05) for the second scene, and the sheet lists both scenes
    // 0.8.1: render / frame-rate words with no project-level "质感：" line → L23; with the line (and "禁止：") the same words are clean,
    // and the bundled validator accepts both fields
    const renderBad = run('render-look.zh.md')
    if (renderBad && !rules(renderBad).has('L23')) fail('lint-import.mjs no longer reports L23 on tests/lint/render-look.zh.md (render words but no 质感 line)')
    const renderOk = run('render-look-ok.zh.md')
    if (renderOk && rules(renderOk).has('L23')) fail('lint-import.mjs reports L23 on tests/lint/render-look-ok.zh.md (the file has a 质感 line)')
    try {
      const v = execFileSync(process.execPath, [path.join(base, 'scripts', 'validate-import.mjs'), path.join(root, 'tests', 'lint', 'render-look-ok.zh.md')], { stdio: 'pipe' }).toString()
      if (!v.includes('通过')) fail('validate-import.mjs does not accept tests/lint/render-look-ok.zh.md')
      if (v.includes('不认识') || v.includes('UNKNOWN_FIELD')) fail('validate-import.mjs reports 质感 / 禁止 as unknown fields (re-export from the product)')
    } catch (e) { fail(`validate-import.mjs rejects tests/lint/render-look-ok.zh.md (质感 / 禁止): ${String(e.stdout || e.message).trim().slice(0, 300)}`) }
    const shift = run('scene-shift.zh.md')
    if (shift && ['L05'].some((r) => rules(shift).has(r))) fail('lint-import.mjs reports scene bleed on tests/lint/scene-shift.zh.md (a shot-level 场景 is the clip\'s own scene)')
    try {
      const sheetShift = execFileSync(process.execPath, [path.join(base, 'scripts', 'make-shooting-sheet.mjs'), path.join(root, 'tests', 'lint', 'scene-shift.zh.md'), '--stdout'], { stdio: 'pipe' }).toString()
      for (const needle of ['| 场景 | 渡口 |', '| 场景 | 水中倒影 |', '[水中倒影] ']) if (!sheetShift.includes(needle)) fail(`make-shooting-sheet.mjs output for tests/lint/scene-shift.zh.md lacks: ${needle}`)
    } catch (e) { fail(`make-shooting-sheet.mjs failed on tests/lint/scene-shift.zh.md: ${String(e.stderr || e.message).trim()}`) }
    try {
      const v = execFileSync(process.execPath, [path.join(base, 'scripts', 'validate-import.mjs'), path.join(root, 'tests', 'lint', 'scene-shift.zh.md')], { stdio: 'pipe' }).toString()
      if (!v.includes('通过')) fail('validate-import.mjs does not accept tests/lint/scene-shift.zh.md')
    } catch (e) { fail(`validate-import.mjs rejects tests/lint/scene-shift.zh.md (shot-level scene): ${String(e.stdout || e.message).trim().slice(0, 300)}`) }
    // 0.8.0: a shot-level "焦段：" (number + mm) is accepted by the bundled validator and shown in the sheet's lens column
    try {
      const v = execFileSync(process.execPath, [path.join(base, 'scripts', 'validate-import.mjs'), path.join(root, 'tests', 'lint', 'focal.zh.md')], { stdio: 'pipe' }).toString()
      if (!v.includes('通过')) fail('validate-import.mjs does not accept tests/lint/focal.zh.md')
      if (v.includes('焦段') || v.includes('焦距')) fail('validate-import.mjs complains about the focal-length field on tests/lint/focal.zh.md')
    } catch (e) { fail(`validate-import.mjs rejects tests/lint/focal.zh.md (focal length): ${String(e.stdout || e.message).trim().slice(0, 300)}`) }
    try {
      const sheetFocal = execFileSync(process.execPath, [path.join(base, 'scripts', 'make-shooting-sheet.mjs'), path.join(root, 'tests', 'lint', 'focal.zh.md'), '--stdout'], { stdio: 'pipe' }).toString()
      for (const needle of ['**14mm到50mm**（已写入）', '**35-85mm**（已写入）']) if (!sheetFocal.includes(needle)) fail(`make-shooting-sheet.mjs output for tests/lint/focal.zh.md lacks: ${needle}`)
    } catch (e) { fail(`make-shooting-sheet.mjs failed on tests/lint/focal.zh.md: ${String(e.stderr || e.message).trim()}`) }
    // 0.8.0: beat-map.mjs keeps 1:1 beats clean, names a merged beat, and reads no "85mm-135mm" as a beat
    {
      const bm = path.join(base, 'scripts', 'beat-map.mjs')
      const runBm = (imp) => { try { return JSON.parse(execFileSync(process.execPath, [bm, path.join(root, 'tests', 'beat-map', 'source.txt'), path.join(root, 'tests', 'beat-map', imp), '--json'], { stdio: 'pipe' }).toString()) } catch (e) { fail(`beat-map.mjs failed on tests/beat-map/${imp}: ${String(e.stderr || e.message).trim()}`); return null } }
      const okBm = runBm('ok.zh.md')
      if (okBm && (okBm.beats !== 6 || okBm.findings.length)) fail(`beat-map.mjs expected 6 clean beats on tests/beat-map/ok.zh.md, got ${okBm.beats} beats / ${okBm.findings.length} finding(s)`)
      const mergedBm = runBm('merged.zh.md')
      if (mergedBm && !(mergedBm.findings.some((f) => f.kind === 'fewer') && mergedBm.findings.some((f) => f.kind === 'merged'))) fail('beat-map.mjs no longer reports the fewer-shots and merged-beat findings on tests/beat-map/merged.zh.md')
    }
    // ...and a 4-shot clip (good.zh.md) must stay free of it: the threshold is 5 shots, not 4
    const goodL = run('good.zh.md')
    if (goodL && rules(goodL).has('L22')) fail('lint-import.mjs reports L22 on a 4-shot clip (tests/lint/good.zh.md, threshold too eager)')
    // L16–L18 (0.7.0): a fight that never says who takes the blow, abstract expression labels, a clip seam that carries nothing —
    // and the rewritten twin of the same scene, which must stay free of all three
    const combat = run('combat.zh.md')
    if (combat) for (const r of ['L16', 'L17', 'L18']) if (!rules(combat).has(r)) fail(`lint-import.mjs no longer reports ${r} on tests/lint/combat.zh.md`)
    const combatGood = run('combat-good.zh.md')
    if (combatGood) for (const r of ['L16', 'L17', 'L18']) if (rules(combatGood).has(r)) fail(`lint-import.mjs reports ${r} on tests/lint/combat-good.zh.md (the rewritten twin must be clean of L16–L18)`)
    if (combat && combat.findings.some((f) => f.gate && ['L16', 'L17', 'L18'].includes(f.rule))) fail('L16–L18 are heuristics and must never gate a hand-over')
    // L16 counts only attack and parry shots: a clip that opens with a draw and a step, then lands 3 of 4 blows with a receiver, must not fire
    const fightRef = run('fight-ref.zh.md')
    if (fightRef && rules(fightRef).has('L16')) fail('lint-import.mjs reports L16 on tests/lint/fight-ref.zh.md (non-fight shots must stay out of the denominator)')
    // 0.7.1: L13 and L18 also read the seam between the last clip of an episode and the first clip of the next one
    const cross = run('cross.zh.md')
    if (cross) for (const r of ['L13', 'L18']) if (!rules(cross).has(r)) fail(`lint-import.mjs no longer reports ${r} across an episode break on tests/lint/cross.zh.md`)
    const crossGood = run('cross-good.zh.md')
    if (crossGood && crossGood.findings.length) fail(`lint-import.mjs reports ${crossGood.findings.length} finding(s) on tests/lint/cross-good.zh.md (expected none): ${[...rules(crossGood)].join(', ')}`)
    // 0.7.3: L19 = the first shot of a clip that opens a new scene (or the first clip of the file) names no position. It is INFO, never gate,
    // and it must agree with the shooting sheet: every clip lint calls L13 / L19 is exactly a clip the sheet leaves as "（待填）".
    const newscene = run('newscene.zh.md')
    if (newscene && !rules(newscene).has('L19')) fail('lint-import.mjs no longer reports L19 on tests/lint/newscene.zh.md')
    if (newscene && newscene.findings.some((f) => f.gate && f.rule === 'L19')) fail('L19 is a heuristic and must never gate a hand-over')
    const goodLint = run('good.zh.md')
    if (goodLint && rules(goodLint).has('L19')) fail('lint-import.mjs reports L19 on tests/lint/good.zh.md (its first shot names a position)')
    // 0.7.4: L20 = the same character faces left in one shot and right in another of the same clip, with no turn between. INFO, never gate.
    // The consistent twin (reverse shots swap screen POSITION, not FACING; one shot even says "转身") must stay free of it.
    const axisLint = run('axis.zh.md')
    if (axisLint && rules(axisLint).has('L20')) fail('lint-import.mjs reports L20 on tests/lint/axis.zh.md (facing is consistent, and the turn shot is exempt)')
    const axisFlip = run('axis-flip.zh.md')
    if (axisFlip && axisFlip.findings.filter((f) => f.rule === 'L20').length !== 1) fail('lint-import.mjs must report exactly one L20 on tests/lint/axis-flip.zh.md')
    if (axisFlip && axisFlip.findings.some((f) => f.gate && f.rule === 'L20')) fail('L20 is a heuristic and must never gate a hand-over')
    // 0.7.5: L21 = a line spoken by someone the shot's visual never names (a mouth the model cannot see). INFO, never gate;
    // 内心 / 旁白 / VO exempt; the clean fixtures must stay free of it.
    const voice = run('voiceoff.zh.md')
    if (voice && !rules(voice).has('L21')) fail('lint-import.mjs no longer reports L21 on tests/lint/voiceoff.zh.md (a line from a character not in the shot)')
    if (voice && voice.findings.some((f) => f.gate && f.rule === 'L21')) fail('L21 is a heuristic and must never gate a hand-over')
    for (const name of ['good.zh.md', 'dense.zh.md', 'cross-good.zh.md', 'combat-good.zh.md']) {
      const r = run(name)
      if (r && rules(r).has('L21')) fail(`lint-import.mjs reports L21 on tests/lint/${name} (every speaking character there is in the shot)`)
    }
    // 0.7.5: placeHits must not read a body part as a position ("右手死攥杯子" places nobody), or L19 stays silent on a
    // first shot that is purely a hand — the case that started the rule.
    {
      try {
        const lib = await import(pathToFileURL(path.join(base, 'scripts', 'lib', 'import-structure.mjs')).href)
        const bodyOnly = lib.placeHits('右手死攥玻璃泡茶杯，后颈一寸寸绷紧；眉骨压得很低', 'zh')
        if (bodyOnly.length) fail(`lib placeHits reads a body part as a position: ${JSON.stringify(bodyOnly)}`)
        if (!lib.placeHits('画左窗光扫过桌面，门在画右', 'zh').includes('画左')) fail('lib placeHits no longer sees a real position word (画左)')
        if (!lib.placeHits('右后风灯硬光', 'zh').includes('右后')) fail('lib placeHits no longer sees a compound position word (右后)')
      } catch (e) {
        fail(`lib/import-structure.mjs placeHits probe failed: ${String(e.message || e)}`)
      }
    }
    for (const name of ['newscene.zh.md', 'monotone.zh.md', 'cross.zh.md', 'good.zh.md']) {
      const r = run(name)
      if (!r) continue
      const lintBlank = r.findings.filter((f) => f.rule === 'L13' || f.rule === 'L19').length
      let sheetText = ''
      try { sheetText = execFileSync(process.execPath, [path.join(base, 'scripts', 'make-shooting-sheet.mjs'), path.join(root, 'tests', 'lint', name), '--stdout'], { stdio: 'pipe' }).toString() } catch { /* reported elsewhere */ }
      const sheetBlank = (sheetText.match(/（待填）首镜没有方位词/g) || []).length
      if (lintBlank !== sheetBlank) fail(`lint (L13+L19: ${lintBlank}) and the shooting sheet (blank blocking lines: ${sheetBlank}) disagree on tests/lint/${name}: both must use lib placeHits`)
    }
    // shooting sheet: derived blocks must be present and correct on the fixtures
    {
      const sheet = path.join(base, 'scripts', 'make-shooting-sheet.mjs')
      if (!existsSync(sheet)) fail('missing skills/topaidrama-script-import/scripts/make-shooting-sheet.mjs')
      else {
        const gen = (name, extra = []) => {
          try {
            return execFileSync(process.execPath, [sheet, path.join(root, 'tests', 'lint', name), '--stdout', ...extra], { stdio: 'pipe' }).toString()
          } catch (e) {
            fail(`make-shooting-sheet.mjs failed on tests/lint/${name}: ${String(e.stderr || e.message).trim()}`)
            return ''
          }
        }
        const g = gen('good.zh.md')
        for (const needle of ['参考图（预估，3/7）', '| 1 | 角色 | 阿渡 |', '| 3 | 场景 | 渡口 |', '场景光影基准**：', '主光是岸上风灯', '本集第一个片段', '首镜画面写到的方位', '沿首镜轴线', '禁字幕、禁水印']) if (!g.includes(needle)) fail(`make-shooting-sheet.mjs output for tests/lint/good.zh.md lacks: ${needle}`)
        // the derived blocking line must be a draft, not a claim: absent characters are named
        if (!/站位（谁在画面哪侧、朝向、间距）\*\*：首镜画面写到的方位/.test(g)) fail('make-shooting-sheet.mjs no longer drafts the blocking line from the first shot')
        const mono = gen('monotone.zh.md')
        for (const needle of ['（待填）', '禁字幕、禁水印']) if (!mono.includes(needle)) fail(`make-shooting-sheet.mjs output for tests/lint/monotone.zh.md lacks: ${needle}`)
        // 0.7.4: prohibitions follow the story's era and the declared props instead of one fixed block. The old block said "no modern
        // objects" on a modern drama, where the laptop and the glass on the desk are the content.
        if (!g.includes('禁现代物件') || !g.includes('古装向')) fail('make-shooting-sheet.mjs must add "no modern objects" on an ancient-era file (tests/lint/good.zh.md)')
        if (mono.includes('禁现代物件（')) fail('make-shooting-sheet.mjs adds "no modern objects" on a modern-era file (tests/lint/monotone.zh.md)')
        // 0.7.5: a character the file says never appears takes no reference image (the slot is wasted, and a generated face
        // can be pulled into frame); the sheet names what it skipped instead.
        const vo = gen('voiceoff.zh.md')
        if (vo.includes('| 角色 | 老周 |')) fail('make-shooting-sheet.mjs gives a reference image to a character marked 不出镜 (tests/lint/voiceoff.zh.md)')
        if (!vo.includes('不出镜、不占参考图：老周')) fail('make-shooting-sheet.mjs no longer names the off-screen character whose reference slot it skipped')
        const ax = gen('axis.zh.md')
        for (const needle of ['轴线（两人连线', '江晨 ↔ 周薄森', '朝向：江晨朝画右；周薄森朝画左', '禁重复出现的「玻璃杯」', '运镜理由']) if (!ax.includes(needle)) fail(`make-shooting-sheet.mjs output for tests/lint/axis.zh.md lacks: ${needle}`)
        if (ax.includes('禁现代物件（')) fail('make-shooting-sheet.mjs adds "no modern objects" on tests/lint/axis.zh.md (a modern military drama)')
        // 0.7.5: one generation with many cuts prints its re-run price; a 4-shot 24-second clip must not.
        if (!ax.includes('重跑代价')) fail('make-shooting-sheet.mjs no longer prints the re-run price on a 5-shot 25-second clip')
        if (g.includes('重跑代价')) fail('make-shooting-sheet.mjs prints a re-run price on a 4-shot 24-second clip (threshold too eager)')
        // 0.7.5: the compiled prompt is pasted back per clip as a blank, so "what actually reaches the model" stops being invisible.
        for (const [name, text] of [['good.zh.md', g], ['monotone.zh.md', mono], ['axis.zh.md', ax]]) {
          const blocks = text.split(/\n(?=## )/).slice(1)
          if (blocks.some((blk) => !/实际提示词[^\n]*：（待填）/.test(blk))) fail(`make-shooting-sheet.mjs: a clip block on tests/lint/${name} has no compiled-prompt blank`)
        }
        // 0.7.6: every clip block carries the per-shot lens / motive draft table (one row per shot, no new blank), and it reads the
        // move: a push gets the "close in" motive, a medium close-up gets a 50-85mm reference.
        for (const [name, text] of [['good.zh.md', g], ['monotone.zh.md', mono], ['axis.zh.md', ax]]) {
          const blocks = text.split(/\n(?=## )/).slice(1)
          if (blocks.some((blk) => !blk.includes('镜头设计（焦段建议 / 动机草稿）') || !blk.includes('| 镜 | 景别 / 角度 / 运镜 | 焦段参考 |'))) fail(`make-shooting-sheet.mjs: a clip block on tests/lint/${name} has no lens / motive table`)
        }
        if (!ax.includes('| 4 | 中景 / 平视 / 推 | 35–50mm | 逼近情绪或信息 |') || !ax.includes('| 2 | 近景 / 仰拍 / 固定 | 50–85mm |')) fail('make-shooting-sheet.mjs lens / motive draft no longer follows the shot size and move (tests/lint/axis.zh.md)')
        // every clip block carries the camera-reason line, as a blank to fill
        for (const [name, text] of [['good.zh.md', g], ['monotone.zh.md', mono], ['axis.zh.md', ax]]) {
          const blocks = text.split(/\n(?=## )/).slice(1)
          if (blocks.some((blk) => !/运镜理由[^\n]*：（待填）/.test(blk))) fail(`make-shooting-sheet.mjs: a clip block on tests/lint/${name} has no camera-reason blank`)
        }
        const b = gen('bad.zh.md')
        if (!b.includes('声明了道具却没在画面里点名')) fail('make-shooting-sheet.mjs does not warn about the unnamed prop on tests/lint/bad.zh.md')
        if (!b.includes('场景光影基准**：（场景描述里没有主光说明')) fail('make-shooting-sheet.mjs does not flag the missing key light on tests/lint/bad.zh.md')
        if (!b.includes('片段独立出片、没有尾帧接力')) fail('make-shooting-sheet.mjs lost the same-scene continuity note')
        if (!b.includes('本片段换了场景')) fail('make-shooting-sheet.mjs lost the scene-change note')
        const e = gen('bad.en.md')
        if (!e.includes('Reference images (estimate')) fail('make-shooting-sheet.mjs English output lacks the reference block on tests/lint/bad.en.md')
      }
    }
    // gate: --gate fails only on the must-fix rules; default stays advisory
    {
      const run = (name, extra) => { try { execFileSync(process.execPath, [lint, path.join(root, 'tests', 'lint', name), ...extra], { stdio: 'pipe' }); return 0 } catch (e) { return e.status ?? 1 } }
      if (run('bad.zh.md', ['--gate']) !== 1) fail('lint-import.mjs --gate must exit 1 on tests/lint/bad.zh.md (must-fix items present)')
      if (run('good.zh.md', ['--gate']) !== 0) fail('lint-import.mjs --gate must exit 0 on tests/lint/good.zh.md')
      if (run('dense.zh.md', ['--gate']) !== 0) fail('lint-import.mjs --gate must exit 0 on tests/lint/dense.zh.md')
      if (bad && !bad.findings.some((f) => f.gate && f.rule === 'L02') ) fail('lint-import.mjs no longer marks L02 as a gate rule')
    }
    // sheet --check and overwrite protection
    {
      const sheet = path.join(base, 'scripts', 'make-shooting-sheet.mjs')
      const tmp = mkdtempSync(path.join(tmpdir(), 'tpd-sheet-'))
      try {
        const out = path.join(tmp, 'mono-拍摄单.md')
        execFileSync(process.execPath, [sheet, path.join(root, 'tests', 'lint', 'monotone.zh.md'), '--out', out], { stdio: 'pipe' })
        const status = (args) => { try { execFileSync(process.execPath, [sheet, ...args], { stdio: 'pipe' }); return 0 } catch (e) { return e.status ?? 1 } }
        // monotone.zh.md's second clip opens without a position: the sheet must leave exactly that one blank
        if (status(['--check', out]) !== 1) fail('make-shooting-sheet.mjs --check must exit 1 on a sheet with a blank')
        // 0.7.5: the sheet path is the argument after --check. With the import file first, 0.7.4 fell back to the import
        // file, found no blanks in it, printed "complete" and exited 0 on a sheet that still had blanks.
        if (status([path.join(root, 'tests', 'lint', 'monotone.zh.md'), '--check', out]) !== 1) fail('make-shooting-sheet.mjs --check silently checks the IMPORT file when the import path comes first')
        if (status([path.join(root, 'tests', 'lint', 'monotone.zh.md'), '--out', out]) !== 2) fail('make-shooting-sheet.mjs must refuse to overwrite an existing sheet without --force')
        writeFileSync(out, readFileSync(out, 'utf8').replaceAll('（待填）', '已填'))
        if (status(['--check', out]) !== 0) fail('make-shooting-sheet.mjs --check must exit 0 on a filled sheet')
      } finally {
        rmSync(tmp, { recursive: true, force: true })
      }
    }
    // advisory only: it must never fail an import, so exit code is 0 without --strict
    try {
      execFileSync(process.execPath, [lint, path.join(root, 'tests', 'lint', 'bad.zh.md')], { stdio: 'pipe' })
    } catch {
      fail('lint-import.mjs must exit 0 without --strict')
    }
  }
}

// llms.txt
const llms = path.join(root, 'llms.txt')
if (!existsSync(llms)) fail('missing llms.txt')
else checkLinks(llms)

// leftovers (skip generated references: they are product prompts and may contain the words legitimately)
function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    if (n === '.git' || n === 'node_modules' || n === 'references') continue
    const p = path.join(dir, n)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(md|txt|json|mjs|ts)$/.test(n) && n !== 'check.mjs') out.push(p)
  }
  return out
}
for (const p of walk(root)) {
  const t = readFileSync(p, 'utf8')
  if (/\b(TODO|FIXME)\b/.test(t)) fail(`${rel(p)}: contains TODO/FIXME`)
}

if (errors.length) {
  console.error(`✗ ${errors.length} problem(s):\n` + errors.map((e) => `  - ${e}`).join('\n'))
  process.exit(1)
}
console.log(`✓ ok — ${skillNames.length} skills: ${skillNames.join(', ')}`)

