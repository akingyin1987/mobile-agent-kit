# mobile-agent-kit

跨 Agent 的移动开发技能包，面向 Android、HarmonyOS（NEXT）与 KMP / Compose Multiplatform。

设计原则：**一份内容源 + 薄适配层**。`skills/` 下的 `SKILL.md` 与 `references/` 是唯一事实来源；Claude Code、Codex、Gemini CLI、Cursor、Trae、WorkBuddy 等通过 `npx skills` 或 `scripts/sync.mjs` 消费同一份内容。

## 安装方式

### 方式一：npx skills（推荐，自动识别本机 Agent）

```bash
# 本地目录安装到全局（自动写入各 Agent 的 skills 目录）
npx skills add ./mobile-agent-kit -g -y

# 只装指定 Agent（Claude Code / Trae / Trae CN / Codex / Cursor / Gemini CLI 等 70+）
npx skills add ./mobile-agent-kit -g -y -a claude-code -a trae -a trae-cn -a codex

# 只装某个 skill
npx skills add ./mobile-agent-kit -g -y --skill android-dev

# 发布到 GitHub 后，任何人可直接按仓库安装
npx skills add <owner>/mobile-agent-kit -g -y

# 查看仓库里有哪些 skill（不安装）
npx skills add ./mobile-agent-kit --list
```

- 要求 Node.js >= 22.20。安装位置：规范副本在 `~/.agents/skills/`（项目级为 `.agents/skills/`），并自动为各 Agent 建立软链。
- `npx skills` 支持 Trae（`trae` → `~/.trae/skills`）、Trae CN（`trae-cn` → `~/.trae-cn/skills`）、Claude Code、Codex、Cursor、Gemini CLI 等；**WorkBuddy 暂不在其内置列表中**，用方式二或手动复制。

### 方式二：sync 脚本（含 WorkBuddy）

```bash
# 项目级：写入目标项目的 .agents/.claude/.workbuddy-ai/.trae 技能目录 + Cursor/Gemini 适配
node scripts/sync.mjs --target E:/path/to/your-app

# 全局：~/.agents/skills 副本 + 软链到已安装的 Agent
node scripts/sync.mjs --global

# 同步到本目录（技能包自身）
node scripts/sync.mjs
```

全局模式会自动探测并写入：`~/.agents/skills/`、`~/.claude/skills/`、`~/.workbuddy-ai/skills/`、`~/.workbuddy/skills/`、`~/.trae/skills/`、`~/.trae-cn/skills/`（父目录不存在则跳过）。

### 方式三：手动复制

把 `skills/<name>/` 整个目录复制到对应 Agent 的技能目录即可：

| Agent | 项目级 | 用户级 |
|---|---|---|
| WorkBuddy | `{workspace}/.workbuddy-ai/skills/` | `~/.workbuddy-ai/skills/`（旧版 `~/.workbuddy/skills/`） |
| Trae / Trae CN | `.trae/skills/` | `~/.trae/skills/` / `~/.trae-cn/skills/` |
| Claude Code | `.claude/skills/` | `~/.claude/skills/` |
| Codex / Cursor / Gemini CLI / Cline / OpenCode | `.agents/skills/` | `~/.agents/skills/` |

## 目录

```
AGENTS.md              所有 Agent 的常驻入口（≤200 行）
CLAUDE.md              @AGENTS.md 导入（Claude Code）
GEMINI.md              @AGENTS.md 导入（Gemini CLI）
skills/                技能内容源（6 个 skill，符合 Agent Skills 规范）
scripts/sync.mjs       同步脚本（Node 18+，零依赖）
```

## 各 Agent 怎么用

- **Claude Code**：`npx skills` / `sync` 后自动发现 `.claude/skills/`；需要迁移旧配置可用 `/import codex|gemini|cursor`。建议用 Opus 的 plan mode 做规划。
- **Codex CLI**：直接读 `AGENTS.md` 与 `.agents/skills/`；在另一个终端做计划评审与实现验收（跨模型流程）。
- **Gemini CLI**：`GEMINI.md` 已 `@AGENTS.md`；`/android-dev` 等命令由 `.gemini/commands` 提供，适合大仓库调研。
- **Cursor**：`.cursor/rules` 按 `globs` 懒加载（如 `**/*.kt`、`**/*.ets`），也可用 `.agents/skills/`。
- **Trae / Trae CN**：`.trae/skills/`（或 `npx skills` 自动链接），对话里描述任务或直接点名 skill。
- **WorkBuddy**：用 `sync.mjs --global` 或手动复制到 `~/.workbuddy-ai/skills/`；重启/新会话后在对话中描述任务即可自动触发，或输入 `/android-dev`。

## 技能一览

| Skill | 何时触发 | 关键 references |
|---|---|---|
| `mobile-workflow` | 多步骤需求、规划、切片实施 | `plan-template.md` |
| `android-dev` | Kotlin / Gradle / Compose / Room / Hilt / R8 / ANR | `gradle.md`、`compose.md`、`gotchas.md` |
| `harmony-dev` | ArkTS / ArkUI / Stage / HAR / hvigor / ohpm / 权限签名 | `arkts.md`、`arkui-state.md`、`project-structure.md`、`gotchas.md` |
| `kmp-cmp` | KMP / CMP / expect-actual / iOS 集成 | `structure.md`、`cmp.md`、`ios-integration.md`、`gotchas.md` |
| `mobile-review` | 提交前评审、PR 审查 | `checklist.md` |
| `mobile-verify` | 构建 / 安装 / 测试 / 真机模拟器 | `commands.md` |

## 发布到 skills.sh

1. 推送到 GitHub：`git init && git add . && git commit -m "init" && gh repo create mobile-agent-kit --public --source . --push`
2. 任何人都可以 `npx skills add <你的用户名>/mobile-agent-kit -g -y`；`skills.sh` 会按仓库收录。
3. 仓库结构无需改动：`skills/<name>/SKILL.md` 就是 `skills` CLI 的默认发现路径。

## 维护规则

1. 只改 `skills/`，改完重新 `sync` 或 `npx skills update`。
2. `SKILL.md` 的 frontmatter 只保留可移植字段（`name`、`description`，可选 `license`、`compatibility`、`metadata`），`name` 用小写连字符且与目录名一致。
3. 每个 `SKILL.md` 控制在 200 行以内；长内容拆到 `references/`。
4. 新踩的坑追加到对应 `references/gotchas.md`。
5. 平台版本以目标项目实际配置为准，技能包里不写死版本号。
