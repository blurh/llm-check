# 功能完成：历史记录与报告下载 ✅

## 新增功能

新增了 **历史记录页面** 和 **报告下载** 功能，可以查看所有测试记录、下载报告和统计分析。

---

## 快速使用

### 1. 查看历史记录

**访问历史页面：**
- 首页右上角点击 **"查看历史 →"**
- 或直接访问 `http://localhost:3000/history`

**页面功能：**
- 📋 显示所有测试记录
- 📊 统计：总计/已完成/已取消
- ↕️ 点击列标题排序
- 🔽 点击"下载"获取报告
- 🔗 点击时间跳转到详情

### 2. 下载报告

**方法 1 - 页面下载：**
```
历史页面 → 点击"下载"按钮 → 获得 JSON 文件
```

**方法 2 - API 下载：**
```bash
curl http://localhost:3000/api/runs/{taskId}/report -o report.json
```

**方法 3 - 批量下载：**
```bash
for id in $(curl -s http://localhost:3000/api/history | jq -r '.history[].id'); do
  curl -s "http://localhost:3000/api/runs/$id/report" > "report-$id.json"
done
```

---

## 界面展示

### 历史记录页面

```
┌─────────────────────────────────────────────────────────┐
│ LLM Check · 测试历史                                      │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  测试记录            总计: 17  已完成: 15  已取消: 2      │
│                                     [刷新] [← 返回首页]   │
│                                                         │
│  ┌───────────────────────────────────────────────────┐ │
│  │ 开始时间↓ │ 状态   │ 模式   │ 渠道数 │ 大小  │ 操作│ │
│  ├───────────────────────────────────────────────────┤ │
│  │ 2026-11-25│ 已完成 │ 自定义 │   1   │ 277KB│[下载]│ │
│  │  11:55:08 │        │        │       │      │     │ │
│  ├───────────────────────────────────────────────────┤ │
│  │ 2026-11-25│ 已取消 │ 完整  │  20   │ 150KB│[下载]│ │
│  │  11:49:23 │        │        │       │      │     │ │
│  └───────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

### 首页新增导航

```
┌─────────────────────────────────────────┐
│ [LLM Check]  供应商测试台  [查看历史 →] │
└─────────────────────────────────────────┘
```

---

## API 接口

### 获取历史记录

```
GET /api/history
```

**响应：**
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

返回完整 JSON 报告。

---

## 核心功能

### 1. 历史记录列表 📋

| 列名 | 说明 | 可排序 |
|------|------|--------|
| 开始时间 | 任务开始时间（可点击） | ✅ |
| 状态 | complete/cancelled/error | ✅ |
| 测试模式 | 完整/Token/连通性/自定义 | ✅ |
| 渠道数 | 测试的渠道数量 | ✅ |
| 渠道列表 | 渠道名称 | ❌ |
| 报告大小 | JSON 文件大小 | ✅ |
| 操作 | 下载按钮 | ❌ |

### 2. 统计信息 📊

页面顶部显示：
- **总计**: 所有记录数 (17)
- **已完成**: 完成的任务 (15)
- **已取消**: 取消的任务 (2)

### 3. 排序功能 ↕️

点击列标题排序：
- 再次点击切换升序/降序
- 默认按时间降序（最新在前）

### 4. 快速跳转 🔗

- 点击**开始时间** → 跳转到首页详情
- 点击**返回首页** → 回到测试页面

### 5. 刷新按钮 🔄

点击**刷新**重新加载历史记录。

---

## 文件变更

### 服务端（app.mjs）

**新增导入：**
```javascript
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
```

**新增函数：**
```javascript
async function scanHistory() {
  // 扫描 output/ 目录
  // 读取所有 report.json
  // 提取摘要信息
  return history;
}
```

**新增路由：**
```javascript
// 静态文件
['/history', ['history.html', 'text/html']],
['/history.js', ['history.js', 'text/javascript']],

// API 端点
if (req.method === 'GET' && path === '/api/history') {
  const history = await scanHistory();
  return send(res, 200, { history });
}
```

### 前端

**新增文件：**
- `public/history.html` - 历史记录页面
- `public/history.js` - 页面逻辑和交互

**修改文件：**
- `public/index.html` - 添加导航链接
- `public/style.css` - 添加导航和页面样式

### 文档

**新增文档：**
- `docs/HISTORY_FEATURE.md` - 完整功能说明
- `HISTORY_FEATURE_UPDATE.md` - 快速上手指南

**更新文档：**
- `docs/README.md` - 添加历史功能索引

---

## 使用场景

### 场景 1：对比测试

```
1. 配置 A → 运行测试
2. 配置 B → 运行测试
3. 访问历史页面
4. 下载两份报告
5. 对比差异
```

### 场景 2：定期检查

```
1. 每周运行测试
2. 查看历史趋势
3. 按时间排序观察变化
```

### 场景 3：团队分享

```
1. 完成测试
2. 下载 JSON 报告
3. 分享给团队成员
4. 成员可重新导入查看
```

### 场景 4：问题排查

```
1. 测试失败
2. 查看历史记录
3. 对比之前成功的配置
4. 找出问题
```

---

## 技术细节

### 扫描机制

```javascript
// 1. 读取日期目录（YYYYMMDD）
const dateDirs = await readdir(output);

// 2. 按日期倒序
dateDirs.sort().reverse();

// 3. 遍历任务目录
for (const taskDir of taskDirs) {
  // 4. 读取 report.json
  const report = JSON.parse(content);
  
  // 5. 提取摘要
  history.push({
    id: report.id,
    startedAt: report.startedAt,
    state: report.state,
    channelCount: report.reports.length,
    size: stats.size,
  });
}
```

### 前端排序

```javascript
function sortHistory(column) {
  // 切换方向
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
    
    return sortDirection === 'asc' ? (aVal < bVal ? -1 : 1) : (aVal > bVal ? -1 : 1);
  });
  
  // 重新渲染
  renderHistory(historyData);
}
```

---

## 性能说明

### 扫描性能

- 只读取摘要信息
- 损坏文件自动跳过
- 按日期倒序（最新优先）

**估算：**
- 100 个报告 ≈ 20ms
- 1000 个报告 ≈ 150ms

### 数据量

每条记录 ~100-150 字节：
- 100 条 ≈ 15KB
- 1000 条 ≈ 150KB

---

## 注意事项

### 1. 报告安全

- ✅ 包含 API 端点
- ❌ 不包含 API Key
- ⚠️ 分享前检查敏感信息

### 2. 存储管理

定期清理旧报告：

```bash
# 删除 30 天前
find output/ -type d -mtime +30 -exec rm -rf {} +

# 只保留最近 100 个
ls -t output/*/* | tail -n +101 | xargs rm -rf
```

### 3. 文件权限

- 报告目录：`700`
- 报告文件：`600`

---

## 验证步骤

```bash
# 1. 启动服务
node app.mjs

# 2. 访问历史页面
# http://localhost:3000/history

# 3. 测试 API
curl http://localhost:3000/api/history | jq '.history | length'
# 输出: 17

# 4. 下载报告
curl http://localhost:3000/api/runs/{taskId}/report -o report.json

# 5. 验证功能
# - 点击列标题排序
# - 点击下载按钮
# - 点击时间跳转详情
# - 点击刷新重新加载
```

---

## 向后兼容

✅ 完全兼容：
- 新增功能，不影响现有流程
- 现有页面无变化（只添加导航）
- API 端点新增，不影响旧接口

---

## 未来优化

可能的改进方向：

1. **分页加载** - 记录过多时
2. **搜索过滤** - 按渠道、状态筛选
3. **批量操作** - 批量下载/删除
4. **图表统计** - 可视化测试趋势
5. **导出 CSV** - 表格格式

---

## 总结

历史记录功能提供了：

✅ **完整的历史** - 查看所有测试记录  
✅ **一键下载** - 获取 JSON 报告  
✅ **灵活排序** - 按任意列排序  
✅ **实时统计** - 总计/完成/取消数  
✅ **快速跳转** - 链接到详情页面  
✅ **友好界面** - 清晰的设计和交互  

现在你可以方便地管理和查看所有测试历史了！🎉

---

## 文档导航

- **快速上手**: `HISTORY_FEATURE_UPDATE.md` ⭐
- **完整说明**: `docs/HISTORY_FEATURE.md`
- **文档索引**: `docs/README.md`
