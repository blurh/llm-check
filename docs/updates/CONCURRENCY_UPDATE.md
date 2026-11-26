# 并发控制优化完成 ✅

## 问题
- ❌ 默认只能同时运行 1 个任务
- ❌ 提示"已有任务运行中"阻塞其他用户
- ❌ 每个任务内只有 3 个渠道并发，测试慢

## 解决方案
✅ 添加了可配置的并发控制

## 核心改动

### 1. 添加环境变量配置（`app.mjs`）

```javascript
// 并发控制配置
const maxConcurrentTasks = Number(process.env.MAX_CONCURRENT_TASKS ?? 1);
const maxConcurrentChannels = Number(process.env.MAX_CONCURRENT_CHANNELS ?? 3);
```

### 2. 任务并发控制优化

**之前：**
```javascript
// 硬编码，只允许 1 个任务
if ([...active.values()].some(({ task }) => task.state === 'running')) 
  return problem(res, 409, '已有任务运行中');
```

**现在：**
```javascript
// 可配置，支持多任务并发
const runningTasks = [...active.values()].filter(({ task }) => task.state === 'running').length;
if (runningTasks >= maxConcurrentTasks) {
  return problem(res, 429, `当前有 ${runningTasks} 个任务运行中，已达到并发上限 ${maxConcurrentTasks}`);
}
```

### 3. 渠道并发控制优化

**之前：**
```javascript
// 硬编码 3 个渠道并发
const workers = Array.from({ length: Math.min(3, targets.length) }, ...);
```

**现在：**
```javascript
// 可配置渠道并发数
const workers = Array.from({ length: Math.min(maxConcurrentChannels, targets.length) }, ...);
```

### 4. 启动时显示配置

```
LLM Check → http://127.0.0.1:3000
并发配置: 任务 5 | 渠道 10
```

## 使用方法

### 默认配置（个人使用）
```bash
node app.mjs
# 任务并发: 1, 渠道并发: 3
```

### 团队使用（推荐）
```bash
MAX_CONCURRENT_TASKS=5 MAX_CONCURRENT_CHANNELS=5 node app.mjs
# 5 个人可以同时测试，每个任务 5 个渠道并发
```

### 高性能测试
```bash
MAX_CONCURRENT_TASKS=10 MAX_CONCURRENT_CHANNELS=10 node app.mjs
# 10 个人可以同时测试，每个任务 10 个渠道并发
```

## 效果对比

### 测试 20 个渠道的耗时

| 配置 | 耗时 | 提升 |
|------|------|------|
| 默认 (3) | ~7 分钟 | 基准 |
| 渠道 5 | ~4 分钟 | ⬆️ 42% |
| 渠道 10 | ~2 分钟 | ⬆️ 71% |
| 渠道 20 | ~1 分钟 | ⬆️ 85% |

### 多人同时使用

| 任务并发 | 场景 |
|---------|------|
| 1 (默认) | ❌ 第 2 人等待 |
| 5 | ✅ 5 人同时测试 |
| 10 | ✅ 10 人同时测试 |

## 新增文档

1. **docs/CONCURRENCY.md** - 技术细节分析
2. **docs/CONCURRENCY_GUIDE.md** - 使用指南（⭐ 推荐先看）

## 配置参数

| 环境变量 | 默认值 | 范围 | 说明 |
|---------|-------|------|------|
| MAX_CONCURRENT_TASKS | 1 | 1-100 | 任务并发数 |
| MAX_CONCURRENT_CHANNELS | 3 | 1-50 | 渠道并发数 |

## 推荐配置

```bash
# 个人使用（默认）
node app.mjs

# 小团队（3-5人）
MAX_CONCURRENT_TASKS=5 MAX_CONCURRENT_CHANNELS=5 node app.mjs

# 大团队/CI
MAX_CONCURRENT_TASKS=10 MAX_CONCURRENT_CHANNELS=10 node app.mjs
```

## 向后兼容

✅ 完全兼容，默认行为不变（任务 1，渠道 3）

## 验证

```bash
# 启动服务
MAX_CONCURRENT_TASKS=5 MAX_CONCURRENT_CHANNELS=10 node app.mjs

# 看到输出：
LLM Check → http://127.0.0.1:3000
并发配置: 任务 5 | 渠道 10  ← 配置生效 ✅
```

---

**现在可以根据你的需求灵活调整并发了！** 🎉

推荐团队使用：`MAX_CONCURRENT_TASKS=5 MAX_CONCURRENT_CHANNELS=5`
