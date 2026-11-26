# 历史记录功能已添加 ✅

## 功能说明

新增 **历史记录页面**，可以查看所有测试记录、下载报告和统计分析。

## 快速使用

### 进入历史页面

**方法 1 - 从首页：**
```
首页右上角 → 点击"查看历史 →"
```

**方法 2 - 直接访问：**
```
http://localhost:3000/history
```

### 功能一览

```
┌─────────────────────────────────────────────────────┐
│ 测试记录          总计: 17  已完成: 15  已取消: 2     │
│                                   [刷新] [← 返回首页] │
├─────────────────────────────────────────────────────┤
│ 开始时间↓ │ 状态   │ 模式   │ 渠道数 │ 渠道   │ 操作 │
│ 2026-11-25│ 已完成 │ 自定义 │   1   │ 渠道 1 │[下载]│
│   11:55:08│        │        │       │        │      │
│ 2026-11-25│ 已取消 │ 完整  │  20   │ 渠道1..│[下载]│
│   11:49:23│        │        │       │        │      │
└─────────────────────────────────────────────────────┘
```

## 核心功能

### 1. 📋 查看历史

- ✅ 显示所有测试记录
- ✅ 开始时间、状态、模式、渠道数
- ✅ 点击时间跳转到详情

### 2. 📊 统计信息

页面顶部显示：
- **总计**: 所有记录数
- **已完成**: 完成的任务数
- **已取消**: 取消的任务数

### 3. 🔽 下载报告

每条记录提供 **下载** 按钮：
- 下载 JSON 格式完整报告
- 文件名：`llm-check-{taskId}.json`
- 包含所有测试结果

### 4. ↕️ 排序功能

点击列标题排序：
- **开始时间**（默认降序）
- **状态**
- **测试模式**
- **渠道数**
- **报告大小**

### 5. 🔄 刷新

点击 **刷新** 按钮重新加载记录。

## 使用场景

### 场景 1：下载报告

```
1. 访问 /history
2. 找到目标测试
3. 点击"下载"按钮
4. 获得 JSON 报告
```

### 场景 2：查看详情

```
1. 访问 /history
2. 点击开始时间
3. 自动跳转到首页详情
```

### 场景 3：批量下载

```bash
# 使用 API 批量下载所有报告
for id in $(curl -s http://localhost:3000/api/history | jq -r '.history[].id'); do
  curl -s "http://localhost:3000/api/runs/$id/report" > "report-$id.json"
done
```

### 场景 4：对比测试

```
1. 运行多次测试（不同配置）
2. 访问历史页面
3. 下载所有报告
4. 对比结果差异
```

## API 接口

### 获取历史记录

```
GET /api/history
```

**响应示例：**
```json
{
  "history": [
    {
      "id": "20261125_03784150-280a-4355-8628-870414928e46",
      "startedAt": "2026-11-25T03:55:08.642Z",
      "updatedAt": "2026-11-25T03:55:52.538Z",
      "state": "complete",
      "channelCount": 1,
      "channels": "渠道 1",
      "mode": "custom",
      "size": 283985
    }
  ]
}
```

### 下载报告

```
GET /api/runs/{taskId}/report
```

**说明：**
- 返回完整 JSON 报告
- 包含所有测试结果

## 界面改动

### 首页新增

右上角添加 **"查看历史 →"** 链接：

```html
<header>
  <div class="shell masthead">
    <a href="/">LLM Check</a>
    <span>供应商测试台</span>
    <a href="/history" class="nav-link">查看历史 →</a>
  </div>
</header>
```

### 新增页面

- `/history` - 历史记录页面
- `history.html` - 页面模板
- `history.js` - 页面逻辑

## 文件变更

### 服务端
- `app.mjs`:
  - 添加 `readdir`, `stat`, `join` 导入
  - 添加 `scanHistory()` 函数
  - 添加 `/api/history` 端点
  - 添加 `/history` 静态路由

### 前端
- `public/index.html` - 添加历史链接
- `public/history.html` - 新增历史页面
- `public/history.js` - 新增页面逻辑
- `public/style.css` - 添加导航样式

### 文档
- `docs/HISTORY_FEATURE.md` - 完整功能说明

## 技术实现

### 扫描历史记录

```javascript
async function scanHistory() {
  // 1. 读取 output/ 目录
  const dateDirs = await readdir(output);
  
  // 2. 遍历日期目录（YYYYMMDD）
  for (const dateDir of dateDirs.sort().reverse()) {
    // 3. 读取任务目录
    const taskDirs = await readdir(datePath);
    
    // 4. 读取 report.json
    const content = await readFile(reportPath, 'utf8');
    const report = JSON.parse(content);
    
    // 5. 提取摘要
    history.push({
      id: report.id,
      startedAt: report.startedAt,
      state: report.state,
      channelCount: report.reports.length,
      // ...
    });
  }
  
  return history;
}
```

### 前端排序

```javascript
function sortHistory(column) {
  // 切换排序方向
  if (sortColumn === column) {
    sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
  }
  
  // 排序数据
  historyData.sort((a, b) => {
    let aVal = a[column];
    let bVal = b[column];
    
    // 日期特殊处理
    if (column === 'startedAt') {
      aVal = new Date(aVal).getTime();
      bVal = new Date(bVal).getTime();
    }
    
    return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
  });
  
  // 重新渲染
  renderHistory(historyData);
}
```

## 性能说明

### 扫描性能

- ✅ 只读取摘要信息（不返回完整报告）
- ✅ 损坏的文件自动跳过
- ✅ 按日期倒序扫描

**估算：**
- 100 个报告 ≈ ~20ms
- 1000 个报告 ≈ ~150ms

### 返回数据

每条记录 ~100-150 字节：
- 100 个记录 ≈ ~15KB
- 1000 个记录 ≈ ~150KB

## 注意事项

### 1. 报告安全

- ✅ 包含 API 端点信息
- ❌ 不包含 API Key
- ⚠️ 分享前检查敏感信息

### 2. 存储管理

报告会累积占用空间，定期清理：

```bash
# 删除 30 天前的报告
find output/ -type d -mtime +30 -exec rm -rf {} +

# 只保留最近 100 个报告
ls -t output/*/* | tail -n +101 | xargs rm -rf
```

### 3. 权限设置

- 报告目录：`700`（仅所有者）
- 报告文件：`600`（仅所有者）

## 快速验证

```bash
# 1. 启动服务
node app.mjs

# 2. 访问历史页面
http://localhost:3000/history

# 3. 测试 API
curl http://localhost:3000/api/history | jq '.history | length'

# 4. 下载报告
curl http://localhost:3000/api/runs/{taskId}/report -o report.json
```

## 未来优化

可能的改进：

1. **分页加载** - 大量记录时
2. **搜索过滤** - 按渠道名、状态筛选
3. **批量操作** - 批量下载、删除
4. **图表统计** - 可视化测试趋势
5. **导出 CSV** - 表格格式导出

## 总结

历史记录功能提供了：

✅ 完整的测试历史查看  
✅ 一键下载 JSON 报告  
✅ 灵活的排序和统计  
✅ 快速跳转到详情  
✅ 友好的用户界面  

现在你可以方便地管理和查看所有测试记录了！🎉

详细说明见：`docs/HISTORY_FEATURE.md`
