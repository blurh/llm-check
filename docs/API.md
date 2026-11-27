# API 参考

## Base URL

```
http://localhost:3000
```

## 端点

### POST /api/runs

启动测试任务。

**请求体：**

```json
{
  "channels": [
    {
      "id": "渠道 1",
      "provider": "claude",
      "model": "[REDACTED]",
      "apiKey": "sk-ant-...",
      "endpoint": "https://api.anthropic.com",
      "baseline": { "short": 21, "long": 198, "tools": 452 }
    }
  ],
  "selectedTests": ["connectivity", "streaming", "thinking", "tool_call"]
}
```

`endpoint` 仅填域名时自动补全路径。`baseline` 可选，用于 Token 基线对比。

**响应：** `202`

```json
{ "id": "20261127_xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" }
```

**错误：**

| 状态 | 说明 |
|------|------|
| `400` | 参数无效（渠道数、API Key、endpoint 格式等） |
| `429` | 已达并发任务上限 |

---

### GET /api/runs/:id

查询任务状态，实时返回当前进度。

**响应：** `200`

```json
{
  "id": "20261127_...",
  "state": "running",
  "startedAt": "2026-11-27T...",
  "updatedAt": "2026-11-27T...",
  "selectedTests": ["connectivity", "thinking"],
  "reports": [
    {
      "id": "渠道 1",
      "provider": "claude",
      "model": "[REDACTED]",
      "endpoint": "https://api.anthropic.com/v1/messages",
      "state": "running",
      "checks": {
        "connectivity": { "status": "pass", "detail": "342 ms · Hello!" }
      },
      "tokens": [],
      "exchanges": []
    }
  ]
}
```

任务完成后从内存移入文件，仍可通过此接口读取。

**任务状态：** `queued` → `running` → `complete` / `cancelled` / `error`；取消中间态为 `cancelling`。

---

### POST /api/runs/:id/cancel

取消运行中的任务。已取消的任务幂等返回成功。

**响应：** `200`

```json
{ "message": "正在取消任务" }
```

---

### GET /api/runs/:id/report

获取完整报告 JSON（已脱敏）。

**响应：** `200` — 完整任务 JSON，含所有渠道的 `checks`、`tokens`、`exchanges`。

---

### GET /api/history

扫描 `output/` 目录返回历史摘要列表。

**响应：** `200`

```json
{
  "history": [
    {
      "id": "20261127_...",
      "startedAt": "2026-11-27T...",
      "updatedAt": "2026-11-27T...",
      "state": "complete",
      "channelCount": 3,
      "channels": "渠道 1, 渠道 2, 渠道 3",
      "mode": "custom",
      "size": 48230
    }
  ]
}
```

---

### GET /api/config

返回前端所需的测试配置（测试用例列表和描述）。

---

### POST /api/probe-models

根据协议和 API Key 拉取可用模型列表。

**请求体：**

```json
{
  "provider": "claude",
  "apiKey": "sk-ant-...",
  "endpoint": "https://api.anthropic.com"
}
```

**响应：** `200`

```json
{ "models": ["[REDACTED]", "[REDACTED]", "..."] }
```

---

## 错误格式

所有错误返回 JSON：

```json
{ "error": "错误描述" }
```

## 轮询建议

前端以 1 秒间隔轮询 `GET /api/runs/:id`，任务终态（`complete` / `cancelled` / `error`）后停止。
