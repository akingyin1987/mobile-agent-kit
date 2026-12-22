# HarmonyOS 性能优化

先度量再优化：用 DevEco Studio Profiler（Frame / Launch / Memory / Time）与 `hilog` 定位瓶颈，改动前后对比数据。

## 启动优化

- 减少主线程耗时：`UIAbility.onCreate`、`onWindowStageCreate`、`aboutToAppear` 不同步做网络、数据库、大量计算。
- 延迟初始化：非首屏能力（推送、统计、埋点、第三方 SDK）按需或异步初始化。
- 首帧优先：首屏只加载必要数据，先渲染骨架/占位再补全；避免首帧前做全量数据拉取。
- 减少首屏组件层级与体积；按需加载模块（HAR/HSP 拆分）。
- 用 Launch Profiler 看启动阶段耗时分布，确认优化收益。

## 布局与渲染

- 减少组件嵌套层级；用 `RelativeContainer`、`Flex`、`GridRow`/`GridCol` 替代多层嵌套。
- 固定可预期的尺寸（宽高/宽高比），减少测量与布局抖动；列表项避免高度剧烈变化。
- `build()` 内不做重计算、不排序过滤大数组、不创建大对象/闭包；派生数据放 `@Computed` 或 ViewModel。
- 用 `@Builder` 复用 UI 片段；条件渲染用 `if/else` 而不是把大量不可见组件留在树上。
- 动画优先使用属性动画/显式动画，避免在动画回调里改业务状态；高频交互避免触发整棵子树刷新。
- 使用 Frame Profiler 查看掉帧与耗时组件。

## 长列表

- 用 `LazyForEach` + `IDataSource`，`keyGenerator` 稳定唯一；避免用 `ForEach` 渲染长列表。
- 设置 `cachedCount`（按需预加载数量）；数据变化用 `notifyDataReload` / `notifyDataAdd` / `notifyDataChange` 精准刷新。
- 列表项组件用 `@Reusable` 标注，在 `aboutToReuse(params)` 中重置与入参相关的状态，避免复用错乱。
- 列表项内避免重计算与同步 IO；图片指定尺寸与缓存策略。
- 复杂列表项拆分为子组件，缩小刷新范围。

## 状态管理性能（V2）

- `@Trace` 只标注需要驱动 UI 刷新的字段；不需要观察的内部字段不标 `@Trace`。
- `@Param` 只在初始化时需要父组件值、之后不再变化的场景配 `@Once`，减少无意义更新。
- 状态变量尽量少、粒度合适：大对象整体替换会触发较多刷新，必要时拆成多个 `@Trace` 字段或子组件。
- `@Monitor` 回调里不做耗时逻辑；`@Computed` 用于派生数据，避免在 `build()` 中重复计算。
- 避免频繁创建/销毁页面级状态；跨页面共享状态用 `AppStorageV2` 时只放必要数据。

## 内存与资源

- 页面销毁/隐藏时释放监听、定时器、订阅、大图与缓存引用（`aboutToDisappear` / `onHidden`）。
- 图片使用合适分辨率，列表图片复用与占位；大图/长图注意内存峰值。
- 避免在全局单例中持有 `UIContext`、组件实例、页面上下文。
- 用 Memory Profiler 检查内存泄漏与峰值。

## 线程与异步

- 主线程不做同步 IO、大 JSON 解析、加解密、图片处理。
- 耗时任务放 TaskPool / Worker，结果回主线程更新状态。
- 并发任务控制数量，避免大量任务同时占用 CPU/内存。

## 优化检查清单

- [ ] 长列表使用 `LazyForEach` + 稳定 key + `cachedCount`
- [ ] 列表项/可复用组件标 `@Reusable` 且 `aboutToReuse` 重置状态
- [ ] `build()` 无重计算、无 IO、无大对象创建
- [ ] `@Trace` 仅标必要字段，`@Param` 合理使用 `@Once`，派生数据用 `@Computed`
- [ ] 组件层级合理，无过度嵌套
- [ ] 首屏/启动阶段无同步重活，非首屏能力延迟初始化
- [ ] 页面销毁释放监听与大对象引用
- [ ] 有 Profiler / 真机数据对比，而非凭感觉优化
