# 架构：MVVM + UDF（状态管理 V2）

约定：**MVVM 分层 + 单向数据流（数据向下、事件向上）+ 全部使用 V2 状态修饰符**。

## 分层与依赖

```
pages / views    (@ComponentV2 组件、@Entry 页面)   → 只依赖 ViewModel
viewmodel        (@ObservedV2 类，@Trace 字段)       → 依赖 repository / use case
model / data     (Repository、数据源、DTO、mapper)    → 网络 Kit / Rdb / Preferences / HAR
```

- **页面/组件**只负责渲染与收集用户操作，不直接访问网络、数据库、Preferences。
- **ViewModel** 是纯 ArkTS 类（`@ObservedV2`），不 import UI 组件，不持有 `UIContext` 之外的 UI 对象；可单独用 Hypium 单测。
- **Repository / Model** 封装数据来源与 DTO→Model 转换；跨模块通过 HAR/HSP 导出接口，实现放在数据模块。
- 依赖通过构造函数或属性注入；小项目可用简单单例/工厂，跨页面共享状态用 `AppStorageV2`。

## UDF 数据流

```
用户操作 ──方法调用 / @Event(向上)──▶ ViewModel (@ObservedV2)
                                         │  @Trace 字段 / @Computed
                                         ▼
页面 / 子组件 (@ComponentV2, @Local / @Param) ◀── 状态(向下，只读)
```

- ViewModel 用 `@ObservedV2` + `@Trace` 暴露状态；页面用 `@Local vm: XxxViewModel = new XxxViewModel()` 持有，或由父组件用 `@Param` 传入子组件。
- 子组件不修改 `@Param`，通过 `@Event` 回调或调用 ViewModel 方法把事件向上传。
- 派生数据用 `@Computed`，不要在 `build` 里重复计算；状态变化监听用 `@Monitor`。
- 加载/空/错误/内容用明确字段或联合类型建模，页面用条件渲染穷举。

## 一次性消息（Toast / 弹窗 / 导航）

与 Android 同理：**一次性消息不放进持久状态**，否则页面重建或状态复用时会重复弹 Toast / 重复跳转。

- 在 ViewModel 中暴露事件回调（或轻量事件分发器），页面在 `aboutToAppear` 注册、`aboutToDisappear` 注销。
- 页面收到事件后调用 `promptAction.showToast`、`NavPathStack.pushPath`、弹窗控制器等。
- 弹窗需要跨页面重建保留时，才放进 ViewModel 状态并提供显式关闭并清空。

```ts
// viewmodel/HomeViewModel.ets
export interface HomeEvent {
  type: 'toast' | 'navigate';
  message?: string;
  route?: string;
}

@ObservedV2
export class HomeViewModel {
  @Trace items: Article[] = [];
  @Trace isLoading: boolean = false;
  @Trace errorMessage: string = '';

  private eventHandler?: (e: HomeEvent) => void;

  setEventHandler(handler?: (e: HomeEvent) => void): void {
    this.eventHandler = handler;
  }

  async load(): Promise<void> {
    this.isLoading = true;
    try {
      this.items = await articleRepository.list();
    } catch (e) {
      this.errorMessage = '加载失败';
      this.eventHandler?.({ type: 'toast', message: '加载失败' });
    } finally {
      this.isLoading = false;
    }
  }

  openDetail(id: string): void {
    this.eventHandler?.({ type: 'navigate', route: `detail/${id}` });
  }
}
```

```ts
// pages/HomePage.ets
import { promptAction } from '@kit.ArkUI';

@Entry
@ComponentV2
struct HomePage {
  @Local vm: HomeViewModel = new HomeViewModel();
  private pathStack: NavPathStack = new NavPathStack();

  aboutToAppear(): void {
    this.vm.setEventHandler((e: HomeEvent) => {
      if (e.type === 'toast' && e.message) {
        promptAction.showToast({ message: e.message });
      } else if (e.type === 'navigate' && e.route) {
        this.pathStack.pushPathByName(e.route, '');
      }
    });
    this.vm.load();
  }

  aboutToDisappear(): void {
    this.vm.setEventHandler(undefined);
  }

  build() {
    Navigation(this.pathStack) {
      if (this.vm.isLoading) {
        LoadingProgress()
      } else if (this.vm.errorMessage.length > 0) {
        Text(this.vm.errorMessage)
      } else {
        List() {
          ForEach(this.vm.items, (item: Article) => {
            ListItem() { Text(item.title) }
              .onClick(() => this.vm.openDetail(item.id))
          }, (item: Article) => item.id)
        }
      }
    }
  }
}
```

## 跨页面共享状态

- 简单共享用 `AppStorageV2.connect(HomeState, 'home', () => new HomeState())`，类需 `@ObservedV2` + `@Trace`。
- 需要重启保留用 `PersistenceV2.connect(...)`；只放必要数据，敏感信息不进持久化。
- 不要用全局可变单例存放页面状态，避免页面销毁后数据残留。

## 反例

- 页面直接 `http.createHttp()` / `relationalStore` 查询，跳过 ViewModel 与 Repository。
- ViewModel 里 import ArkUI 组件、操作 `@Local` 或持有组件实例。
- 新代码使用 V1 装饰符（`@State`、`@Prop`、`@Link`、`@Observed`），或与 V2 混用。
- 子组件直接给 `@Param` 赋值。
- 把 Toast/导航标志放进 `@Trace` 状态字段，页面监听后未清空 → 重复触发。
- 在 `build` 里做排序、过滤、格式化等重计算（应放 ViewModel / `@Computed`）。
- 列表 `ForEach` / `LazyForEach` 缺少稳定 key。

## 测试

- ViewModel 为纯 ArkTS 类，用 Hypium 单测；Repository 用接口 + fake 实现。
- 页面交互用 Hypium UI 测试或 DevEco 模拟器/真机冒烟；验证点包含状态切换与一次性事件只触发一次。
