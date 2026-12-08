# LLM Check

多供应商 LLM API 测试工具。测试 Claude、Gemini、OpenAI 等兼容接口的能力、安全性和 Token 计数一致性，用于识别中转代理是否透传完整功能。

## 快速开始

```bash
npm install
npm run dev    # 开发模式
npm start      # 生产模式（需先 npm run build）
```

打开 [http://localhost:3000](http://localhost:3000)。

## 功能

### 能力测试

| 测试项 | 说明 |
|--------|------|
| 连通性 | 基础 API 可达性 |
| 流式输出 | 是否为真流式（SSE），识别伪流式 |
| 图片理解 | 多模态视觉能力 |
| Thinking | Extended Thinking 是否生效 |
| 工具调用 | Function Calling 是否正确执行 |
| 多轮上下文 | Thinking 在多轮对话中是否保持 |
| 篡改签名检测 | 签名安全校验是否生效（Claude） |
| 缓存写入 | Prompt Cache 写入是否生效 |
| 缓存 TTL (5m/1h) | 区分 5 分钟和 1 小时 TTL 的缓存响应头透传（Claude、Kimi） |
| 缓存读取（多轮）| 多轮对话缓存命中率 |
| Message ID 一致性 | 响应 ID 前缀是否一致（Claude） |

连通性失败时，该渠道的后续测试项自动跳过。

### Token 计数

测试三种场景（短文本、长文本、工具调用）的 `input_tokens`：

- **基线对比**：填入预期值，单渠道即可判定
- **多渠道共识**：≥3 个相同协议和模型的渠道，多数一致则通过

### 渠道配置

- 一个渠道可选择多个模型，自动展开为独立测试目标
- Endpoint 仅填域名时自动补全路径（如 `https://proxy.example.com` → `https://proxy.example.com/v1/messages`）
- 点击"加载"从 API 拉取可用模型列表
- 配置自动保存到 `localStorage`，API Key 保存到 `sessionStorage`（标签页关闭即清除）

**支持的 API：**
- **Claude**: 官方 API 和兼容代理
- **Gemini**: Google AI Studio 和 Vertex AI
- **OpenAI**: Responses API（o1/o3 系列）和 Chat Completions API（GPT 系列）
- **OpenAI 兼容接口**（`openai-chat` 协议）：Kimi (Moonshot)、DeepSeek、智谱 GLM 等
  - Kimi 配置示例：协议选 `OpenAI Chat (兼容接口)`，Endpoint 填 `https://api.moonshot.ai`，模型填 `kimi-k3.1-pro`

### 报告

- 实时轮询进度，测试中展示已完成项
- 支持取消，取消后当前测试项立即标记跳过
- 报告保存到 `output/<日期>/<任务 ID>/report.json`，API Key 自动脱敏
- 导出格式：JSON（可导入）、CSV、Markdown、HTML
- 支持导入 JSON 报告文件重新查看

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `MAX_CONCURRENT_TASKS` | `10` | 同时运行的任务数上限 |
| `MAX_CONCURRENT_CHANNELS` | `10` | 单任务内并发测试的渠道数 |
| `LLM_CHECK_OUTPUT` | `output` | 报告输出目录 |
| `DEBUG_REQUESTS` | — | 设为 `1` 开启请求/响应调试日志 |

## 诊断工具

```bash
# 测试 API Key 和 Endpoint 是否可用
node tools/test-claude-auth.mjs <key> <endpoint> [model]

# 完整功能测试（命令行）
node tools/test-all-features.mjs <key> <endpoint> <model>

# Thinking 诊断
node tools/diagnose-thinking.mjs <key> <endpoint> <model>

# Kimi (Moonshot) 兼容性测试
node tools/test-kimi.mjs <key> [endpoint] [model]

# Endpoint 自动补全逻辑测试
node tools/test-endpoint-logic.mjs
```

## 项目结构

```
src/
  app/
    api/
      config/          # 返回测试配置
      runs/            # 任务创建、状态查询、取消、报告下载
      history/         # 历史记录列表
      probe-models/    # 从 API 拉取模型列表
    page.tsx           # 主页
    history/page.tsx   # 历史页
  components/
    HomeClient.tsx     # 主页客户端组件
    HistoryClient.tsx  # 历史页客户端组件
    ChannelConfig.tsx  # 渠道配置表单
    TestSelection.tsx  # 测试项勾选
    ResultTable.tsx    # 测试结果表格
  lib/
    checks.mjs         # 测试用例实现
    providers.mjs      # Claude / Gemini / OpenAI 适配器
    runner.ts          # 任务执行与并发控制
    state.ts           # 全局任务状态
    export.ts          # 导出格式（JSON/CSV/Markdown/HTML）
    api.ts             # 前端 API 客户端
  config/
    protocols.ts       # 协议与模型预设
output/                # 测试报告（自动生成）
tools/                 # 命令行诊断工具
docs/                  # 详细文档
```

## 文档

- [API 参考](docs/API.md)
- [测试项说明](docs/TESTS.md)
- [故障排查](docs/TROUBLESHOOTING.md)
- [Token 基线配置](docs/TOKEN_BASELINE.md)
