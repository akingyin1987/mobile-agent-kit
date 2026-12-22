---
name: harmony-dev
description: HarmonyOS NEXT 开发与排障（ArkTS / ArkUI / Stage 模型 / UIAbility / HAR / HSP / hvigor / ohpm / 权限与签名）。当用户涉及 .ets 文件、@Component/@Entry、@State/@Local/@Param、module.json5、oh-package.json5、hvigorw、hdc、DevEco 构建失败或 ArkTS 编译报错时使用。HarmonyOS NEXT development and troubleshooting with ArkTS, ArkUI, Stage model, hvigor, ohpm, hdc and DevEco Studio.
license: MIT
metadata:
  family: mobile
  platform: harmonyos
---

# HarmonyOS 开发

## 先读（按任务挑）

- `references/arkts.md` — ArkTS 严格模式限制与常用写法
- `references/arkui-state.md` — 状态管理 V1/V2、组件与页面生命周期、列表
- `references/project-structure.md` — Stage 模型、模块类型、资源、路由、权限、签名
- `references/gotchas.md` — 高频踩坑

## 工作方式

1. 先看 `build-profile.json5`、`oh-package.json5`、`module.json5` 与 DevEco 工程结构，确认 API 版本与现有写法。
2. 严格符合 ArkTS 语法（无 any/unknown、对象字面量必须有显式类型、无结构类型）。
3. 状态管理选定 V1 或 V2 后保持一致，不在同一组件/数据模型里混用。
4. 遵循 Stage 模型：页面用 `Navigation` + `NavPathStack`（推荐）或既有路由方式；能力通过 `@kit.*` 导入。
5. 权限先声明后动态申请；长任务交给 TaskPool/Worker，不阻塞 UI 线程。

## 验证

- `ohpm install --all`（依赖变化时）
- `hvigorw assembleHap --mode module -p product=default -p buildMode=debug`
- 设备可用时 `hdc install <hap>` 后冒烟；缺设备时如实说明未验证。

## 约定

- 不凭空写 API version / hvigor 版本；以工程现有配置为准。
- 不确定的 Kit API 先查官方文档，不猜方法名。
- 新坑追加到 `references/gotchas.md`。
