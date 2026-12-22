# Jetpack Compose 导航：优先 Navigation 3（Nav3），Nav2 作为存量方案

选型规则：**新项目、新模块默认使用 Navigation 3**；已经在用 Navigation Compose 2.8+（Nav2）的存量项目，继续按 Nav2 规则维护，不做无计划的迁移。

## 一、Navigation 3（推荐）

### 核心思想

- **你拥有返回栈**：返回栈是一个 `SnapshotStateList`（`NavBackStack<T>`），导航就是对列表做 `add` / `removeLastOrNull()`。
- **Key 引用内容**：栈里存的是可序列化的 Key（`@Serializable` + 实现 `NavKey`），不是 Composable；进程重建可恢复。
- **`NavEntry` 解析内容**：用 `entryProvider { entry<T> { key -> ... } }` 把 Key 映射为 `NavEntry`（内容 + metadata）。
- **`NavDisplay` 渲染**：观察返回栈，自动更新 UI、转场动画与预测性返回。

### 依赖（以项目 version catalog 为准，不写死版本）

```
androidx.navigation3:navigation3-runtime      // NavKey / NavEntry / NavBackStack / rememberNavBackStack
androidx.navigation3:navigation3-ui          // NavDisplay
androidx.lifecycle:lifecycle-viewmodel-navigation3   // NavEntry 级 ViewModelStoreOwner 装饰器
androidx.compose.material3.adaptive:adaptive-navigation3  // List/Detail 自适应场景（可选）
```

### 定义 Key 与返回栈

```kotlin
@Serializable
sealed interface AppNavKey : NavKey

@Serializable data object Home : AppNavKey
@Serializable data class ProductDetail(val id: String) : AppNavKey
@Serializable data class Checkout(val cartId: String) : AppNavKey

// 可跨配置变更与进程重建恢复
val backStack: NavBackStack<AppNavKey> = rememberNavBackStack(Home)
```

- Key 只放**可序列化的参数**（基本类型、`@Serializable` 数据类）；不要放 lambda、Context、ViewModel、大对象。
- 用 `sealed interface` 约束 Key 集合，`when` 穷举，避免字符串路由拼写错误。

### 解析内容：entryProvider

```kotlin
val entryProvider = entryProvider<AppNavKey> {
    entry<Home> { key ->
        HomeScreen(onProductClick = { id -> backStack.add(ProductDetail(id)) })
    }
    entry<ProductDetail> { key ->
        ProductDetailScreen(
            productId = key.id,
            onBack = { backStack.removeLastOrNull() },
            onCheckout = { cartId -> backStack.add(Checkout(cartId)) },
        )
    }
    entry<Checkout>(
        metadata = mapOf("extraDataKey" to "extraDataValue")   // 可选：给 Scene / 动画用
    ) { key -> CheckoutScreen(cartId = key.cartId) }
}
```

### 渲染：NavDisplay

```kotlin
NavDisplay(
    backStack = backStack,
    onBack = { backStack.removeLastOrNull() },
    entryDecorators = listOf(
        rememberSaveableStateHolderNavEntryDecorator(),   // 默认：保存 entry 内 rememberSaveable 状态
        rememberViewModelStoreNavEntryDecorator()          // 可选：entry 级 ViewModel 作用域
    ),
    sceneStrategies = listOf(rememberListDetailSceneStrategy<AppNavKey>()), // 可选：自适应
    entryProvider = entryProvider
)
```

- `onBack`：系统返回触发时调用；预测性返回由 `NavDisplay` 内建处理（转场可跟随手势进度）。
- `entryDecorators` 顺序保持"先保存状态装饰器、后 ViewModelStore 装饰器"。
- 默认单窗格 `SinglePaneSceneStrategy`；宽屏/折叠屏用自适应策略（见下）。

### 页面级 ViewModel 与共享数据

- **页面级**：加上 `rememberViewModelStoreNavEntryDecorator()` 后，在 `entry` 内容里直接 `viewModel()`，ViewModel 与 `SavedStateHandle` 自动以**该 entry 的 Key** 为作用域：进栈创建、出栈清除，旋转不丢。

```kotlin
entry<ProductDetail> { key ->
    val vm: ProductDetailViewModel = viewModel()   // 作用域 = ProductDetail(id=xxx) 这个 entry
    ProductDetailScreen(uiState = vm.uiState.collectAsStateWithLifecycle().value, onEvent = vm::onEvent)
}
```

- **跨页面共享**：放 Repository（单一数据源）或提升到 `NavDisplay` 之外（Activity/应用）作用域的共享 ViewModel；**不要**把数据塞进 Key 的参数里当"传大对象"。
- **页面间返回结果**：优先用共享 ViewModel / Repository 回传；需要解耦时用官方 *Return results* 模式（通过前一个 entry 的 ViewModelStore / `SavedStateHandle` 读取结果），以当前版本文档为准。
- 收集 UI 状态统一用 `collectAsStateWithLifecycle()`。

### 自适应布局（Scene / SceneStrategy）

- `Scene` 负责渲染一个或多个 `NavEntry`；`SceneStrategy` 决定当前返回栈如何编排成 Scene；`NavDisplay` 按顺序尝试策略，无命中回退到单窗格。
- 列表-详情：用 `androidx.compose.material3.adaptive:adaptive-navigation3` 的 `rememberListDetailSceneStrategy()`，并用 metadata 标记窗格：

```kotlin
entry<ProductList>   (metadata = ListDetailSceneStrategy.listPane())  { ... }
entry<ProductDetail> (metadata = ListDetailSceneStrategy.detailPane()) { key -> ... }
entry<Profile>       (metadata = ListDetailSceneStrategy.extraPane())  { ... }
```

- 自定义场景：实现 `Scene`（正确实现 `equals`/`hashCode`，不要包含回调字段）与 `SceneStrategy`（按 `windowSizeClass` 判断是否命中），`NavDisplay(sceneStrategies = listOf(yourStrategy))`。
- 仅向 metadata 写场景决策所需的信息（如窗格类型、动画覆盖），不要塞业务数据。

### 导航事件怎么写（配合 UDF）

- 页面 Composable **不直接持有 backStack**，只接收 `onXxx` 回调（如上例），由 `entry` 所在层统一 `backStack.add(...)`；这样页面可独立预览与测试。
- 需要解耦时，用 ViewModel 的 `EventFlow` 输出导航意图，在 `entry` 层收集并操作 backStack（见 `state-events.md`）；一次性导航不要塞进 UiState。

### Nav3 常见坑

- Key 里放了不可序列化对象 → `rememberNavBackStack` 无法保存；改为只存 id 等基本类型，数据由 Repository 取。
- 用 `remember { mutableStateListOf(...) }` 而非 `rememberNavBackStack` → 进程重建后返回栈丢失。
- 页面 Composable 直接拿 backStack 操作 → 页面与导航耦合，无法单独预览/测试。
- 自定义 `Scene` 的 `equals`/`hashCode` 不正确 → 转场动画/Overlay 状态异常。
- 忘记给 `NavDisplay` 传 `onBack` → 系统返回无响应。

## 二、Navigation Compose 2.8+（Nav2，存量项目）

- **类型安全路由**：`@Serializable data class Profile(val id: String)` + `composable<Profile> { ... }`，`navController.navigate(Profile("1"))`；不用字符串路由拼接。
- **返回栈入口**：`navController.getBackStackEntry(key)` / `previousBackStackEntry`；返回结果可用前一个 entry 的 `savedStateHandle`。
- **页面级 ViewModel**：`hiltViewModel()` / `viewModel()` 默认以当前 `NavBackStackEntry` 为作用域；跨页面共享数据放 repository 或导航图级共享 ViewModel（`hiltViewModel(backStackEntry)`）。
- **收集 UI 状态**：`collectAsStateWithLifecycle()`。
- **生命周期**：`NavHost` 管理 `NavBackStackEntry` 的生命周期，出栈时页面级 ViewModel 被清除。
- **弹窗/一次性事件**：仍然走 `EventFlow`（见 `state-events.md`），不把导航标志塞进 UiState。

## 通用检查清单

- [ ] 路由是类型安全的（Nav3 Key 或 Nav2 `@Serializable` 路由），没有字符串拼接
- [ ] 路由参数只含 id 等可序列化基本类型，大对象走 Repository
- [ ] 页面级 ViewModel 作用域正确，出栈即清除；跨页面数据在 repository/共享 ViewModel
- [ ] 返回栈可跨配置变更与进程重建恢复（Nav3 用 `rememberNavBackStack`）
- [ ] UI 状态用 `collectAsStateWithLifecycle()` 收集
- [ ] 自适应布局通过 SceneStrategy / window size class 实现，而不是在页面内硬编码
