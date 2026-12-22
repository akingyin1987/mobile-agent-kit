# KMP 工程结构

## 典型布局

```
composeApp/            # 共享 UI（CMP）+ Android 应用入口
  src/commonMain/kotlin
  src/commonMain/composeResources/
  src/androidMain/kotlin
  src/iosMain/kotlin
shared/                # 可选：domain / data / ViewModel
  src/commonMain/kotlin
  src/androidMain/kotlin
  src/iosMain/kotlin
iosApp/                # Xcode 工程，引用 composeApp 导出的 framework
gradle/libs.versions.toml
```

- 小项目可合并为单 `shared`/`composeApp` 模块；大项目拆分 `core:*` + `feature:*`。
- iOS 目标通常包含 `iosArm64`、`iosSimulatorArm64`（按需加 `iosX64`）。

## Source set

| Source set | 放什么 |
|---|---|
| `commonMain` | 业务逻辑、UI、ViewModel、资源、expect 声明 |
| `androidMain` | Android actual 实现、Android 入口 Activity、平台 SDK 调用 |
| `iosMain` | iOS actual 实现、UIKit/Foundation 桥接、MainViewController |
| `commonTest` | 共享单测（kotlin.test / kotlinx-coroutines-test） |

- 依赖分别加在对应 source set：`commonMain.dependencies { ... }`。
- 中间 source set（如 `appleMain`、`jvmAndAndroidMain`）用于复用平台实现。

## expect / actual

```kotlin
// commonMain
expect fun platformName(): String
expect class PlatformClock() {
    fun nowMillis(): Long
}

// androidMain
actual fun platformName(): String = "Android ${Build.VERSION.SDK_INT}"
actual class PlatformClock actual constructor() { ... }
```

- `expect` 与每个 target 的 `actual` 签名必须完全一致；新增 target 时补齐。
- 需要构造函数的 actual 要写 `actual constructor()`。
- 优先「接口 + 平台实现注入」：更容易在 commonTest 中 fake。

## Gradle 要点

- 插件：`org.jetbrains.kotlin.multiplatform`、`com.android.application`/`library`、`org.jetbrains.compose`、`org.jetbrains.kotlin.plugin.compose`（Kotlin 2.x）、`org.jetbrains.kotlin.plugin.serialization`。
- 版本统一放 `libs.versions.toml`；不要散落硬编码。
- Android 侧仍需 `namespace`、`compileSdk`、`applicationId`；iOS 侧 bundle id 与 Xcode 工程一致。
- 常用 KMP 依赖：Ktor、kotlinx.coroutines、kotlinx.serialization、SQLDelight/Room KMP、Koin、`org.jetbrains.androidx.lifecycle`、`org.jetbrains.androidx.navigation`。
