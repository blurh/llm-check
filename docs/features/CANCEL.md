# 取消任务功能

## 功能说明

添加了取消正在运行的测试任务的功能，可以在页面上随时中止测试。

## 使用方法

### 在页面上取消

1. 任务运行时，右上角会显示 **"取消任务"** 按钮
2. 点击按钮，确认取消
3. 任务状态变为 **"取消中..."**，停止启动新的渠道测试
4. 正在进行的测试完成后，任务标记为 **"已取消"**
5. 可以下载部分完成的 JSON 报告

### 按钮状态

| 任务状态 | 按钮显示 | 说明 |
|---------|---------|------|
| 排队中/运行中 | ✅ 取消任务 | 可以点击取消 |
| 取消中 | ⏳ 取消中... | 灰色不可点击 |
| 已完成/已取消/错误 | 🚫 隐藏 | 不显示按钮 |

## API 接口

### 取消任务

```
POST /api/runs/{taskId}/cancel
```

**响应：**
```json
{
  "message": "正在取消任务"
}
```

**错误码：**
- `400` - 任务 ID 无效或任务不在运行中
- `404` - 任务不存在或已完成

## 实现原理

### 1. 服务端（app.mjs）

**取消信号机制：**
```javascript
// 创建取消信号
const cancelSignal = { cancelled: false };
active.set(id, { task, secrets, cancelSignal });

// 任务执行时检查信号
while (next < targets.length && !cancelSignal.cancelled) {
  // 执行测试...
}
```

**取消 API：**
```javascript
if (req.method === 'POST' && path.match(/^\/api\/runs\/[^/]+\/cancel$/)) {
  running.cancelSignal.cancelled = true;
  running.task.state = 'cancelling';
}
```

### 2. 前端（app.js）

**取消按钮控制：**
```javascript
// 显示/隐藏取消按钮
cancel.hidden = !['running', 'cancelling'].includes(task.state);
cancel.disabled = task.state === 'cancelling';
```

**取消请求：**
```javascript
cancel.addEventListener('click', async () => {
  if (!confirm('确定要取消当前任务吗？')) return;
  await api(`/api/runs/${currentTaskId}/cancel`, { method: 'POST' });
});
```

## 任务状态流转

### 正常流程
```
queued → running → complete
```

### 取消流程
```
running → cancelling → cancelled
         ↑
         用户点击取消
```

## 行为说明

### 1. 优雅取消

- ✅ 不会强制中断正在进行的 API 请求
- ✅ 已完成的渠道测试结果会保留
- ✅ 未开始的渠道测试会被跳过
- ✅ 生成包含部分结果的 JSON 报告

**示例：**
```
20 个渠道，3 个并发
- 已完成：5 个 ✅
- 正在测试：3 个 ⏳ (会完成)
- 未开始：12 个 ⏭️ (会跳过)

取消后报告包含 8 个渠道的结果
```

### 2. 状态更新

取消操作是异步的：

```
1. 用户点击"取消任务"
2. 发送 POST /api/runs/{id}/cancel
3. 服务端设置 cancelSignal.cancelled = true
4. 任务状态变为 'cancelling'
5. 页面显示"取消中..."
6. Worker 检查信号，停止取新任务
7. 正在执行的测试完成
8. 任务状态变为 'cancelled'
9. 页面显示"已取消"
10. 可以下载部分结果
```

### 3. 并发任务

每个任务独立控制：

```bash
# 允许 5 个任务并发
MAX_CONCURRENT_TASKS=5 node app.mjs
```

- ✅ 取消一个任务不影响其他任务
- ✅ 每个任务有独立的取消信号
- ✅ 可以分别取消不同的任务

## 报告内容

### 完整任务 vs 取消任务

**完整任务报告：**
```json
{
  "state": "complete",
  "reports": [
    { "id": "渠道1", "state": "complete", ... },
    { "id": "渠道2", "state": "complete", ... },
    { "id": "渠道3", "state": "complete", ... }
  ]
}
```

**取消任务报告：**
```json
{
  "state": "cancelled",
  "error": "任务已被用户取消",
  "reports": [
    { "id": "渠道1", "state": "complete", ... },  // 已完成
    { "id": "渠道2", "state": "complete", ... },  // 正在进行的也会完成
    { "id": "渠道3", "state": "queued", ... }     // 未开始的保持 queued
  ]
}
```

## 使用场景

### 1. 配置错误

发现填错了 API Key 或端点，立即取消避免浪费：

```
1. 开始测试
2. 看到 403 错误
3. 点击"取消任务"
4. 修改配置
5. 重新开始
```

### 2. 耗时过长

某个渠道响应很慢，不想等待：

```
1. 20 个渠道测试
2. 1 个渠道超时 60 秒
3. 点击"取消任务"
4. 获取其他渠道的结果
```

### 3. 不再需要

临时测试不需要完整结果：

```
1. 快速验证连通性
2. 看到前几个渠道通过
3. 取消剩余测试
4. 节省 API 额度
```

## 注意事项

### 1. 取消不是立即的

- 正在进行的 API 请求会完成（避免半途而废）
- 通常在 2-5 秒内完成取消
- 如果某个请求超时（60秒），可能需要等待超时

### 2. 部分结果仍然有价值

- 已完成的测试结果是准确的
- 可以用于初步判断
- Token 共识可能因渠道不足而失效

### 3. 取消后可以重新开始

- 取消操作不会锁定任务
- 可以修改配置后重新测试
- 新任务会生成新的 ID

## 技术细节

### 取消信号传递

```javascript
// runTask 函数接收 cancelSignal
async function runTask(task, targets, secrets, cancelSignal = { cancelled: false }) {
  const workers = Array.from({ length: maxConcurrentChannels }, async () => {
    // 循环时检查信号
    while (next < targets.length && !cancelSignal.cancelled) {
      await runTarget(...);
    }
  });
  
  await Promise.all(workers);
  
  // 根据信号设置最终状态
  if (cancelSignal.cancelled) {
    task.state = 'cancelled';
    task.error = '任务已被用户取消';
  } else {
    task.state = 'complete';
  }
}
```

### 状态码选择

| 状态码 | 场景 |
|--------|------|
| 200 | 取消请求成功 |
| 400 | 任务不在运行中（已完成/已取消） |
| 404 | 任务 ID 不存在 |

## 界面改进

### 新增元素

1. **取消按钮**（HTML）
```html
<button id="cancel" type="button" hidden>取消任务</button>
```

2. **按钮容器**（HTML）
```html
<div class="action-buttons">
  <button id="cancel">取消任务</button>
  <a id="download">下载 JSON</a>
</div>
```

3. **红色按钮样式**（CSS）
```css
#cancel { 
  background: #c73e3e; 
  border-color: #a32e2e; 
}
```

### 状态标签

新增两个状态标签：

```javascript
const labels = {
  // 新增
  cancelling: '取消中',
  cancelled: '已取消',
  // ...
};
```

## 向后兼容

✅ 完全兼容旧版本：

- 旧报告没有 `cancelled` 状态，不影响查看
- 取消功能是新增的，不影响现有流程
- API 端点是新增的，不影响现有端点

## 测试建议

### 1. 功能测试

```
1. 开始一个 20 个渠道的测试
2. 等待 2-3 个渠道完成
3. 点击"取消任务"
4. 确认状态变为"取消中"
5. 等待取消完成
6. 验证部分结果可以下载
```

### 2. 边界测试

```
1. 任务刚开始就取消（queued → running → cancelling）
2. 任务快完成时取消（最后几个渠道）
3. 多次点击取消按钮（防抖）
4. 取消已完成的任务（应该失败）
```

### 3. 并发测试

```bash
MAX_CONCURRENT_TASKS=3 node app.mjs

1. 同时运行 3 个任务
2. 分别取消不同任务
3. 验证互不影响
```

## 总结

取消功能提供了：

✅ 优雅的任务中止机制  
✅ 保留已完成的测试结果  
✅ 清晰的状态反馈  
✅ 友好的用户体验  
✅ 灵活的测试流程控制  

现在你可以随时中止不需要的测试任务了！
