# API Reference

HTTP API endpoints for LLM Check.

## Base URL

```
http://localhost:3000
```

Default port is 3000. Configure with `PORT` environment variable.

## Authentication

No authentication required. API is protected by host validation (localhost/127.0.0.1 by default).

Add allowed hosts via `ALLOWED_HOSTS` environment variable:

```bash
ALLOWED_HOSTS=192.168.1.100:3000,myserver.local:3000 node app.mjs
```

## Endpoints

### Test Execution

#### Start Test

```
POST /api/run
Content-Type: application/json
```

**Request Body:**

```json
{
  "channels": [
    {
      "id": "channel-1",
      "protocol": "claude",
      "model": "claude-3-5-sonnet-20241022",
      "url": "https://api.anthropic.com/v1/messages",
      "key": "sk-ant-...",
      "comparisonModel": ""
    }
  ],
  "selectedTests": [
    "basic_response",
    "thinking",
    "tool_call",
    "thinking_context",
    "tampered_signature",
    "cache_write",
    "cache_read_multiround",
    "message_id_consistency"
  ],
  "config": {
    "timeout": 120,
    "thinkingConfig": {
      "claude": {
        "enabled": true,
        "budget_tokens": 10000
      }
    },
    "tokenBaseline": {
      "claude": {
        "messages/long": 198,
        "messages/short": 21,
        "messages/tools": 452
      }
    }
  }
}
```

**Response:**

```json
{
  "id": "20241125_a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "status": "queued"
}
```

**Status Codes:**

- `200` - Test started successfully
- `400` - Invalid request (missing required fields, invalid values)
- `429` - Too many concurrent tasks (queue full)
- `500` - Server error

#### Cancel Test

```
POST /api/cancel
Content-Type: application/json
```

**Request Body:**

```json
{
  "id": "20241125_a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**Response:**

```json
{
  "status": "cancelling"
}
```

**Status Codes:**

- `200` - Cancellation initiated
- `400` - Invalid task ID
- `404` - Task not found
- `409` - Task already cancelled or completed

#### Get Task Status

```
GET /api/runs/:id
```

**Response:**

```json
{
  "id": "20241125_a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "state": "running",
  "startedAt": "2024-11-25T12:00:00.000Z",
  "updatedAt": "2024-11-25T12:01:30.000Z",
  "progress": {
    "completed": 2,
    "total": 5
  }
}
```

**Task States:**

- `queued` - Waiting to start
- `running` - Currently executing
- `complete` - Finished successfully
- `cancelling` - Cancellation in progress
- `cancelled` - Cancelled by user
- `error` - Failed with error

**Status Codes:**

- `200` - Success
- `400` - Invalid task ID format
- `404` - Task not found

### History & Reports

#### List History

```
GET /api/history
```

**Response:**

```json
{
  "history": [
    {
      "id": "20241125_a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "startedAt": "2024-11-25T12:00:00.000Z",
      "updatedAt": "2024-11-25T12:05:30.000Z",
      "state": "complete",
      "channelCount": 5,
      "channels": "claude-1, claude-2, gemini-1, openai-1, bedrock-1",
      "mode": "full",
      "size": 283985
    }
  ]
}
```

**Fields:**

- `id` - Task ID (YYYYMMDD_uuid format)
- `startedAt` - ISO8601 timestamp
- `updatedAt` - Last update timestamp
- `state` - Task state (complete, cancelled, error)
- `channelCount` - Number of channels tested
- `channels` - Comma-separated channel names
- `mode` - Test mode (full, tokens, connectivity, custom)
- `size` - Report file size in bytes

**Status Codes:**

- `200` - Success
- `500` - Server error (e.g., cannot read output directory)

#### Download Report

```
GET /api/runs/:id/report
```

**Response:**

Full JSON report (Content-Type: application/json)

```json
{
  "id": "20241125_a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "startedAt": "2024-11-25T12:00:00.000Z",
  "updatedAt": "2024-11-25T12:05:30.000Z",
  "state": "complete",
  "mode": "full",
  "selectedTests": ["basic_response", "thinking", "tool_call"],
  "reports": [
    {
      "id": "claude-1",
      "provider": "claude",
      "model": "claude-3-5-sonnet-20241022",
      "url": "https://api.anthropic.com/v1/messages",
      "state": "complete",
      "checks": {
        "basic_response": {
          "status": "pass",
          "detail": "Response OK (3.2s)",
          "data": {...}
        }
      },
      "tokens": [...]
    }
  ]
}
```

**Status Codes:**

- `200` - Success
- `400` - Invalid task ID format
- `404` - Report not found
- `500` - Server error (e.g., cannot read report file)

### Static Pages

#### Home Page

```
GET /
```

Main testing interface.

#### History Page

```
GET /history
```

Test history and report downloads.

## Error Responses

All API errors return JSON with an `error` field:

```json
{
  "error": "Error message description"
}
```

**Common Errors:**

| Status | Error | Meaning |
|--------|-------|---------|
| 400 | "任务 ID 无效" | Invalid task ID format |
| 400 | "渠道配置缺失" | Missing channel configuration |
| 400 | "未选择测试" | No tests selected |
| 404 | "任务未找到" | Task not found in queue |
| 404 | "报告未找到" | Report file not found |
| 409 | "任务已完成" | Cannot cancel completed task |
| 429 | "任务队列已满" | Too many concurrent tasks |
| 500 | "内部错误: ..." | Server error |

## Rate Limiting

No explicit rate limiting, but concurrent tasks are limited by `MAX_CONCURRENT_TASKS` environment variable (default: 1).

When queue is full, POST /api/run returns 429.

## CORS

No CORS headers. API is designed for same-origin requests only.

## WebSocket / SSE

Not implemented. Use polling on `/api/runs/:id` for status updates.

**Recommended polling interval:** 1-2 seconds during test execution.

## Examples

### Start Test (curl)

```bash
curl -X POST http://localhost:3000/api/run \
  -H "Content-Type: application/json" \
  -d '{
    "channels": [{
      "id": "test-channel",
      "protocol": "claude",
      "model": "claude-3-5-sonnet-20241022",
      "url": "",
      "key": "sk-ant-your-key-here"
    }],
    "selectedTests": ["basic_response", "thinking"],
    "config": {"timeout": 120}
  }'
```

### Check Status (curl)

```bash
curl http://localhost:3000/api/runs/20241125_a1b2c3d4-e5f6-7890-abcd-ef1234567890
```

### Download Report (curl)

```bash
curl http://localhost:3000/api/runs/20241125_a1b2c3d4-e5f6-7890-abcd-ef1234567890/report \
  -o report.json
```

### List History (curl)

```bash
curl http://localhost:3000/api/history | jq '.history | length'
```

### Cancel Test (curl)

```bash
curl -X POST http://localhost:3000/api/cancel \
  -H "Content-Type: application/json" \
  -d '{"id": "20241125_a1b2c3d4-e5f6-7890-abcd-ef1234567890"}'
```

## JavaScript Client Example

```javascript
// Start test
async function startTest(config) {
  const response = await fetch('/api/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config)
  });
  
  if (!response.ok) {
    const { error } = await response.json();
    throw new Error(error);
  }
  
  return await response.json(); // { id, status }
}

// Poll status
async function pollStatus(id) {
  const response = await fetch(`/api/runs/${id}`);
  const data = await response.json();
  
  if (data.state === 'complete' || data.state === 'cancelled' || data.state === 'error') {
    return data; // Done
  }
  
  // Continue polling
  await new Promise(resolve => setTimeout(resolve, 1000));
  return pollStatus(id);
}

// Download report
async function downloadReport(id) {
  const response = await fetch(`/api/runs/${id}/report`);
  return await response.json();
}

// Usage
const { id } = await startTest({ channels, selectedTests, config });
await pollStatus(id);
const report = await downloadReport(id);
console.log(report);
```

---

**API Version**: 1.0  
**Last Updated**: 2024-11-25
