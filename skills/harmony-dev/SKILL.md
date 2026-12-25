---
name: harmony-dev
description: HarmonyOS NEXT/ArkTS 开发与排障。当用户处理 .ets、ArkUI、Stage 模型、状态管理 V2、MVVM、Navigation、多端适配、性能、权限签名，或 hvigor/ohpm/hdc/DevEco 构建与设备问题时使用。
license: MIT
metadata:
  family: mobile
  platform: harmonyos
---

# HarmonyOS 开发

## 先读（按任务挑）

- `references/arkts.md` — ArkTS 严格模式限制与常用写法
- `references/arkui-state.md` — 状态管理 V2 修饰符（V2 优先，禁止新代码用 V1）、生命周期、列表、复用
- `references/architecture.md` — MVVM + UDF：分层、ViewModel（@ObservedV2）、一次性消息
- `references/best-practices.md` — 官方最佳实践清单（架构、导航、多端、性能、安全、规范）
- `references/performance.md` — 启动、布局渲染、长列表、状态管理性能与 Profiler 度量
- `references/project-structure.md` — Stage 模型、模块类型、资源、路由、权限、签名
- `references/gotchas.md` — 高频踩坑

## 工作方式

1. 先看 `build-profile.json5`、`oh-package.json5`、`module.json5` 与 DevEco 工程结构，确认 API 版本与现有写法。
2. 严格符合 ArkTS 语法（无 any/unknown、对象字面量必须有显式类型、无结构类型）。
3. **新代码统一使用 V2 状态管理**：`@ComponentV2`、`@Local`、`@Param`、`@Once`、`@Event`、`@ObservedV2` + `@Trace`、`@Monitor`、`@Computed`；新代码不用 `@State`/`@Prop`/`@Link`/`@Observed` 等 V1 装饰符。存量项目按目标 API 版本的官方互操作规则迁移，不把新代码约定当作平台限制（见 `arkui-state.md`）。
4. **采用 MVVM + UDF**：页面只渲染与转发用户操作；ViewModel 为 `@ObservedV2` 纯 ArkTS 类，`@Trace` 状态向下，方法调用/`@Event` 事件向上；一次性消息（Toast/弹窗/导航）走回调事件，不放进持久状态（见 `architecture.md`）。
5. **遵循 HarmonyOS 最佳实践**：新页面用 `Navigation` + `NavPathStack`（大型工程用系统路由表，不新增 `router` 页面）；布局用断点 + `GridRow`/`GridCol` 适配多端；长列表 `LazyForEach` + `cachedCount` + `@Reusable`；`build()` 内不做重计算；权限最小化、敏感数据用 Asset Store Kit / HUKS（见 `best-practices.md`、`performance.md`）。
6. 遵循 Stage 模型：能力通过 `@kit.*` 导入。
7. 权限先声明后动态申请；长任务交给 TaskPool/Worker，不阻塞 UI 线程。

## 验证

- `ohpm install --all`（依赖变化时）
- `hvigorw assembleHap --mode module -p product=default -p buildMode=debug`
- 设备可用时 `hdc install <hap>` 后冒烟；缺设备时如实说明未验证。

## 约定

- 不凭空写 API version / hvigor 版本；以工程现有配置为准。
- 不确定的 Kit API 先查官方文档，不猜方法名。
- 新坑追加到 `references/gotchas.md`。
