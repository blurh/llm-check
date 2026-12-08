# 故障排查

## 快速诊断

```bash
# 测试 API Key 和 Endpoint 是否可用
node tools/test-claude-auth.mjs <key> <endpoint> [model]

# 完整功能测试（命令行）
node tools/test-all-features.mjs <key> <endpoint> <model>

# Thinking 诊断
node tools/diagnose-thinking.mjs <key> <endpoint> <model>

# Endpoint 自动补全逻辑测试
node tools/test-endpoint-logic.mjs
```

---

## 常见问题

### 403 Forbidden

**原因：**
- API Key 无效或已过期
- Key 没有访问该模型的权限
- 代理要求不同的认证格式

**排查：**

```bash
node tools/test-claude-auth.mjs YOUR_KEY YOUR_ENDPOINT
```

开启详细日志查看完整请求/响应：

```bash
DEBUG_REQUESTS=1 npm start
```

用空 Endpoint（官方地址）测试，若通过则说明代理有问题。

---

### Thinking 显示"无法判定"

**原因：**
- 代理剥离了 thinking 块
- 模型不支持 Extended Thinking
- 响应格式与所选协议不符

**排查：**

```bash
node tools/diagnose-thinking.mjs YOUR_KEY YOUR_ENDPOINT YOUR_MODEL
```

Extended Thinking 仅在 Claude Sonnet 4+ / Opus 系列可用。若官方 Endpoint 能通过，说明代理剥离了 thinking 块。

---

### 流式输出显示"伪流式"

**原因：** 代理收到完整响应后再一次性返回，未逐块转发 SSE。

**影响：** 长回复首字延迟数十秒。

**排查：** 用官方 Endpoint 对比，官方通过则为代理问题。

---

### 缓存测试失败或"无法判定"

**原因：**
- 模型不支持 Prompt Caching
- 代理未透传 `cache_control` 参数
- API 账号未开启缓存功能

**支持情况：**
- Claude：Sonnet 3.5+、Haiku 3.5+、Opus 系列
- Gemini：部分模型支持隐式缓存
- OpenAI：部分模型支持，需账号开启

---

### Token 计数"未配置"

未填写 Token 基线，系统只记录原始计数，不判定。

**解决：** 测试完成后在渠道配置"Token 基准"面板点击"从上次结果填充"，下次测试即可对比。详见 [TOKEN_BASELINE.md](TOKEN_BASELINE.md)。

---

### Token 共识"渠道不足"

共识需要 ≥3 个相同协议和模型的渠道同时测试。当前渠道数不足，无法计算共识。

---

### 无法启动新测试（429）

已达 `MAX_CONCURRENT_TASKS` 上限（默认 10）。

**解决：**
- 等待当前测试完成
- 在历史页取消卡住的任务
- 提高上限：`MAX_CONCURRENT_TASKS=20 npm start`

---

### 历史页下载报告 404

报告文件不存在（任务被取消、出错，或文件被删除）。

```bash
ls output/YYYYMMDD/YYYYMMDD_uuid/report.json
```

只有 `state: complete` 的任务会保存完整报告。

---

### 页面刷新后 API Key 丢失

API Key 存在 `sessionStorage`，标签页关闭后自动清除（安全设计）。

渠道的其他配置（名称、协议、模型、Endpoint）存在 `localStorage`，刷新后自动恢复。

---

### 端口已被占用

```bash
# 查找占用进程
lsof -i :3000

# 杀掉进程
kill -9 <PID>

# 或换端口
PORT=8080 npm start
```

---

## 调试模式

```bash
DEBUG_REQUESTS=1 npm start
```

输出每次请求的 URL、Headers、请求体（前 500 字符）和响应体（前 300 字符）。

**注意：** 可能在日志中暴露 API Key，仅在调试时使用。

---

## 已知限制

- Token 共识只能检测 tokenizer 差异，同族模型（共享 tokenizer）的替换需结合能力测试判断
- 缓存计数来自 API 响应的 `usage` 字段，实际账单以供应商后台为准
- Gemini 缓存为隐式，依赖供应商返回 `cachedContentTokenCount`
- 高并发下可能触发 API 速率限制，根据账号配额调整 `MAX_CONCURRENT_CHANNELS`
