# 并发控制配置指南

## 问题：为什么提示"已有任务运行中"？

默认情况下，系统**同时只允许运行 1 个测试任务**。如果有任务正在运行，新的测试请求会被拒绝。

## 解决方案：调整并发配置

### 快速开始

```bash
# 允许同时运行 5 个任务，每个任务 5 个渠道并发
MAX_CONCURRENT_TASKS=5 MAX_CONCURRENT_CHANNELS=5 node app.mjs
```

启动后你会看到：
```
LLM Check → http://127.0.0.1:3000
并发配置: 任务 5 | 渠道 5
```

## 配置参数说明

### MAX_CONCURRENT_TASKS（任务并发数）

**控制：** 同时可以运行多少个测试任务

| 值 | 说明 | 适用场景 |
|----|------|---------|
| 1 (默认) | 同时只能运行 1 个任务 | 个人使用 |
| 3-5 | 同时可以运行 3-5 个任务 | 小团队 |
| 10+ | 同时可以运行 10+ 个任务 | 大团队/CI |

**示例：**
```bash
# 默认配置（1 个任务）
node app.mjs

# 允许 5 个任务并发
MAX_CONCURRENT_TASKS=5 node app.mjs

# 允许 10 个任务并发
MAX_CONCURRENT_TASKS=10 node app.mjs
```

### MAX_CONCURRENT_CHANNELS（渠道并发数）

**控制：** 单个任务内同时测试多少个渠道

| 值 | 说明 | 20渠道用时 |
|----|------|-----------|
| 3 (默认) | 每次测试 3 个渠道 | ~7 分钟 |
| 5 | 每次测试 5 个渠道 | ~4 分钟 |
| 10 | 每次测试 10 个渠道 | ~2 分钟 |
| 20 | 全部并发 | ~1 分钟 |

**示例：**
```bash
# 默认配置（3 个渠道并发）
node app.mjs

# 5 个渠道并发
MAX_CONCURRENT_CHANNELS=5 node app.mjs

# 10 个渠道并发（更快，但可能触发限流）
MAX_CONCURRENT_CHANNELS=10 node app.mjs
```

## 推荐配置

### 场景 1：个人使用（默认）
```bash
node app.mjs
```
- 任务并发：1
- 渠道并发：3
- 适合：个人测试，API Key 有速率限制

### 场景 2：小团队使用
```bash
MAX_CONCURRENT_TASKS=5 MAX_CONCURRENT_CHANNELS=5 node app.mjs
```
- 任务并发：5（5 个人可以同时测试）
- 渠道并发：5（测试速度快 60%）
- 适合：3-5 人团队

### 场景 3：大团队/CI 环境
```bash
MAX_CONCURRENT_TASKS=10 MAX_CONCURRENT_CHANNELS=10 node app.mjs
```
- 任务并发：10（10 个人可以同时测试）
- 渠道并发：10（测试速度快 3 倍）
- 适合：持续集成、专用测试环境

### 场景 4：极速测试（慎用）
```bash
MAX_CONCURRENT_TASKS=20 MAX_CONCURRENT_CHANNELS=20 node app.mjs
```
- 任务并发：20
- 渠道并发：20（所有渠道同时测试）
- ⚠️  可能触发 API 限流
- ⚠️  服务器资源消耗大

## 实际效果对比

### 测试 20 个渠道（所有测试项）

| 配置 | 耗时 | 说明 |
|------|------|------|
| 默认 (3) | ~7 分钟 | 分 7 批执行 |
| 渠道 5 | ~4 分钟 | 分 4 批执行 |
| 渠道 10 | ~2 分钟 | 分 2 批执行 |
| 渠道 20 | ~1 分钟 | 全部并发 ⚠️ |

### 多人同时使用

| 任务并发 | 场景 |
|---------|------|
| 1 (默认) | 第 2 个人必须等第 1 个人测试完成 |
| 5 | 5 个人可以同时测试，第 6 个人等待 |
| 10 | 10 个人可以同时测试 |

## 注意事项

### 1. API 速率限制

**问题：** 渠道并发过高可能触发 API 限流

**现象：**
```
Error: 429 Too Many Requests
```

**解决：**
- 降低 `MAX_CONCURRENT_CHANNELS`
- 添加更长的超时时间
- 使用多个 API Key 轮询

### 2. 服务器资源

**问题：** 任务并发过高消耗大量内存

**监控：**
```bash
# 查看内存使用
top -p $(pgrep -f 'node app.mjs')
```

**建议：**
- 1GB 内存：MAX_CONCURRENT_TASKS ≤ 5
- 2GB 内存：MAX_CONCURRENT_TASKS ≤ 10
- 4GB+ 内存：MAX_CONCURRENT_TASKS ≤ 20

### 3. 网络带宽

**问题：** 大量并发请求占满网络带宽

**症状：**
- 请求超时
- 响应变慢

**解决：**
- 降低并发数
- 增加超时时间

## 动态调整

无需重启，可以随时调整：

```bash
# 白天团队使用（高并发）
MAX_CONCURRENT_TASKS=10 MAX_CONCURRENT_CHANNELS=10 node app.mjs

# 晚上个人使用（低并发）
MAX_CONCURRENT_TASKS=1 MAX_CONCURRENT_CHANNELS=3 node app.mjs
```

## 完整配置示例

```bash
# 生产环境推荐配置
PORT=3000 \
LLM_CHECK_OUTPUT=/var/lib/llm-check/output \
MAX_CONCURRENT_TASKS=5 \
MAX_CONCURRENT_CHANNELS=5 \
ALLOWED_HOSTS=api-test.company.com:3000 \
node app.mjs
```

## 故障排查

### 问题 1：提示"已有 N 个任务运行中"

**原因：** 达到了任务并发上限

**解决：**
1. 等待现有任务完成
2. 或者提高 `MAX_CONCURRENT_TASKS`

### 问题 2：测试很慢

**原因：** 渠道并发数太低

**解决：**
提高 `MAX_CONCURRENT_CHANNELS`（注意 API 限流）

### 问题 3：经常超时

**原因：** 并发数太高，API 限流或网络拥堵

**解决：**
降低 `MAX_CONCURRENT_CHANNELS`

## 验证配置

启动服务后，查看第二行输出：

```bash
$ MAX_CONCURRENT_TASKS=5 MAX_CONCURRENT_CHANNELS=10 node app.mjs
LLM Check → http://127.0.0.1:3000
并发配置: 任务 5 | 渠道 10        ← 确认配置生效
```

## 总结

- **任务并发 = 多少人可以同时使用**
- **渠道并发 = 单个任务测试速度**
- **默认配置适合个人使用**
- **团队使用建议 MAX_CONCURRENT_TASKS=5**
- **想要快速测试建议 MAX_CONCURRENT_CHANNELS=10**
- **注意 API 限流和服务器资源**

根据你的实际情况选择合适的配置！
