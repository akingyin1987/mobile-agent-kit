# 评审清单

## 通用

- [ ] 改动范围与需求一致，无无关重构
- [ ] 错误处理完整，不吞异常
- [ ] 无硬编码密钥、token、内网地址
- [ ] 日志不打印用户敏感信息
- [ ] 新依赖有必要性，版本与现有目录一致
- [ ] 新增逻辑有对应测试或明确的验证方式

## 生命周期与并发

- [ ] 协程绑定合适作用域（viewModelScope / lifecycleScope / 自定义）
- [ ] Flow 收集使用生命周期感知方式（`repeatOnLifecycle` / `collectAsStateWithLifecycle`）
- [ ] 回调、监听器、定时器在销毁时注销
- [ ] 主线程无 IO、无大计算、无阻塞等待
- [ ] 共享可变状态有同步或限定单线程访问

## Android

- [ ] 分层正确：UI 不直接调 Repository；domain 不依赖 Android；DTO 未泄漏到 UI
- [ ] 单一 `StateFlow<UiState>`，数据向下、事件向上；UiState 不可变
- [ ] 一次性消息（Toast / 弹窗 / 导航）走 `EventFlow`，未塞进 UiState；`SideEffect` 未用于发事件
- [ ] 导航：新项目用 Navigation 3（Key 可序列化、`rememberNavBackStack`、页面不直接操作 backStack）；存量 Nav2 用类型安全路由
- [ ] 页面级 ViewModel 作用域正确（Nav3 需 `rememberViewModelStoreNavEntryDecorator()`），跨页面数据走 repository / 共享 ViewModel
- [ ] Compose 参数稳定，避免无意义重组；Lazy 列表有稳定 key 与 contentType
- [ ] Fragment viewBinding 在 `onDestroyView` 后置空，避免持有已销毁视图
- [ ] 高频状态读取已下放到 lambda（offset / graphicsLayer / drawBehind）
- [ ] `remember` / `rememberSaveable` 使用得当，配置变更不丢状态
- [ ] R8 / 序列化 / 反射相关 keep 规则已补
- [ ] 新增权限已在 manifest 声明并按版本动态申请
- [ ] targetSdk 行为变更已评估（通知、前台服务类型、边到边等）
- [ ] 原生库考虑 16 KB page size 要求（如适用）

## HarmonyOS

- [ ] 符合 ArkTS 严格模式（无 any/unknown、对象字面量有显式类型）
- [ ] 全部使用 V2 状态修饰符（`@ComponentV2`/`@Local`/`@Param`/`@Event`/`@ObservedV2`/`@Trace`），未使用或混用 V1
- [ ] MVVM 分层正确：页面不直接访问网络/数据库；ViewModel 为 `@ObservedV2` 纯 ArkTS 类
- [ ] UDF：状态向下（`@Trace` 字段/`@Computed`），事件向上（方法调用/`@Event`）；未修改 `@Param`
- [ ] 一次性消息（Toast/弹窗/导航）走事件回调，未放进持久状态
- [ ] 权限在 `module.json5` 声明并动态申请；敏感数据用 Asset Store Kit / HUKS，日志脱敏
- [ ] 长任务不阻塞 UI 线程（TaskPool / Worker）
- [ ] 长列表用 `LazyForEach` + 稳定 key + `cachedCount`；可复用组件标 `@Reusable` 且 `aboutToReuse` 重置状态
- [ ] `build()` 无重计算；`@Trace` 仅标必要字段；页面销毁释放监听
- [ ] 资源与多设备限定词配置正确；布局使用断点/弹性布局而非固定 px
- [ ] HAR/HSP 导出接口与版本号更新

## KMP / CMP

- [ ] 共享代码未使用 `java.*` 等 JVM 专属 API
- [ ] `expect` 与所有平台 `actual` 齐全且签名一致
- [ ] iOS 主线程调度正确；跨线程回调安全
- [ ] 新增依赖为 KMP 版本（不是仅 Android/JVM 的 artifact）
- [ ] 资源改动在两端均可加载
- [ ] iOS 侧调用方（Swift）与 framework 导出同步更新
