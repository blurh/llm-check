# 需求规格

## 项目概述

LLM Check 是一个多供应商 LLM 测试工具，用于验证 Claude、Gemini、OpenAI 兼容接口的能力、安全性和 Token 计数一致性，主要面向需要评估中转代理可靠性的场景。

## 技术栈

- **框架**：Next.js App Router（前后端一体）
- **UI**：React + Ant Design
- **运行环境**：Node.js 22+
- **存储**：文件系统（`output/` 目录，JSON 格式）

## 功能需求

### 1. 渠道配置

- 支持配置多个渠道，每个渠道包含：名称、协议、模型（多选）、API Key、Endpoint（可选）
- 支持三种协议：`claude`（Anthropic Messages API）、`gemini`、`openai`（OpenAI Responses API）以及 `openai-legacy`
- Endpoint 仅填域名时自动补全协议对应路径；留空时使用官方默认地址
- 多模型选择时自动展开为独立测试目标（如"渠道 1"选 3 个模型 → 3 条报告）
- 支持从 API 拉取可用模型列表（`POST /api/probe-models`）
- 渠道配置（不含 API Key）自动保存到 `localStorage`，API Key 保存到 `sessionStorage`（标签页关闭即清除）
- 历史结果加载时自动还原渠道名称、协议、模型、Endpoint

### 2. 测试套件

#### 能力测试（featureCases）

| ID | 名称 |
|----|------|
| `connectivity` | 连通性 |
| `streaming` | 流式输出 |
| `image_vision` | 图片理解 |
| `thinking` | Extended Thinking |
| `tool_call` | 工具调用 |
| `thinking_context` | 多轮上下文 |
| `tampered_signature` | 篡改签名检测 |
| `cache_write` | 缓存写入 |
| `cache_read_multiround` | 缓存读取（多轮）|
| `message_id_consistency` | Message ID 前缀一致性 |

连通性失败时，该渠道后续所有测试项自动跳过（标记为 `skipped`）。

#### Token 计数测试（tokenCases）

| ID | 场景 |
|----|------|
| `token_short` | 短文本 |
| `token_long` | 长文本 |
| `token_tools` | 工具调用 |

### 3. Token 判定

- **基线对比**：渠道配置里填入预期 input_tokens，单渠道即可判定
- **多渠道共识**：≥3 个相同 provider + model 的渠道，多数（>50%）一致形成共识

### 4. 任务控制

- 并发任务数上限：`MAX_CONCURRENT_TASKS`（默认 10）
- 单任务内并发渠道数：`MAX_CONCURRENT_CHANNELS`（默认 10）
- 支持取消：设置 `cancelSignal.cancelled = true`，当前测试项立即标记跳过，不再发出新请求

### 5. 报告

- 保存路径：`output/<YYYYMMDD>/<taskId>/report.json`
- API Key 自动脱敏，不写入报告
- 报告包含每条 exchange 的请求体、响应体、耗时、token 用量
- 导出格式：JSON、CSV、Markdown、HTML
- 支持导入 JSON 报告文件重新查看

### 6. 前端

#### 主页

- 左栏：渠道配置、测试项勾选、开始/取消按钮
- 右栏：实时进度条（按测试项计算）、结果表格（能力测试 / Token 计数 / 问题汇总）
- 进度：`已完成 checks + tokens 数` / `selectedTests.length × 渠道数`
- 导出下拉菜单（4 种格式）+ 导入按钮

#### 历史页

- 列表展示历史任务，支持排序和筛选
- 点击记录跳转主页并加载结果，自动还原渠道配置
- 每条记录提供格式选择下载

## API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/runs` | 创建测试任务 |
| `GET` | `/api/runs/:id` | 查询任务状态 |
| `POST` | `/api/runs/:id/cancel` | 取消任务 |
| `GET` | `/api/runs/:id/report` | 获取完整报告 |
| `GET` | `/api/history` | 历史记录列表 |
| `GET` | `/api/config` | 测试配置（用例列表和描述） |
| `POST` | `/api/probe-models` | 拉取可用模型列表 |

## 安全性

- API Key 不持久化，仅在请求执行期间存在于内存
- 报告中 API Key 字段自动替换为 `[REDACTED]`
- 报告目录权限 `700`，文件权限 `600`

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `MAX_CONCURRENT_TASKS` | `10` | 并发任务上限 |
| `MAX_CONCURRENT_CHANNELS` | `10` | 单任务并发渠道数 |
| `LLM_CHECK_OUTPUT` | `output` | 报告输出目录 |
| `DEBUG_REQUESTS` | — | 设为 `1` 开启请求调试日志 |

## 已知限制

- Token 共识只能检测 tokenizer 差异，同族模型替换需结合能力测试判断
- 缓存计数来自 API `usage` 字段，实际账单以供应商后台为准
- 音频/视频多模态暂未实现
