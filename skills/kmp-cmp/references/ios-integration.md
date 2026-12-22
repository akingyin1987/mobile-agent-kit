# iOS 集成

## Framework 导出

- 共享模块配置 `binaries.framework { baseName = "Shared"; isStatic = true }`（或动态 framework）。
- Xcode 工程引用 framework：在 Build Phases 增加 Run Script 调用 Gradle 任务，如 `embedAndSignAppleFrameworkForXcode`，并配置 Framework Search Paths。
- 每次改动 Kotlin 代码后，从 Xcode 构建会自动重新生成 framework；命令行调试时先手动执行对应 `link*Framework*` 任务。

## Swift 互操作

- Kotlin 类/函数导出为 Objective-C 头文件，Swift 直接调用；命名与空安全语义以生成头文件为准。
- `suspend` 函数在 Swift 中为回调形式；需要更自然的 `async/await` 与 sealed 类支持时可引入 SKIE。
- Kotlin 的 `Flow` 在 Swift 侧需要包装为可观察对象（如 SKIE 或自行桥接）。
- 默认参数、泛型、密封类在 Swift 侧的表现有限，公共 API 设计尽量简单。

## 线程

- Kotlin/Native 新内存模型下对象可跨线程共享，但 UI 更新必须在主线程。
- 从 Kotlin 回调 Swift 时确认回调线程；需要主线程时使用 `Dispatchers.Main`。
- 主线程上避免同步阻塞调用。

## 配置与权限

- iOS 权限（相机、相册、定位等）需在 `Info.plist` 写用途描述，并在 Swift 侧发起授权请求，再把结果传回共享层。
- bundle id、签名团队、最低系统版本与 Xcode 工程保持一致。

## 调试

- Kotlin 异常在 Xcode 控制台以 `KotlinException` 形式出现；保留 Kotlin 堆栈信息。
- 构建异常先清理：Xcode DerivedData、`./gradlew clean`，确认 framework 搜索路径指向最新产物。
- 模拟器架构：Apple Silicon 用 `iosSimulatorArm64`，Intel 用 `iosX64`。
