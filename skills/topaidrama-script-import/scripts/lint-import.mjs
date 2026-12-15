#!/usr/bin/env node
/**
 * Picture-quality lint for a TopAIDrama import file (the B version: script + clips + shots).
 *
 *   node lint-import.mjs <file|-> [--lang en|zh] [--json] [--strict] [--gate] [--version]
 *
 * This is NOT the importer's parser (that is validate-import.mjs, run it first). The importer only decides whether a
 * file is accepted. This script looks at what decides how the footage looks: thin shot text, every shot "static",
 * a close-up that moves, a clip whose shot text mentions another scene's floor, a scene description with no key light.
 *
 * Everything here is advice. Exit code is 0 unless --strict (1 on any WARN) or --gate (1 only on the few must-fix
 * rules, marked ■, which are deterministic enough to gate a hand-over) is given, so by default it can
 * never block an import. No dependencies, Node.js 18+.
 *
 * Deliberately NOT checked: dialogue density and shot-length caps. Those rules force rewrites of the story (or
 * contradict the template's 4 / 6 / 8 s shot tiers), and the importer already reports verbatim-line and
 * reference-image problems, so they are not repeated here.
 *
 * L10–L15 are all INFO, never gate, and only speak once there is enough material to talk about a share:
 *   L10 close-up share, per clip and two-sided (25–40%): too few keeps the audience at a distance, too many makes
 *   faces cheap and the rhythm choppy; L11 how much of the file is eye level (angle is the one lever a writer usually
 *   leaves unspent), L12 a speaking shot with no body or face to perform with, L13 a clip that continues the previous
 *   clip's scene without re-stating blocking in its first shot (clips are independent, so the model re-blocks and
 *   people jump between clips), L14 how much of the 60-character budget per shot is left unused, L15 how many shots
 *   name a sound (this model generates audio natively, so a silent visual is a silent shot).
 * L16–L18 (0.7.0, all INFO, never gate) come from reading a director-grade skill's fight, acting and seam rules:
 *   L16 a fight clip whose shots name the blow but not who takes it (force and deformation on the receiving body),
 *   L17 an abstract expression label in a visual ("calm face", "complex look") that a video model cannot render,
 *   L18 two adjacent clips in one scene whose seam shares no concrete element (clips are independent video tasks, so a
 *   first shot that starts from nothing can only hard-cut).
 * L19 (0.7.3, INFO, never gate): the first shot of a clip that opens a new scene (or the first clip of the file) names no
 *   position. L13 covers the same-scene case; together they flag exactly the clips for which make-shooting-sheet.mjs leaves the
 *   blocking line as "(to fill)" (both use placeHits from lib/import-structure.mjs, and scripts/check.mjs holds them equal).
 * L20 (0.7.4, INFO, never gate): the same character is written facing left in one shot and right in another of the same clip,
 *   with no turn in between (the 180-degree rule: reverse shots swap screen POSITION, never FACING). Body facing only; eye-lines move on purpose.
 * L23 (0.8.1, INFO, never gate): the file mentions render / frame-rate / slow-motion requirements (path tracing, PBR, hyper-real, 24fps,
 *   升格 ...) but the project info has no "质感:" / "Render look:" line. Those words then live in one shot or the synopsis, and the other
 *   clips' unified style block never hears about them (a source that asked for hyper-real CG came out as game-like 3D that way).
 * L22 (0.7.6, INFO, never gate): a clip with 5+ shots. One clip is one generation, so a single bad cut re-runs the whole thing.
 *   The same threshold as the "re-run price" line on the shooting sheet; split to 2–3 shots per clip where the scene allows.
 */
import { readFileSync } from 'node:fs'

import { TURN_RE, buildCharIndex, facingsOf, keptClauses, parseImport, placeHits } from './lib/import-structure.mjs'

const CLOSEUPS = new Set(['特写', '大特写', 'close-up', 'extreme close-up', 'close up', 'extreme close up'])
const STATIC = new Set(['固定', 'static', 'fixed', 'locked', 'locked-off'])
const stripSpeed = (s) => s.trim().replace(/^(慢|快)/, '').replace(/^(slow|fast)\s+/i, '').replace(/固定微震$/, '固定')

// L10 / L11 / L12 / L13 look at things the other rules never touch: how much of the film is close, how much of it is
// eye level, whether a speaking shot has anything visible to perform with, and whether a clip that shares a scene with
// the previous one re-states where people stand (clips are independent, there is no tail-frame hand-off).
const FLAT_ANGLE = /平视|eye.?level/i
const BODY_ZH = /眼|目光|视线|睫毛|眉|脸|嘴角|唇|下颌|喉|颈|肩|背|手|指|腕|膝|脚|呼吸|额|太阳穴|鼻/
const BODY_EN = /eye|gaze|glance|brow|lip|jaw|throat|neck|shoulder|back|hand|finger|wrist|knee|foot|feet|breath|forehead|nose|face/i
// L15: a shot that names something audible. The model generates audio natively, so this is the only place sound is
// written down at all; an unmentioned sound is a silent shot.
const SOUND_ZH = /声|响|吱|嗡|哗|滴|闷|脆|余音|回音/
const SOUND_EN = /\bsound|noise|ring|echo|drip|clatter|creak|rustle|clink|hum|splash|thud|scrape|hiss|crack/i

// L16: a shot that is a blow or a parry, and a visual that says who takes it. "Stepped back half a pace" is a displacement,
// not an impact: the model needs the receiving body part and what it does (wrist pressed down, grip tight, footing lost).
const FIGHT_ZH = /砍|劈|斩|格挡|架住|拳|踢|扫腿|对砍|交手|对招|相击|挥剑|挥刀|刺出|刺向|撞上|砸向|挑向|封住|咬合|交击|下切|横扫|击偏|扎进|刃/
const FORCE_ZH_STANDALONE = /虎口|踉跄|失衡|半跪|单膝|弓起|倒飞|飞出|凹陷|震麻|被震[退开出]|被逼退|被掀|被击飞|被撞飞|侧滑|滑退|后仰/
// a body part followed shortly by what it does under load; "手持" is the handheld camera, not a hand, so it is removed first
const FORCE_ZH_BODY = /(手腕|手臂|臂|肩|背|胸|腹|腰|膝|腿|脚|指|掌|拳|身体|身形|重心|脚步|脚下|下颌|头)[^，。；！？]{0,6}(一沉|压沉|压得|沉|麻|绷|勒|失衡|踉跄|滑|弯|弓|翻|颤|歪|仰|倒|跪|塌|凹)/
const FORCE_ZH = { test: (t) => { const x = String(t).replace(/手持/g, ''); return FORCE_ZH_STANDALONE.test(x) || FORCE_ZH_BODY.test(x) } }
const FIGHT_EN = /\b(slash|strike|struck|parry|parries|parried|punch|kick|swing|swings|clash|clashes|lunge|lunges|stab|stabs|slam|slams)\b/i
const FORCE_EN = /\b(staggers?|recoils?|buckles?|wrist|grip|forearm|knuckles?|sinks?|jolts?|shudders?|thrown back|knocked back|driven back|loses? (his|her|their) footing|knee hits|folds?)\b/i
// L17: expression labels. A video model cannot render "complex"; it can render an eyelid, a gaze direction, a jaw.
const ABSTRACT_ZH = /表情(平静|复杂|凝重|冷漠|冰冷|淡然|坚定|痛苦|严肃)|神色(复杂|凝重|平静|冷峻|慌张|淡然)|神情(复杂|凝重|冷峻|平静|淡漠|严肃)|面无表情|面露|眼神(凌厉|复杂|冰冷|犀利|坚定|深邃)|目光(复杂|凌厉|坚定|深邃)|(情绪|心情)(复杂|低落)|若有所思|五味杂陈/
const ABSTRACT_EN = /\b(expressionless|blank expression|stone-?faced|unreadable (look|expression)|complex (look|expression|emotions?)|steely (gaze|look)|conflicted look|face shows|lost in thought|mixed emotions)\b/i
// L18: words that never make a carried element
const STOP_EN = new Set(['their', 'there', 'about', 'which', 'while', 'where', 'under', 'around', 'after', 'before', 'still', 'again', 'through', 'toward', 'towards', 'across', 'behind', 'between'])
const STOP_ZH = '的了在着把向从被和与对是有也都一不他她它这那上下里中前后左右'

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
if (flag('--version')) { console.log('lint-import 4'); process.exit(0) }
const file = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--lang')
if (!file) {
  console.error('Usage: node lint-import.mjs <file|-> [--lang en|zh] [--json] [--strict] [--gate] | --version')
  process.exit(2)
}
let text
try {
  text = readFileSync(file === '-' ? 0 : file, 'utf8')
} catch (e) {
  console.error(`cannot read ${file}: ${e.message}`)
  process.exit(2)
}
const { fileLang, V, project, characters, scenes, propsMap, clips } = parseImport(text)
// --lang only picks the language of the messages; the file's own language comes from its headings.
const msgLang = opt('--lang') === 'en' || opt('--lang') === 'zh' ? opt('--lang') : fileLang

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
  closeupFew: {
    zh: (p, a, b) => `这个片段 ${b} 个镜头里只有 ${a} 个是特写（${p}%），低于 25%：这一段没有给情绪落点，观众始终离人物很远。找五类必给特写的地方——情绪拐点、关键道具、眼神记忆点、台词重音、反应镜头——挑一两个改成特写即可，别为了凑数把叙事镜全改近。`,
    en: (p, a, b) => `Only ${a} of ${b} shots in this clip are close-ups (${p}%), under 25% — this stretch never lands an emotion. Look for the five places that earn a close-up (emotional turn, key prop, eye memory, dialogue stress, reaction) and convert one or two; do not turn narrative shots into close-ups to raise the number.`,
  },
  closeupMany: {
    zh: (p, a, b) => `这个片段 ${b} 个镜头里有 ${a} 个是特写（${p}%），高于 40%：特写滥用会让人脸变廉价、节奏变碎。留最疼的那一两处，其余退到近景或中景，让特写重新值钱。`,
    en: (p, a, b) => `${a} of ${b} shots in this clip are close-ups (${p}%), over 40% — that makes faces cheap and the rhythm choppy. Keep the one or two that hurt most, drop the rest to a medium close-up so the close-up means something again.`,
  },
  budgetLeft: {
    zh: (avg, cap, left) => `全片画面平均 ${avg} 字，平台单镜上限是 ${cap} 字：还有 ${left} 字的位置没用。这不是让你堆形容词，是把每镜写成四段——动作（谁做了什么）＋光位（光从哪来、落在哪）＋声音（这一镜听见什么）＋一个具体物件（场景里真实有的东西）。四段各一句短语，正好填满，也正好是模型缺的四个信息。`,
    en: (avg, cap, left) => `Visuals average ${avg} characters against the platform's ${cap}-character limit — ${left} characters per shot are going unused. That is not an invitation to add adjectives: write each shot in four beats — action (who does what) + light (where it comes from, where it lands) + sound (what we hear) + one concrete object (something this scene really has). A short clause each fills the budget with the four things the model is missing.`,
  },
  silentShots: {
    zh: (p, a, b) => `全片 ${b} 个镜头里只有 ${a} 个画面写了声音（${p}%）。这个模型的音频是同期生成的，画面里没写声音，这一镜就是哑的——雨、铜铃、脚步、衣料、弦断，都是能直接写进画面的东西，不占额外字段。每镜补半句即可。`,
    en: (p, a, b) => `Only ${a} of ${b} shots name a sound (${p}%). This model generates audio natively, so a shot that never mentions sound plays silent — rain, a bell, footsteps, cloth, a snapping string all fit inside the visual field itself. Half a clause per shot is enough.`,
  },
  flatAngle: {
    zh: (p, a, b) => `全片 ${b} 个镜头里 ${a} 个是「平视」（${p}%）：角度是唯一还没花钱的维度，同一句台词换个角度意思就变了——仰拍给压迫、俯拍给弱势、斜角给不安、地平视角给孤立、顶视给空间关系。平视是默认值，不该是唯一值。`,
    en: (p, a, b) => `${a} of ${b} shots use eye level (${p}%): angle is the cheapest lever left — low angle for pressure, high angle for weakness, dutch for unease, ground level for isolation, top-down for geometry. Eye level is the default, not the only value.`,
  },
  dialogueNoBody: {
    zh: (list) => `分镜 ${list.join('、')} 有台词，但画面里没有任何身体或表情的落点（眼、目光、手、指、下颌、喉结、肩、呼吸）：画面会原样写进视频提示词，写不出可见的表演，模型只能让人物站着念词。加一处就够，例如「喉结滚了一下才开口」「指节在桌沿收紧」。`,
    en: (list) => `Shot ${list.join(', ')}: dialogue, but the visual gives no body or face to perform with (eyes, gaze, hands, fingers, jaw, throat, shoulders, breath). The visual goes into the video prompt verbatim, so without a physical cue the model just has the character stand and recite. Add one cue, e.g. "his throat moves before he speaks".`,
  },
  clipOpeningNoPlace: {
    zh: (ep, n, sc) => `第${ep}集片段${n}与上一片段同为「${sc}」，但首镜画面里没有站位（没有「左/右/前/后/门内/居中/背对」这类方位词）：片段是各自独立的视频任务，没有尾帧接力，首镜不写站位模型就自己重排位置，两段接起来人物会跳位。首镜补一句「谁在哪侧、朝向谁」即可。`,
    en: (ep, n, sc) => `Episode ${ep} clip ${n} shares scene "${sc}" with the previous clip, but its first shot names no position (no left/right/behind/in front/inside/centred/facing). Clips are independent video tasks with no tail-frame hand-off, so without a position the model re-blocks the scene and the character jumps between clips. One clause in the first shot is enough.`,
  },
}
T.fightNoForce = {
  zh: (a, b, list) => `这个片段 ${b} 个打斗镜头里只有 ${a} 个写了「谁在承受」（分镜 ${list.join('、')} 只写了出招或位移）：「后撤半步」「被逼退」是位移结果，模型演不出被打到。打戏的冲击感来自受力的身体部位和它的反应——手腕被压得一沉、虎口绷紧、剑柄红绳勒进指根、肩背失衡、脚下滑退一步。每个攻防镜至少写一处承受方的部位与形变，仍在 60 字以内；写实血腥词会被平台拦截，用受力与位移代替伤口。`,
  en: (a, b, list) => `Only ${a} of ${b} fight shots in this clip say who takes the blow (shot ${list.join(', ')} give only the strike or a displacement). "Steps back half a pace" is a result, not an impact — the model cannot play being hit. The feel of a fight is the receiving body part and what it does: wrist pressed down, grip tightening, cord biting into fingers, shoulders losing balance, footing sliding. Give every attack or parry one receiving part and its deformation, inside the character limit; gore words get blocked by platforms, so write force and displacement instead of wounds.`,
}
T.abstractFace = {
  zh: (list) => `分镜 ${list.map((x) => x.n + '「' + x.hit + '」').join('、')} 用了抽象的神态标签：视频模型渲染不了「复杂」「平静」「凌厉」，只能渲染可见的东西——眼睑、视线去向、下颌、喉结、手指。把标签换成一个能看见的动作，例如「神色复杂」→「视线从琴移到他的手，下颌收紧一下又松开」。`,
  en: (list) => `Shot ${list.map((x) => x.n + ' "' + x.hit + '"').join(', ')} use an abstract expression label. A video model cannot render "complex" or "calm"; it can render an eyelid, a gaze direction, a jaw, a throat, fingers. Replace the label with something visible, e.g. "complex look" → "her gaze moves from the zither to his hand, her jaw tightens, then loosens".`,
}
T.openingNoPlaceNewScene = {
  zh: (ep, n, sc) => `第${ep}集片段${n}（${sc || '首个片段'}）是新开的场景，但首镜画面里没有站位（没有「左/右/前/后/门内/居中/背对」这类方位词）：没有上一片段可以对位，首镜不写站位，模型就自己安排谁站哪——人物从第一镜起站在哪都由模型决定，后面各镜也无从承接。首镜补一句「谁在哪侧、朝向谁」即可。拍摄单的站位栏也会因此留「（待填）」。`,
  en: (ep, n, sc) => `Episode ${ep} clip ${n} (${sc || 'first clip'}) opens a new scene, but its first shot names no position (no left/right/behind/in front/inside/centred/facing). There is no previous clip to match, so without a position the model decides who stands where, and every later shot inherits that guess. One clause in the first shot is enough; the shooting sheet's blocking line stays "(to fill)" until you add it.`,
}
T.seamNoCarry = {
  zh: (ep, n, sc) => `第${ep}集片段${n}与上一片段同在「${sc}」，但首镜画面与上一片段末镜没有任何共同的具体元素：片段是各自独立的视频任务，首镜凭空起手，接缝就只能硬切。让首镜带上末镜的一个元素——同一件物件（铜印）、同一个形状（缺口、水纹）、同一种声音（铜铃、弦颤）或同一个动作的延续。注意首镜还要写站位（L13）。`,
  en: (ep, n, sc) => `Episode ${ep} clip ${n} continues scene "${sc}" from the previous clip, but its first shot shares no concrete element with the previous clip's last shot. Clips are independent video tasks, so a first shot that starts from nothing can only hard-cut. Carry one element across the seam: the same object, the same shape (a notch, a ripple), the same sound (a bell, a string humming) or the continuation of the same movement. The first shot should also state blocking (L13).`,
}
T.facingFlip = {
  zh: (list) => `同一片段里，${list.map((x) => `「${x.name}」分镜${x.from}面朝画${x.a}、分镜${x.to}面朝画${x.b}`).join('；')}，中间没有转身或换位：一个片段是一条视频，人物朝向左右互换，观众看到的就是跨轴——对话的两个人会突然「同向」。反打镜头里人物在画面中的**位置**互换是对的，但**朝向**不变：甲始终面朝画右，乙始终面朝画左。若这里确实转了身，在那一镜写出「转身」「回头」即可。`,
  en: (list) => `Within one clip, ${list.map((x) => `"${x.name}" faces ${x.a} in shot ${x.from} and ${x.b} in shot ${x.to}`).join('; ')}, with no turn or move across in between: a clip is one video, so a flipped facing reads as crossing the axis, and two people in conversation suddenly face the same way. In a reverse shot the people trade screen POSITION, which is right, but not FACING: A keeps facing right, B keeps facing left. If the character really turns, say so in that shot ("turns", "looks back").`,
}
T.voiceOffscreen = {
  zh: (list) => `${list.map((x) => `「${x.name}」在分镜${x.n}`).join('；')}有台词，但这一镜的画面里没有这个人：模型看不到一张能说话的嘴，只能自己造一张（或给画面里的手配口型）。若本来就是画外音（电话、扬声器、内心独白），在画面里写明「只闻其声，画面里没有人脸」；若这个人该在画面里，就把他写进这一镜，或改由在场的人说。`,
  en: (list) => `${list.map((x) => `"${x.name}" speaks in shot ${x.n}`).join('; ')}, but that character is not in the shot's visual: the model sees no mouth to speak with, so it invents one (or lip-syncs a hand). If it is voice-over on purpose (phone, speaker, inner monologue), say so in the visual ("voice only, no face in frame"); if the character belongs in the shot, write them in, or give the line to someone on camera.`,
}
T.rerunRadius = {
  zh: (k, sec) => `这一片段一次生成要切 ${k} 刀、跨 ${sec} 秒：只要有一刀不对（轴反了、构图退回第一镜、人物动作串了），整段连同已经对的几刀一起重跑。能拆就拆成一段 2–3 镜；对话戏最脆，两人隔桌来回看的片段尤其要拆。拆不开的（一镜到底的长镜头、一气呵成的打斗）不算问题，忽略即可；8 镜以上、平均每镜 3.5 秒内的高密度片段会自动豁免。`,
  en: (k, sec) => `One generation of this clip cuts ${k} shots across ${sec} s: when any one is wrong (axis flipped, framing falls back to the first shot, actions bleed together), the whole clip is re-run, including the shots that were right. Split into 2–3 shots per clip where you can; dialogue is the most fragile, a back-and-forth across a table above all. A clip that cannot be split (one long take, one unbroken fight) is not a problem, ignore this. (A dense-beat clip of 8+ shots averaging 3.5 s or less is exempt automatically.)`,
}
T.noRenderLook = {
  zh: (hits) => `全文出现了渲染 / 成像类要求（${hits.join('、')}），但「项目信息」里没有「质感：」一行：这些话只写在某一镜或简介里，其它片段的「统一风格」块根本不会带上，出片就回到所选画风的默认质感。整片都要的渲染方式、材质、帧率、升格，写进项目信息的「质感：」（≤300 字，会替换画风默认的成像描述，不要与「画风」矛盾）；全片都不许出现的东西（塑料质感、过曝、卡通化……）写进「禁止：」（≤200 字）。只针对某一镜的升格，用该镜的运镜「慢动作」，不必写进质感。`,
  en: (hits) => `The file mentions render / imaging requirements (${hits.join(', ')}) but the project info has no "Render look:" line. Written only in one shot or the synopsis, those words never reach the other clips' unified style block, so the footage falls back to the chosen art style's default look. Put whole-film render method, materials, frame rate and slow-motion in the project info's "Render look:" (up to 300 characters; it replaces the style's default imaging description, so it must not contradict "Art style"), and anything that must never appear (plastic look, overexposure, cartoonish ...) in "Avoid:" (up to 200 characters). Slow-motion for a single shot belongs in that shot's camera move ("slow-motion"), not in the render look.`,
}
const RULE = {
  noRenderLook: ['L23', '渲染要求没落进「质感」', 'render requirements not in the render look'],
  rerunRadius: ['L22', '片段镜数偏多（返工半径）', 'many shots in one clip (re-run radius)'],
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
  closeupFew: ['L10', '特写偏少', 'few close-ups'],
  closeupMany: ['L10', '特写过多', 'too many close-ups'],
  flatAngle: ['L11', '角度单调', 'flat angles'],
  dialogueNoBody: ['L12', '台词镜缺表演', 'dialogue shot with no visible performance'],
  clipOpeningNoPlace: ['L13', '片段首镜缺站位', 'clip opening without blocking'],
  budgetLeft: ['L14', '画面字数没吃满', 'visual text leaves the budget unused'],
  silentShots: ['L15', '画面没写声音', 'shots name no sound'],
  fightNoForce: ['L16', '打戏缺受力', 'fight without a receiving body'],
  abstractFace: ['L17', '抽象神态标签', 'abstract expression label'],
  seamNoCarry: ['L18', '片段接缝无承接元素', 'clip seam carries nothing'],
  openingNoPlaceNewScene: ['L19', '新场景片段首镜缺站位', 'new-scene clip opening without blocking'],
  facingFlip: ['L20', '片段内朝向左右互换', 'facing flips inside a clip'],
  voiceOffscreen: ['L21', '台词来自画面外的人', 'line spoken by someone not in the shot'],
}

// ---------------------------------------------------------------- rules
const findings = []
// Rules that are deterministic enough to gate a hand-over: a close-up that moves, and a prop declared but never named
// (the platform then attaches no reference image). The others are heuristics; one false positive must never block a file.
const GATE_RULES = new Set(['L02', 'L07'])
const add = (key, level, line, where, ...args) =>
  findings.push({ rule: RULE[key][0], title: RULE[key][msgLang === 'zh' ? 1 : 2], level, gate: GATE_RULES.has(RULE[key][0]), line, where, message: T[key][msgLang](...args) })

const THIN_MIN = fileLang === 'zh' ? 30 : 100
const THIN_MIN_CLOSEUP = fileLang === 'zh' ? 20 : 70 // insert / detail shots are short on purpose
const chars = (s) => [...s].length
const whereClip = (c) => (msgLang === 'zh' ? `第${c.ep}集 片段${c.n}` : `Ep ${c.ep} Clip ${c.n}`)
const whereShot = (c, s) => whereClip(c) + (msgLang === 'zh' ? ` 分镜${s.n}` : ` Shot ${s.n}`)

const usedScenes = new Set(clips.flatMap((c) => c.sceneList || [c.scene]).filter(Boolean))
const materials = fileLang === 'zh' ? MATERIALS_ZH : MATERIALS_EN
const sceneText = (name) => ((scenes.get(name)?.desc || '') + ' ' + (scenes.get(name)?.descEn || '')).toLowerCase()

let shotTotal = 0
let staticTotal = 0
let visualSum = 0
let closeupTotal = 0
let angleTotal = 0
let flatTotal = 0
let soundTotal = 0
let bandChecked = false
let prevClip = null
const camCount = {}
const FIGHT = fileLang === 'zh' ? FIGHT_ZH : FIGHT_EN
const FORCE = fileLang === 'zh' ? FORCE_ZH : FORCE_EN
const ABSTRACT = fileLang === 'zh' ? ABSTRACT_ZH : ABSTRACT_EN
const knownNames = [...characters.keys(), ...scenes.keys(), ...propsMap.keys()].filter(Boolean)
// L18: the distinctive pieces of a visual — 2-character runs (zh) or words of 5+ letters (en) — once names, punctuation and
// filler are removed, and only the ones that are not everywhere: a piece that turns up in more than 3 shots of the file is the
// scene's furniture (rain, lamp, planks), not something carried across a seam. Two visuals sharing no such piece carry nothing.
function rawTokens(visual) {
  let t = String(visual || '')
  for (const name of knownNames) t = t.split(name).join(' ')
  const out = new Set()
  if (fileLang === 'zh') {
    for (const part of t.split(/[^一-鿿]+/)) {
      for (let i = 0; i + 2 <= part.length; i++) {
        const g = part.slice(i, i + 2)
        if (![...g].some((ch) => STOP_ZH.includes(ch))) out.add(g)
      }
    }
  } else {
    for (const w of t.toLowerCase().match(/[a-z]{5,}/g) || []) if (!STOP_EN.has(w)) out.add(w)
  }
  return out
}
const tokenDf = new Map()
for (const c of clips) for (const s of c.shots) for (const g of rawTokens(s.visual)) tokenDf.set(g, (tokenDf.get(g) || 0) + 1)
const carryTokens = (visual) => new Set([...rawTokens(visual)].filter((g) => (tokenDf.get(g) || 0) <= 3))
const BODY = fileLang === 'zh' ? BODY_ZH : BODY_EN
const charIndex = buildCharIndex(characters)
const SOUND = fileLang === 'zh' ? SOUND_ZH : SOUND_EN
for (const c of clips) {
  const here = c.scene
  let staticInClip = 0
  let closeupInClip = 0
  let prevCam = ''
  let run = 0
  let runReported = false
  const thinShots = []
  const noBody = []
  const fightShots = []
  const faceHits = []
  // A clip that continues the previous clip's scene (also across an episode break: the viewer watches them back to back) has to
  // re-state blocking in its first shot and carry one element across the seam: no tail-frame hand-off.
  if (prevClip && here && prevClip.scene === here) {
    const f = c.shots[0]
    if (f && f.visual && !placeHits(f.visual, fileLang).length) add('clipOpeningNoPlace', 'INFO', f.visualLine, whereClip(c), c.ep, c.n, here)
    const last = prevClip.shots[prevClip.shots.length - 1]
    if (f && f.visual && last && last.visual) {
      const a = carryTokens(last.visual)
      const b = carryTokens(f.visual)
      if (![...a].some((g) => b.has(g))) add('seamNoCarry', 'INFO', f.visualLine, whereClip(c), c.ep, c.n, here)
    }
  }
  else {
    // L19 (0.7.3): the first clip of a file, or one that opens a new scene, has no previous clip to be matched against, but its first shot
    // still has to place the people: with no position the model arranges them itself, and the shooting sheet's blocking line stays "(to fill)".
    const f = c.shots[0]
    if (f && f.visual && !placeHits(f.visual, fileLang).length) add('openingNoPlaceNewScene', 'INFO', f.visualLine, whereClip(c), c.ep, c.n, here)
  }
  prevClip = c
  for (const s of c.shots) {
    shotTotal++
    if (CLOSEUPS.has(s.size)) { closeupTotal++; closeupInClip++ }
    if (s.visual && SOUND.test(s.visual)) soundTotal++
    if (s.angle) { angleTotal++; if (FLAT_ANGLE.test(s.angle)) flatTotal++ }
    if (s.text && s.visual && !BODY.test(s.visual)) noBody.push(s.n)
    if (s.visual && FIGHT.test(s.visual)) fightShots.push({ n: s.n, force: FORCE.test(s.visual) })
    const abstractHit = s.visual && ABSTRACT.exec(s.visual)
    if (abstractHit) faceHits.push({ n: s.n, hit: abstractHit[0] })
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
    // 0.8.0: a shot's own scene is its "Scene:" line (carried forward), else the clip's; a scene the clip itself uses is never bleed
    const shotScene = s.sceneEff || here
    if (s.visual && shotScene) {
      const vis = s.visual.toLowerCase()
      const own = new Set(c.sceneList || [shotScene])
      for (const other of scenes.keys()) {
        if (!own.has(other) && vis.includes(other.toLowerCase())) add('bleedScene', 'WARN', s.visualLine, whereShot(c, s), other, shotScene)
      }
      const mine = sceneText(shotScene)
      for (const m of materials) {
        if (!vis.includes(m) || mine.includes(m)) continue
        const owner = [...scenes.keys()].find((k) => k !== shotScene && sceneText(k).includes(m))
        if (owner) add('bleedMaterial', 'WARN', s.visualLine, whereShot(c, s), m, shotScene, owner)
      }
    }
  }
  const unnamed = c.props.filter((name) => !c.shots.some((x) => x.visual.includes(name)))
  if (unnamed.length) add('propUnnamed', 'WARN', c.line, whereClip(c), unnamed)
  // L16 needs a real fight (3+ blows in one clip); L17 reports once per clip so a long file does not drown the rest.
  if (fightShots.length >= 3) {
    const withForce = fightShots.filter((x) => x.force).length
    if (withForce / fightShots.length < 0.6) add('fightNoForce', 'INFO', c.line, whereClip(c), withForce, fightShots.length, fightShots.filter((x) => !x.force).map((x) => x.n))
  }
  // L20 (0.7.4): only the BODY facing is compared (面朝 / 面向 / facing). Eye-lines move from shot to shot on purpose, so they are never read.
  // A shot that turns someone (TURN_RE) re-bases that shot silently; one flip is reported per character, not one per shot.
  {
    const last = new Map()
    const flips = []
    for (const s of c.shots) {
      const turned = TURN_RE[fileLang].test(s.visual || '')
      for (const [name, side] of facingsOf(s.visual, charIndex, fileLang, 'body')) {
        const before = last.get(name)
        if (before && before.side !== side && !turned && !flips.some((x) => x.name === name)) flips.push({ name, from: before.n, a: before.side, to: s.n, b: side })
        last.set(name, { side, n: s.n })
      }
    }
    if (flips.length) add('facingFlip', 'INFO', c.line, whereClip(c), flips.slice(0, 3))
  }
  // L21 (0.7.5): a line spoken by a character the shot's visual never names — a mouth the model cannot see, so it invents
  // one or lip-syncs whatever is in frame. 内心 / 旁白 / VO are voice-over by design and are never reported.
  {
    const off = []
    for (const s of c.shots) {
      if (!s.text || !s.speaker) continue
      if (/内心|旁白|画外音|\bVO\b/i.test(s.speaker)) continue
      const sp = s.speaker.replace(/[（(].*[）)]$/, '').trim()
      const byName = charIndex.find(([alias]) => alias === sp)
      if (!byName) continue
      const canon = byName[1]
      const aliases = [canon, ...charIndex.filter(([, c2]) => c2 === canon).map(([a]) => a)]
      // A voice-over written on purpose says so in the visual; that sentence is the fix, so it silences the rule.
      const noted = /只闻其声|没有人脸|无人入画|不入画|画外音|voice[- ]only|no face in frame|off-?screen/i.test(s.visual || '')
      if (!noted && !aliases.some((a) => (s.visual || '').includes(a))) off.push({ name: canon, n: s.n })
    }
    if (off.length) add('voiceOffscreen', 'INFO', c.line, whereClip(c), off.slice(0, 3))
  }
  // L22 (0.7.6): one clip = one generation, so every cut in it is re-run together. 5+ shots is where a single bad cut gets expensive.
  // INFO only: a single take or an unbroken fight is legitimate, and the product's own cap (12) is an output budget, not a render limit.
  // Exempt a deliberate dense-beat clip (guides/picture-quality §4.11): 8+ shots averaging <= 3.5 s. Cutting that fast is the design
  // (one beat per shot of a continuous take), and splitting it would cut the thing you wrote. Deliberately not tied to fight words:
  // an effect-heavy beat ("the sky tears open, a wave of water swallows him") names no blow and is still a fight beat.
  const clipSec = c.shots.length ? c.shots[c.shots.length - 1].end - c.shots[0].start : 0
  const denseFight = c.shots.length >= 8 && clipSec / c.shots.length <= 3.5
  if (c.shots.length >= 5 && !denseFight) add('rerunRadius', 'INFO', c.line, whereClip(c), c.shots.length, c.shots[c.shots.length - 1].end)
  if (faceHits.length) add('abstractFace', 'INFO', c.line, whereClip(c), faceHits.slice(0, 4))
  if (noBody.length) add('dialogueNoBody', 'INFO', c.line, whereClip(c), noBody)
  if (thinShots.length) add('thin', 'WARN', thinShots[0].line, whereClip(c), thinShots, THIN_MIN)
  if (c.shots.length >= 5) {
    // L10 is per clip and two-sided: a clip is one independently generated video, so its own close-up share is what the
    // audience feels. The 25–40% band is the short-drama norm; both ends of it are visible on screen.
    bandChecked = true
    const p = Math.round((closeupInClip / c.shots.length) * 100)
    if (p < 25) add('closeupFew', 'INFO', c.line, whereClip(c), p, closeupInClip, c.shots.length)
    else if (p > 40) add('closeupMany', 'INFO', c.line, whereClip(c), p, closeupInClip, c.shots.length)
  }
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
const BOOKKEEPING = /第\s*\d+\s*[集季章]|的地方|所在|开场|主戏|first appears|where \w+ happens|episode \d+/i
for (const [map, kind] of [[scenes, msgLang === 'zh' ? '场景' : 'scene'], [propsMap, msgLang === 'zh' ? '道具' : 'prop']]) {
  for (const [name, item] of map) {
    if (map === scenes && !usedScenes.has(name)) continue
    const kept = keptClauses(item.summary || '', fileLang === 'zh' ? 28 : 112)
    if (kept.length && BOOKKEEPING.test(kept.join('、'))) add('summaryBookkeeping', 'WARN', item.line, `${kind}「${name}」`, kind, name, kept.join('、'))
  }
}
if (shotTotal >= 6) {
  const p = Math.round((staticTotal / shotTotal) * 100)
  if (p > 70) add('staticWhole', 'WARN', 0, msgLang === 'zh' ? '全文' : 'whole file', p, staticTotal, shotTotal)
}
// L10 fallback: a file made only of short clips still gets one whole-file reading of the same band.
if (!bandChecked && shotTotal >= 10) {
  const cp = Math.round((closeupTotal / shotTotal) * 100)
  if (cp < 25) add('closeupFew', 'INFO', 0, msgLang === 'zh' ? '全文' : 'whole file', cp, closeupTotal, shotTotal)
  else if (cp > 40) add('closeupMany', 'INFO', 0, msgLang === 'zh' ? '全文' : 'whole file', cp, closeupTotal, shotTotal)
}
// L14 / L15: the visual field is the only place action, light and sound are written down, and it has a hard 60-character
// cap. Leaving a quarter of it empty is the cheapest quality left on the table.
if (shotTotal >= 10) {
  const cap = fileLang === 'zh' ? 60 : 200
  const avg = Math.round(visualSum / shotTotal)
  const floor = fileLang === 'zh' ? 48 : 160
  if (avg < floor) add('budgetLeft', 'INFO', 0, msgLang === 'zh' ? '全文' : 'whole file', avg, cap, cap - avg)
  const sp = Math.round((soundTotal / shotTotal) * 100)
  if (sp < 30) add('silentShots', 'INFO', 0, msgLang === 'zh' ? '全文' : 'whole file', sp, soundTotal, shotTotal)
}
if (angleTotal >= 8) {
  const ap = Math.round((flatTotal / angleTotal) * 100)
  if (ap > 65) add('flatAngle', 'INFO', 0, msgLang === 'zh' ? '全文' : 'whole file', ap, flatTotal, angleTotal)
}
for (const name of usedScenes) {
  const sc = scenes.get(name)
  if (!sc) continue
  const hasKey = (t, re) => re.test(t)
  const primaryHasKey = hasKey(sc.desc, fileLang === 'zh' ? KEY_LIGHT_ZH : KEY_LIGHT_EN)
  if (!primaryHasKey) add('noKeyLight', 'WARN', sc.line, msgLang === 'zh' ? `场景「${name}」` : `Scene "${name}"`, name)
  else if (fileLang === 'zh' && sc.descEn && !hasKey(sc.descEn, KEY_LIGHT_EN)) add('enNoKeyLight', 'WARN', sc.line, `场景「${name}」`, name)
}

// L23 (0.8.1): render / imaging words somewhere in the file, no "质感:" line in the project info. Looked up by label, not by position,
// because the parser keeps project fields as raw label -> value. The scan skips the render-look / avoid lines themselves.
{
  const LOOK_LABELS = new Set(['质感', '画面质感', '渲染质感', '成像质感', '渲染要求', '渲染', '質感', '畫面質感', '渲染質感', '成像質感', 'render look', 'rendering', 'render style', 'texture', 'look and feel'])
  const AVOID_LABELS = new Set(['禁止', '禁止项', '全片禁止', '负向约束', '负面约束', '禁忌', '避免', '禁止項', '負向約束', '負面約束', 'avoid', 'negative', 'negative constraints', 'do not', 'prohibited'])
  const hasLook = Object.keys(project).some((k) => LOOK_LABELS.has(k.trim().toLowerCase().replace(/[（(].*$/, '').trim()))
  if (clips.length && !hasLook) {
    const RENDER_RE = /路径追踪|光线追踪|path[- ]?tracing|ray[- ]?tracing|\bPBR\b|超写实|hyper-?real(?:istic)?|电影级\s*CG|cinematic\s+CG|\b\d{2,3}\s*fps\b|升格|胶片颗粒|film grain/gi
    const kept = text.split(/\r?\n/).filter((l) => {
      const m = /^\s*([^:：]{1,24})[:：]/.exec(l)
      if (!m) return true
      const label = m[1].trim().toLowerCase()
      return !LOOK_LABELS.has(label) && !AVOID_LABELS.has(label)
    }).join(' ')
    const hits = [...new Set((kept.match(RENDER_RE) || []).map((x) => x.trim()))]
    if (hits.length) add('noRenderLook', 'INFO', 0, msgLang === 'zh' ? '项目信息' : 'Project info', hits.slice(0, 5))
  }
}

findings.sort((a, b) => a.line - b.line)
const warn = findings.filter((f) => f.level === 'WARN').length
const gateCount = findings.filter((f) => f.gate).length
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
    console.log(`\n${f.gate ? '■' : f.level === 'WARN' ? '▲' : '·'} [${f.rule} ${f.title}] ${f.where}${f.line ? (zh ? `（第 ${f.line} 行）` : ` (line ${f.line})`) : ''}\n  ${f.message}`)
  }
  const cams = Object.entries(camCount).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}×${v}`).join(' ')
  console.log(`\n${zh ? '统计' : 'Stats'}: ${stats.clips} ${zh ? '片段' : 'clips'} · ${stats.shots} ${zh ? '镜头' : 'shots'} · ${zh ? '画面平均' : 'avg visual'} ${stats.avgVisualChars} ${zh ? '字' : 'chars'} · ${zh ? '运镜' : 'camera'} ${cams || '-'}`)
  console.log(findings.length ? (zh ? `共 ${findings.length} 条建议（${warn} 条 ▲/■）。` : `${findings.length} note(s) (${warn} marked ▲/■).`) : zh ? '没有建议。' : 'Nothing to report.')
  if (gateCount) console.log(zh ? `■ 必过项 ${gateCount} 条：交付前必须改掉（用 --gate 检查时，有必过项退出码为 1）。` : `■ ${gateCount} must-fix item(s): fix before hand-over (with --gate the exit code is 1 while any remain).`)
}
process.exit((flag('--strict') && warn) || (flag('--gate') && gateCount) ? 1 : 0)
