# ArkUI 与状态管理（V2 优先）

**约定：本仓库新代码统一使用状态管理 V2 修饰符，不使用 V1。** V1（`@State`/`@Prop`/`@Link`/`@Observed`/`@Watch`）只用于阅读和维护存量代码；存量迁移按目标 API 版本的[官方 V1/V2 互操作规则](https://developer.huawei.com/consumer/en/doc/HarmonyOS-Guides/arkts-v1-v2-mixusage#1)处理，不把新代码约定当作所有版本的平台限制。

## V2 装饰符速查

| 装饰符 | 作用 | 使用要点 |
|---|---|---|
| `@ComponentV2` | V2 自定义组件 | 新组件统一用它，替代 `@Component` |
| `@Local` | 组件内部状态 | 必须在本地初始化；可观察基本类型、对象、数组 |
| `@Param` | 父组件传入，单向只读 | 子组件不能直接修改；需本地默认值或由父传入 |
| `@Once` | 配合 `@Param`，只接受首次传入 | 初始化后忽略后续父组件更新 |
| `@Event` | 回调，子组件向父组件传事件 | 替代回调 props，事件向上 |
| `@ObservedV2` + `@Trace` | 类属性深度可观察 | 用于 ViewModel / Model；被 `@Trace` 标记的字段变化触发 UI 刷新 |
| `@Monitor` | 监听属性变化 | 在 `@ObservedV2` 类中监听 `@Trace` 字段，回调参数为 `IMonitor` |
| `@Computed` | 计算属性（派生状态） | 依赖变化时自动重算，不缓存脏数据 |
| `@Provider` / `@Consumer` | 跨层级注入 | 祖先提供、后代消费，避免层层透传 |
| `AppStorageV2` / `PersistenceV2` | 应用级状态 / 持久化状态 | `connect` 连接 `@ObservedV2` 类；PersistenceV2 支持落盘 |

> `@Builder` / `@BuilderParam` 仍可用于 UI 片段抽取与插槽。

## 基本写法

```ts
@ObservedV2
class CounterModel {
  @Trace count: number = 0;

  @Computed
  get doubled(): number {
    return this.count * 2;
  }

  @Monitor('count')
  onCountChange(monitor: IMonitor): void {
    // monitor.value<number>()?.now / .before
  }

  increment(): void {
    this.count++;
  }
}

@ComponentV2
struct CounterView {
  @Param model: CounterModel = new CounterModel();
  @Event onChanged: (count: number) => void = () => {};

  build() {
    Column() {
      Text(`${this.model.count} / ${this.model.doubled}`)
      Button('+1').onClick(() => {
        this.model.increment();
        this.onChanged(this.model.count);
      })
    }
  }
}
```

## 约束与注意

- `@Local` 必须本地初始化；`@Param` 不允许在子组件内赋值，修改需通过 `@Event` 通知父组件或调用 ViewModel 方法。
- 被观察的类必须标注 `@ObservedV2`，需要观察的字段必须逐个标 `@Trace`；未标 `@Trace` 的字段变化不会刷新 UI。**只给真正驱动 UI 刷新的字段加 `@Trace`**，不需要观察的内部字段不加，减少无效刷新。
- `@Param` 只在初始化时接收父组件值、之后不再变化的场景配 `@Once`；`@Param` 频繁变化会触发子组件刷新，传入前先确认粒度。
- 数组/对象嵌套：嵌套类也要 `@ObservedV2` + `@Trace`；整体替换数组会触发更新，修改数组内对象字段依赖该对象字段的 `@Trace`。
- 同一新功能内的组件统一用 `@ComponentV2`，不再新增 `@Component`（V1）。存量迁移先查目标 API 版本的官方互操作规则和兼容开关，验证父子状态传播后再推进，不把 V1/V2 跨版本兼容当作混用依据。
- `@ObservedV2` 类只用 V2 观察机制；不要让 V1、V2 两套观察机制同时管理同一状态。
- 从 V1 迁移对照：`@State` → `@Local`，`@Prop` → `@Param`，`@Link` → `@Param` + `@Event`（或共享 ViewModel），`@Provide/@Consume` → `@Provider/@Consumer`，`@Observed/@ObjectLink` → `@ObservedV2/@Trace`，`@Watch` → `@Monitor`。

## 组件与页面生命周期

- 组件：`aboutToAppear` → `build` → `aboutToDisappear`。
- `@Entry` 页面：`onPageShow` / `onPageHide` / `onBackPress`。
- `NavDestination`：`onShown` / `onHidden` / `onBackPressed`。
- 在 `aboutToAppear` 发起数据加载与事件订阅，`aboutToDisappear` 取消订阅/释放定时器。

## 组件复用与列表

- 长列表用 `LazyForEach` + 实现 `IDataSource`，`keyGenerator` 必须稳定唯一；数据变化用 `notifyDataReload` / `notifyDataAdd` 等精准刷新。
- 设置 `cachedCount` 控制预加载数量（按列表项复杂度调整，不宜过大）。
- 可复用组件用 `@Reusable` 标注，在 `aboutToReuse(params)` 中重置与入参相关的状态。
- 列表项避免在 `build` 里做重计算；计算逻辑放 ViewModel 或 `@Computed`；列表项拆为子组件缩小刷新范围。

## 路由

- 推荐 `Navigation` + `NavPathStack`，配合 `navDestination` 构建器；参数用明确类型，不传大对象。
- 保留旧 `router` 的项目跟随现有方式，不混用两套。

## 动画与交互

- 状态驱动动画：`animateTo` 或属性动画，不在动画回调里改业务状态。
- 耗时操作显示加载态并防止重复点击。

## 多设备适配

- 使用断点（`BreakPointReference` / 媒体查询）区分手机、折叠屏、平板、2in1。
- 资源使用限定词目录（如 `resources/base`、`resources/tablet`），不运行时硬编码尺寸。
