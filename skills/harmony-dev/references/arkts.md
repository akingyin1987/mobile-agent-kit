# ArkTS 要点

ArkTS 是 TypeScript 的严格子集，很多 TS 写法在 `.ets` 中会直接编译失败。

## 主要限制

- 禁用 `any`、`unknown`；类型必须明确。
- 不支持结构化类型：对象必须对应显式声明的 `interface` / `class` / 类型别名。
- 对象字面量必须能匹配到明确类型（函数参数、返回值、变量声明都要有类型标注）。
- 类的字段必须初始化或在构造函数中赋值。
- 不支持在运行时给对象动态增删属性；不要依赖索引签名做动态对象。
- 变量声明统一用 `let` / `const`，不使用 `var`。
- 不使用 `Function` 作为任意可调用类型，用明确的函数类型 `(a: T) => R`。

## 常用写法（新代码统一用 V2）

```ts
// 明确类型
interface User {
  id: string;
  name: string;
}

@Entry
@ComponentV2
struct UserPage {
  @Local user: User = { id: '1', name: 'guest' };

  build() {
    Column() {
      Text(this.user.name)
    }
  }
}
```

## 导入与模块

- 新版本统一从 Kit 导入：`import { promptAction } from '@kit.ArkUI';`
- 网络 `@kit.NetworkKit`、数据 `@kit.ArkData`、权限 `@kit.AbilityKit`、日志 `@kit.PerformanceAnalysisKit`。
- 模块间通过 `oh-package.json5` 依赖 HAR/HSP，导入路径与导出名保持一致。

## 异步与并发

- `async/await` + `Promise`；错误用 `try/catch`。
- 耗时任务用 `@Concurrent` + TaskPool 或 Worker，不在 UI 线程做同步重活。
- 状态更新回到 UI 线程（TaskPool 结果通过主线程回调处理）。

## 常见编译报错定位

1. 对象字面量缺少类型 → 补 interface/class。
2. 使用了 `any`/`unknown` → 改为具体类型或泛型。
3. 导入了不存在的符号 → 确认 Kit 名称与 API 版本。
4. 装饰器使用位置错误 → 确认 `@Entry` / `@ComponentV2` 修饰 struct，`@Local` / `@Param` 等修饰组件字段；具体限制查目标 API 版本的官方规则。
