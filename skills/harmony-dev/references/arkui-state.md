# ArkUI 与状态管理

## 状态管理 V1

- `@State`：组件内部状态。
- `@Prop`：父到子单向同步（值拷贝）。
- `@Link`：父子双向同步（引用）。
- `@Provide` / `@Consume`：跨层级注入。
- `@Observed` + `@ObjectLink`：观察类实例的属性变化（嵌套对象必须这样处理）。
- `@Watch`：状态变化回调。

## 状态管理 V2

- `@ComponentV2` + `@Local`（组件内部状态）、`@Param`（外部输入，单向）、`@Once`（仅初始化一次）、`@Event`（回调）。
- `@ObservedV2` + `@Trace`：可深度观察的类属性。
- `@Monitor`：监听变化。
- `@Provider` / `@Consumer`：跨层级注入。

**不要混用 V1 与 V2**：同一组件树中 V1 装饰器与 V2 装饰器不能混用；迁移时整块迁移。

## 组件与页面生命周期

- 组件：`aboutToAppear` → `build` → `aboutToDisappear`。
- 页面：`onPageShow` / `onPageHide` / `onBackPress`。
- 在 `aboutToAppear` 发起数据加载，`aboutToDisappear` 释放监听/定时器。

## 组件复用

- `@Builder` 提取 UI 片段，`@BuilderParam` 传入插槽内容。
- 长列表用 `LazyForEach` + 实现 `IDataSource`，`keyGenerator` 必须稳定唯一；数据变化用 `notifyDataReload` / `notifyDataAdd` 等精准刷新，避免全量重建。
- 列表项复用注意 `aboutToReuse` 中重置状态。

## 路由

- 推荐 `Navigation` + `NavPathStack`，配合 `navDestination` 构建器。
- 保留旧 `router` 的项目跟随现有方式，不混用两套。
- 页面参数用明确类型，不传大对象。

## 动画与交互

- 状态驱动动画：`animateTo` 或属性动画，不在动画回调里改业务状态。
- 交互反馈及时；耗时操作显示加载态并防止重复点击。

## 多设备适配

- 使用断点（`BreakPointReference` / 媒体查询）区分手机、折叠屏、平板、2in1。
- 资源使用限定词目录（如 `resources/base`、`resources/tablet`）而不是运行时硬编码尺寸。
