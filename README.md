# mobile-agent-kit

[![skills.sh](https://img.shields.io/badge/skills.sh-mobile--agent--kit-blue)](https://skills.sh/akingyin1987/mobile-agent-kit)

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

- `npx skills` 自身要求 Node.js >= 22.20（外部工具的安装要求，与本仓库脚本无关）。安装位置：规范副本在 `~/.agents/skills/`（项目级为 `.agents/skills/`），并自动为各 Agent 建立软链。
- `npx skills` 支持 Trae（`trae` → `~/.trae/skills`）、Trae CN（`trae-cn` → `~/.trae-cn/skills`）、Claude Code、Codex、Cursor、Gemini CLI 等；**WorkBuddy 暂不在其内置列表中**，用方式二或手动复制。

### 方式二：sync 脚本（含 WorkBuddy）

本仓库的校验、测试和同步脚本只依赖 Node.js >= 18 的内置模块，无需 `npm install`、无第三方依赖。

```bash
# 项目级：写入目标项目的 .agents/.claude/.workbuddy-ai/.trae 技能目录 + Cursor/Gemini 适配
node scripts/sync.mjs --target E:/path/to/your-app

# 全局：~/.agents/skills 副本 + 软链到已安装的 Agent
node scripts/sync.mjs --global

# 同步到本目录（技能包自身）
node scripts/sync.mjs
```

- 写入前先校验源文件；校验失败时不写入任何目标文件。
- 目标项目的 `skills/` 是内容源镜像：回填缺失文件、更新内容或类型不正确的条目，并删除已过期/多余的条目。未变化的文件保留原 mtime；各 Agent 目录优先链接到该项目的 `skills/<name>`，链接不可用时回退为副本。
- 默认保留目标项目已有的 `AGENTS.md`、`CLAUDE.md`、`GEMINI.md`，不覆盖用户的入口文件。已管理的 Cursor rule/command 与 Gemini command 必须与当前技能源一致，旧内容会被更新；不回收无关的用户文件。
- `--clean` 在镜像前移除目标的 `skills/` 条目（只处理目录项/链接本身，不跟随链接删除别处），然后重建。它不会删除用户的 `AGENTS.md`、自定义 rules/commands 或已有的 `CLAUDE.md`/`GEMINI.md`。
- `--check` 只读：不创建、不修复。它与本次同步使用同一份技能源，检查已管理的适配文件内容、指针、技能副本内容或链接的真实指向。出现漂移时逐条列出并以非零退出；重跑 `sync` 修复。对于有意自定义的 `CLAUDE.md`/`GEMINI.md`，检查仍会报告非期望指针，`sync` 也不会覆盖，需要人工合并或改用自有入口。

全局模式会自动探测并写入：`~/.agents/skills/`、`~/.claude/skills/`、`~/.workbuddy-ai/skills/`、`~/.workbuddy/skills/`、`~/.trae/skills/`、`~/.trae-cn/skills/`（父目录不存在则跳过）。`--check` 目前仅支持项目级，与 `--global` 同用会被拒绝。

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
skills/                技能内容源（6 个 skill）
scripts/sync.mjs       源校验 → 同步 / 幂等 / 只读漂移检查（零依赖）
scripts/validate.mjs   源文件静态门禁（frontmatter、预算、引用、围栏约定）
tests/                 校验与同步的回归测试（只在系统临时目录建夹具）
package.json           仅声明仓库元数据、Node 版本与命令入口（无 dependencies）
```

## 各 Agent 怎么用

- **Claude Code**：`npx skills` / `sync` 后自动发现 `.claude/skills/`；需要迁移旧配置可用 `/import codex|gemini|cursor`。宿主提供 plan mode 时可用它呈现计划并等待确认，否则直接交付书面计划。
- **Codex CLI**：直接读 `AGENTS.md` 与 `.agents/skills/`；需要独立复核时可在另一个终端做计划评审或验收，不是必需步骤。
- **Gemini CLI**：`GEMINI.md` 已 `@AGENTS.md`；`/android-dev` 等命令由 `.gemini/commands` 提供。
- **Cursor**：`.cursor/rules` 按 `globs` 懒加载（如 `**/*.kt`、`**/*.ets`），也可用 `.agents/skills/`。
- **Trae / Trae CN**：`.trae/skills/`（或 `npx skills` 自动链接），对话里描述任务或直接点名 skill。
- **WorkBuddy**：用 `sync.mjs --global` 或手动复制到 `~/.workbuddy-ai/skills/`；重启/新会话后在对话中描述任务即可触发，或输入 `/android-dev`。

## 技能一览

| Skill | 何时触发 | 关键 references |
|---|---|---|
| `mobile-workflow` | 多步骤需求、规划、切片实施 | `plan-template.md` |
| `android-dev` | Kotlin / Gradle / Compose / Room / Hilt / R8 / ANR / MVVM+Clean+UDF / Navigation 3 / Compose 性能 | `architecture.md`、`state-events.md`、`navigation.md`、`compose-performance.md`、`gradle.md`、`compose.md`、`gotchas.md` |
| `harmony-dev` | ArkTS / ArkUI / Stage / HAR / hvigor / ohpm / 权限签名 / V2 状态 / MVVM / 性能 / 多端 | `best-practices.md`、`performance.md`、`architecture.md`、`arkui-state.md`、`arkts.md`、`project-structure.md`、`gotchas.md` |
| `kmp-cmp` | KMP / CMP / expect-actual / iOS 集成 | `structure.md`、`cmp.md`、`ios-integration.md`、`gotchas.md` |
| `mobile-review` | 提交前评审、PR 审查 | `checklist.md` |
| `mobile-verify` | 构建 / 安装 / 测试 / 真机模拟器 | `commands.md` |

## 质量门禁

改完源文件按以下顺序执行（等价命令：`npm run validate`、`npm test`、`npm run check -- --target <目录>`）：

```bash
node scripts/validate.mjs                 # 静态校验，失败逐条给文件/行号并以非零退出
node --test                               # 回归测试；只读写系统临时目录夹具
node scripts/sync.mjs                     # 同步本仓库自身（也可加 --target）
node scripts/sync.mjs --check             # 只读检查，期望退出码 0
```

- `validate` 覆盖 `skills/`：6 个技能、其 references、frontmatter 字段/类型/预算、源文档有效 UTF-8、引用与本地链接、Markdown 代码围栏闭合。它不编译目标工程、不校验真实 SDK API，也不调用宿主模型。
- frontmatter 只接受脚本实现的**可移植 YAML 子集**，不是完整 YAML 解析器：顶层仅 `name`、`description` 及可选的 `license`、`compatibility`、`metadata`；不支持多行值、锚点、标签、flow 集合或嵌套 metadata。`name` 匹配目录名（≤64 字符，小写连字符）；`description` 为单行非空去首尾空白字符串。双引号仅 JSON 兼容转义，单引号用 `''`；普通纯量避免起始指示符、`:` 后空白、冒号结尾、注释符及会被 YAML 识别为布尔/数字/null 的写法，需要时用引号。合法的加引号字符串可以包含冒号。宿主端的解析与触发仍需按实际宿主验证。
- 预算：每个 `SKILL.md` ≤200 行；6 个 `description` 合计 ≤960 字符（160 × 6），单个仓库预算 ≤160 Unicode code points。160 是本仓库的维护预算，不是官方硬限制；压缩只减少元数据占用，不保证检索/召回效果。
- HarmonyOS 门禁只针对围栏代码示例：屏蔽注释和字符串后拒绝 V1 状态装饰符；正文反例、注释、字符串不报。允许 V2 示例不等于验证了目标 API 版本的全部行为。互操作/存量迁移须按目标 API 的官方规则和真实验证确定。
- 同步/检查共用同一校验器。源校验失败时 `sync`（含带 `--clean` 的调用）在首次写入前退出；`--check` 永不修复。

## 发布与收录（npx skills find 可搜到）

1. 推送到公开 GitHub 仓库：`git init && git add . && git commit -m "init" && git push -u origin main`
2. 带遥测执行一次安装，触发 skills.sh 收录（不要设置 `DISABLE_TELEMETRY` / `DO_NOT_TRACK`）：
   ```bash
   npx skills add <owner>/mobile-agent-kit -a claude-code -s '*' -y
   ```
3. 几分钟后 `https://skills.sh/<owner>/mobile-agent-kit` 可访问，`npx skills find mobile` / `find android` / `find harmony` / `find kmp` 可搜到；`--owner <owner>` 可只看本仓库。
4. 仓库结构无需改动：`skills/<name>/SKILL.md` 是默认发现路径；`skills.sh.json` 控制仓库页分组；`name` 与 `description` 中的中英文关键词决定搜索匹配排序因素之一，实际排名与触发由外部平台决定。
5. 建议在 GitHub 仓库设置里补充 Description 和 Topics（`android`、`kotlin`、`harmonyos`、`arkts`、`kmp`、`compose-multiplatform`、`agent-skills`）。

## 维护规则

1. 只改 `skills/`、入口文档或脚本等源文件，改完执行上面的门禁并重新 `sync`；不要手改 `.claude/skills/`、`.agents/skills/`、`.workbuddy-ai/skills/`、`.trae/skills/`、`.cursor/`、`.gemini/` 下的生成内容。`AGENTS.md`、`CLAUDE.md`、`GEMINI.md` 是入口/导入，不是同步生成物。
2. `description` 写「何处/何时使用」：先点名适用平台和场景，再列真实任务触发词（兼顾中英文术语），不要只写功能摘要；仅适用于特定平台的技能应明确排除其它平台，避免误触发。
3. 长内容拆到 `references/`，`SKILL.md` 只保留路由、硬约束和检查表；写引用/本地链接后由 validator 检查存在性。新踩的坑追加到对应平台开发技能的 `references/gotchas.md`，其它技能按需指向它。
4. 平台版本以目标项目实际配置为准，技能包里不写死版本号；工具能力按当前 Agent 实际支持选择，不假设所有宿主都有后台任务、plan mode、rewind、子代理或特定模型。关键结论仍要由编译、测试、lint 或设备日志验证，评审清单不等于测试通过。
5. 仓库约定与平台事实分开写：新 ArkUI 代码统一用状态管理 V2 是本仓库约定；存量 V1 的维护、互操作与迁移按目标 API 版本官方文档处理。Android Fragment 的 `viewBinding` 在 `onDestroyView` 清理、Flow 生命周期感知收集等平台规则保留在评审清单。
6. 修改校验或同步行为时同步更新 `tests/` 并运行全量回归；测试只用临时夹具，不写入真实 Agent 目录。`sync.mjs --global` 不属于临时测试范围，不要为测试触碰真实用户目录。
