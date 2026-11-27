# 测试项说明

每个测试项的测试内容、判定规则和失败风险。

## 能力测试

### connectivity — 连通性

**测试内容：** 发送简单问候，检查是否返回 200 和有效文本。

**判定：** 有文本内容 → `pass`；HTTP 错误或无文本 → `fail`。

**失败影响：** 该渠道后续所有测试项自动跳过，渠道完全不可用。

---

### streaming — 流式输出

**测试内容：** 发送带 `stream: true` 的请求，统计 SSE 数据块数量和首块到达时间。

**判定：**
- 多个数据块且有文本 → `pass`，显示块数和首块耗时
- 仅 1 个块 → `inconclusive`（伪流式，一次性返回）
- 无数据块 → `fail`

**失败影响：** 伪流式导致长回复首字延迟数十秒，用户体验明显下降。

---

### image_vision — 图片理解

**测试内容：** 发送一张 16×16 红色背景白色十字 PNG（base64 内嵌），要求描述颜色。

**判定：** 回复包含 red 和 white/cross → `pass`；回复存在但未提及预期颜色 → `inconclusive`；请求失败 → `fail`。

**失败影响：** 不支持图片输入的渠道在处理含图消息时会报错或忽略图片，导致依赖视觉的功能静默失效。

---

### thinking — Extended Thinking

**测试内容：** 发送数学证明题，要求深度思考，检查响应是否包含 thinking 块或 thinking_tokens。

**判定：** 有 thinking 块或 thinking token 计数 → `pass`；无 → `inconclusive`。

**失败影响：** 代理可能剥离 thinking 块，导致依赖推理过程的功能静默异常。

---

### tool_call — 工具调用

**测试内容：** 提供 `get_weather` 和 `get_current_time` 两个工具，要求模型同时调用，检查调用记录和参数。

**判定：** 两个工具均调用且 city 参数含 Paris → `pass`；否则 → `fail`。

**失败影响：** Agent 和 RAG 类应用无法正常运转，模型可能回退为猜测而非实际调用工具。

---

### thinking_context — 多轮上下文

**测试内容：** 两轮对话，第一轮注入随机标记，第二轮检查模型是否能复述该标记。

**判定：** 第二轮正确复述标记且有推理信号 → `pass`；复述但无推理 → `inconclusive`；未复述 → `fail`。

**失败影响：** 多轮推理中间结果失效，模型无法正确延续之前的思维链。

---

### tampered_signature — 篡改签名检测

**测试内容：** 仅适用于 Claude。在 thinking + tool_use 场景下篡改 thinking 块的 `signature` 字段，预期后端拒绝。

**判定：** 对照请求成功，篡改后返回 400/422 且报文含签名相关错误 → `pass`；接受了篡改请求 → `fail`；无法完成对照 → `inconclusive`。

**失败影响：** 中间代理可篡改 thinking 内容而不被察觉，存在安全和数据完整性风险。

---

### cache_write — 缓存写入

**测试内容：** 发送带 `cache_control: ephemeral` 的长 system prompt，检查 `cache_creation_input_tokens > 0`。

**判定：** 写入计数 > 0 → `pass`；计数为 0 → `fail`；无计数字段 → `inconclusive`。

**失败影响：** 缓存写入失效导致每次重新计算长 system prompt，token 成本和延迟显著上升。

---

### cache_read_multiround — 缓存读取（多轮）

**测试内容：** 1 轮预热 + 5 轮续写，统计 `cache_read_input_tokens > 0` 的命中次数。

**判定：** 5/5 命中 → `pass`；部分命中且全部提供计数 → `fail`；部分轮次缺少计数 → `inconclusive`。

**失败影响：** 多轮对话 token 费用远高于预期，代理可能未透传缓存标记。

---

### message_id_consistency — Message ID 前缀一致性

**测试内容：** 仅适用于 Claude。收集多个响应的 ID，提取最后一个下划线前的前缀，检查是否一致。

**判定：** 所有前缀相同 → `pass`；前缀不同 → `fail`。

**失败影响：** ID 前缀不一致表明代理转发了多个上游节点的响应，或伪造了 ID，影响追踪和审计。

---

## Token 计数

三个样本发送固定提示，记录 `input_tokens`：

| 样本 | 场景 |
|------|------|
| `short` | 短文本（"Reply with the number 7."） |
| `long` | 长文本（约 1400 字符） |
| `tools` | 带工具定义的请求 |

### 基线对比（baseline）

在渠道配置的"Token 基准"里填入预期值，本次计数与预期一致 → `pass`，不一致 → `fail`，未填 → `not_configured`。

测试完成后可用"从上次结果填充"按钮自动写入。

### 多渠道共识（consensus）

需要 ≥3 个相同 `provider` 和 `model` 的渠道同时测试。多数（>50%）渠道计数一致即形成共识：

- `pass`：与共识值一致
- `fail`：与共识值不一致
- `no_majority`：无单一值超过半数
- `insufficient_channels`：渠道数不足 3 个
