---
name: mobile-review
description: 移动端代码评审与提交前自查（Android / HarmonyOS / KMP）。用于审查 diff、PR 或准备提交的改动，聚焦生命周期、并发、权限隐私、构建体积、安全、跨端边界与可测试性。当用户说"review 一下""帮我看看这个改动""提交前检查"时使用。Mobile code review checklist and pre-commit self-check.
license: MIT
metadata:
  family: mobile
  stage: review
---

# 移动端评审

只评审，不顺手改代码，除非用户明确要求修复。先读 diff 与相关上下文，再按 `references/checklist.md` 逐项检查，只报告有证据的问题。

## 输出要求

- 按严重程度分组：阻塞 / 建议 / 疑问。
- 每条包含：文件与行号、问题、为什么是问题、建议修法。
- 没有发现问题的维度不要凑数；不确定的标为"疑问"。

## 高优先级检查

1. **正确性**：边界条件、空值、错误处理、状态恢复（旋转/进程重建）。
2. **生命周期与内存**：监听/协程/回调是否随生命周期释放；Fragment viewBinding 置空；Flow 用 `repeatOnLifecycle` 收集。
3. **线程**：主线程不做 IO / 重计算；共享状态并发访问安全。
4. **权限与隐私**：权限按需动态申请；不越权收集；敏感数据不落明文日志。
5. **构建与发布**：R8/混淆 keep 规则、签名配置、flavor 差异、依赖新增是否必要。
6. **跨端边界**：该放 commonMain 还是平台实现；共享代码是否误用 JVM API；iOS 侧是否同步。
7. **可测试性**：纯逻辑可脱离 UI 测试；新增逻辑是否带测试。

完整清单见 `references/checklist.md`。
