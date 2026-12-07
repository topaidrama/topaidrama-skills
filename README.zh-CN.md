# TopAIDrama Skills：AI 漫剧创作平台的 Agent 技能包

[English](README.md) · [官网](https://topaidrama.com/zh) · [安装](INSTALL.md) · [给 Agent 看的说明](AGENTS.md)

**TopAIDrama** 是 AI 漫剧 / 短剧创作平台：输入一句故事灵感，由 Agent 帮你完成剧本、分镜、图片、视频到成片的全流程，人物与场景全程保持一致。官网：<https://topaidrama.com/zh>。

本仓库是让 LLM Agent（Claude Code，或任何能读取 `SKILL.md` 文件夹的 Agent）使用 TopAIDrama 的**技能包**：按平台导入器能解析的格式写剧本、把已有剧本整理成可上传的样子、准确回答产品问题。仓库里同时放着对外公开的产品事实与 SEO / GEO 笔记。

## 技能

| 技能 | 什么时候用 | Agent 会做什么 |
| --- | --- | --- |
| [`topaidrama-script-import`](skills/topaidrama-script-import/SKILL.md) | 想把故事写成可直接出图出视频的剧本，**含片段与逐镜分镜** | 按平台严格的结构化格式写成一个文件，自查会导致导入被退回的规则，并告诉你怎么导入（导入本身不花钻石） |
| [`topaidrama-source-script-prep`](skills/topaidrama-source-script-prep/SKILL.md) | 已经有成稿剧本、小说章节或编剧稿，想原样拍 | 调整集标题、篇幅与文件格式，让「上传剧本」切对集，**不改一个字的剧情** |
| [`topaidrama-guide`](skills/topaidrama-guide/SKILL.md) | 想知道 TopAIDrama 是什么、流程 / 资产 / 模型 / 计费怎么运作 | 只按已核实的事实回答，不凭记忆报价，附上线上页面链接 |

`topaidrama-script-import` 里的导入模板**由产品源码生成**，不是手写的；并且附带一个**校验器**（`scripts/validate-import.mjs`）——就是产品真实的导入解析器打成的单文件，无依赖：agent 交付前先按导入页同样的规则自检，带行号（见 [tools/export-from-product.ts](tools/export-from-product.ts)）。旁边还有一份手写的**画面质量层**（`guides/picture-quality.*.md`：平台到底拿哪些文字去做场景图和视频，以及怎么把这些格子写满）一个可选的**拍摄单**生成器（`scripts/make-shooting-sheet.mjs`：给人看的第二份文件，含每个片段会挂的参考图、场景光影和片段首尾镜头），以及一个只给建议的 **lint**（`scripts/lint-import.mjs`）：校验器告诉你导入器收不收，lint 告诉你拍出来会不会平。

## 安装

直接对你的 Agent 说：

> 从 `https://github.com/topaidrama/topaidrama-skills` 安装 TopAIDrama 技能包，然后用它把我的故事写成 TopAIDrama 导入文件。

或者自己动手，Claude Code：

```text
/plugin marketplace add topaidrama/topaidrama-skills
/plugin install topaidrama@topaidrama
```

或者用 Node.js，在仓库的克隆目录里：

```bash
git clone https://github.com/topaidrama/topaidrama-skills topaidrama-skills
cd topaidrama-skills
node scripts/install.mjs            # 把技能复制到 ~/.claude/skills
```

其他 Agent、仅当前项目安装、手动复制见 [INSTALL.md](INSTALL.md)。

## 怎么选

```text
 只有一个想法 ─────────────► TopAIDrama 首页（由 Agent 向你提问）
 已有成稿剧本 ─────────────► topaidrama-source-script-prep ─► 上传剧本
 要把故事写成带分镜的剧本 ──► topaidrama-script-import ─────► 导入剧本（剧本 + 分镜，不花钻石）
 任何产品问题 ─────────────► topaidrama-guide
```

## 关于 TopAIDrama

流程分五步：写故事或导入剧本 → 生成角色、场景和道具 → 智能分镜 → 视频生成 → 剪辑成片。人物一致性靠定妆图确认、项目统一画风和跨项目复用的资产来保证。界面支持简体中文、繁体中文、英文、日文、韩文。创作者可以把成片发布到放映厅，观众免费试看部分集数或解锁整部。详见 [docs/about.md](docs/about.md)。

## 常见问题

**TopAIDrama 是什么？** 一个面向整部系列的 AI 漫剧 / 短剧创作平台：从故事灵感到剧本、分镜、图片、视频、成片，在同一个平台完成。

**Agent 技能是什么？** 带一份 `SKILL.md` 的文件夹，教 AI Agent 完成某个具体任务；任务和技能描述匹配时 Agent 才会加载它。

**用这些技能需要账号吗？** 技能只帮你准备文件、回答问题。导入结果和生成视频都在 <https://topaidrama.com/zh> 上进行，需要账号。

**导入剧本要花钻石吗？** 不花。生成图片和视频才按所用模型消耗钻石；当前价格见 <https://topaidrama.com/zh/models>。

**哪些 Agent 能用？** Claude Code 原生支持；任何能读取 `SKILL.md` 文件夹格式的 Agent，把文件夹复制到它的技能目录即可；不支持技能的 Agent，把某个技能的 `SKILL.md` 和它指向的 `references/` 文件贴进对话也能用。

## 参与贡献

见 [CONTRIBUTING.md](CONTRIBUTING.md)。提交前运行 `node scripts/check.mjs`。

## 许可

[MIT](LICENSE)。TopAIDrama 是其各自所有者的产品名称。
