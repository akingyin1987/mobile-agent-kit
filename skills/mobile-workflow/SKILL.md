---
name: mobile-workflow
description: 移动端需求编排流程。用于多步骤功能开发、重构或排障：调研代码库、输出垂直切片计划、逐切片实现与验证、最后评审。当用户说"帮我规划/实现一个功能""重构这个模块""加个页面""做个方案"且涉及 Android、HarmonyOS 或 KMP/CMP 时使用。Mobile feature planning and implementation workflow covering research, vertical-slice plan, implement, verify and review.
license: MIT
metadata:
  family: mobile
  stage: orchestration
---

# 移动端开发编排

给目标与约束，不写死每一步。一次只推进一个垂直切片，每个切片结束必须可构建、可验证。

## 0. 先读上下文（不要跳过）

1. 读根目录 `AGENTS.md` 与项目 `CLAUDE.md` / `GEMINI.md`，确认构建命令与硬性规范。
2. 读平台配置确认真实版本：`libs.versions.toml`、`build.gradle.kts`、`build-profile.json5`、`oh-package.json5`。**不要凭空生成版本号**。
3. 判断涉及平台，加载对应 skill：`android-dev`、`harmony-dev`、`kmp-cmp`，以及它们的 `references/gotchas.md`。

## 1. 调研

- 用 Glob/Grep 找现有同类实现、模块边界、状态管理与 DI 方式，遵循既有约定而不是另起一套。
- 明确改动面：UI / 状态 / 领域 / 数据 / 构建脚本 / 跨端共享边界。
- 需求有歧义时先问关键问题（一次问完），不要带着假设开工。

## 2. 计划（写入 `plans/<feature>.md`）

- 按**垂直切片**拆分：每个切片同时贯穿 UI + 状态 + 数据，能独立演示或测试；避免"先做 DB 层，再做 API 层，最后做 UI"的横向分期。
- 每个切片写清：改动文件/模块、验收方式（构建 / 单测 / 手动路径）、风险点。
- 计划模板见 `references/plan-template.md`。
- 复杂任务先用 plan mode 出计划，等确认后再动手。

## 3. 实现

- 一次只做一个切片，先读要改的文件，再改；改完立即验证。
- 新代码遵循模块内既有风格；不顺手大重构无关代码。
- 平台 API 不确定时先查 `references/` 或官方文档，不猜。
- 遇到失败：用 `/rewind` 或回退到出错前重试，不把失败的尝试堆在上下文里。

## 4. 验证

- 按 `mobile-verify` 的命令矩阵执行：先构建，再 lint，再单测；UI 改动尽量在模拟器/真机跑一次。
- 无法执行（缺 SDK/设备）时，明确说明未验证的部分，不谎报通过。

## 5. 评审与收尾

- 用 `mobile-review` 的清单自查，或换另一个模型做评审（跨模型流程：规划与评审用不同模型）。
- 小步提交，一个提交只做一件事；PR 保持小而聚焦。
- 最后输出：改了什么、验证结果、未完成项与风险。

## 上下文纪律

- 上下文接近一半时手动压缩，压缩时给出重点提示（保留哪些结论、丢弃哪些调试过程）。
- 大量文件读取/搜索交给子代理，只带回结论。
