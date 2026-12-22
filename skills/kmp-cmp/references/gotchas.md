# KMP / CMP Gotchas

持续追加，只写真实踩过的坑。

## 版本矩阵

- Kotlin、AGP、Gradle、Compose Multiplatform、Compose 编译器插件、KSP、kotlinx.serialization 之间互相约束；升级前对照官方兼容说明，**不要单独升一个**。
- CMP 与 Jetpack Compose 版本不同步是正常的；共享代码使用 CMP 的 Compose API。
- `compose.*` 依赖由 CMP 插件管理，混写 Android BOM 版本容易冲突。

## 编译与链接

- `expect` 缺少对应 `actual` 或签名不一致 → 编译报错；新增 iOS target 后要补齐全部 actual。
- `commonMain` 误用 `java.*`、`android.*` → Android 能过、iOS 编译失败；改放到平台 source set。
- iOS 链接失败：检查 framework search path、架构（模拟器 arm64/x64）、是否先构建了对应 framework。
- Xcode 中 framework 未更新 → 清 DerivedData 与 Gradle 构建缓存后重试。

## 依赖

- 引入仅 JVM/Android 的库到 `commonMain` → 编译失败；找 KMP 版本（Ktor、kotlinx.*、androidx 的 KMP 变体 `org.jetbrains.androidx.*`）。
- iOS 侧需要额外引擎/实现依赖（如 `ktor-client-darwin`），只加 common 依赖不够。
- 传递依赖版本冲突：用 `dependencyInsight` 定位并统一版本。

## 资源与 UI

- `composeResources` 改动未生效 → clean 后重新生成 `Res`；确认资源路径与访问方式。
- iOS 上文字/图片尺寸与 Android 有差异 → 用 dp/sp 与自适应布局，不写死像素。
- iOS 返回手势与 Android 返回键行为不同 → 导航层两端分别验证。
- 键盘遮挡、安全区域（safe area）在 iOS 需额外处理。

## 线程与状态

- 在 iOS 主线程外更新 UI → 崩溃或界面不刷新。
- `Dispatchers.Main` 在 iOS 可用，但阻塞调用会卡住主线程；重活切到 `Dispatchers.Default`。
- ViewModel 跨平台使用 `org.jetbrains.androidx.lifecycle`，不要用 Android 的 `androidx.lifecycle` 到 commonMain。

## 构建体验

- 增量构建慢：启用配置缓存、减少不必要的 native 任务；调试时只构建所需 target。
- `allTests` 会跑所有 target，本地可只跑 `:shared:testDebugUnitTest` 或 `iosSimulatorArm64Test` 加速。
