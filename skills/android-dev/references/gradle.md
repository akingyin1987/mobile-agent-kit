# Gradle 与模块化

## 版本基线

- **唯一来源**：`gradle/libs.versions.toml` + 根 `build.gradle.kts`。
- 联动关系（升级任一项都要检查其余项）：
  - AGP ↔ Gradle Wrapper ↔ Kotlin
  - Kotlin 2.x 起 Compose 编译器由 `org.jetbrains.kotlin.plugin.compose` 提供，版本跟随 Kotlin
  - KSP 版本前缀必须与 Kotlin 版本匹配
  - kotlinx.serialization 插件版本跟随 Kotlin
- `compileSdk` / `targetSdk` / `minSdk` 分开考虑；升 `targetSdk` 前先查行为变更。

## 模块化

- 常见分层：`:app` → `:feature:*` → `:core:*`（network / database / designsystem / common / data）。
- 依赖方向单向，feature 之间不互相依赖；共享逻辑下沉到 core。
- 构建逻辑复用：`build-logic` convention plugins，避免每个模块复制 `android {}` 配置。

## 构建变体

- flavor 的 `applicationIdSuffix`、`versionNameSuffix`、manifest placeholders 区分环境。
- 环境配置通过 `BuildConfig` 或资源注入，不在代码里写死 baseUrl。
- 签名配置放本地或 CI secret，不提交 keystore 与密码。

## R8 / 混淆

- 开启 minify 后重点检查：反射、kotlinx.serialization、Retrofit 接口、Room、Hilt 生成类。
- `@Serializable` 类通常无需手写 keep，但自定义 TypeConverter / 反射访问需要。
- 使用 `mapping.txt` 还原堆栈；每个 release 归档 mapping。
- 用 `./gradlew :app:dependencies` / `dependencyInsight` 排查冲突与重复类。

## 性能与缓存

- 优先启用 configuration cache 与 build cache；出现不兼容插件时定位后再决定。
- KAPT 迁移到 KSP 可显著提速（Room、Hilt、Moshi 等已支持）。
- Baseline Profile 改善启动与滚动帧率（视项目阶段决定是否引入）。
