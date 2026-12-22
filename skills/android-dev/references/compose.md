# Jetpack Compose

## 状态

- 状态提升：可复用组件无状态，状态由调用方或 ViewModel 持有。
- `remember` 保存组合内状态；需要跨配置变更保留用 `rememberSaveable`。
- 派生状态用 `derivedStateOf`，避免每次重组重复计算。
- 一次性事件（导航、Toast、Snackbar）用 Channel/SharedFlow 或状态消费后清除，不在组合中直接触发。

## 稳定性与重组

- 传给 Composable 的参数尽量稳定：不可变数据类、`@Immutable`/`@Stable` 标注、`kotlinx.collections.immutable` 集合。
- 避免在组合函数里创建对象、做 IO、排序过滤等重计算（每次重组都会执行）；用 `remember(key)` 缓存。
- Lambda 参数不稳定时考虑方法引用或 `remember` 包装。
- 用 Layout Inspector 与 Compose compiler metrics/reports 验证重组次数，不靠猜。

## 副作用

- `LaunchedEffect(key)`：key 变化才重启；不要在无 key 时依赖外部可变变量。
- `rememberCoroutineScope`：用户事件触发的协程。
- `DisposableEffect`：注册/反注册监听。
- `produceState` / `snapshotFlow`：把外部数据源转为状态。

## 列表

- `LazyColumn` / `LazyRow` 必须提供稳定 `key`；不同类型项给 `contentType`。
- item 内避免嵌套滚动与重量级测量；图片固定尺寸减少跳动。
- 分页用 Paging 或手写加载更多，注意加载态与错误态。

## 导航

- 新项目优先 **Navigation 3**（NavKey + `rememberNavBackStack` + `entryProvider` + `NavDisplay`）；存量 Navigation Compose 2.8+ 项目继续用类型安全路由（`@Serializable`）。完整实践见 `navigation.md`。
- 页面级 ViewModel 以导航 entry 为作用域；跨页面共享数据放 repository 或共享 ViewModel。
- 收集 UI 状态用 `collectAsStateWithLifecycle()`。

## 测试与预览

- `@Preview` 覆盖关键状态（空、加载、错误、长文本、深色）。
- UI 测试用 `createComposeRule` / `createAndroidComposeRule`；截图测试可用 Paparazzi / Roborazzi。
