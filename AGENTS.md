# AGENTS.md

跨 Agent 移动开发技能包（Android / HarmonyOS / KMP-CMP）。本文件是所有 Agent 的常驻入口，保持精简；细节按需读取 `skills/<name>/SKILL.md` 及其 `references/`。

## 目录地图

```
skills/                       唯一内容源（跨 Agent 共享）
  mobile-workflow/            编排：调研 → 切片计划 → 实现 → 验证 → 评审
  android-dev/                Android / Kotlin / Gradle / Compose
  harmony-dev/                HarmonyOS NEXT / ArkTS / ArkUI / hvigor / ohpm
  kmp-cmp/                    Kotlin Multiplatform / Compose Multiplatform
  mobile-review/              移动端专用评审清单
  mobile-verify/              各平台构建 / 安装 / 测试命令矩阵
scripts/validate.mjs          源文件静态门禁（frontmatter、预算、引用、围栏约定）
scripts/sync.mjs              校验后同步到各 Agent 技能目录；--check 只读查漂移
tests/                        校验与同步回归测试（临时夹具）
package.json                  元数据与命令入口（零依赖）
```

## 常用命令

```bash
node scripts/validate.mjs                      # 校验 skills/ 源文件
node --test                                    # 运行回归测试（不改真实目标）
node scripts/sync.mjs                          # 同步到本目录（项目级）
node scripts/sync.mjs --target <项目目录>      # 同步到其它项目（改前先确认目标）
node scripts/sync.mjs --check [--target <目录>] # 只读检查，漂移时非零退出
npx skills add . -g -y                         # 可选：用外部 skills CLI 安装（WorkBuddy 用 --global）
```

也可用 `npm run validate` / `npm test` / `npm run check [-- --target <目录>]`，无需安装依赖。`sync --global` 写入用户级目录，只用于明确的安装请求；`--check` 不支持全局。`--clean` 重建目标的 `skills/` 镜像，不删除用户入口或自定义 rules/commands。

平台验证命令见 `skills/mobile-verify/references/commands.md`（统一先跑构建，再跑 lint 与单测）。

## 规则

- `skills/` 是唯一内容源。不要直接改 `.claude/skills/`、`.agents/skills/`、`.workbuddy-ai/skills/`、`.trae/skills/`、`.cursor/`、`.gemini/` 下的生成内容，改完源文件重新执行 `sync`。`AGENTS.md`、`CLAUDE.md`、`GEMINI.md` 是入口/导入，不是生成物；`sync` 保留目标已有的这些文件。
- `SKILL.md` 只保留可移植 frontmatter：`name`（小写连字符，≤64 字符，与目录名一致）、`description`（单行非空字符串），可选 `license`、`compatibility`、`metadata`（扁平缩进、非空标量）。不要写 `context`、`allowed-tools`、`model`、`hooks` 等宿主专有字段。普通纯量避免 `: `、冒号结尾和 YAML 指示符；需要时用合法引号。校验器只接受[文档化的 YAML 子集](README.md#质量门禁)，不是完整 YAML 解析。
- 每个 `SKILL.md` ≤200 行；长内容放 `references/`，脚本放同技能 `scripts/`。引用/本地链接必须指向技能目录内存在的文件；维护门禁见 README，校验失败时 `sync` 在写入前退出，`--check` 只报告不修复。
- `description` 写清适用平台和「何时触发」，包含真实中英文任务词，不写功能摘要；单条 ≤160 Unicode 字符是仓库预算（非官方硬限制），总预算 960。压缩后仍要核验触发边界，不把预算或静态校验当成宿主召回证明。
- HarmonyOS 新代码示例统一用状态管理 V2（`@ComponentV2`、`@Local`、`@Param`、`@Event`、`@ObservedV2`、`@Trace` 等），不新增 V1；存量按目标 API 官方互操作规则维护，不把仓库约定写成平台限制，不用两套机制观察同一状态。validator 只静态检查 HarmonyOS 围栏示例，注释、字符串、正文反例可提 V1；真实 API 行为仍以目标版本 SDK、编译与设备验证为准。
- 踩过的坑追加到对应平台开发技能的 `references/gotchas.md`，不要散落或硬塞进编排技能。评审规则保留在 `mobile-review/references/checklist.md`（如 Android Fragment 的 `viewBinding` 在 `onDestroyView` 清理、生命周期感知的 Flow 收集）。
- 工具能力按当前 Agent 实查：宿主支持 plan mode 时用它呈现计划并取得确认；rewind 仅用于回退本轮失败尝试且保留已确认改动；跨模型评审、异步后台任务、上下文压缩、子代理都是可选增强，不支持时给出等价书面/同步/定向读取方案并说明限制。
- 给目标与约束，不写死步骤；一次只做一个垂直切片，每切片必须可构建、可验证。关键结论以实际构建、测试、lint、日志为准；清单、静态门禁和评审不等于运行验证。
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
