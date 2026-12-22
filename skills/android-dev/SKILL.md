---
name: android-dev
description: Android 开发与排障（Kotlin / Gradle / Jetpack Compose / Room / Hilt / R8 / ANR / targetSdk）。当用户涉及 build.gradle.kts、libs.versions.toml、Compose UI 与重组、ViewModel/Flow、模块化、权限适配、卡顿、混淆崩溃、构建失败时使用。Android development and troubleshooting for Kotlin, Gradle, Jetpack Compose, Room, Hilt, R8, ProGuard, ANR and targetSdk upgrades.
license: MIT
metadata:
  family: mobile
  platform: android
---

# Android 开发

## 先读（按任务挑）

- `references/gradle.md` — 版本目录、构建脚本、模块化、变体、R8
- `references/compose.md` — 状态提升、稳定性、副作用、列表性能、导航
- `references/gotchas.md` — 高频踩坑（主线程、泄漏、targetSdk、16 KB 等）

## 工作方式

1. 先看 `libs.versions.toml`、`build.gradle.kts`、模块结构，确认 AGP / Kotlin / Compose / KSP 版本与现有约定，**不凭空写版本号**。
2. 遵循既有架构（DI 方式、状态管理、导航、网络、存储），新代码贴合现有模式。
3. 状态用 UDF：ViewModel 暴露不可变 `UiState`，UI 只读并发送事件。
4. 协程注意作用域与调度器；IO 用注入的 `Dispatchers.IO`，不阻塞主线程。
5. 改动涉及构建脚本时，优先用 version catalog 与 convention plugin，不重复硬编码。

## 验证

- `./gradlew :app:assembleDebug`（或对应模块）
- `./gradlew lintDebug testDebugUnitTest`
- UI 改动：模拟器/真机冒烟或 Compose UI 测试；缺设备时如实说明未验证。

## 约定

- 不主动升级 AGP / Kotlin / Compose 版本；如必须升级，同步检查 KSP、序列化插件、Compose 编译器插件版本。
- 新依赖先查是否已有同类库，避免重复引入。
- 混淆相关问题先查 `proguard-rules.pro` 与 consumer rules，再改代码。
