/**
 * Line-based reader for a TopAIDrama import file (zh or en headings), shared by lint-import.mjs and
 * make-shooting-sheet.mjs. It is NOT the importer's parser (validate-import.mjs is): it only pulls out what the
 * advisory tools need, tolerates what the importer would reject, and never throws on content.
 */

export const L = {
  zh: {
    h: { project: '项目信息', chars: '角色', scenes: '场景', props: '道具', skills: '招式', eps: '剧集' },
    f: { desc: '描述', descEn: '英文描述', summary: '简介', scene: '场景', props: '道具', chars: '出场角色', size: '景别', angle: '角度', cam: '运镜', focal: '焦段', visual: '画面', speaker: '说话人', line: '台词', aliases: '别名', appearance: '外貌', era: '时代', genre: '题材', model: '视频模型', title: '剧名' },
    ep: /^###\s*第\s*(\d+)\s*集\s*[：:]?\s*(.*)$/,
    clip: /^####\s*片段\s*(\d+)/,
    shot: /^分镜\s*(\d+)\s*[｜|]\s*(\d+)\s*秒\s*[-–—]\s*(\d+)\s*秒/,
    sep: /^([^：:]{1,8})[：:]\s*(.*)$/,
  },
  en: {
    h: { project: 'Project', chars: 'Characters', scenes: 'Scenes', props: 'Props', skills: 'Skills', eps: 'Episodes' },
    f: { desc: 'Description', descEn: 'English description', summary: 'Summary', scene: 'Scene', props: 'Props', chars: 'Characters', size: 'Shot size', angle: 'Angle', cam: 'Camera', focal: 'Focal length', visual: 'Visual', speaker: 'Speaker', line: 'Line', aliases: 'Aliases', appearance: 'Appearance', era: 'Era', genre: 'Genre', model: 'Video model', title: 'Title' },
    ep: /^###\s*Episode\s*(\d+)\s*[：:]?\s*(.*)$/i,
    clip: /^####\s*Clip\s*(\d+)/i,
    shot: /^Shot\s*(\d+)\s*\|\s*(\d+)\s*s\s*[-–—]\s*(\d+)\s*s/i,
    sep: /^([A-Za-z][A-Za-z ]{0,30}):\s*(.*)$/,
  },
}

export function detectLang(text) {
  const lines = text.split(/\r?\n/)
  if (lines.some((l) => /^##\s*项目信息/.test(l))) return 'zh'
  if (lines.some((l) => /^##\s*Project\b/i.test(l))) return 'en'
  return 'zh'
}

/**
 * @returns {{ fileLang: 'zh'|'en', V: object, project: Record<string,string>, characters: Map, scenes: Map, propsMap: Map,
 *   episodes: Map<number,string>, clips: Array }}
 *   scenes / propsMap / characters: name -> { name, line, desc, descEn, summary, aliases[] }
 *   clips: { ep, n, line, scene, props[], shots: [{ n, start, end, line, size, angle, cam, visual, visualLine, speaker, text }] }
 */
export function parseImport(rawText) {
  const text = rawText.replace(/^﻿/, '')
  const lines = text.split(/\r?\n/)
  const fileLang = detectLang(text)
  const V = L[fileLang]
  const project = {}
  const characters = new Map()
  const scenes = new Map()
  const propsMap = new Map()
  const episodes = new Map()
  const clips = []
  let section = ''
  let cur = null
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
      cur = curClip = curShot = null
      return
    }
    if (section === 'project') {
      if ((m = V.sep.exec(l))) project[m[1].trim()] = m[2].trim()
      return
    }
    if (section === 'scenes' || section === 'props' || section === 'chars') {
      if ((m = /^###\s+(.+)$/.exec(l))) {
        cur = { name: m[1].trim(), line: ln, desc: '', descEn: '', summary: '', appearance: '', era: '', aliases: [] }
        ;(section === 'scenes' ? scenes : section === 'props' ? propsMap : characters).set(cur.name, cur)
        return
      }
      if (cur && (m = V.sep.exec(l))) {
        if (m[1] === V.f.desc) cur.desc = m[2]
        else if (m[1] === V.f.descEn) cur.descEn = m[2]
        else if (m[1] === V.f.summary) cur.summary = m[2]
        else if (m[1] === V.f.appearance) cur.appearance = m[2]
        else if (m[1] === V.f.era) cur.era = m[2].trim()
        else if (m[1] === V.f.aliases) cur.aliases = m[2].split(/[、,，]\s*/).map((x) => x.trim()).filter(Boolean)
      }
      return
    }
    if (section !== 'eps') return
    if ((m = V.ep.exec(l))) {
      curEp = Number(m[1])
      episodes.set(curEp, (m[2] || '').trim())
      curClip = curShot = null
      return
    }
    if ((m = V.clip.exec(l))) {
      curClip = { ep: curEp, n: Number(m[1]), line: ln, scene: '', props: [], characters: [], shots: [] }
      clips.push(curClip)
      curShot = null
      return
    }
    if (!curClip) return
    if ((m = V.shot.exec(l))) {
      curShot = { n: Number(m[1]), start: Number(m[2]), end: Number(m[3]), line: ln, scene: '', size: '', angle: '', cam: '', focal: '', visual: '', visualLine: ln, speaker: '', text: '' }
      curClip.shots.push(curShot)
      return
    }
    if ((m = V.sep.exec(l))) {
      const [, k, v] = m
      if (!curShot) {
        if (k === V.f.scene) curClip.scene = v.trim()
        else if (k === V.f.chars) curClip.characters = v.split(/[、,，]s*/).map((x) => x.trim()).filter(Boolean)
        else if (k === V.f.props) curClip.props = v.split(/[、,，]\s*/).map((x) => x.trim()).filter(Boolean)
        return
      }
      if (k === V.f.scene) curShot.scene = v.trim()
      else if (k === V.f.size) curShot.size = v.trim().toLowerCase()
      else if (k === V.f.angle) curShot.angle = v.trim()
      else if (k === V.f.cam) curShot.cam = v.trim().toLowerCase()
      else if (k === V.f.focal || (V === L.zh && k === '焦距')) curShot.focal = v.trim()
      else if (k === V.f.visual) { curShot.visual = v.trim(); curShot.visualLine = ln }
      else if (k === V.f.speaker) curShot.speaker = v.trim()
      else if (k === V.f.line) curShot.text = v.trim()
    }
  })
  // 0.8.0: a shot may carry its own "Scene:" line (the scene changes from that shot on, later shots keep it, the first shot keeps the clip's).
  for (const c of clips) {
    let cur = c.scene
    c.sceneList = c.scene ? [c.scene] : []
    for (const s of c.shots) {
      if (s.scene) cur = s.scene
      s.sceneEff = cur
      if (cur && !c.sceneList.includes(cur)) c.sceneList.push(cur)
    }
  }
  return { fileLang, V, project, characters, scenes, propsMap, episodes, clips }
}

/**
 * The platform turns the leading clauses of a scene / prop summary (or a character's appearance) into the video
 * prompt's "keep…" line: whole clauses, at most 28 characters in total.
 */
export function keptClauses(text, budget = 28) {
  const out = []
  let total = 0
  const raw = String(text || '')
  // Chinese text has no meaningful spaces; English keeps single spaces between words.
  const flat = /[一-鿿]/.test(raw) ? raw.replace(/\s+/g, '') : raw.replace(/\s+/g, ' ').trim()
  for (const c of flat.split(/[，,。；;、]/u).map((x) => x.trim()).filter(Boolean)) {
    if (total + [...c].length > budget) break
    out.push(c)
    total += [...c].length
  }
  return out
}

/**
 * Position words in a shot's visual (who is on which side). ONE definition for lint-import.mjs (L13 / L19) and
 * make-shooting-sheet.mjs (the blocking line), so "lint is silent but the sheet says (to fill)" cannot happen.
 * Returns the distinct matches; empty = the shot names no position.
 */
const PLACE_RE = {
  zh: /(?:画面)?(?:左后|右后|左前|右前|左侧|右侧|画左|画右|画外|左|右|前|后|居中|中央|门内|门口|墙边|窗前|背对|面向)/g,
  en: /(left|right|behind|in front|inside|doorway|centred|centered|corner|facing|turns away|off.?screen)/gi,
}
/**
 * 0.7.5: a bare 左/右/前/后 glued to a body part is not a position. "右手死攥玻璃泡茶杯" and "后颈一寸寸绷紧" put nobody
 * anywhere on screen, yet the single character matched and the shot counted as placed — which is why L19 stayed silent on a
 * first shot that was purely a hand. The compound words (画左 / 右后 / 左前 …) are matched whole and never reach this test.
 */
const BODY_AFTER = new Set('手脚肩臂腿眼耳掌指脸膝肘腕眉颈背腰胸唇舌喉腮额颊踝拳肋'.split(''))
const BODY_BEFORE = new Set('身'.split(''))
export function placeHits(visual, lang) {
  const src = String(visual || '')
  const re = lang === 'zh' ? PLACE_RE.zh : PLACE_RE.en
  const hits = []
  for (const m of src.matchAll(re)) {
    if (lang === 'zh' && m[0].length === 1) {
      const before = src[m.index - 1] || ''
      const after = src[m.index + 1] || ''
      if (BODY_AFTER.has(after) || BODY_BEFORE.has(before)) continue
    }
    hits.push(m[0])
  }
  return [...new Set(hits)]
}

/**
 * Which way a character faces on screen, read from one shot's visual (0.7.4). ONE definition for lint-import.mjs (L20) and
 * make-shooting-sheet.mjs (the screen-direction line).
 *
 * Two kinds, because they change for different reasons: "body" is where the torso / face points (面朝画右, facing right) and only
 * a turn changes it; "eye" is only where the gaze goes (望向画外左后方) and legitimately moves from shot to shot, so L20 never
 * reads it. A phrase is attached to the nearest character name BEFORE it inside the same sentence (split on 。；.;), so
 * "江晨坐画左面朝画右，周薄森站画右面朝画左" gives two answers; one name with two directions in a shot is dropped as ambiguous.
 */
const FACE_RE = {
  zh: {
    body: /(?:面朝|面向|朝向|朝)(?:画面|画外|画)?(左|右)/g,
    eye: /(?:看向|望向|望着|视线(?:投|落|移)?向|目光(?:投|落|移)?向)(?:画面|画外|画)?(左|右)/g,
  },
  en: {
    body: /\b(?:facing|faces|turned|turns)\s+(?:to\s+)?(?:the\s+)?(?:screen[- ])?(left|right)\b/gi,
    eye: /\b(?:looks?|looking|gazes?|gazing|glances?|glancing)\s+(?:to\s+)?(?:the\s+)?(?:screen[- ])?(left|right)\b/gi,
  },
}
/** A shot that turns somebody around (or moves them across): a changed facing there is not a mistake. */
export const TURN_RE = {
  zh: /转身|回身|回头|转头|扭头|侧身|转向|掉头|折返|绕到|绕过|走到.{0,3}(?:另一侧|对面|对侧)|换到/,
  en: /\b(?:turns?|turning|spins?|swings? around|walks? (?:round|around)|crosses?|switches? sides)\b/i,
}
export function buildCharIndex(characters) {
  const index = []
  for (const c of characters.values()) for (const n of [c.name, ...c.aliases]) if (n) index.push([n, c.name])
  return index.sort((a, b) => b[0].length - a[0].length)
}
/** @returns {Map<string,string>} canonical character name -> side the visual says (左 / 右, or left / right in English) */
export function facingsOf(visual, charIndex, lang, kind = 'body') {
  const out = new Map()
  const bad = new Set()
  const src = FACE_RE[lang][kind]
  for (const sentence of String(visual || '').split(/[。；;]|\.\s/)) {
    const names = []
    for (const [alias, canon] of charIndex) {
      const p = sentence.indexOf(alias)
      if (p >= 0 && !names.some((n) => n.canon === canon)) names.push({ canon, p })
    }
    if (!names.length) continue
    names.sort((a, b) => a.p - b.p)
    for (const m of sentence.matchAll(new RegExp(src.source, src.flags))) {
      const owner = [...names].reverse().find((n) => n.p < m.index)
      if (!owner) continue
      const side = m[1].toLowerCase()
      if (out.has(owner.canon) && out.get(owner.canon) !== side) bad.add(owner.canon)
      else out.set(owner.canon, side)
    }
  }
  for (const n of bad) out.delete(n)
  return out
}
