# HarmonyOS 最佳实践

按官方推荐整理，新代码默认遵循；与存量代码冲突时以「不破坏现有架构」为先，但新增模块按本清单执行。

## 1. 架构与工程

- **分层清晰**：页面/组件 → ViewModel → Repository/Model；跨模块用 HAR（静态共享库）或 HSP（动态共享包），feature 之间不互相依赖。
- **MVVM + UDF**：页面只渲染与转发操作；ViewModel 为 `@ObservedV2` 纯 ArkTS 类，不依赖 UI 组件；状态向下、事件向上（详见 `architecture.md`）。
- **新代码统一用 V2**：`@ComponentV2`、`@Local`、`@Param`、`@Once`、`@Event`、`@ObservedV2`、`@Trace`、`@Monitor`、`@Computed`、`@Provider`/`@Consumer`；新代码不用 V1，存量迁移按目标 API 版本的官方规则处理（详见 `arkui-state.md`）。
- **单向数据流**：不直接修改 `@Param`；子组件通过 `@Event` 或 ViewModel 方法向上通知。
- **共享状态**：跨页面用 `AppStorageV2`，需持久化用 `PersistenceV2`；不要用全局可变单例存页面状态。
- **资源与配置**：字符串、颜色、尺寸放 `resources/`，用 `$r(...)` 引用；多设备用限定词目录，不硬编码。

## 2. 导航

- 新项目优先 **`Navigation` + `NavPathStack` + `NavDestination`**，不再新增 `router` 页面；已有 `router` 的工程不混用两套。
- 页面跳转参数用明确类型，不传大对象或 UI 对象。
- 大型工程用**系统路由表**解耦：在 `module.json5` 的 `routerMap` 指向 `resources/base/profile/` 下的路由表配置文件，页面通过名称跳转，模块间不直接 import 页面（以工程 API 版本支持为准）。
- 页面返回与生命周期：`NavDestination` 用 `onShown`/`onHidden`/`onBackPressed`；`@Entry` 页面用 `onPageShow`/`onPageHide`/`onBackPress`。

## 3. 一次开发，多端部署

- 布局用**断点 + 自适应/响应式布局**：`GridRow`/`GridCol`、媒体查询（`@ohos.mediaquery`），断点常用 `xs / sm / md / lg / xl`。
- 组件优先弹性布局（`Column`/`Row`/`Flex`/`RelativeContainer`），避免固定 px；用 `vp`/`fp`/百分比。
- 在 `module.json5` 的 `deviceTypes` 明确目标设备；不同设备形态用资源限定词与断点分支。
- 公共能力抽到 HAR/HSP，多端共享；平台差异用条件分支或能力封装隔离。

## 4. 性能

详见 `performance.md`，核心几条：

- 长列表用 `LazyForEach` + 稳定 key + `cachedCount`；可复用组件标 `@Reusable` 并在 `aboutToReuse` 重置状态。
- `build()` 内不做重计算、不创建大对象、不发起 IO；派生数据用 `@Computed` 或 ViewModel 预计算。
- `@Trace` 只标需要观察的字段；`@Param` 不需要后续更新时配 `@Once`；状态变量尽量少。
- 减少组件层级与嵌套；图片指定尺寸、占位与缓存。
- 启动阶段减少主线程耗时：延迟初始化非首屏能力、按需加载、避免 `onCreate`/`aboutToAppear` 同步重活。
- 用 DevEco Studio Profiler（Frame / Launch / Memory / Time）与 `hilog` 度量后再优化。

## 5. 安全与隐私

- **最小权限**：`module.json5` 只声明实际需要的权限；运行时用 `abilityAccessCtrl` 动态申请，并处理拒绝与永久拒绝。
- **敏感数据**：密钥、token、密码等不要明文存 Preferences/文件；用 Asset Store Kit（`@kit.AssetStoreKit`）或 HUKS（`@kit.UniversalKeystoreKit`）。
- **网络**：只走 HTTPS；不在代码/资源中硬编码密钥、内网地址；证书校验不关闭。
- **日志**：`hilog` 不打印用户敏感信息；release 关闭调试日志。
- **隐私合规**：首次使用前告知并获取同意；不越权收集设备标识、位置、通讯录等。
- **签名与发布**：签名证书/Profile 不进仓库；发布包开启混淆与加固配置（按工程实际能力）。

## 6. 稳定性与质量

- 异步任务可取消，页面销毁时释放监听、定时器、订阅（`aboutToDisappear` / `onHidden`）。
- 网络、存储、权限调用统一 try/catch 与错误提示；不吞异常。
- 长任务用 TaskPool / Worker，不阻塞 UI 线程；结果回主线程更新状态。
- 单元测试用 Hypium 覆盖 ViewModel 与 Repository（fake 实现）；UI 关键路径在模拟器/真机冒烟。

## 7. 编码规范（ArkTS）

- 符合 ArkTS 严格模式（无 `any`/`unknown`、对象字面量有显式类型、无结构类型）。
- 组件名大驼峰，文件名与导出组件语义一致；页面放 `pages/`，可复用组件放 `components/`，ViewModel 放 `viewmodel/`，数据层放 `model/` 或独立 HAR。
- 状态变量命名体现语义（如 `isLoading`、`errorMessage`），事件回调以 `onXxx` 命名。
- 不把 UI 逻辑写进 ViewModel，不把业务逻辑写进 `build()`。
