# 架构：MVVM + Clean Architecture + UDF

核心约束：**数据向下（State 从 ViewModel 流向 UI），事件向上（用户操作从 UI 流向 ViewModel）**，单向、不可变、单一数据源。

## 分层与依赖规则

```
presentation  (UI / ViewModel)     → 只依赖 domain
domain        (model / 接口 / UseCase)  → 纯 Kotlin，不依赖 Android
data          (repository 实现 / data source / DTO / mapper)  → 实现 domain 接口
```

- **domain 不依赖任何 Android API**：不出现 `Context`、`androidx.*`、`R`，方便测试与跨端复用（KMP 时直接放 commonMain）。
- **presentation 不直接调 repository**，通过 UseCase（或 ViewModel 注入的接口）访问业务。
- **data 实现 domain 声明的接口**，DTO / Entity 与 domain model 分离，用 mapper 转换，不把网络/数据库结构泄漏到 UI。
- 依赖方向单向；模块间通过接口解耦，由 DI（Hilt/Koin/手写容器）绑定实现。

## 推荐模块划分

```
:app
:core:common  :core:designsystem  :core:network  :core:database  :core:domain  :core:data
:feature:home  :feature:detail  :feature:profile   → 只依赖 core
```

- feature 之间不互相依赖；共享逻辑下沉到 core。
- 小项目可先单模块分层包结构，等边界稳定再拆模块，避免过早拆模块增加构建成本。

## 各层职责

| 层 | 放什么 | 不放什么 |
|---|---|---|
| presentation | Composable、ViewModel、UiState、UiEvent（一次性消息）、UI 映射 | 网络/数据库细节、业务规则 |
| domain | model、repository 接口、UseCase（复杂业务）、错误模型 | Android 类型、框架注解 |
| data | repository 实现、数据源（Retrofit/Room/DataStore）、DTO、mapper | UI 状态、Android View 相关逻辑 |

- UseCase 只在**有复用、需要组合多个 repository 或含业务规则**时引入；只是转发一层调用时不必强行加。
- Repository 返回 `Flow<T>`（可观察数据）或 `suspend` 函数（一次性操作）；错误用 `Result` 或 sealed 类型显式建模，不靠抛异常穿透到 UI。

## UDF 数据流

```
用户操作 ──UiEvent/回调(向上)──▶ ViewModel ──▶ UseCase ──▶ Repository
                                   │
                              UiState (StateFlow)
                                   │
UI ◀────────State(向下，只读)───────┘
```

- ViewModel 暴露**唯一** `StateFlow<UiState>`；UI 只读该状态并渲染，不在 Composable 里维护业务状态。
- 多个数据源用 `combine(...)` 合并，再 `stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Initial)`，避免多个独立 `StateFlow` 造成状态不一致。
- UiState 不可变（`data class` + `copy`），列表用不可变集合或 `@Immutable` 包装。
- 加载/空/错误/内容用 sealed 或字段显式建模，UI 用 `when` 穷举。

## 示例骨架

```kotlin
// domain
data class Article(val id: String, val title: String)

interface ArticleRepository {
    fun observeArticles(): Flow<List<Article>>
    suspend fun refresh(): Result<Unit>
}

class ObserveArticlesUseCase(private val repo: ArticleRepository) {
    operator fun invoke(): Flow<List<Article>> = repo.observeArticles()
}

// presentation
data class ArticlesUiState(
    val isLoading: Boolean = false,
    val articles: List<Article> = emptyList(),
    val errorMessage: String? = null,
)

sealed interface ArticlesEvent {
    data class ShowToast(val message: String) : ArticlesEvent
    data class OpenDetail(val id: String) : ArticlesEvent
}

class ArticlesViewModel(
    observeArticles: ObserveArticlesUseCase,
) : ViewModel() {
    private val _uiState = MutableStateFlow(ArticlesUiState(isLoading = true))
    val uiState: StateFlow<ArticlesUiState> = _uiState.asStateFlow()

    private val _events = EventFlow<ArticlesEvent>()
    val events: Flow<ArticlesEvent> = _events.events

    init {
        observeArticles()
            .onEach { list -> _uiState.update { it.copy(isLoading = false, articles = list) } }
            .launchIn(viewModelScope)
    }

    fun onRefresh() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true) }
            refreshUseCase().onFailure { e ->
                _uiState.update { it.copy(isLoading = false, errorMessage = e.message) }
                _events.tryEmit(ArticlesEvent.ShowToast("刷新失败"))
            }
        }
    }
}
```

一次性消息（Toast / 弹窗 / 导航）的完整写法与反例见 `state-events.md`。

## 常见反例

- UI 直接调用 Repository 或 DataSource，跳过 ViewModel / UseCase。
- ViewModel 持有 `Context`、`View`、`Activity` 引用 → 泄漏。
- 在 Composable 里维护业务状态或直接改状态，绕过 ViewModel。
- 一个页面暴露多个 `StateFlow`，UI 各自收集导致瞬时不一致。
- domain 层出现 `androidx.*`、`Context`、`R`，导致无法单测 / 无法跨端。
- DTO 直接当 UI model 用，接口字段变化扩散到全项目。
- 把所有状态塞进一个大 `UiState` 的 `Any` 或 `Map`，失去类型与穷举能力。

## 测试建议

- ViewModel 测试用 `kotlinx-coroutines-test` + Turbine 断言 `uiState` 与 `events` 发射序列；repository 用 fake 实现。
- UseCase 纯函数化，直接单测；data 层 mapper 单测；Repository 实现用 MockWebServer / Room in-memory。
