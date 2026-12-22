# 验证命令矩阵

以目标项目现有脚本为准；以下为常见默认命令。

## Android

```bash
# 构建
./gradlew :app:assembleDebug

# lint + 单测
./gradlew lintDebug testDebugUnitTest

# 指定模块
./gradlew :feature:home:testDebugUnitTest

# instrumented 测试（需模拟器/真机）
./gradlew connectedDebugAndroidTest

# 安装
./gradlew :app:installDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk

# 设备检查
adb devices
adb logcat -s AndroidRuntime:E
```

Windows 下若在 Git Bash 中使用 `./gradlew` 失败，改用 `./gradlew.bat`。

## HarmonyOS

```bash
# 依赖
ohpm install --all

# 构建 HAP（entry 模块）
hvigorw assembleHap --mode module -p product=default -p buildMode=debug

# 清理
hvigorw clean

# 测试（Hypium）
hvigorw test

# 安装到设备/模拟器
hdc list targets
hdc install entry/build/default/outputs/default/entry-default-signed.hap

# 日志
hdc hilog | grep -i <tag>
```

- 真机安装需要 AGC 签名配置；未签名包只能用于模拟器或已配置调试签名的设备。
- 产物路径随模块与 product 变化，先看 `build/default/outputs/` 下实际文件。

## KMP / Compose Multiplatform

```bash
# 共享模块测试（JVM + 各 native target）
./gradlew :shared:allTests

# Android 侧
./gradlew :composeApp:assembleDebug

# iOS framework（模拟器 arm64）
./gradlew :composeApp:linkDebugFrameworkIosSimulatorArm64

# 若接入 Xcode，直接
xcodebuild -project iosApp/iosApp.xcodeproj -scheme iosApp \
  -destination 'platform=iOS Simulator,name=iPhone 16' build
```

## 失败排查顺序

1. 读第一条错误，确认是版本/依赖还是代码问题。
2. 版本冲突：`./gradlew :app:dependencies` / `dependencyInsight`。
3. 构建缓存问题：`./gradlew --stop` 后重试，必要时清理 `.gradle`、`.hvigor`、`oh_modules`。
4. 设备问题：`adb devices` / `hdc list targets` 确认连接与授权。
