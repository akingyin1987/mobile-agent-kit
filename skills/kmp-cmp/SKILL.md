---
name: kmp-cmp
description: Kotlin Multiplatform 与 Compose Multiplatform 跨端开发（KMP / CMP）。当用户涉及 KMP 工程结构、commonMain/androidMain/iosMain、expect/actual、CMP 共享 UI 与资源、Ktor/SQLDelight/Koin 跨端依赖、iOS framework 集成、版本矩阵或跨端构建失败时使用。Kotlin Multiplatform (KMP) and Compose Multiplatform (CMP) cross-platform development for Android and iOS.
license: MIT
metadata:
  family: mobile
  platform: kmp-cmp
---

# KMP / Compose Multiplatform

## 先读（按任务挑）

- `references/structure.md` — 工程布局、source set、expect/actual、Gradle 配置
- `references/cmp.md` — 共享 UI、资源、导航、平台差异封装、共享边界
- `references/ios-integration.md` — framework 导出、Xcode 集成、Swift 互操作、线程
- `references/gotchas.md` — 版本矩阵与高频踩坑

## 工作方式

1. 先看 `settings.gradle.kts`、`libs.versions.toml`、模块 source set 布局，确认 Kotlin / AGP / Compose Multiplatform / Gradle 版本。
2. 共享代码只放 `commonMain`，且只用 KMP 兼容 API；平台专属放对应 source set。
3. 跨端边界用 `expect/actual` 或「接口 + 平台实现注入」；可测性优先时后者更好。
4. 新依赖必须选 KMP 版本（如 Ktor、kotlinx.*、org.jetbrains.androidx.*），不能引入仅 Android/JVM 的库。
5. iOS 改动同时检查 Swift 调用方与 framework 导出。

## 验证

- `./gradlew :shared:allTests`（或共享模块名）
- `./gradlew :composeApp:assembleDebug`（Android 侧）
- iOS：`./gradlew :composeApp:linkDebugFrameworkIosSimulatorArm64` 或 `xcodebuild` 模拟器构建

## 约定

- 不单独升级 Kotlin/AGP/CMP 中任一项；升级前对照官方兼容矩阵。
- 共享 UI 与平台原生 UI 的取舍由团队决定：domain/data/ViewModel 优先共享，UI 视 iOS 体验要求决定。
- 新坑追加到 `references/gotchas.md`。
