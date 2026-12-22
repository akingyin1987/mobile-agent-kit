---
name: mobile-verify
description: 移动端构建、安装与测试验证（Android / HarmonyOS / KMP）。用于确认改动是否真正可用：执行 gradle / hvigor / ohpm 构建、lint、单测、安装到模拟器或真机、截图取证。当用户说"验证一下""跑一下测试""构建不过""装到手机上看看"时使用。Build, install, lint, test and verify mobile apps.
license: MIT
metadata:
  family: mobile
  stage: verify
---

# 移动端验证

先看目标项目的实际命令（`AGENTS.md`、`README`、构建脚本），再用下方矩阵兜底。完整命令见 `references/commands.md`。

## 原则

1. **先构建，再 lint，再单测**；失败时先看第一条错误，不并发修多个问题。
2. 长耗时命令作为后台任务运行，方便查看日志。
3. 缺 SDK / 缺设备时如实报告"未验证"，并说明缺少什么，不要假装通过。
4. 验证结果必须包含：命令、退出状态、关键输出、未覆盖项。

## 平台速查

| 平台 | 构建 | 单测 / lint | 安装 |
|---|---|---|---|
| Android | `./gradlew :app:assembleDebug` | `./gradlew lintDebug testDebugUnitTest` | `./gradlew :app:installDebug` 或 `adb install -r` |
| HarmonyOS | `hvigorw assembleHap --mode module -p product=default -p buildMode=debug` | `hvigorw test`（Hypium） | `hdc install <hap>` |
| KMP/CMP | `./gradlew :composeApp:assembleDebug` / `:shared:allTests` | `./gradlew :shared:allTests` | 同 Android；iOS 用 Xcode 构建模拟器 |

## 设备前置

- Android：`adb devices` 确认在线；模拟器需先启动，否则 instrumented 测试跳过并说明。
- HarmonyOS：`hdc list targets` 确认在线；真机需已签名，模拟器用 DevEco 启动。
- 涉及 UI：优先用截图或 UI 测试佐证，而不是只跑单测。

## 输出格式

```
已执行: <命令>
结果: 通过 / 失败（附关键错误行）
未验证: <项>（原因）
```
