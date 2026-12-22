# Compose Multiplatform

## 共享 UI

- `composeApp/src/commonMain` 中写 `@Composable`，Android 与 iOS 共用。
- 入口：Android 用 `ComponentActivity` + `setContent`；iOS 用 `ComposeUIViewController { App() }` 包装后交给 SwiftUI。
- `@Preview` 在 Android Studio 可用；iOS 侧通过运行模拟器验证。

## 资源

- 放 `commonMain/composeResources/`（`drawable`、`string`、`files` 等），通过生成的 `Res` 访问。
- 修改资源后若未生效，先 clean 重新生成；确认包名与 `Res` 导入正确。

## 导航

- 可选方案：`org.jetbrains.androidx.navigation`（官方 CMP 导航）、Voyager、Decompose。
- 跟随项目现有方案，不混用。
- 页面参数用可序列化类型；返回栈与 Android 返回键/手势行为在两端分别验证。

## 平台差异封装

- 平台能力（权限、文件选择、分享、震动、Toast、状态栏）用 `expect/actual` 或接口注入。
- 平台相关 Composable 可用 `expect @Composable fun X()`，但优先在 common 层保持 UI 一致。
- 平台 API 只在对应 source set 出现；`commonMain` 中不得出现 `java.*`、`android.*`、`platform.UIKit.*`。

## 网络与数据

- 网络 Ktor（`ktor-client-okhttp` / `ktor-client-darwin`），JSON 用 kotlinx.serialization。
- 本地存储 SQLDelight 或 Room KMP；偏好设置可用 multiplatform-settings 或 DataStore KMP。
- 协程调度器：UI 用 `Dispatchers.Main`（CMP 已提供），IO 注入或使用平台实际实现。

## 状态与架构

- ViewModel 用 `org.jetbrains.androidx.lifecycle` 的 `ViewModel`，两端共享。
- 依赖注入 Koin 或手写容器，避免依赖 Android 专属 DI。
- 单向数据流：`StateFlow<UiState>` + 事件回调。

## 共享边界建议

| 层 | 建议 |
|---|---|
| domain / data / 状态管理 | 共享（收益最高） |
| 设计系统 / 通用页面 | 共享（CMP） |
| 强依赖平台原生体验的页面 | 可保留原生实现，通过接口接入共享逻辑 |
