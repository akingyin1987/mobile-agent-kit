# Android Gotchas

持续追加，只写真实踩过的坑。

## 线程与生命周期

- 主线程 IO / 大计算 → ANR、掉帧；StrictMode 可暴露磁盘与网络访问。
- Fragment 的 `viewBinding` 在 `onDestroyView` 置空，否则泄漏。
- Flow 在 UI 层用 `repeatOnLifecycle` 或 `collectAsStateWithLifecycle` 收集，避免后台持续收集。
- 单例/静态持有 Context 只使用 `applicationContext`。

## Compose

- `List` / `Map` 等标准集合被视为不稳定，可能引发多余重组；用不可变集合或 `@Immutable` 包装。
- 在组合函数中直接创建对象或调用耗时方法，每次重组都会执行。
- `LaunchedEffect` 捕获了过期变量但 key 未包含，导致读到旧值。
- `rememberSaveable` 只能保存可 Bundle 化的数据；复杂对象需自定义 Saver。
- Lazy 列表缺 key 导致状态错位（如输入框内容串行）。

## 导航

- Navigation 3 的 Key 里放 lambda / Context / 大对象 → 无法序列化保存；Key 只放 id 等基本类型。
- 用 `remember { mutableStateListOf(...) }` 代替 `rememberNavBackStack` → 进程重建后返回栈丢失。
- 页面 Composable 直接持有并修改 backStack → 页面无法独立预览/测试；改为接收回调。
- `NavDisplay` 未传 `onBack` → 系统返回无响应。
- 自定义 `Scene` 未正确实现 `equals`/`hashCode` → 转场动画与 Overlay 状态异常。
- 需要 entry 级 ViewModel 却没加 `rememberViewModelStoreNavEntryDecorator()` → ViewModel 作用域退回到 Activity。
- Nav2 中用字符串拼接路由或用全局 `navController` 单例 → 路由拼写错误、耦合；用 `@Serializable` 类型安全路由。

## 构建与依赖

- 升级 Kotlin 后忘同步 KSP / Compose 编译器插件 / serialization 插件 → 编译失败。
- 混淆开启后反射与序列化崩溃：先补 keep 规则，再看堆栈。
- 重复类冲突：`./gradlew :app:dependencies` 定位，用 exclude 或统一版本。
- 版本目录里 `bom` 与显式版本混用导致覆盖，明确谁生效。

## 平台行为变更（升 targetSdk 前查官方行为变更页）

- Android 13+：通知运行时权限 `POST_NOTIFICATIONS`；照片选择用 Photo Picker。
- Android 14+：前台服务类型必须声明；精确闹钟权限收紧；隐式 Intent 限制。
- 边到边（edge-to-edge）默认化后的 insets 处理。
- 预测性返回（predictive back）适配。
- 16 KB page size 设备兼容：原生库与 AGP 版本需支持。

## 权限与隐私

- manifest 声明只是第一步，危险权限仍需运行时申请并处理拒绝/永久拒绝。
- 不要为了省事申请与功能无关的权限。
