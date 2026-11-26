# 文档索引

这个目录包含项目的详细文档和说明。

## 文档列表

### [QUICKREF.md](QUICKREF.md) - 快速参考 ⭐
最常用的配置和命令速查表，建议先看这个。

**内容：**
- API 端点三种配置方式
- 常见配置示例
- 故障排查快速指南
- 测试脚本命令
- 环境变量说明

---

### [HISTORY_FEATURE.md](HISTORY_FEATURE.md) - 历史记录与报告下载
查看测试历史、下载报告、统计分析。

**内容：**
- 历史记录列表
- 下载 JSON 报告
- 排序和统计功能
- API 接口说明
- 批量下载示例

**适合：**
- 查看所有测试记录
- 下载和分享报告
- 对比不同测试结果

---

### [CANCEL_TASK.md](CANCEL_TASK.md) - 取消任务功能
如何取消正在运行的测试任务。

**内容：**
- 使用方法和按钮状态
- API 接口说明
- 优雅取消机制
- 部分结果保留
- 实现原理

**适合：**
- 需要中止测试任务
- 配置错误需要重来
- 了解取消机制

---

### [ENDPOINT_CONFIG.md](ENDPOINT_CONFIG.md) - 端点配置详细说明
API 端点配置的完整指南。

**内容：**
- 智能端点补全功能说明
- 三种使用方式详解
- 实际使用示例
- 注意事项
- 故障排查

**适合：**
- 配置新的代理/网关
- 理解端点自动补全逻辑
- 解决端点配置问题

---

### [THINKING_FIX.md](THINKING_FIX.md) - Thinking 检测问题修复
关于 "Thinking 无法判定" 问题的完整说明和解决方案。

**内容：**
- 问题根本原因分析
- 检测逻辑优化说明
- 诊断步骤
- 三种可能情况及对应方案

**适合：**
- 页面显示 "Thinking 无法判定"
- 验证代理是否支持 extended thinking
- 理解 thinking 检测逻辑

---

### [CONCURRENCY_GUIDE.md](CONCURRENCY_GUIDE.md) - 并发控制配置指南 ⭐
如何调整并发配置以支持多人同时使用和加快测试速度。

**内容：**
- 为什么会提示"已有任务运行中"
- MAX_CONCURRENT_TASKS 和 MAX_CONCURRENT_CHANNELS 配置
- 推荐配置方案
- 性能对比
- 故障排查

**适合：**
- 多人团队使用
- 想要加快测试速度
- 遇到"已有任务运行中"提示
- CI/CD 环境配置

---

### [CONCURRENCY.md](CONCURRENCY.md) - 并发控制技术分析
并发控制的技术细节和优化建议。

**内容：**
- 当前并发限制分析
- 任务和渠道并发机制
- 性能估算
- 优化方案对比

**适合：**
- 技术细节研究
- 性能优化
- 自定义改造

---

### [CHANGES.md](CHANGES.md) - 更新日志
完整的改动说明和技术细节。

**内容：**
- 问题诊断过程
- 核心代码改动
- 使用示例
- 测试验证
- 向后兼容性说明

**适合：**
- 了解项目改进历史
- 技术细节研究
- 贡献代码前的参考

---

## 快速导航

### 我遇到了问题

| 问题 | 参考文档 | 推荐工具 |
|------|---------|---------|
| 查看历史测试 | [HISTORY_FEATURE.md](HISTORY_FEATURE.md) | /history 页面 |
| 下载测试报告 | [HISTORY_FEATURE.md](HISTORY_FEATURE.md) | 历史页面下载按钮 |
| 需要中止测试 | [CANCEL_TASK.md](CANCEL_TASK.md) | 页面取消按钮 |
| 已有任务运行中 | [CONCURRENCY_GUIDE.md](CONCURRENCY_GUIDE.md) | 环境变量配置 |
| 403 错误 | [QUICKREF.md](QUICKREF.md) | `tools/test-claude-auth.mjs` |
| Thinking 无法判定 | [THINKING_FIX.md](THINKING_FIX.md) | `tools/diagnose-thinking.mjs` |
| 端点配置不确定 | [ENDPOINT_CONFIG.md](ENDPOINT_CONFIG.md) | `tools/test-endpoint-logic.mjs` |
| 功能测试失败 | [QUICKREF.md](QUICKREF.md) | `tools/test-all-features.mjs` |
| 测试速度慢 | [CONCURRENCY_GUIDE.md](CONCURRENCY_GUIDE.md) | 增加 MAX_CONCURRENT_CHANNELS |

### 我想配置新的代理

1. 阅读 [ENDPOINT_CONFIG.md](ENDPOINT_CONFIG.md) 了解端点配置
2. 运行 `node tools/test-claude-auth.mjs` 验证连通性
3. 运行 `node tools/test-all-features.mjs` 测试完整功能
4. 参考 [QUICKREF.md](QUICKREF.md) 解决可能的问题

### 我想了解技术细节

1. [CHANGES.md](CHANGES.md) - 核心改动和实现细节
2. [THINKING_FIX.md](THINKING_FIX.md) - Thinking 检测逻辑
3. `../tools/README.md` - 测试工具实现

---

## 相关资源

- **主 README**: [../readme.md](../readme.md) - 项目总览和快速开始
- **测试工具**: [../tools/](../tools/) - 命令行测试工具集
- **测试工具说明**: [../tools/README.md](../tools/README.md) - 工具使用详解

---

## 文档贡献

欢迎改进文档！提交 PR 时请确保：
- 保持简洁清晰的结构
- 提供实际的使用示例
- 更新相关的交叉引用
