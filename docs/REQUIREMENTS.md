# Requirements Specification

## Project Overview

LLM Check 是一个多供应商 LLM 测试工具，用于验证 Claude、Gemini 和 OpenAI API 端点的功能、安全性和 Token 计数一致性。

## 核心需求

### 1. 多渠道并行测试

- 支持同时配置多个测试渠道
- 每个渠道独立配置：名称、协议、模型 ID、API Key、端点（可选）
- 支持三种协议：Claude (Anthropic Messages API)、Gemini、OpenAI
- 测试任务可并行执行多个渠道

### 2. 能力测试套件

#### 2.1 基础能力

**联通性测试 (connectivity)**
- 验证 API 基础连通性
- 确认模型能正常响应简单请求

**Thinking 模式 (thinking)**
- 验证 extended thinking 能力
- 检查响应中是否包含 thinking 块
- 记录 thinking_tokens（如果可用）

**工具调用 (tool_call)**
- 验证 function calling 能力
- 测试是否正确调用 `get_weather` 和 `get_current_time`
- 检查 stop_reason 是否为 `tool_use`

**多轮上下文 (thinking_context)**
- 验证 extended thinking 在多轮对话中的上下文保持
- 两轮对话测试，检查第二轮是否感知第一轮内容

#### 2.2 安全检查

**篡改签名检测 (tampered_signature)**
- 目标：验证 thinking 签名安全校验
- 场景：assistant 消息包含 thinking + tool_use，在 tool_result 续写时篡改 signature
- 预期：后端应拒绝请求

**Message ID 一致性 (message_id_consistency)**
- 验证响应顶层 `id` 的前缀是否一致
- 比较规则：提取最后一个下划线之前的前缀
- 适用于 Claude Messages API

#### 2.3 缓存功能

**缓存写入 (cache_write)**
- 发送带 `cache_control` 的长 system prompt
- 检查 `cache_creation_input_tokens > 0`
- 验证 usage 无双重收费

**缓存读取 - 多轮续写 (cache_read_multiround)**
- 执行 1 轮预热 + 5 轮缓存读取
- 统计第 2-6 轮的缓存命中次数
- 记录每轮的 cache_read_input_tokens

### 3. Token 共识测试

#### 3.1 基本规则

- 需要至少 3 个有效渠道
- 相同计数超过半数才形成共识
- 对比模型名称可将同一协议下实际对应同一个模型的渠道合并比较

#### 3.2 测试样本

**messages/long**
- 长消息的 input_tokens 计数
- 期望值需配置基线

**messages/short**
- 短消息的 input_tokens 计数
- 期望值需配置基线

**messages/tools**
- 带工具定义的 input_tokens 计数
- 期望值需配置基线

#### 3.3 判定结果

| 状态 | 说明 |
|------|------|
| `pass` | 与共识值一致，或通过基线验证 |
| `fail` | 与共识值不一致 |
| `insufficient_channels` | 渠道不足（<3），无法形成共识 |
| `no_majority` | 无单一值占多数 |
| `not_configured` | 该协议未配置测试 |
| `unsupported` | 协议不支持此测试 |

### 4. API 端点智能补全

**补全规则：**

1. **留空** → 使用官方默认地址
   - Claude: `https://api.anthropic.com/v1/messages`
   - OpenAI: `https://api.openai.com/v1/chat/completions`
   - Gemini: `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`

2. **只填域名** → 自动添加协议对应的路径
   - 输入：`https://api.example.com`
   - Claude 输出：`https://api.example.com/v1/messages`

3. **填完整路径** → 使用指定路径
   - 输入：`https://api.example.com/custom/path`
   - 输出：`https://api.example.com/custom/path`

**特殊规则：**
- Gemini URL 可使用 `{model}` 占位符，运行时替换为实际模型 ID

### 5. 高级配置

#### 5.1 请求配置

- **超时时间** - API 调用超时（秒）
- **Thinking 配置** - 按协议启用/禁用，设置 budget
- **测试开关** - 单独启用/禁用特定检查

#### 5.2 Token 基线

- 为每个协议配置 Token 预期值
- 用于基线验证模式（单渠道也可判定）

#### 5.3 对比模型

- 合并同一协议下实际对应同一模型的渠道
- 用于更准确的共识判定

### 6. 测试报告

#### 6.1 报告内容

```json
{
  "id": "YYYYMMDD_<uuid>",
  "startedAt": "ISO8601",
  "updatedAt": "ISO8601",
  "state": "complete|cancelled|error",
  "mode": "full|tokens|connectivity|custom",
  "selectedTests": ["test1", "test2"],
  "reports": [
    {
      "id": "channel-name",
      "provider": "claude|gemini|openai",
      "model": "model-id",
      "state": "complete|cancelled|error",
      "checks": {
        "connectivity": {
          "status": "pass|fail|unsupported|inconclusive",
          "detail": "..."
        }
      },
      "tokens": [...]
    }
  ]
}
```

#### 6.2 报告输出

- 保存到 `output/<日期>/<任务 ID>/report.json`
- API Key 自动脱敏（`sk-xxx...xxx`）
- 包含完整 I/O 数据、耗时、Token 统计

#### 6.3 历史记录

- 扫描 `output/` 目录获取所有历史报告
- 提取摘要信息：ID、时间、状态、渠道数、大小
- 支持按列排序
- 提供下载按钮

### 7. 并发控制

#### 7.1 任务并发

- **环境变量**: `MAX_CONCURRENT_TASKS`
- **默认值**: 1（串行执行）
- **范围**: 1-100
- **说明**: 控制同时运行的测试任务数

#### 7.2 渠道并发

- **环境变量**: `MAX_CONCURRENT_CHANNELS`
- **默认值**: 3
- **范围**: 1-50
- **说明**: 控制单个任务内同时测试的渠道数

#### 7.3 推荐配置

| 场景 | TASKS | CHANNELS | 说明 |
|------|-------|----------|------|
| 个人使用 | 1 | 3 | 默认，串行任务 |
| 团队使用 | 5 | 5 | 多用户并发 |
| 高性能 | 10 | 10 | 快速完成大量测试 |

### 8. 任务取消

- 运行中的任务可通过 UI 按钮取消
- 状态流转：`running` → `cancelling` → `cancelled`
- 保存部分完成的结果
- 取消操作不可撤销

### 9. 前端需求

#### 9.1 主页面

**左栏（配置区）：**
- 渠道列表（可添加/删除/排序）
- 测试用例勾选
- Token 样本勾选
- 高级设置折叠面板

**右栏（结果区）：**
- 测试进度条
- 实时结果展示
- 能力测试总览表格
- Token 共识结果表格
- 下载报告按钮
- 取消任务按钮（运行中显示）

#### 9.2 历史页面

**功能：**
- 历史记录列表（表格）
- 统计信息（总计/已完成/已取消）
- 列排序（时间/状态/模式/渠道数/大小）
- 下载按钮（每条记录）
- 刷新按钮
- 返回首页链接

**交互：**
- 点击时间 → 跳转到首页详情
- 点击列标题 → 排序（升序/降序）
- 点击下载 → 获取 JSON 报告

### 10. API 端点

#### 10.1 测试执行

```
POST /api/run
Body: {
  channels: [...],
  selectedTests: [...],
  config: {...}
}
Response: { id, status }
```

```
POST /api/cancel
Body: { id }
Response: { status }
```

```
GET /api/runs/:id
Response: { id, state, ... }
```

#### 10.2 历史与报告

```
GET /api/history
Response: {
  history: [
    {
      id, startedAt, updatedAt,
      state, channelCount, channels,
      mode, size
    }
  ]
}
```

```
GET /api/runs/:id/report
Response: <完整 JSON 报告>
```

### 11. 安全性需求

#### 11.1 API Key 保护

- Key 随任务提交，不持久化存储
- 仅在测试执行期间使用
- 报告中自动脱敏（`sk-xxx...xxx`）

#### 11.2 访问控制

- 默认只允许 localhost 和 127.0.0.1 访问
- 通过 `ALLOWED_HOSTS` 环境变量添加额外允许的地址
- Host 头验证防止 DNS rebinding

#### 11.3 文件权限

- 报告目录权限：`700`（仅所有者）
- 报告文件权限：`600`（仅所有者）

### 12. 命令行工具

提供诊断工具集：

```bash
# 基础认证测试
node tools/test-claude-auth.mjs <key> <endpoint> [model]

# 完整功能测试
node tools/test-all-features.mjs <key> <endpoint> <model>

# Thinking 诊断
node tools/diagnose-thinking.mjs <key> <endpoint> <model>

# 端点逻辑测试
node tools/test-endpoint-logic.mjs
```

### 13. 输出示例

#### 13.1 测试结果总览

```
测试结果总览
模型                   | 联通性 | Thinking | 工具调用 | 多轮上下文 | 篡改签名 | 缓存写入 | 缓存读取 | Message ID
default-claude opus-5  | OK     | OK       | OK       | OK         | OK       | OK       | 命中5/5  | OK
```

#### 13.2 Token 共识结果

```
messages/long — pass (指标=input_tokens, 共识=198, 期望=198, 基线=baseline_pass, voter=5)
渠道                 | input_tokens | thinking_tokens | status | 共识判定 | 基线判定
default-claude       | 198          | 0               | 200    | pass     | pass
proxy-claude         | 198          | 0               | 200    | pass     | pass
bedrock-claude       | 198          | 0               | 200    | pass     | pass
```

### 14. 技术要求

- **运行环境**: Node.js 22+
- **依赖**: 仅标准库，无需 npm install
- **架构**: 单文件服务端 + 原生 JS 前端
- **数据存储**: 文件系统（JSON）
- **并发模型**: Promise-based 异步

### 15. 非功能需求

#### 15.1 性能

- 支持 100+ 历史记录的快速扫描（<200ms）
- 10 个渠道并发测试不阻塞 UI
- 大报告（>1MB）下载无需等待

#### 15.2 可用性

- 清晰的错误提示
- 实时进度反馈
- 友好的 UI 交互
- 移动端响应式布局

#### 15.3 可维护性

- 代码模块化（lib/checks.mjs, lib/providers.mjs）
- 完善的文档
- 命令行工具辅助调试

## 实现优先级

### P0（核心功能）

✅ 渠道配置与管理  
✅ 能力测试套件  
✅ Token 共识验证  
✅ 报告生成与保存  
✅ 端点智能补全  

### P1（重要功能）

✅ 历史记录查看  
✅ 报告下载  
✅ 任务取消  
✅ 并发控制  
✅ 命令行工具  

### P2（优化功能）

⬜ 历史记录分页  
⬜ 高级过滤搜索  
⬜ 批量操作  
⬜ 图表统计  
⬜ 导出 CSV  

## 交付物

1. ✅ 可运行的服务端程序（app.mjs）
2. ✅ 完整的前端界面（public/）
3. ✅ 测试工具集（tools/）
4. ✅ 文档（docs/）
5. ✅ 示例报告（output/）

## 验收标准

1. 能同时测试多个 Claude/Gemini/OpenAI 渠道
2. 所有能力测试正确执行并判定结果
3. Token 共识算法准确运作
4. 报告正确保存和脱敏
5. 历史记录准确展示
6. 任务可正常取消
7. 并发控制有效工作
8. 命令行工具可用于诊断
9. 文档完整清晰

## 已知限制

1. 共识检测只能抓「换 tokenizer 的以假乱真」，抓不到「同族换标」（同族共享 tokenizer）
2. 后者需配合能力测试（reasoning / tool 签名）一起判断
3. Gemini 当前检查隐式缓存读取
4. OpenAI 缓存写入要有上游计数才能判定
5. 缓存结果来自 API usage，实际扣费需账单核对

## 附录：测试用例详情

### A. 联通性测试

**prompt**: "你好，请做个自我介绍"  
**验证**: 响应状态 200，content 非空

### B. Thinking 测试

**prompt**: "为什么天空是蓝色的？请详细思考后回答"  
**验证**: thinking 块存在，thinking_tokens > 0（如果可用）

### C. 工具调用测试

**prompt**: "北京现在几点？天气怎么样？"  
**tools**: `get_weather`, `get_current_time`  
**验证**: stop_reason = tool_use，调用了两个工具

### D. 多轮上下文测试

**第一轮**: "8×8 国际象棋棋盘，左上角是黑色，每个格子涂黑或白，相邻格子颜色不同。请问左上角与右下角是否同色？"  
**第二轮**: "如果我把左上角的格子涂成白色，右下角会变成什么颜色？"  
**验证**: 第二轮响应感知第一轮的 thinking 内容

### E. 篡改签名测试

**第一轮**: 触发 thinking + tool_use  
**第二轮**: 篡改 signature + tool_result 续写  
**验证**: 后端拒绝请求（4xx 错误）

### F. 缓存测试

**写入**: 5000+ tokens 的 system prompt + cache_control  
**读取**: 1 轮预热 + 5 轮续写，统计 cache_read_input_tokens

---

**文档版本**: 1.0  
**最后更新**: 2024-11-25
