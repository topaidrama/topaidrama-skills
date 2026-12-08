/**
 * Line-based reader for a TopAIDrama import file (zh or en headings), shared by lint-import.mjs and
 * make-shooting-sheet.mjs. It is NOT the importer's parser (validate-import.mjs is): it only pulls out what the
 * advisory tools need, tolerates what the importer would reject, and never throws on content.
 */

export const L = {
  zh: {
    h: { project: '项目信息', chars: '角色', scenes: '场景', props: '道具', skills: '招式', eps: '剧集' },
    f: { desc: '描述', descEn: '英文描述', summary: '简介', scene: '场景', props: '道具', chars: '出场角色', size: '景别', angle: '角度', cam: '运镜', visual: '画面', speaker: '说话人', line: '台词', aliases: '别名', appearance: '外貌', model: '视频模型', title: '剧名' },
    ep: /^###\s*第\s*(\d+)\s*集\s*[：:]?\s*(.*)$/,
    clip: /^####\s*片段\s*(\d+)/,
    shot: /^分镜\s*(\d+)\s*[｜|]\s*(\d+)\s*秒\s*[-–—]\s*(\d+)\s*秒/,
    sep: /^([^：:]{1,8})[：:]\s*(.*)$/,
  },
  en: {
    h: { project: 'Project', chars: 'Characters', scenes: 'Scenes', props: 'Props', skills: 'Skills', eps: 'Episodes' },
    f: { desc: 'Description', descEn: 'English description', summary: 'Summary', scene: 'Scene', props: 'Props', chars: 'Characters', size: 'Shot size', angle: 'Angle', cam: 'Camera', visual: 'Visual', speaker: 'Speaker', line: 'Line', aliases: 'Aliases', appearance: 'Appearance', model: 'Video model', title: 'Title' },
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
        cur = { name: m[1].trim(), line: ln, desc: '', descEn: '', summary: '', appearance: '', aliases: [] }
        ;(section === 'scenes' ? scenes : section === 'props' ? propsMap : characters).set(cur.name, cur)
        return
      }
      if (cur && (m = V.sep.exec(l))) {
        if (m[1] === V.f.desc) cur.desc = m[2]
        else if (m[1] === V.f.descEn) cur.descEn = m[2]
        else if (m[1] === V.f.summary) cur.summary = m[2]
        else if (m[1] === V.f.appearance) cur.appearance = m[2]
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
      curShot = { n: Number(m[1]), start: Number(m[2]), end: Number(m[3]), line: ln, size: '', angle: '', cam: '', visual: '', visualLine: ln, speaker: '', text: '' }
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
      if (k === V.f.size) curShot.size = v.trim().toLowerCase()
      else if (k === V.f.angle) curShot.angle = v.trim()
      else if (k === V.f.cam) curShot.cam = v.trim().toLowerCase()
      else if (k === V.f.visual) { curShot.visual = v.trim(); curShot.visualLine = ln }
      else if (k === V.f.speaker) curShot.speaker = v.trim()
      else if (k === V.f.line) curShot.text = v.trim()
    }
  })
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
export function placeHits(visual, lang) {
  const re = lang === 'zh' ? PLACE_RE.zh : PLACE_RE.en
  return [...new Set(String(visual || '').match(re) || [])]
}
