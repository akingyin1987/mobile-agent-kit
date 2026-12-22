# Compose 性能优化

先度量再优化。不要凭感觉加 `remember` 或 `@Immutable`。

## 诊断工具

| 工具 | 看什么 |
|---|---|
| Layout Inspector（Recomposition counts） | 哪些 Composable 重组次数异常、是否 skippable |
| Compose compiler reports / metrics | 每个 Composable 是否 skippable、restartable，参数稳定性 |
| Macrobenchmark（`FrameTimingMetric` / `StartupTimingMetric`） | 真机帧耗时、启动耗时，release 包 |
| Android Studio Profiler / Perfetto | 主线程阻塞、Jank、CPU |
| `dumpsys gfxinfo` | 掉帧统计 |

打开编译器报告（模块 `build.gradle.kts`）：

```kotlin
composeCompiler {
    reportsDestination = layout.buildDirectory.dir("compose_compiler")
    metricsDestination = layout.buildDirectory.dir("compose_compiler")
}
```

构建后看 `build/compose_compiler/` 下的报告；在报告里标记为 `unstable` 的参数就是重组优化重点。

## 稳定性（Skippability）

- Composable 参数全部稳定且相等时才会跳过重组；`List`、`Map`、`Set` 及部分第三方类被编译器视为 unstable。
- 修复顺序：用 `kotlinx.collections.immutable` 的 `ImmutableList` → 或给参数类型加 `@Immutable` / `@Stable`（**前提是确实不可变**）→ 或把集合包装成稳定类。
- 稳定 lambda：用方法引用或 `remember(key) { ... }`，避免每次重组创建新 lambda 导致子组件不可跳过。
- 避免把 `data class` 里塞可变集合/可变对象；UiState 用 `copy` 更新。
- 注意 equality：数据类 `equals` 比较所有字段，变化频繁的大对象可以考虑拆小或使用 `derivedStateOf`。

## 重组范围与延迟读取

- 状态读取尽量下放到 lambda，缩小重组范围：

```kotlin
// 重组整个 Composable
Box(Modifier.offset(x = offsetX.dp))

// 只重绘/重排，不重组
Box(Modifier.offset { IntOffset(offsetX.roundToInt(), 0) })
Box(Modifier.graphicsLayer { alpha = animatedAlpha.value })
Modifier.drawBehind { /* 读取状态只触发绘制 */ }
```

- `derivedStateOf`：从多个状态派生且计算有成本时使用；输入变化非常频繁时先评估是否值得。
- `remember(key)` 缓存组合内的计算结果；key 必须包含所有依赖，避免捕获过期值。
- 不要双向写回（backward write）：在组合中读取状态后又立即写入，造成无限重组。
- `key(id) { ... }` 保持列表/条件分支中 Composable 的身份。

## 列表

- `LazyColumn` / `LazyRow` 必须提供稳定 `key`，不同内容类型给 `contentType`。
- item 内避免嵌套同向滚动容器；固定高度/宽高比减少测量与跳动。
- 用 `contentPadding` 而不是给首尾 item 加 margin。
- 分页 / 大数据量用 Paging 或增量加载；item 内避免重量级计算与图片解码。
- 避免在 item 中读取整个大列表状态，只传 item 需要的字段。

## 组合内不做重活

- 不做 IO、不排序/过滤/格式化大文本（放 ViewModel 或 `remember` 预计算）。
- 不在每次重组创建大对象、正则、`SimpleDateFormat` 等。
- 图片用 Coil，指定尺寸与缓存策略，避免加载原图。
- 动画优先用 `graphicsLayer` / `animate*AsState` 驱动，不在动画回调里改业务状态。

## 启动与运行时

- Baseline Profiles + Startup Profiles：减少首帧与关键路径 JIT；用 Macrobenchmark 验证收益。
- release 开启 R8（含 full mode 视项目情况），避免 debug 包测性能。
- 延迟初始化：App Startup、非首屏 SDK、Hilt 懒注入；减少 `Application.onCreate` 同步工作。
- 主线程无磁盘/网络/大 JSON 解析；用 StrictMode 排查。
- 减少过度绘制与层级：用 `Box`/`Row` 替代多层嵌套 `FrameLayout` 等价结构。

## 优化检查清单

- [ ] 用编译器报告确认目标 Composable 是 skippable，不稳定参数已处理
- [ ] 高频变化的状态读取已下放到 lambda（offset/graphicsLayer/drawBehind）
- [ ] Lazy 列表有稳定 key 与 contentType，无嵌套同向滚动
- [ ] 组合内无重计算、无对象频繁创建、无 IO
- [ ] `remember` / `derivedStateOf` 的 key 正确，无过期捕获
- [ ] 动画不触发整棵子树重组
- [ ] 性能改动前后有 Macrobenchmark 或 Layout Inspector 数据对比

## 常见误区

- 见 Composable 就加 `remember`，反而增加内存与 key 维护成本。
- 给实际可变的对象标注 `@Immutable` 掩盖状态变化 → 界面不刷新。
- 只在 debug 包测性能，debug 下 Compose 行为与 release 差异大。
- 为优化而优化：先用工具定位瓶颈，再改。
