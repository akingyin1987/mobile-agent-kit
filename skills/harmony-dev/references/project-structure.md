# 工程结构（Stage 模型）

## 典型目录

```
AppScope/
  app.json5                 # 包名、版本、图标、bundleName
  resources/
entry/
  src/main/
    module.json5            # 模块配置：abilities、权限、pages、deviceTypes
    ets/
      entryability/         # UIAbility
      pages/                # 页面
    resources/
  build-profile.json5
  hvigorfile.ts
  oh-package.json5
build-profile.json5         # 工程级：签名、product、模块列表
hvigorfile.ts
oh-package.json5
```

## 核心概念

- **UIAbility**：带 UI 的入口能力，生命周期 `onCreate` / `onWindowStageCreate` / `onForeground` / `onBackground` / `onDestroy`。
- **AbilityStage**：模块级入口，`onCreate` 做模块初始化。
- **Want**：组件间跳转与参数载体。
- **HAP / HAR / HSP**：HAP 是可安装包；HAR 是静态共享库（编译进使用方）；HSP 是动态共享包（运行时共享，需在 module.json5 声明依赖）。

## 资源

- 字符串放 `resources/base/element/string.json`，通过 `$r('app.string.xxx')` 引用。
- 图片放 `resources/base/media/`，通过 `$r('app.media.xxx')` 引用。
- 多语言/多设备用限定词目录（`zh_CN`、`tablet` 等）。

## 路由与页面注册

- `Navigation` 方式：在页面内维护 `NavPathStack`，`NavDestination` 通过 builder 映射。
- `router` 方式：页面需在 `resources/base/profile/main_pages.json` 注册。

## 权限

1. 在 `module.json5` 的 `requestPermissions` 中声明 `ohos.permission.XXX`。
2. 运行时通过 `abilityAccessCtrl.createAtManager().requestPermissionsFromUser(context, [...])` 申请。
3. 处理用户拒绝与永久拒绝（引导去设置）。

## 签名与发布

- 真机调试与上架需要 AGC 签名证书与 Profile；配置在 DevEco 的 Signing Configs。
- 签名证书有有效期，过期会导致安装/打包失败。
- 敏感信息不提交到仓库。

## 测试

- 使用 Hypium 编写单元与 UI 测试；DevEco 模拟器或 `hdc` 连接真机执行。
- 常用命令：`hvigorw test`、`hvigorw assembleHap`、`ohpm install --all`。
