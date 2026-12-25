# HarmonyOS Gotchas

持续追加，只写真实踩过的坑。

## ArkTS 语法

- 沿用 TS 习惯写 `any`、无类型对象字面量、解构赋值给无类型变量 → 编译报错。
- 类字段未初始化 → 编译报错；在声明处或构造函数里赋初值。
- 动态给对象加属性 → 运行/编译问题；改为显式字段或 Map。
- 从 `@ohos.*` 旧路径导入 → 新版本建议 `@kit.*`，以工程 API 版本为准。

## 状态管理

- 新代码使用 V1 装饰符（`@State`/`@Prop`/`@Link`/`@Observed`）→ 不符合本仓库约定，统一改 V2；存量互操作只按目标 API 版本的官方规则处理，不要让两套机制重复观察同一状态。
- 嵌套对象属性变化未触发刷新 → V2 需要类标 `@ObservedV2`、字段逐个标 `@Trace`；数组内对象同样如此。
- `@Local` 未在本地初始化 → 编译报错；`@Param` 在子组件内被赋值 → 不允许，改用 `@Event` 回调或调用 ViewModel 方法。
- 在 `@ComponentV2` 页面里新增 `@Component`（V1）子组件 → 不符合统一 V2 的约定；存量混用先确认目标 API 版本的互操作规则，再验证状态传播。
- `@Monitor` 监听不到变化 → 被监听字段未标 `@Trace`，或监听路径写错。
- 在 `aboutToAppear` 里同步做网络/大量计算 → 首帧卡顿；改为异步并显示加载态。
- 一次性消息（Toast/导航）放进 `@Trace` 状态字段且消费后未清空 → 页面重建重复触发；改用事件回调。
- `LazyForEach` 的 key 不稳定或重复 → 列表错位、刷新异常。
- 页面返回后监听未释放 → 重复回调；在 `aboutToDisappear` 清理。

## 构建与依赖

- hvigor / ohpm 版本与 DevEco Studio 不匹配 → 同步工程配置或升级工具。
- 依赖装不上或缓存异常 → 删除 `oh_modules`、`.hvigor` 后重新 `ohpm install --all`。
- HAR/HSP 版本号未更新导致使用方拿到旧产物。
- module.json5 配置错误：`exported`、skills/entities、`deviceTypes` 缺失会导致无法拉起或安装失败。
- 签名证书/Profile 过期或与包名不匹配 → 真机安装失败。

## 权限与能力

- 只声明未动态申请 → 调用失败；只申请未声明 → 编译/运行报错。
- 后台任务、长时任务需要对应权限与配置，不能只靠常驻协程。
- 使用系统 Kit 前确认当前 API 版本支持，低版本设备需做兼容判断。

## 适配

- 忽略折叠屏/平板断点 → 布局拉伸；使用限定词资源与断点布局（`GridRow`/`GridCol`、`@ohos.mediaquery`）。
- 硬编码 px 而非 vp/fp → 不同密度设备显示异常。
- 新页面使用 `router` 而未用 `Navigation` → 与项目约定不一致；Navigation 页面注意 `NavDestination` 的 `onShown`/`onHidden` 生命周期。
- 系统路由表配置路径与 `module.json5` 的 `routerMap` 不一致 → 跳转失败。

## 性能

- 长列表用 `ForEach` 而非 `LazyForEach` → 数据量大时卡顿。
- `LazyForEach` 未设置 `cachedCount` 或 `keyGenerator` 不稳定 → 滑动白屏/错位。
- `@Reusable` 组件在 `aboutToReuse` 中未重置状态 → 列表项内容串位。
- `@Trace` 标注了不需要观察的字段 → 无谓刷新；`build()` 里做排序/格式化 → 掉帧。
- 启动阶段同步初始化第三方 SDK / 全量拉取数据 → 冷启动慢。
- 用 `release` 包测性能前未关闭调试日志/未开混淆 → 数据不准。

## 安全

- 敏感数据明文存 Preferences 或文件 → 泄漏风险；用 Asset Store Kit / HUKS。
- 日志打印手机号、token、身份证等 → 隐私违规。
- 权限声明与功能无关或未动态申请 → 审核/运行失败。
