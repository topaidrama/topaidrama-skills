#!/usr/bin/env node
/**
 * Build a shooting sheet ("拍摄单") skeleton from a TopAIDrama import file.
 *
 *   node make-shooting-sheet.mjs <import-file> [--out <file>|--stdout] [--force] [--lang zh|en] [--ref-limit N]
 *   node make-shooting-sheet.mjs --check <sheet-file>      # exit 1 while any "(to fill)" blank remains
 *
 * The sheet is a SECOND file for people (and for an agent that fills the blanks). It is never imported. Everything the
 * script can derive is derived, so it cannot drift from the import file:
 *   - the scene's key-light sentence, copied verbatim from the scene description;
 *   - the reference images each clip will probably get, in the platform's order (characters, scene, props), with the
 *     "keep…" line the platform builds from the summary / appearance, and what will NOT get an image;
 *   - the clip's opening and closing shot, and what the previous clip of the same scene ended on (clips are generated
 *     independently, there is no tail-frame hand-off, so the opening has to be self-contained and consistent);
 *   - camera sequence, dialogue count, duration.
 *   - blocking / axis / screen direction / camera side / prohibitions, drafted from the file: the positions the clip's first
 *     shot actually names, the two characters who share a shot first (the axis) and which way each one is written facing, the
 *     scene description's own "positions" clause as the fixed anchor, and a prohibition block built from the clip's era and its
 *     declared props (0.7.4: no more "no modern objects" on a modern drama). A blank "（待填）" is left only where the file gives
 *     nothing (typically a first shot with no position, which the lint's L13 / L19 flag first) — so --check still catches a clip
 *     nobody looked at — and, since 0.7.4, one blank per clip for WHY the camera moves or holds (a reason is never in the file).
 *
 * The reference-image order and the "keep…" lines are an ESTIMATE of what the platform's video-prompt compiler does
 * (it also looks at images that actually exist); the clip page in the product is authoritative.
 *
 * No dependencies, Node.js 18+.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { buildCharIndex, facingsOf, keptClauses, parseImport, placeHits } from './lib/import-structure.mjs'

const argv = process.argv.slice(2)
const flag = (n) => argv.includes(n)
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined }
if (flag('--version')) { console.log('make-shooting-sheet 3'); process.exit(0) }
const file = argv.find((a, i) => !a.startsWith('--') && !['--out', '--lang', '--ref-limit', '--check'].includes(argv[i - 1]))
if (!file && !flag('--check')) {
  console.error('Usage: node make-shooting-sheet.mjs <import-file> [--out <file>|--stdout] [--force] [--lang zh|en] [--ref-limit N]')
  console.error('       node make-shooting-sheet.mjs --check <sheet-file>')
  process.exit(2)
}
let text
if (!flag('--check')) try {
  text = readFileSync(file, 'utf8')
} catch (e) {
  console.error(`cannot read ${file}: ${e.message}`)
  process.exit(2)
}

// --check <sheet>: the hand-over gate for a shooting sheet. Exit 1 while any clip still has a "(to fill)" blank.
if (flag('--check')) {
  // 0.7.5: read the sheet from the argument that follows --check. It used to fall back to the first positional argument, so
  // `make-shooting-sheet.mjs <import> --check <sheet>` silently checked the IMPORT file: no blanks there, so it printed
  // "complete" and exited 0 on a sheet that still had blanks.
  const ci = argv.indexOf('--check')
  const sheetPath = argv[ci + 1]
  if (!sheetPath || sheetPath.startsWith('--')) {
    console.error('Usage: node make-shooting-sheet.mjs --check <sheet-file>')
    process.exit(2)
  }
  try {
    text = readFileSync(sheetPath, 'utf8')
  } catch (e) {
    console.error(`cannot read ${sheetPath}: ${e.message}`)
    process.exit(2)
  }
  const BLANK = /[（(](待填|to fill)[）)]/g
  const blocks = text.split(/\n(?=## )/).slice(1)
  const open = blocks.map((b) => ({ head: (b.split('\n')[0] || '').replace(/^##\s*/, ''), n: (b.match(BLANK) || []).length })).filter((x) => x.n > 0)
  const cn = /[一-鿿]/.test(text)
  if (!blocks.length) {
    console.error(cn ? '这不像一份拍摄单（没有「## 第N集 片段N」小节）。' : 'This does not look like a shooting sheet (no "## Episode N Clip N" sections).')
    process.exit(2)
  }
  if (open.length) {
    console.log(cn ? `拍摄单还有 ${open.reduce((a, x) => a + x.n, 0)} 处「（待填）」，分布在 ${open.length}/${blocks.length} 个片段：` : `The sheet still has ${open.reduce((a, x) => a + x.n, 0)} blank(s) in ${open.length}/${blocks.length} clips:`)
    open.forEach((x) => console.log(`  - ${x.head}：${x.n}`))
    process.exit(1)
  }
  console.log(cn ? `拍摄单已填完（${blocks.length} 个片段）。` : `The sheet is complete (${blocks.length} clips).`)
  process.exit(0)
}

const S = parseImport(text)
const lang = opt('--lang') === 'en' || opt('--lang') === 'zh' ? opt('--lang') : S.fileLang
const zh = lang === 'zh'

// Reference-image limit per video model: the template's table (01-plan-and-models). Unknown / undeclared -> 7.
const modelName = S.project[S.V.f.model] || ''
const MODEL_LIMITS = [[/minimax\s*h3/i, 9], [/seedance\s*2\.5/i, 7], [/seedance\s*2\.0/i, 7]]
const declared = MODEL_LIMITS.find(([re]) => re.test(modelName))?.[1]
// The platform keeps at most 28 characters for Chinese; the English budget (x4, like the other English limits) is an assumption.
const KEEP_BUDGET = S.fileLang === 'zh' ? 28 : 112
const refLimit = Number(opt('--ref-limit')) > 0 ? Number(opt('--ref-limit')) : declared || 7

const KEY_LIGHT = zh
  ? /主光|唯一光源|光源|逆光|侧光|顶光|斜照|斜切|斜射|补光|暗部|硬光|柔光|不用平光/
  : /key light|light source|backlit|back-?light|side light|rim light|fill light|diagonal|raking|hard-edged|hard light|soft light|shadows?\b/i
const STATIC = new Set(['固定', 'static', 'fixed', 'locked', 'locked-off'])
const stripSpeed = (s) => s.trim().replace(/^(慢|快)/, '').replace(/^(slow|fast)\s+/i, '').replace(/固定微震$/, '固定')
const sentences = (t) => String(t || '').split(/(?<=[。.!?])\s*/).map((x) => x.trim()).filter(Boolean)

// names (and aliases) -> canonical, longest first so "沈砚秋" is not eaten by a shorter alias
const charIndex = []
const charIndex2 = buildCharIndex(S.characters)
for (const c of S.characters.values()) for (const n of [c.name, ...c.aliases]) charIndex.push([n, c.name])
charIndex.sort((a, b) => b[0].length - a[0].length)
const firstPos = (visual, name) => (name ? visual.indexOf(name) : -1)

function charactersOf(clip) {
  const order = []
  const add = (n) => { if (n && !order.includes(n)) order.push(n) }
  for (const shot of clip.shots) {
    const hits = []
    for (const [alias, canon] of charIndex) {
      const p = firstPos(shot.visual, alias)
      if (p >= 0 && !hits.some((h) => h.canon === canon)) hits.push({ canon, p })
    }
    hits.sort((a, b) => a.p - b.p).forEach((h) => add(h.canon))
    const sp = shot.speaker.replace(/[（(].*[）)]$/, '').trim()
    const byName = charIndex.find(([alias]) => alias === sp)
    if (byName) add(byName[1])
  }
  return order
}
function propsOf(clip) {
  const hits = []
  for (const shot of clip.shots) for (const name of S.propsMap.keys()) if (shot.visual.includes(name) && !hits.includes(name)) hits.push(name)
  return hits
}

const T = zh
  ? {
      title: (t) => `# ${t || '剧本'} 拍摄单`,
      intro: (m, lim) => `> 由 \`make-shooting-sheet.mjs\` 从导入文件生成，**不进导入**。视频模型：${m || '（导入文件未声明，按保守档）'}；参考图上限 ${lim}。「参考图」与「保留…」是对平台编译结果的**预估**，以产品片段页为准。标「（待填）」的是脚本算不出来、要作者补的。`,
      clip: (e, n, sc, sec, k) => `## 第${e}集 片段${n} · ${sc || '（未写场景）'}（${sec} 秒 · ${k} 镜）`,
      light: '场景光影基准',
      noLight: '（场景描述里没有主光说明，lint 的 L06 会提示；先去补场景描述）',
      refs: (n, lim) => `参考图（预估，${n}/${lim}）`,
      refHead: '| 图 | 类型 | 名称 | 提示词里的「保留…」 |\n| --- | --- | --- | --- |',
      kChar: '角色', kScene: '场景', kProp: '道具',
      dropped: (names) => `超过上限、会被丢弃：${names.join('、')}`,
      declaredCharNo: (names) => `声明了出场却没在任何画面里点名（不会出镜）：${names.join('、')}`,
      declaredPropNo: (names) => `声明了道具却没在画面里点名（没有它的参考图）：${names.join('、')}`,
      noImageNote: '没图的角色不会出镜；角色的定妆图生成之前，这里的预估只供参考。',
      open: '开场（首镜）',
      close: '收尾（末镜）',
      prevSame: (n, sc) => `上一片段（片段${n}，同为「${sc}」）的末镜`,
      prevSameNote: '片段独立出片、没有尾帧接力：本片段首镜要自己把谁站在哪、手里拿着什么、身上湿不湿写清楚，并与上一片段末镜对得上。',
      prevDiff: (n, sc) => `上一片段（片段${n}）在「${sc}」，本片段换了场景：重新建立，无需与它对位。`,
      none: '（本集第一个片段）',
      cams: '运镜序列',
      lines: (n, who, sec) => `台词 ${n} 句${who.length ? `（${who.join('、')}）` : ''}，片段 ${sec} 秒`,
      fill: '待填',
      blocking: '站位（谁在画面哪侧、朝向、间距）',
      side: '机位侧 / 固定可见锚',
      ban: '禁项（画面、音频）',
      lensTitle: '镜头设计（焦段建议 / 动机草稿）',
      lensNote: '焦段参考与动机草稿是按景别与运镜词推出的**草稿**，给设计镜头的人看，**不进导入、模型看不到**（运镜理由字段导入时会被丢掉）。**例外：文件里某镜写了「焦段：」（数字+mm），这一列显示它，并且会编进视频提示词**（没有证据模型按毫米数执行，只当广角 / 长焦的倾向）。要让模型照做，再把「浅景深」「背景压缩」这类效果词写进该镜画面。',
      lensHead: '| 镜 | 景别 / 角度 / 运镜 | 焦段参考 | 动机草稿（按运镜词推定，改成本镜自己的理由） |\n| --- | --- | --- | --- |',
      camWhy: '运镜理由（动的为什么动、固定的为什么不动，一句话）',
      axis: '轴线（两人连线，镜头只在它的一侧）',
      facing: '屏幕方向（各自朝哪边）',
      axisOf: (names) => names.join(' ↔ '),
      facingDraft: (body, eye) => [body.length ? `朝向：${body.join('；')}` : '', eye.length ? `视线：${eye.join('；')}` : ''].filter(Boolean).join('　'),
      facingNone: '画面里没有写朝向（面朝画左 / 画右）。拍摄单不进导入，模型看不到这里写的东西：要让模型知道谁朝哪边，写进首镜画面（lint 的 L20 只查前后矛盾，不查缺失）',
      blockingDraft: (places, absent) => `首镜画面写到的方位：${places}${absent.length ? `；出场角色里首镜未点到：${absent.join('、')}` : ''}（据首镜推定，朝向与间距请确认）`,
      blockingNone: (names) => `（${'待填'}）首镜没有方位词——先给首镜补「谁在哪侧、面朝谁」，这一栏才有依据${names.length ? `（出场：${names.join('、')}）` : ''}`,
      sideAnchor: (a) => `${a}（取自场景描述的「方位」，同片段内不跨轴）`,
      sideDefault: '沿首镜轴线，本片段内不跨轴（默认）',
      banPic: '画面：禁字幕、禁水印、禁多余人物',
      banAncient: '禁现代物件（电线、塑料、现代服饰）',
      banDup: (names) => `禁重复出现的「${names.join('」「')}」（同一时刻只有一件）`,
      banAudio: '音频：禁 BGM、禁罐头音效',
      banNote: (why) => `（${why}；按项目改）`,
      offscreenNote: (names) => `不出镜、不占参考图：${names.join('、')}`,
      rerun: (k, sec) => `一次生成里切 ${k} 刀、跨 ${sec} 秒：哪一刀不对，整段就重跑。想压返工就把片段拆到 ≤3 镜一段`,
      realPrompt: '实际提示词（投喂前从产品片段页复制回来对一遍：这一步能看出「运镜」「禁项」到底有没有进模型；只交文字稿就写「未投喂」）',
      eraAncient: (basis) => `年代依据：${basis}，古装向，所以加「禁现代物件」`,
      eraModern: (basis) => `年代依据：${basis}，现代或未来，所以**不加**「禁现代物件」，本片里的现代物件是合法内容`,
      eraUnknown: '题材与角色时代都没声明年代，所以没加年代类禁项',
      shot: (n) => `分镜${n}`,
    }
  : {
      title: (t) => `# ${t || 'Script'} shooting sheet`,
      intro: (m, lim) => `> Generated by \`make-shooting-sheet.mjs\` from the import file; **never imported**. Video model: ${m || '(not declared in the file, conservative limits)'}; reference-image limit ${lim}. The reference images and "keep…" lines are an **estimate** of what the platform compiles; the product's clip page is authoritative. Items marked "(to fill)" are what the script cannot know.`,
      clip: (e, n, sc, sec, k) => `## Episode ${e} Clip ${n} · ${sc || '(no scene)'} (${sec} s · ${k} shots)`,
      light: 'Scene key light',
      noLight: '(the scene description states no key light; the lint reports it as L06, fix the scene first)',
      refs: (n, lim) => `Reference images (estimate, ${n}/${lim})`,
      refHead: '| Image | Type | Name | "keep…" line |\n| --- | --- | --- | --- |',
      kChar: 'character', kScene: 'scene', kProp: 'prop',
      dropped: (names) => `Over the limit, will be dropped: ${names.join(', ')}`,
      declaredCharNo: (names) => `Declared in the clip but named in no visual (will not appear): ${names.join(', ')}`,
      declaredPropNo: (names) => `Declared prop that no visual names (no reference image for it): ${names.join(', ')}`,
      noImageNote: 'A character without an image does not appear; until the look images exist this estimate is only a guide.',
      open: 'Opening (first shot)',
      close: 'Closing (last shot)',
      prevSame: (n, sc) => `Previous clip (clip ${n}, same scene "${sc}"): last shot`,
      prevSameNote: 'Clips are generated independently with no tail-frame hand-off: this clip\'s first shot must itself say who stands where, what they hold, whether they are wet, and match the previous clip\'s last shot.',
      prevDiff: (n, sc) => `Previous clip (clip ${n}) is in "${sc}"; this clip changes scene: establish afresh, no matching needed.`,
      none: '(first clip of the episode)',
      cams: 'Camera sequence',
      lines: (n, who, sec) => `${n} line(s)${who.length ? ` (${who.join(', ')})` : ''}, clip ${sec} s`,
      fill: 'to fill',
      blocking: 'Blocking (who is on which side, facing, spacing)',
      side: 'Camera side / fixed visible anchor',
      ban: 'Prohibitions (picture, audio)',
      lensTitle: 'Shot design (lens suggestion / motive draft)',
      lensNote: 'The lens reference and the motive are a **draft** read off each shot\'s size and move, for the person designing the shots. **Never imported, the model cannot see them** (a reason field is dropped on import). **The exception: when the file gives a shot a "Focal length:" line (a number plus mm), this column shows it and it is compiled into the video prompt** (no evidence the model follows the millimetres; treat it as a wide / long-lens tendency). To make the model follow, also write an effect ("shallow depth of field", "compressed background") into that shot\'s visual.',
      lensHead: '| Shot | Size / angle / move | Lens reference | Motive draft (read off the move; rewrite it as this shot\'s own reason) |\n| --- | --- | --- | --- |',
      camWhy: 'Camera reason (one line: why the moving shots move, or why the clip holds still)',
      offscreenNote: (names) => `never on screen, takes no reference image: ${names.join(', ')}`,
      rerun: (k, sec) => `one generation cuts ${k} shots across ${sec} s: one bad shot and the whole clip is re-run. Split to <=3 shots per clip to shrink the re-run`,
      realPrompt: 'Compiled prompt (paste it back from the product clip page before generating: this is how you see whether the camera move and the prohibitions actually reached the model; write "not generated" if only the text is handed over)',
      axis: 'Axis (the line between two people; the camera stays on one side)',
      facing: 'Screen direction (which way each one faces)',
      axisOf: (names) => names.join(' <-> '),
      facingDraft: (body, eye) => [body.length ? `facing: ${body.join('; ')}` : '', eye.length ? `eye-line: ${eye.join('; ')}` : ''].filter(Boolean).join('  '),
      facingNone: 'No facing is written in the visuals (facing left / right). The sheet is never imported, so the model cannot read what is written here: to tell the model who faces which way, put it in the first shot\'s visual (L20 only catches contradictions, not absence)',
      blockingDraft: (places, absent) => `Positions named in the first shot: ${places}${absent.length ? `; declared but not placed there: ${absent.join(', ')}` : ''} (read off the first shot; confirm facing and spacing)`,
      blockingNone: (names) => `(${'to fill'}) the first shot names no position — give it "who is on which side, facing whom" first, then this line has something to stand on${names.length ? ` (in the clip: ${names.join(', ')})` : ''}`,
      sideAnchor: (a) => `${a} (taken from the scene description's positions; stay on one axis within the clip)`,
      sideDefault: 'Along the first shot\'s axis, no crossing within the clip (default)',
      banPic: 'Picture: no subtitles, no watermark, no extras',
      banAncient: 'no modern objects (wires, plastic, modern clothing)',
      banDup: (names) => `no duplicated "${names.join('", "')}" (only one at a time)`,
      banAudio: 'audio: no BGM, no canned sound effects',
      banNote: (why) => ` (${why}; adjust per project)`,
      eraAncient: (basis) => `era basis: ${basis}, period drama, so "no modern objects" is added`,
      eraModern: (basis) => `era basis: ${basis}, modern or future, so "no modern objects" is **not** added (modern objects are legitimate content here)`,
      eraUnknown: 'neither the genre nor the characters declare an era, so no era prohibition was added',
      shot: (n) => `shot ${n}`,
    }

// Lens reference (35 mm-equivalent) by shot size, and the stock motive of each move (the template's own wording: push = close in on
// feeling or information, pull = reveal the room or isolate a person, follow = travel with them, pan = a glance). A design aid only.
const LENS = [
  [/大远景|extreme long/i, '24mm'], [/中全景|medium long/i, '35mm'], [/远景|long shot/i, '24mm'], [/全景|wide/i, '28–35mm'],
  [/大特写|extreme close/i, '85mm+（微距感）'], [/特写|close-?up/i, '85mm'], [/近景|medium close/i, '50–85mm'], [/中景|medium/i, '35–50mm'],
]
const lensOf = (size) => (LENS.find(([re]) => re.test(size || '')) || [])[1] || ''
const MOTIVE = zh
  ? [[/变焦对焦|rack/i, '把注意力从一处转到另一处'], [/变焦推|zoom in/i, '逼近，不动机位'], [/变焦拉|zoom out/i, '拉开，不动机位'], [/俯仰摇|tilt/i, '视线上下转移'],
     [/推|dolly in/i, '逼近情绪或信息'], [/拉|dolly out/i, '揭示环境，或让人物孤立'], [/跟随|follow/i, '跟着人物位移'], [/摇|pan/i, '视线转移'],
     [/横移|dolly left/i, '平移带出新的人或物'], [/手持|handheld/i, '不稳、纪实感'], [/环绕|orbit|弧形|arc/i, '绕着主体，给压力或仪式感'], [/固定|static/i, '稳住，让表情和台词自己说话']]
  : [[/rack/i, 'move attention from one thing to another'], [/zoom in/i, 'close in without moving the camera'], [/zoom out/i, 'open out without moving the camera'], [/tilt/i, 'a glance up or down'],
     [/dolly in|push/i, 'close in on feeling or information'], [/dolly out|pull/i, 'reveal the room, or isolate a person'], [/follow/i, 'travel with the person'], [/pan/i, 'a glance'],
     [/dolly left|truck/i, 'slide to bring in a new person or object'], [/handheld/i, 'unsteady, documentary'], [/orbit|arc/i, 'circle the subject for pressure or ceremony'], [/static|fixed/i, 'hold, let the face and the line speak']]
const motiveOf = (cam) => (MOTIVE.find(([re]) => re.test(cam || '')) || [])[1] || (cam ? '' : zh ? '稳住，让表情和台词自己说话' : 'hold, let the face and the line speak')

const out = []
out.push(T.title(S.project[S.V.f.title]))
out.push('')
out.push(T.intro(modelName, refLimit))

let prev = null
for (const clip of S.clips) {
  const last = clip.shots[clip.shots.length - 1]
  const sec = last ? last.end : 0
  out.push('')
  out.push(T.clip(clip.ep, clip.n, clip.scene, sec, clip.shots.length))
  out.push('')
  // 0.7.5: the re-run price of one generation. A clip is generated whole, so every cut in it is re-run together.
  if (clip.shots.length >= 5 || sec >= 25) out.push(`- **${zh ? '重跑代价' : 'Re-run price'}**${zh ? '：' : ': '}${T.rerun(clip.shots.length, sec)}`)

  // 1. scene light, verbatim
  const sc = S.scenes.get(clip.scene)
  // 0.8.0: a clip whose shots change scene (a shot-level "Scene:" line) lists every scene's key light
  const sceneNames = clip.sceneList && clip.sceneList.length ? clip.sceneList : [clip.scene]
  const light = sceneNames.flatMap((nm) => {
    const sx = S.scenes.get(nm)
    const ls = sx ? sentences(sx.desc).filter((x) => KEY_LIGHT.test(x)) : []
    return sceneNames.length > 1 && ls.length ? [`[${nm}] ${ls.join('')}`] : ls
  })
  out.push(`- **${T.light}**：${light.length ? light.join('') : T.noLight}`)

  // 2. reference images (estimate): characters > scene > props, cut from the tail at the limit
  const chars = charactersOf(clip)
  const props = propsOf(clip)
  // 0.7.5: a character the file itself says never appears ("不出镜、只在扬声器里出声") cannot get a reference image that
  // shows a face: the slot is wasted, and the image may even pull an invented face into the frame.
  const OFFSCREEN = /不出镜|只出声|不露脸|画外音|不出场|只闻其声|off-?screen|voice[- ]only|never on screen/i
  const offChars = chars.filter((n) => {
    const c = S.characters.get(n)
    return [c?.appearance, c?.summary, c?.desc].some((t) => OFFSCREEN.test(t || ''))
  })
  const onScreen = chars.filter((n) => !offChars.includes(n))
  const rows = [
    ...onScreen.map((n) => ({ kind: T.kChar, name: n, keep: keptClauses(S.characters.get(n)?.appearance, KEEP_BUDGET).join(zh ? '、' : ', ') })),
    ...sceneNames.filter((nm) => nm && S.scenes.get(nm)).map((nm) => ({ kind: T.kScene, name: nm, keep: keptClauses(S.scenes.get(nm).summary, KEEP_BUDGET).join(zh ? '、' : ', ') })),
    ...props.map((n) => ({ kind: T.kProp, name: n, keep: keptClauses(S.propsMap.get(n)?.summary, KEEP_BUDGET).join(zh ? '、' : ', ') })),
  ]
  const kept = rows.slice(0, refLimit)
  const dropped = rows.slice(refLimit)
  out.push(`- **${T.refs(kept.length, refLimit)}**`)
  out.push('')
  out.push(T.refHead)
  kept.forEach((r, i) => out.push(`| ${i + 1} | ${r.kind} | ${r.name} | ${r.keep || '—'} |`))
  out.push('')
  const notes = []
  if (offChars.length) notes.push(T.offscreenNote(offChars))
  if (dropped.length) notes.push(T.dropped(dropped.map((r) => r.name)))
  const declaredChars = clip.characters.filter((c) => !chars.includes(S.characters.get(c)?.name ?? c) && !chars.some((n) => S.characters.get(n)?.aliases.includes(c)))
  const declaredProps = clip.props.filter((p) => !props.includes(p))
  if (declaredProps.length) notes.push(T.declaredPropNo(declaredProps))
  if (declaredChars.length) notes.push(T.declaredCharNo(declaredChars))
  notes.forEach((n) => out.push(`  - ⚠ ${n}`))

  // 3. opening / closing, and what the previous clip of the same scene ended on
  const first = clip.shots[0]
  const fmt = (s) => (s ? `${s.size || '—'}${s.cam ? ' / ' + stripSpeed(s.cam) : ''}：${s.visual}` : '—')
  out.push(`- **${T.open}**：${fmt(first)}`)
  out.push(`- **${T.close}**：${fmt(last)}`)
  if (!prev || prev.ep !== clip.ep) out.push(`- **${zh ? '与上一片段' : 'Versus previous clip'}**：${T.none}`)
  else if (prev.scene === clip.scene) {
    const pl = prev.shots[prev.shots.length - 1]
    out.push(`- **${T.prevSame(prev.n, prev.scene)}**：${fmt(pl)}`)
    out.push(`  - ${T.prevSameNote}`)
  } else out.push(`- **${zh ? '与上一片段' : 'Versus previous clip'}**：${T.prevDiff(prev.n, prev.scene)}`)

  // 4. camera sequence and dialogue
  const camSeq = clip.shots.map((s) => stripSpeed(s.cam || '') || (zh ? '固定' : 'static'))
  out.push(`- **${T.cams}**：${camSeq.join(' → ')}${camSeq.every((c) => STATIC.has(c)) ? (zh ? '（全程固定）' : ' (all static)') : ''}`)
  // 0.7.6: per-shot lens + motive DRAFT, derived from the size and move already in the file. For the person designing the shot;
  // the importer drops a reason field (0.7.4), so the motive never reaches the model; a focal length the file itself writes (0.8.0, `焦段：`) is shown here and does reach it. It adds no blank.
  out.push(`- **${T.lensTitle}**${zh ? '：' : ': '}${T.lensNote}`)
  out.push('')
  out.push(T.lensHead)
  clip.shots.forEach((s) => {
    out.push(`| ${s.n} | ${[s.size, s.angle, stripSpeed(s.cam || '')].filter(Boolean).join(' / ') || '—'} | ${s.focal ? `**${s.focal}**${zh ? '（已写入）' : ' (written)'}` : lensOf(s.size) || '—'} | ${motiveOf(s.cam) || '—'} |`)
  })
  out.push('')
  out.push(`- **${T.camWhy}**${zh ? '：（待填）' : ': (to fill)'}`)
  // 0.7.5: the one line that closes the "I cannot see what the model receives" gap: paste the compiled prompt back.
  out.push(`- **${T.realPrompt}**${zh ? '：（待填）' : ': (to fill)'}`)
  const who = [...new Set(clip.shots.filter((s) => s.text).map((s) => s.speaker))]
  out.push(`- ${T.lines(clip.shots.filter((s) => s.text).length, who, sec)}`)

  // 5. blocking / camera side / prohibitions: derive what the file already implies, leave a blank only when it does not
  const hits = placeHits(first?.visual, zh ? 'zh' : 'en')
  const present = charactersOf(clip)
  const inFirst = present.filter((n) => (first?.visual || '').includes(n))
  const absent = present.filter((n) => !inFirst.includes(n))
  out.push(`- **${T.blocking}**：${hits.length ? T.blockingDraft(hits.join('、'), absent) : T.blockingNone(present)}`)
  const anchor = (sc?.desc.match(zh ? /方位[：:]\s*([^。]*)/ : /(?:positions?|layout)\s*[:：]\s*([^.]*)/i) || [])[1]
  // axis + screen direction: only for a clip in which two characters really share a shot (a lone character has no axis)
  const together = clip.shots.find((s) => present.filter((n) => s.visual.includes(n)).length >= 2)
  if (together) {
    const pair = present.filter((n) => together.visual.includes(n))
    out.push(`- **${T.axis}**：${T.axisOf(pair.slice(0, 2))}${pair.length > 2 ? (zh ? `（另有 ${pair.slice(2).join('、')}）` : ` (also ${pair.slice(2).join(', ')})`) : ''}`)
    const first = (kind) => {
      const seen = new Map()
      for (const s of clip.shots) for (const [name, side] of facingsOf(s.visual, charIndex2, lang, kind)) if (!seen.has(name)) seen.set(name, side)
      return [...seen].map(([name, side]) => (zh ? `${name}朝画${side}` : `${name} ${side}`))
    }
    const body = first('body')
    const eye = first('eye')
    out.push(`- **${T.facing}**：${body.length || eye.length ? T.facingDraft(body, eye) : T.facingNone}`)
  }
  out.push(`- **${T.side}**：${anchor ? T.sideAnchor(anchor.trim()) : T.sideDefault}`)
  // prohibitions: universal ones, the era one only when the file says the story is a period piece, and one "no second X" per declared prop
  const eras = present.map((n) => S.characters.get(n)?.era || '').filter(Boolean)
  const ANCIENT = zh ? /古/ : /ancient|period|historical/i
  const MODERN = zh ? /现代|未来|当代/ : /modern|future|contemporary/i
  const GENRE_ANCIENT = zh ? /古风|古装|仙侠|武侠|宫廷|宫斗|历史|修仙|玄幻|架空|朝|传统/ : /xianxia|wuxia|period|historical|imperial|ancient|cultivation|palace/i
  const genre = S.project[S.V.f.genre] || ''
  let era = 'unknown'
  let basis = ''
  if (eras.length && eras.every((e) => ANCIENT.test(e))) { era = 'ancient'; basis = (zh ? '出场角色时代：' : 'characters\' era: ') + [...new Set(eras)].join('/') }
  else if (eras.some((e) => MODERN.test(e))) { era = 'modern'; basis = (zh ? '出场角色时代：' : 'characters\' era: ') + [...new Set(eras)].join('/') }
  else if (GENRE_ANCIENT.test(genre)) { era = 'ancient'; basis = (zh ? '题材：' : 'genre: ') + genre }
  else if (MODERN.test(genre)) { era = 'modern'; basis = (zh ? '题材：' : 'genre: ') + genre }
  const dup = props.slice(0, 3)
  const picture = [T.banPic.replace(/^[^：:]+[：:]\s*/, ''), ...(era === 'ancient' ? [T.banAncient] : []), ...(dup.length ? [T.banDup(dup)] : [])].join(zh ? '、' : ', ')
  const why = era === 'ancient' ? T.eraAncient(basis) : era === 'modern' ? T.eraModern(basis) : T.eraUnknown
  const whyNote = zh ? `（${why}）` : ` (${why})`
  out.push(`- **${T.ban}**：${zh ? '画面：' : 'Picture: '}${picture}${whyNote}${zh ? '；' : '; '}${T.banAudio}`)
  prev = clip
}
out.push('')

const body = out.join('\n')
if (flag('--stdout')) {
  process.stdout.write(body)
} else {
  const target = opt('--out') || (/\.topaidrama-import\.md$/i.test(file) ? file.replace(/\.topaidrama-import\.md$/i, zh ? '-拍摄单.md' : '-shooting-sheet.md') : file.replace(/\.md$/i, '') + (zh ? '-拍摄单.md' : '-shooting-sheet.md'))
  // A regenerated sheet would wipe the blanks someone has already filled in: never overwrite silently.
  if (existsSync(target) && !flag('--force')) {
    console.error(zh ? `${target} 已存在，重新生成会覆盖已填的内容。用 --out 另存，或确认要覆盖时加 --force。` : `${target} already exists; regenerating would overwrite what has been filled in. Use --out to write elsewhere, or --force to overwrite.`)
    process.exit(2)
  }
  writeFileSync(target, body, 'utf8')
  console.log(`${zh ? '已生成' : 'Wrote'} ${target} (${S.clips.length} ${zh ? '个片段' : 'clips'}, ${zh ? '参考图上限' : 'reference limit'} ${refLimit})`)
}
