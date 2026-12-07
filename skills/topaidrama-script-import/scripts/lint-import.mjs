#!/usr/bin/env node
/**
 * Picture-quality lint for a TopAIDrama import file (the B version: script + clips + shots).
 *
 *   node lint-import.mjs <file|-> [--lang en|zh] [--json] [--strict] [--version]
 *
 * This is NOT the importer's parser (that is validate-import.mjs, run it first). The importer only decides whether a
 * file is accepted. This script looks at what decides how the footage looks: thin shot text, every shot "static",
 * a close-up that moves, a clip whose shot text mentions another scene's floor, a scene description with no key light.
 *
 * Everything here is advice. Exit code is 0 unless --strict is given (then 1 when any WARN is reported), so it can
 * never block an import. No dependencies, Node.js 18+.
 *
 * Deliberately NOT checked: dialogue density, how many close-ups a clip "should" have, shot-length caps. Those rules
 * force rewrites of the story (or contradict the template's 4 / 6 / 8 s shot tiers). The importer already reports
 * verbatim-line and reference-image problems, so they are not repeated here.
 */
import { readFileSync } from 'node:fs'

// ---------------------------------------------------------------- vocab (zh + en)
const L = {
  zh: {
    h: { project: '项目信息', chars: '角色', scenes: '场景', props: '道具', skills: '招式', eps: '剧集' },
    f: { desc: '描述', descEn: '英文描述', summary: '简介', scene: '场景', props: '道具', size: '景别', angle: '角度', cam: '运镜', visual: '画面', speaker: '说话人', line: '台词' },
    ep: /^###\s*第\s*(\d+)\s*集/,
    clip: /^####\s*片段\s*(\d+)/,
    shot: /^分镜\s*(\d+)\s*[｜|]\s*(\d+)\s*秒\s*[-–—]\s*(\d+)\s*秒/,
    sep: /^([^：:]{1,8})[：:]\s*(.*)$/,
  },
  en: {
    h: { project: 'Project', chars: 'Characters', scenes: 'Scenes', props: 'Props', skills: 'Skills', eps: 'Episodes' },
    f: { desc: 'Description', descEn: 'English description', summary: 'Summary', scene: 'Scene', props: 'Props', size: 'Shot size', angle: 'Angle', cam: 'Camera', visual: 'Visual', speaker: 'Speaker', line: 'Line' },
    ep: /^###\s*Episode\s*(\d+)/i,
    clip: /^####\s*Clip\s*(\d+)/i,
    shot: /^Shot\s*(\d+)\s*\|\s*(\d+)\s*s\s*[-–—]\s*(\d+)\s*s/i,
    sep: /^([A-Za-z][A-Za-z ]{0,30}):\s*(.*)$/,
  },
}

const CLOSEUPS = new Set(['特写', '大特写', 'close-up', 'extreme close-up', 'close up', 'extreme close up'])
const STATIC = new Set(['固定', 'static', 'fixed', 'locked', 'locked-off'])
const stripSpeed = (s) => s.trim().replace(/^(慢|快)/, '').replace(/^(slow|fast)\s+/i, '').replace(/固定微震$/, '固定')

// A scene description that states where the key light comes from. Plain "warm light" does not count.
const KEY_LIGHT_ZH = /主光|唯一光源|光源|逆光|侧光|顶光|斜照|斜切|斜射|补光|暗部|硬光|柔光|不用平光/
const KEY_LIGHT_EN = /key light|light source|backlit|back-?light|side light|rim light|fill light|diagonal|raking|hard-edged|hard light|soft light|shadows?\b/i

// Ground / floor materials: a shot that names one the clip's own scene does not have is usually the previous scene leaking in.
const MATERIALS_ZH = ['青石板', '石板', '方砖', '青砖', '砖地', '泥地', '土路', '木地板', '草地', '雪地', '沙地', '碎石', '冰面', '石阶']
const MATERIALS_EN = ['flagstone', 'cobblestone', 'floor tile', 'square tile', 'brick floor', 'dirt road', 'wooden floor', 'grass', 'snow', 'sand', 'ice', 'stone steps']

// ---------------------------------------------------------------- args
const argv = process.argv.slice(2)
const flag = (n) => argv.includes(n)
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined }
if (flag('--version')) { console.log('lint-import 1'); process.exit(0) }
const file = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--lang')
if (!file) {
  console.error('Usage: node lint-import.mjs <file|-> [--lang en|zh] [--json] [--strict] | --version')
  process.exit(2)
}
let text
try {
  text = readFileSync(file === '-' ? 0 : file, 'utf8')
} catch (e) {
  console.error(`cannot read ${file}: ${e.message}`)
  process.exit(2)
}
text = text.replace(/^﻿/, '')
const lines = text.split(/\r?\n/)

// File language = the headings it uses; --lang only picks the language of the messages.
const fileLang = lines.some((l) => /^##\s*项目信息/.test(l)) ? 'zh' : lines.some((l) => /^##\s*Project\b/i.test(l)) ? 'en' : 'zh'
const V = L[fileLang]
const msgLang = opt('--lang') === 'en' || opt('--lang') === 'zh' ? opt('--lang') : fileLang

// ---------------------------------------------------------------- parse (line based, only what the rules need)
const scenes = new Map() // name -> { line, desc, descEn, summary }
const propsMap = new Map() // same shape; only Summary is used
const clips = [] // { ep, n, line, scene, shots: [] }
let section = ''
let curScene = null
let curEp = 0
let curClip = null
let curShot = null

const sectionOf = (title) => Object.entries(V.h).find(([, v]) => v.toLowerCase() === title.trim().toLowerCase())?.[0] || ''
lines.forEach((raw, idx) => {
  const ln = idx + 1
  const l = raw.trim()
  if (!l) return
  let m
  if (/^##\s+[^#]/.test(l)) {
    section = sectionOf(l.replace(/^##\s+/, ''))
    curScene = curClip = curShot = null
    return
  }
  if (section === 'scenes' || section === 'props') {
    if ((m = /^###\s+(.+)$/.exec(l))) {
      curScene = { name: m[1].trim(), line: ln, desc: '', descEn: '', summary: '' }
      ;(section === 'scenes' ? scenes : propsMap).set(curScene.name, curScene)
      return
    }
    if (curScene && (m = V.sep.exec(l))) {
      if (m[1] === V.f.desc) curScene.desc = m[2]
      else if (m[1] === V.f.descEn) curScene.descEn = m[2]
      else if (m[1] === V.f.summary) curScene.summary = m[2]
    }
    return
  }
  if (section !== 'eps') return
  if ((m = V.ep.exec(l))) { curEp = Number(m[1]); curClip = curShot = null; return }
  if ((m = V.clip.exec(l))) {
    curClip = { ep: curEp, n: Number(m[1]), line: ln, scene: '', props: [], shots: [] }
    clips.push(curClip)
    curShot = null
    return
  }
  if (!curClip) return
  if ((m = V.shot.exec(l))) {
    curShot = { n: Number(m[1]), start: Number(m[2]), end: Number(m[3]), line: ln, size: '', angle: '', cam: '', visual: '', visualLine: ln, speaker: '', textLine: '' }
    curClip.shots.push(curShot)
    return
  }
  if ((m = V.sep.exec(l))) {
    const [, k, v] = m
    if (!curShot) {
      if (k === V.f.scene) curClip.scene = v.trim()
      else if (k === V.f.props) curClip.props = v.split(/[、,，]\s*/).map((x) => x.trim()).filter(Boolean)
      return
    }
    if (k === V.f.size) curShot.size = v.trim().toLowerCase()
    else if (k === V.f.angle) curShot.angle = v.trim()
    else if (k === V.f.cam) curShot.cam = v.trim().toLowerCase()
    else if (k === V.f.visual) { curShot.visual = v.trim(); curShot.visualLine = ln }
    else if (k === V.f.speaker) curShot.speaker = v.trim()
  }
})

// ---------------------------------------------------------------- messages
const T = {
  thin: {
    zh: (list, min) => `分镜 ${list.map((x) => x.n).join('、')} 的画面偏薄（${list.map((x) => x.chars).join(' / ')} 字，建议 ≥${min}）：只写了人物动作，没有背景元素和光线，模型会自补背景，镜与镜之间背景不一致。每镜补一处背景锚点（场景里真实有的物件）和一处光线落点即可，仍在 60 字以内。`,
    en: (list, min) => `Shot ${list.map((x) => x.n).join(', ')}: visual is thin (${list.map((x) => x.chars).join(' / ')} characters, aim for ≥${min}). It gives the action but no background or light, so the model invents a background and it drifts from shot to shot. Add one background anchor (a thing this scene really has) and one light cue per shot, staying under the limit.`,
  },
  closeupMove: {
    zh: (s, c) => `「${s}」配「${c}」：特写和大特写必须固定，运动的特写出片容易糊脸。把运镜改成「固定」，或把景别放宽到近景。`,
    en: (s, c) => `"${s}" with "${c}": close-ups must stay static, a moving close-up tends to smear the face. Set the camera to static or widen to a medium close-up.`,
  },
  staticHeavy: {
    zh: (p, a, b) => `这一片段 ${b} 个镜头里 ${a} 个是「固定」（${p}%）：全程固定看起来像人打完还站在原地。把有动机的镜改成推（逼近情绪）、拉（揭示环境）、跟随（人物位移）、横移或摇（视线转移）；特写保持固定。`,
    en: (p, a, b) => `${a} of ${b} shots in this clip are static (${p}%). Give shots with a reason a move: push in for pressure, pull out to reveal, follow for travel, pan for a glance; keep close-ups static.`,
  },
  staticWhole: {
    zh: (p, a, b) => `整份文件 ${b} 个镜头里 ${a} 个是「固定」（${p}%）。运镜是可选字段，不写就是固定；有意识地给非特写镜头选运镜，整体观感会明显不同。`,
    en: (p, a, b) => `${a} of ${b} shots in the whole file are static (${p}%). Camera is optional and unset means static; choose a move on purpose for non-close-up shots.`,
  },
  uniform: {
    zh: (d) => `这一片段所有镜头都是 ${d} 秒。快节奏的镜头给最短档，铺垫和收势给长档，全一样会显得平。`,
    en: (d) => `Every shot in this clip lasts ${d} s. Shorter shots for fast beats, longer for set-up and aftermath; identical lengths read flat.`,
  },
  bleedScene: {
    zh: (x, here) => `画面里写了另一个场景的名字「${x}」，但本片段的场景是「${here}」。一个片段只发生在一个场景里：要么把这句挪进正确的片段，要么改写。`,
    en: (x, here) => `The shot text names another scene, "${x}", but this clip is set in "${here}". A clip happens in one scene: move this shot to the right clip or rewrite it.`,
  },
  bleedMaterial: {
    zh: (m, here, other) => `画面写了「${m}」，但本片段的场景「${here}」里没有它，它出自场景「${other}」。多半是上一个场景的画面串了过来：改成本场景有的地面或物件。`,
    en: (m, here, other) => `The shot text mentions "${m}", which scene "${here}" does not have; it belongs to scene "${other}". Probably the previous scene leaking in: use something this scene actually has.`,
  },
  propUnnamed: {
    zh: (names) => `片段声明了道具「${names.join('、')}」，但没有一个分镜的画面里用原名点到它：平台只给画面里点了名的道具附参考图，声明了不写，视频里就没有这件道具的参考（常见情形：只写了「拨弦」「琴弦」，没写「焦尾琴」）。要它出镜，就在相关分镜的画面里写出它的原名；不需要它出镜，就从声明里去掉。`,
    en: (names) => `The clip declares the prop "${names.join(', ')}" but no shot's visual names it by its defined name. The platform attaches a prop's reference image only when a visual names it, so the video gets no reference for it (typical: the visual says "plucks the string" but never "the burnt-tail zither"). Name it in the shots where it appears, or drop it from the declaration.`,
  },
  summaryBookkeeping: {
    zh: (kind, name, kept) => `${kind}「${name}」的简介开头会原样进视频提示词的「保留…」（实际取到：${kept}），但里面有剧情备注（第几集、「…的地方」「…所在」之类），没有视觉信息。28 字内全部写外观或光影特征，剧情用途放到 28 字之后，或不写。`,
    en: (kind, name, kept) => `The summary of ${kind} "${name}" opens the video prompt's "keep…" line verbatim (what gets taken: ${kept}), but that part contains story bookkeeping (episode numbers, "where X happens"), not looks. Spend the first 28 characters on looks or light; put the story use after them, or omit it.`,
  },
  cameraMonotone: {
    zh: (what, a, b) => what === 'file' ? `运镜「${a}」占了全文 ${b}% 的镜头：把「一律固定」换成「一律推」只是换了一种单调。每种运镜都该有动机（推=逼近、拉=揭示、跟随=位移、横移=沿物体看、摇=视线转移），同一种运镜别超过三成。` : `这一片段连续 ${b} 个镜头都是「${a}」：连续同一种运镜容易让节奏机械，中间换成固定或另一种有动机的运镜。`,
    en: (what, a, b) => what === 'file' ? `Camera move "${a}" is ${b}% of all shots: swapping "always static" for "always push" is just another monotony. Every move needs a reason (push = closing in, pull = reveal, follow = travel, slide = look along, pan = a glance); keep any one move under about 30%.` : `${b} shots in a row in this clip use "${a}": repeating one move mechanically flattens the rhythm; break it with a static shot or a different motivated move.`,
  },
  noKeyLight: {
    zh: (name) => `场景「${name}」的描述里没有交代主光：光从哪个方向来、什么质感、暗部偏什么色。场景图和视频的光线完全靠它，只写"昏黄灯光"模型会打平光。建议加一句，例如：主光是右后方门缝漏出的暖灯，硬光，地面映出一道亮带，暗部偏冷青，不用平光。`,
    en: (name) => `Scene "${name}" does not say where the key light comes from, how hard it is, or what colour the shadows take. The scene image and the video lean on it entirely; "warm light" alone gives flat lighting. Add a sentence, e.g. "The key light is warm lamplight leaking hard-edged from a door crack at the right rear, a bright streak on the floor, shadows tinted cold teal, no flat lighting."`,
  },
  enNoKeyLight: {
    zh: (name) => `场景「${name}」的「英文描述」里没有主光交代，而出图时优先取英文描述（中文描述只是兜底）。把主光那句也写进英文描述。`,
    en: (name) => `Scene "${name}" has an English description without a key-light statement. When one exists the scene image is drawn from it, not from the primary-language text; put the key-light sentence there too.`,
  },
}
const RULE = {
  thin: ['L01', '画面过薄', 'thin visual'],
  closeupMove: ['L02', '特写不固定', 'moving close-up'],
  staticHeavy: ['L03', '固定镜过多', 'too many static shots'],
  uniform: ['L04', '镜长雷同', 'uniform shot length'],
  bleedScene: ['L05', '场景串味', 'scene bleed'],
  bleedMaterial: ['L05', '场景串味', 'scene bleed'],
  propUnnamed: ['L07', '道具未点名', 'prop never named'],
  summaryBookkeeping: ['L08', '简介开头是剧情备注', 'summary opens with story notes'],
  cameraMonotone: ['L09', '运镜单调', 'monotonous camera'],
  noKeyLight: ['L06', '场景缺主光', 'scene without key light'],
  enNoKeyLight: ['L06', '场景缺主光', 'scene without key light'],
  staticWhole: ['L03', '固定镜过多', 'too many static shots'],
}

// ---------------------------------------------------------------- rules
const findings = []
const add = (key, level, line, where, ...args) =>
  findings.push({ rule: RULE[key][0], title: RULE[key][msgLang === 'zh' ? 1 : 2], level, line, where, message: T[key][msgLang](...args) })

const THIN_MIN = fileLang === 'zh' ? 30 : 100
const THIN_MIN_CLOSEUP = fileLang === 'zh' ? 20 : 70 // insert / detail shots are short on purpose
const chars = (s) => [...s].length
const whereClip = (c) => (msgLang === 'zh' ? `第${c.ep}集 片段${c.n}` : `Ep ${c.ep} Clip ${c.n}`)
const whereShot = (c, s) => whereClip(c) + (msgLang === 'zh' ? ` 分镜${s.n}` : ` Shot ${s.n}`)

const usedScenes = new Set(clips.map((c) => c.scene).filter(Boolean))
const materials = fileLang === 'zh' ? MATERIALS_ZH : MATERIALS_EN
const sceneText = (name) => ((scenes.get(name)?.desc || '') + ' ' + (scenes.get(name)?.descEn || '')).toLowerCase()

let shotTotal = 0
let staticTotal = 0
let visualSum = 0
const camCount = {}
for (const c of clips) {
  const here = c.scene
  let staticInClip = 0
  let prevCam = ''
  let run = 0
  let runReported = false
  const thinShots = []
  for (const s of c.shots) {
    shotTotal++
    const cam = stripSpeed(s.cam || '') || (fileLang === 'zh' ? '固定' : 'static')
    const isStatic = STATIC.has(cam)
    if (isStatic) { staticInClip++; staticTotal++ }
    camCount[cam] = (camCount[cam] || 0) + 1
    if (!isStatic && cam === prevCam) run++
    else { run = isStatic ? 0 : 1; runReported = false }
    prevCam = cam
    if (run >= 3 && !runReported) { add('cameraMonotone', 'WARN', s.visualLine, whereShot(c, s), 'clip', cam, run); runReported = true }
    const n = chars(s.visual)
    visualSum += n
    if (s.visual && n < (CLOSEUPS.has(s.size) ? THIN_MIN_CLOSEUP : THIN_MIN)) thinShots.push({ n: s.n, chars: n, line: s.visualLine })
    if (CLOSEUPS.has(s.size) && s.cam && !isStatic) add('closeupMove', 'WARN', s.visualLine, whereShot(c, s), s.size, s.cam)
    // scene bleed: another scene's name, or a ground material that only another scene has
    if (s.visual && here) {
      const vis = s.visual.toLowerCase()
      for (const other of scenes.keys()) {
        if (other !== here && vis.includes(other.toLowerCase())) add('bleedScene', 'WARN', s.visualLine, whereShot(c, s), other, here)
      }
      const mine = sceneText(here)
      for (const m of materials) {
        if (!vis.includes(m) || mine.includes(m)) continue
        const owner = [...scenes.keys()].find((k) => k !== here && sceneText(k).includes(m))
        if (owner) add('bleedMaterial', 'WARN', s.visualLine, whereShot(c, s), m, here, owner)
      }
    }
  }
  const unnamed = c.props.filter((name) => !c.shots.some((x) => x.visual.includes(name)))
  if (unnamed.length) add('propUnnamed', 'WARN', c.line, whereClip(c), unnamed)
  if (thinShots.length) add('thin', 'WARN', thinShots[0].line, whereClip(c), thinShots, THIN_MIN)
  if (c.shots.length >= 3) {
    const p = Math.round((staticInClip / c.shots.length) * 100)
    if (p > 70) add('staticHeavy', 'WARN', c.line, whereClip(c), p, staticInClip, c.shots.length)
    const durs = c.shots.map((s) => s.end - s.start)
    if (durs.every((d) => d === durs[0])) add('uniform', 'INFO', c.line, whereClip(c), durs[0])
  }
}
if (shotTotal >= 8) {
  for (const [cam, n] of Object.entries(camCount)) {
    if (STATIC.has(cam)) continue
    const pct = Math.round((n / shotTotal) * 100)
    if (pct > 35) add('cameraMonotone', 'WARN', 0, msgLang === 'zh' ? '全文' : 'whole file', 'file', cam, pct)
  }
}
// the platform keeps the leading clauses of a scene / prop summary, at most 28 characters in total, as the video's "keep…" line
const keptClauses = (summary) => {
  const out = []
  let total = 0
  for (const c of summary.replace(/\s+/g, '').split(/[，,。；;、]/u).filter(Boolean)) {
    if (total + [...c].length > 28) break
    out.push(c)
    total += [...c].length
  }
  return out
}
const BOOKKEEPING = /第\s*\d+\s*[集季章]|的地方|所在|开场|主戏|first appears|where \w+ happens|episode \d+/i
for (const [map, kind] of [[scenes, msgLang === 'zh' ? '场景' : 'scene'], [propsMap, msgLang === 'zh' ? '道具' : 'prop']]) {
  for (const [name, item] of map) {
    if (map === scenes && !usedScenes.has(name)) continue
    const kept = keptClauses(item.summary || '')
    if (kept.length && BOOKKEEPING.test(kept.join('、'))) add('summaryBookkeeping', 'WARN', item.line, `${kind}「${name}」`, kind, name, kept.join('、'))
  }
}
if (shotTotal >= 6) {
  const p = Math.round((staticTotal / shotTotal) * 100)
  if (p > 70) add('staticWhole', 'WARN', 0, msgLang === 'zh' ? '全文' : 'whole file', p, staticTotal, shotTotal)
}
for (const name of usedScenes) {
  const sc = scenes.get(name)
  if (!sc) continue
  const hasKey = (t, re) => re.test(t)
  const primaryHasKey = hasKey(sc.desc, fileLang === 'zh' ? KEY_LIGHT_ZH : KEY_LIGHT_EN)
  if (!primaryHasKey) add('noKeyLight', 'WARN', sc.line, msgLang === 'zh' ? `场景「${name}」` : `Scene "${name}"`, name)
  else if (fileLang === 'zh' && sc.descEn && !hasKey(sc.descEn, KEY_LIGHT_EN)) add('enNoKeyLight', 'WARN', sc.line, `场景「${name}」`, name)
}

findings.sort((a, b) => a.line - b.line)
const warn = findings.filter((f) => f.level === 'WARN').length
const stats = {
  clips: clips.length,
  shots: shotTotal,
  avgVisualChars: shotTotal ? Number((visualSum / shotTotal).toFixed(1)) : 0,
  camera: camCount,
  staticPercent: shotTotal ? Math.round((staticTotal / shotTotal) * 100) : 0,
}

// ---------------------------------------------------------------- output
if (flag('--json')) {
  console.log(JSON.stringify({ file: file === '-' ? '<stdin>' : file, language: fileLang, stats, findings }, null, 2))
} else {
  const zh = msgLang === 'zh'
  console.log(zh ? `TopAIDrama 画面质量建议（不影响导入，只供参考）: ${file}` : `TopAIDrama picture-quality advice (never blocks an import): ${file}`)
  if (!clips.length) console.log(zh ? '没有读到任何片段（这是 B 版导入文件吗？）。' : 'No clips found (is this a B-version import file?).')
  for (const f of findings) {
    console.log(`\n${f.level === 'WARN' ? '▲' : '·'} [${f.rule} ${f.title}] ${f.where}${f.line ? (zh ? `（第 ${f.line} 行）` : ` (line ${f.line})`) : ''}\n  ${f.message}`)
  }
  const cams = Object.entries(camCount).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}×${v}`).join(' ')
  console.log(`\n${zh ? '统计' : 'Stats'}: ${stats.clips} ${zh ? '片段' : 'clips'} · ${stats.shots} ${zh ? '镜头' : 'shots'} · ${zh ? '画面平均' : 'avg visual'} ${stats.avgVisualChars} ${zh ? '字' : 'chars'} · ${zh ? '运镜' : 'camera'} ${cams || '-'}`)
  console.log(findings.length ? (zh ? `共 ${findings.length} 条建议（${warn} 条 ▲）。` : `${findings.length} note(s) (${warn} marked ▲).`) : zh ? '没有建议。' : 'Nothing to report.')
}
process.exit(flag('--strict') && warn ? 1 : 0)
