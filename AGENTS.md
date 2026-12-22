# AGENTS.md

跨 Agent 移动开发技能包（Android / HarmonyOS / KMP-CMP）。本文件是所有 Agent 的常驻入口，保持精简；细节按需读取 `skills/<name>/SKILL.md` 及其 `references/`。

## 目录地图

```
skills/                       唯一内容源（跨 Agent 共享，符合 Agent Skills 规范）
  mobile-workflow/            编排：调研 → 切片计划 → 实现 → 验证 → 评审
  android-dev/                Android / Kotlin / Gradle / Compose
  harmony-dev/                HarmonyOS NEXT / ArkTS / ArkUI / hvigor / ohpm
  kmp-cmp/                    Kotlin Multiplatform / Compose Multiplatform
  mobile-review/              移动端专用评审清单
  mobile-verify/              各平台构建 / 安装 / 测试命令矩阵
scripts/sync.mjs              同步到各 Agent 技能目录（项目级 / --global 用户级）
```

## 常用命令

```bash
node scripts/sync.mjs                          # 同步到本目录（项目级）
node scripts/sync.mjs --target <项目目录>      # 同步到其它项目
node scripts/sync.mjs --global                 # 安装到用户级（~/.agents/skills 等）
npx skills add . -g -y                         # 用 skills CLI 安装（WorkBuddy 用 --global）
```

平台验证命令见 `skills/mobile-verify/references/commands.md`（统一先跑构建，再跑 lint 与单测）。

## 规则

- `skills/` 是唯一内容源。不要直接改 `.claude/skills/`、`.agents/skills/`、`.workbuddy-ai/skills/`、`.trae/skills/`、`.cursor/`、`.gemini/` 下的生成内容，改完源文件重新执行 `sync`。
- `SKILL.md` 只保留可移植 frontmatter：`name`（小写连字符，与目录名一致）、`description`（可选 `license`、`compatibility`、`metadata`）。不要写 `context`、`allowed-tools`、`model`、`hooks` 等 Claude 专有字段；`description` 避免出现 `: `（会导致 YAML 解析失败、skill 被跳过）。
- 每个 `SKILL.md` 控制在 200 行以内；长内容放 `references/`，脚本放 `scripts/`。
- `description` 写「何时触发」，包含中英文触发词，不写功能摘要。
- 踩过的坑追加到对应 skill 的 `references/gotchas.md`，不要散落在对话里。
- 给目标与约束，不写死步骤；一次只做一个垂直切片，每切片必须可构建、可验证。
- 平台版本号（AGP / Kotlin / Compose / DevEco）以项目现有 `libs.versions.toml`、`build-profile.json5` 为准，不凭空生成。

## 技能路由

| 任务 | 读取 |
|---|---|
| 需求规划、多步骤任务编排 | `skills/mobile-workflow/SKILL.md` |
| Android / Kotlin / Gradle / Compose / Room / Hilt / R8 / MVVM+Clean+UDF / Compose 性能 / Navigation 3 | `skills/android-dev/SKILL.md` |
| HarmonyOS / ArkTS / ArkUI / Stage / HAR / hvigor / ohpm / V2 状态 / MVVM / 性能 / 多端 | `skills/harmony-dev/SKILL.md` |
| KMP / Compose Multiplatform / expect-actual / iOS 集成 | `skills/kmp-cmp/SKILL.md` |
| 代码评审、提交前检查 | `skills/mobile-review/SKILL.md` |
| 构建 / 安装 / 测试 / 真机模拟器 | `skills/mobile-verify/SKILL.md` |
