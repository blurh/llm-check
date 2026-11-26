# 并发控制分析

## 当前并发限制

### 1. 任务级别：只能同时运行 1 个任务

**代码位置：** `app.mjs` 第 217 行

```javascript
if ([...active.values()].some(({ task }) => task.state === 'running')) 
  return problem(res, 409, '已有任务运行中');
```

**限制说明：**
- ❌ 整个应用同时只能运行 **1 个测试任务**
- ❌ 如果有任务在运行，新的测试请求会被拒绝（HTTP 409）
- ✅ 只有等上一个任务完成后，才能开始新任务

### 2. 渠道级别：每个任务内最多 3 个渠道并发

**代码位置：** `app.mjs` 第 141 行

```javascript
const workers = Array.from({ length: Math.min(3, targets.length) }, async () => {
  while (next < targets.length) {
    const i = next++;
    // 测试第 i 个渠道
  }
});
```

**并发说明：**
- 一个任务内，最多同时测试 **3 个渠道**
- 如果任务有 20 个渠道，会分批执行：
  - 第 1 批：同时测试渠道 1、2、3
  - 第 2 批：同时测试渠道 4、5、6
  - ...
  - 第 7 批：同时测试渠道 19、20

### 3. 渠道数量限制：最多 20 个

**代码位置：** `app.mjs` 第 210 行

```javascript
if (!Array.isArray(input?.channels) || !input.channels.length || input.channels.length > 20) {
  return problem(res, 400, '请填写 1 至 20 个渠道');
}
```

## 问题：为什么会提示"已有任务运行中"

### 原因 1：上一个任务还未完成

**现象：**
- 点击"开始测试"后立即再点一次
- 或者上一个任务还在运行时尝试开始新任务

**解决方法：**
- 等待当前任务完成
- 刷新页面查看任务状态

### 原因 2：任务异常卡住

**现象：**
- 任务看起来完成了，但服务端仍认为在运行
- 页面没有更新状态

**可能原因：**
- API 请求超时但没有正确处理
- 网络异常导致任务状态未更新
- 进程被中断（如重启服务）

**解决方法：**
```bash
# 重启服务
# Ctrl+C 停止，然后重新启动
node app.mjs
```

### 原因 3：多标签页同时操作

**现象：**
- 在多个浏览器标签页中同时打开页面
- 一个标签页开始测试，另一个标签页也想测试

**解决方法：**
- 只在一个标签页中操作
- 或等待其他标签页的任务完成

## 优化建议

### 方案 1：移除任务并发限制（推荐）

**改动：** 删除第 217 行的检查

```javascript
// 删除这行
// if ([...active.values()].some(({ task }) => task.state === 'running')) return problem(res, 409, '已有任务运行中');
```

**效果：**
- ✅ 可以同时运行多个测试任务
- ✅ 每个任务内部仍然只有 3 个渠道并发（避免对 API 施加过大压力）
- ⚠️  需要注意服务器资源消耗

### 方案 2：增加渠道并发数

**改动：** 修改第 141 行的并发数

```javascript
// 原来：最多 3 个并发
const workers = Array.from({ length: Math.min(3, targets.length) }, async () => {

// 改为：最多 5 个并发
const workers = Array.from({ length: Math.min(5, targets.length) }, async () => {

// 或者：所有渠道全部并发（不推荐，可能触发 API 限流）
const workers = Array.from({ length: targets.length }, async () => {
```

**效果：**
- �� 单个任务完成更快
- ⚠️  可能触发 API 速率限制
- ⚠️  对服务器压力更大

### 方案 3：配置化并发控制

**改动：** 添加环境变量配置

```javascript
// 允许通过环境变量配置
const maxConcurrentTasks = Number(process.env.MAX_CONCURRENT_TASKS ?? 1);
const maxConcurrentChannels = Number(process.env.MAX_CONCURRENT_CHANNELS ?? 3);

// 任务并发检查
const runningTasks = [...active.values()].filter(({ task }) => task.state === 'running').length;
if (runningTasks >= maxConcurrentTasks) {
  return problem(res, 409, `已有 ${runningTasks} 个任务运行中，最多允许 ${maxConcurrentTasks} 个`);
}

// 渠道并发
const workers = Array.from({ length: Math.min(maxConcurrentChannels, targets.length) }, async () => {
```

**使用：**
```bash
# 允许 3 个任务并发，每个任务 5 个渠道并发
MAX_CONCURRENT_TASKS=3 MAX_CONCURRENT_CHANNELS=5 node app.mjs
```

## 推荐配置

### 场景 1：个人使用（当前默认）
```
任务并发：1
渠道并发：3
```
适合：个人测试，API Key 有速率限制

### 场景 2：团队使用
```
任务并发：5
渠道并发：5
```
适合：多人同时使用，API Key 额度充足

```bash
MAX_CONCURRENT_TASKS=5 MAX_CONCURRENT_CHANNELS=5 node app.mjs
```

### 场景 3：高性能测试
```
任务并发：10
渠道并发：10
```
适合：专用测试环境，不限速率

```bash
MAX_CONCURRENT_TASKS=10 MAX_CONCURRENT_CHANNELS=10 node app.mjs
```

## 性能估算

### 单个渠道测试时间

假设每个测试用例平均 2 秒：

| 测试项目 | 预计时间 |
|---------|---------|
| connectivity | 2s |
| thinking | 10s |
| tool_call | 3s |
| thinking_context | 15s |
| tampered_signature | 10s |
| cache_write | 3s |
| cache_read_multiround | 15s (6轮) |
| message_id_consistency | 2s |
| token_short | 2s |
| token_long | 2s |
| token_tools | 3s |

**全选：** 约 60-70 秒/渠道

### 多渠道测试时间

**当前配置（3 渠道并发）：**

| 渠道数 | 预计时间 |
|--------|---------|
| 1 个 | 60s |
| 3 个 | 60s (并发) |
| 6 个 | 120s (2批) |
| 9 个 | 180s (3批) |
| 20 个 | 420s = 7分钟 (7批) |

**优化后（5 渠道并发）：**

| 渠道数 | 预计时间 |
|--------|---------|
| 5 个 | 60s |
| 10 个 | 120s |
| 20 个 | 240s = 4分钟 |

**全并发（20 渠道）：**

| 渠道数 | 预计时间 |
|--------|---------|
| 20 个 | 60s |

⚠️  但可能触发 API 限流！

## 立即生效的简单修改

如果你希望**移除任务并发限制**，只需删除一行代码：

```bash
# 编辑 app.mjs
# 找到第 217 行，注释掉：
# if ([...active.values()].some(({ task }) => task.state === 'running')) return problem(res, 409, '已有任务运行中');

# 重启服务
node app.mjs
```

这样多个用户就可以同时使用测试工具了！
