# 状态与一次性消息（StateFlow + EventFlow）

核心原则：**持久 UI State 与一次性消息彻底分开**。

- **UiState**（持久、可恢复）：放进 `StateFlow`，重组或配置变更后重新渲染是正确行为。
- **一次性消息**（Toast、Snackbar、弹窗、导航、震动、滚动）：放独立 `EventFlow`，只消费一次，不进 UiState。
- 把 `message: String?`、`navigateTo: String?` 这类字段塞进 UiState 再在 `LaunchedEffect` 里消费，极易出现**状态复现**：重组、旋转屏幕、返回页面时重复弹 Toast / 重复跳转 / 弹窗反复出现。

## UiState 写法

```kotlin
data class LoginUiState(
    val phone: String = "",
    val isLoading: Boolean = false,
    val error: String? = null,
)

class LoginViewModel : ViewModel() {
    private val _uiState = MutableStateFlow(LoginUiState())
    val uiState: StateFlow<LoginUiState> = _uiState.asStateFlow()

    fun onPhoneChange(v: String) = _uiState.update { it.copy(phone = v, error = null) }
    fun onLoginClick() { /* 校验、调接口、更新 isLoading / error */ }
}
```

UI 侧只读状态：

```kotlin
val state by viewModel.uiState.collectAsStateWithLifecycle()
```

## EventFlow：一次性消息

```kotlin
class EventFlow<T> {
    private val _events = Channel<T>(Channel.BUFFERED)
    val events: Flow<T> = _events.receiveAsFlow()

    fun tryEmit(event: T) { _events.trySend(event) }
    suspend fun emit(event: T) { _events.send(event) }
}
```

- 用 `Channel` + `receiveAsFlow()` 保证**单消费者、不重放**；`MutableSharedFlow(replay = 0, extraBufferCapacity = 1)` 也可，但注意 `replay = 0` 且必须有人收集。
- 不要用 `StateFlow` 承载一次性消息，它天生会重放最后一个值。
- 事件用 sealed 类型，UI 侧 `when` 穷举：

```kotlin
sealed interface LoginEvent {
    data class ShowToast(val message: String) : LoginEvent
    data object NavigateHome : LoginEvent
    data class ShowDialog(val title: String, val body: String) : LoginEvent
}
```

ViewModel 中：

```kotlin
private val _events = EventFlow<LoginEvent>()
val events: Flow<LoginEvent> = _events.events

fun onLoginClick() {
    viewModelScope.launch {
        _uiState.update { it.copy(isLoading = true) }
        authRepository.login(_uiState.value.phone)
            .onSuccess { _events.tryEmit(LoginEvent.NavigateHome) }
            .onFailure { _events.tryEmit(LoginEvent.ShowToast(it.message ?: "登录失败")) }
        _uiState.update { it.copy(isLoading = false) }
    }
}
```

## UI 侧消费：LaunchedEffect / SideEffect 怎么选

```kotlin
// 一次性消息：在 LaunchedEffect 中收集 EventFlow
val context = LocalContext.current
LaunchedEffect(viewModel) {
    viewModel.events.collect { event ->
        when (event) {
            is LoginEvent.ShowToast -> Toast.makeText(context, event.message, Toast.LENGTH_SHORT).show()
            LoginEvent.NavigateHome -> navController.navigate("home")
            is LoginEvent.ShowDialog -> dialogState = event
        }
    }
}
```

- `LaunchedEffect(key)`：进入组合时启动、key 变化或离开组合时取消；收集 `EventFlow` 用 `LaunchedEffect(viewModel)` 或 `LaunchedEffect(Unit)`，**不要**依赖会频繁变化的 state 作 key，否则可能漏事件。
- `SideEffect`：**每次成功重组都会执行**，只适合把 Compose 状态同步给非 Compose 世界（更新外部回调、埋点上下文、窗口属性等）；**不要**用它发一次性事件或做导航，重组一次触发一次。
- `DisposableEffect`：注册/反注册监听、生命周期绑定。
- 需要"页面不可见时不消费、回到前台再消费"时，在 `LaunchedEffect` 内套 `repeatOnLifecycle(Lifecycle.State.STARTED) { viewModel.events.collect { ... } }`。
- 回调给 Composable 时用 `rememberUpdatedState` 避免捕获过期 lambda。

## 弹窗与导航的特殊处理

| 场景 | 推荐方式 | 原因 |
|---|---|---|
| Toast / Snackbar / 震动 | `EventFlow` | 一次性，不应在旋转后重现 |
| 导航跳转 | `EventFlow`（或状态驱动的导航结果） | 避免重组重复 `navigate` |
| 对话框 | 需要跨旋转保留时放 UiState（如 `val dialog: DialogState?`），`onDismiss` 清空；纯提示型可用 `EventFlow` | 旋转后弹窗还在是合理预期；但必须提供显式关闭并清空状态 |
| 页面内错误提示 | UiState 字段（渲染在页面上） | 属于持久状态，不是一次性消息 |

## 反例清单

- `UiState.errorMessage` 被 `LaunchedEffect` 读取后弹 Toast，但没有清空 → 重组/旋转重复弹。
- 在 `SideEffect { Toast.makeText(...) }` 里弹提示 → 每次重组都弹。
- 在 Composable 函数体里直接 `navController.navigate(...)` → 重组时重复压栈。
- 用 `SharedFlow(replay = 1)` 发事件 → 新订阅者会收到旧事件。
- 用全局单例 EventBus 发 UI 事件 → 多页面重复消费、难以测试。
- 事件里携带 `Context` 或 View 引用 → 泄漏。

## 测试

```kotlin
@Test
fun `login failure emits toast`() = runTest {
    val vm = LoginViewModel(FakeAuthRepository(success = false))
    val events = mutableListOf<LoginEvent>()
    val job = launch(UnconfinedTestDispatcher(testScheduler)) { vm.events.toList(events) }

    vm.onLoginClick()
    advanceUntilIdle()

    assertEquals(listOf(LoginEvent.ShowToast("登录失败")), events)
    job.cancel()
}
```
