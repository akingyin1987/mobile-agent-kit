---
name: android-dev
description: Android 开发与排障（Kotlin / Gradle / Jetpack Compose / Room / Hilt / R8 / ANR / targetSdk）。覆盖 Compose 性能优化、MVVM + Clean Architecture + UDF（数据向下、事件向上）、StateFlow 与一次性消息（EventFlow / SideEffect）、导航（优先 Navigation 3，存量用 Navigation Compose 2.8+ 类型安全路由）。当用户涉及 build.gradle.kts、libs.versions.toml、Compose UI 与重组、ViewModel/Flow、模块化、权限适配、卡顿、混淆崩溃、构建失败时使用。Android development and troubleshooting for Kotlin, Gradle, Jetpack Compose, Room, Hilt, R8, ProGuard, ANR, targetSdk, Compose performance, MVVM, Clean Architecture, unidirectional data flow and Navigation 3.
license: MIT
metadata:
  family: mobile
  platform: android
---

# Android 开发

## 先读（按任务挑）

- `references/gradle.md` — 版本目录、构建脚本、模块化、变体、R8
- `references/architecture.md` — MVVM + Clean Architecture + UDF（数据向下、事件向上）
- `references/state-events.md` — UiState 与一次性消息（EventFlow / SideEffect / LaunchedEffect）
- `references/compose.md` — 状态提升、稳定性、副作用、列表
- `references/navigation.md` — 导航：优先 Navigation 3（NavKey / rememberNavBackStack / NavDisplay / SceneStrategy），Nav2 类型安全路由作为存量方案
- `references/compose-performance.md` — Compose 性能诊断与优化（稳定性、重组范围、Lazy 列表、Baseline Profile）
- `references/gotchas.md` — 高频踩坑（主线程、泄漏、targetSdk、16 KB 等）

## 工作方式

1. 先看 `libs.versions.toml`、`build.gradle.kts`、模块结构，确认 AGP / Kotlin / Compose / KSP 版本与现有约定，**不凭空写版本号**。
2. 遵循既有架构（分层、DI 方式、状态管理、导航、网络、存储），新代码贴合现有模式；架构细节见 `architecture.md`。
3. 状态用 UDF：ViewModel 暴露唯一不可变 `UiState`（StateFlow），数据向下；用户操作以事件向上；一次性消息（Toast/弹窗/导航）用独立 `EventFlow`，**不要塞进 UiState**（见 `state-events.md`）。
4. 协程注意作用域与调度器；IO 用注入的 `Dispatchers.IO`，不阻塞主线程。
5. 改动涉及构建脚本时，优先用 version catalog 与 convention plugin，不重复硬编码。
6. 性能问题先度量（Layout Inspector / 编译器报告 / Macrobenchmark）再优化，见 `compose-performance.md`。
7. 导航：新项目默认 Navigation 3（Key 用 `@Serializable` + `NavKey`、`rememberNavBackStack`、`entryProvider`、`NavDisplay`，页面级 ViewModel 用 `rememberViewModelStoreNavEntryDecorator()` 作用域）；页面 Composable 只接收回调，不直接操作 backStack；存量 Nav2 项目按类型安全路由维护，见 `navigation.md`。

## 验证

- `./gradlew :app:assembleDebug`（或对应模块）
- `./gradlew lintDebug testDebugUnitTest`
- UI 改动：模拟器/真机冒烟或 Compose UI 测试；缺设备时如实说明未验证。

## 约定

- 不主动升级 AGP / Kotlin / Compose 版本；如必须升级，同步检查 KSP、序列化插件、Compose 编译器插件版本。
- 新依赖先查是否已有同类库，避免重复引入。
- 混淆相关问题先查 `proguard-rules.pro` 与 consumer rules，再改代码。
