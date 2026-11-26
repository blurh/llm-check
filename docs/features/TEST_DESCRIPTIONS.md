# Test Descriptions Feature

Each test case now includes a detailed explanation of its purpose and what it tests.

## User Experience

### Test Selection UI

**Display:**
```
☑ 连通性 ⓘ
☑ Thinking ⓘ
☑ 工具调用 ⓘ
```

**Interaction:**
- Hover over the **ⓘ** icon to see the full description
- Tooltip shows both purpose and test content
- Clean, uncluttered interface when not hovering

**Tooltip Content:**
```
目的：验证 API 基础可用性，确认能正常建立连接并获得响应

测试内容：发送简单问候消息，检查是否返回 200 状态和有效内容
```

### Result Table

**Hover over column headers** to see the test purpose:

```
| 渠道 / 模型 | 连通性 (tooltip) | Thinking (tooltip) | 工具调用 (tooltip) |
```

The column headers have a dashed underline and help cursor to indicate they're hoverable.

## Implementation

### Backend

**File: `lib/test-descriptions.mjs`**

New module that defines test descriptions with:
- `name` - Display name
- `purpose` - Why we run this test
- `what` - What specifically is being tested

**File: `app.mjs`**

- Import `testDescriptions` from `lib/test-descriptions.mjs`
- Include in `/api/config` response

### Frontend

**File: `public/app.js`**

- Load `testDescriptions` from API
- Add info icon (ⓘ) next to each test name
- Show tooltip on hover with purpose and test content
- Add tooltips to result table headers

**File: `public/style.css`**

- `.test-title-wrapper` - Container for test name and icon
- `.test-info-icon` - Circular info icon with hover effect
- `th[title]` - Help cursor and dashed underline for table tooltips

## User Experience

### Test Selection UI

**Before (v1 - always visible):**
```
☑ 连通性
   目的：验证 API 基础可用性，确认能正常建立连接并获得响应

☑ Thinking
   目的：验证模型的深度思考能力是否正常工作
```
(Descriptions always visible, cluttered)

**After (v2 - hover to show):**
```
☑ 连通性 ⓘ
☑ Thinking ⓘ
☑ 工具调用 ⓘ
```
(Clean interface, hover on ⓘ to see description)

### Result Table

**Hover over column headers** to see the full purpose:

```
| 渠道 / 模型 | 连通性           | Thinking          | 工具调用          |
|             | (hover tooltip) | (hover tooltip)  | (hover tooltip)  |
```

Tooltips show the same purpose text from the test description.

## Test Descriptions

### Feature Tests

#### connectivity
- **Name**: 连通性测试
- **Purpose**: 验证 API 基础可用性，确认能正常建立连接并获得响应
- **What**: 发送简单问候消息，检查是否返回 200 状态和有效内容

#### thinking
- **Name**: Extended Thinking 测试
- **Purpose**: 验证模型的深度思考能力是否正常工作
- **What**: 要求模型深度思考后回答问题，检查响应中是否包含 thinking 块和 thinking_tokens

#### tool_call
- **Name**: 工具调用测试
- **Purpose**: 验证 Function Calling 能力，确认模型能正确理解和调用工具
- **What**: 提供天气和时间工具，要求模型调用这些工具，检查 stop_reason 和调用记录

#### thinking_context
- **Name**: 多轮上下文测试
- **Purpose**: 验证模型在多轮对话中保持思考上下文的能力
- **What**: 进行两轮对话，检查第二轮是否正确引用第一轮的思考内容

#### tampered_signature
- **Name**: 篡改签名检测
- **Purpose**: 验证 API 的签名安全校验机制是否生效
- **What**: 在 thinking + tool_use 场景下篡改 signature，预期后端拒绝请求

#### cache_write
- **Name**: 缓存写入测试
- **Purpose**: 验证 Prompt Caching 的缓存创建功能
- **What**: 发送带 cache_control 的长 system prompt，检查 cache_creation_input_tokens > 0

#### cache_read_multiround
- **Name**: 缓存读取测试（多轮）
- **Purpose**: 验证缓存命中能力和多轮对话中的缓存复用
- **What**: 1 轮预热 + 5 轮续写，统计缓存命中次数（cache_read_input_tokens）

#### message_id_consistency
- **Name**: Message ID 前缀一致性
- **Purpose**: 检测代理是否保持消息 ID 格式一致，防止伪造或替换
- **What**: 收集所有响应的 ID 前缀（最后一个下划线前），检查是否一致

### Token Tests

#### token_short
- **Name**: Token 计数 - 短文本
- **Purpose**: 验证短文本的 Token 计数准确性
- **What**: 发送简短消息，对比各渠道的 input_tokens 计数

#### token_long
- **Name**: Token 计数 - 长文本
- **Purpose**: 验证长文本的 Token 计数准确性
- **What**: 发送长文本（约 1400 字符），对比各渠道的 input_tokens 计数

#### token_tools
- **Name**: Token 计数 - 工具定义
- **Purpose**: 验证带工具定义的 Token 计数准确性
- **What**: 发送带工具定义的请求，对比各渠道的 input_tokens 计数

## Benefits

✅ **Clearer Purpose** - Users understand why each test matters  
✅ **Better Decisions** - Informed test selection based on needs  
✅ **Learning Tool** - Helps users understand LLM API testing  
✅ **Quick Reference** - Hover tooltips in results  
✅ **Discoverable** - Visible without digging through docs  

## Technical Details

### API Response

```json
{
  "featureCases": [
    ["connectivity", "连通性"],
    ["thinking", "Thinking"],
    ...
  ],
  "tokenCases": [
    ["token_short", "短文本"],
    ...
  ],
  "testDescriptions": {
    "connectivity": {
      "name": "连通性测试",
      "purpose": "验证 API 基础可用性...",
      "what": "发送简单问候消息..."
    },
    ...
  }
}
```

### Frontend Usage

```javascript
// Load descriptions
const config = await api('/api/config');
testDescriptions = config.testDescriptions || {};

// Show in UI
const desc = testDescriptions[id];
if (desc) {
  descDiv.innerHTML = `<span>目的：</span>${desc.purpose}`;
}

// Add to table headers
const headers = columns.map(([id, label]) => {
  const desc = testDescriptions[id];
  return desc ? { text: label, title: desc.purpose } : label;
});
```

## Future Enhancements

Potential improvements:
- Add "what" field to expanded info
- Link to documentation for each test
- Show example outputs
- Add "Learn More" links
- Translate descriptions to English

## Examples

### Selection UI Screenshot (Text)

```
能力测试

☑ 连通性
   目的：验证 API 基础可用性，确认能正常建立连接并获得响应

☑ Thinking
   目的：验证模型的深度思考能力是否正常工作

☑ 工具调用
   目的：验证 Function Calling 能力，确认模型能正确理解和调用工具

☑ 多轮上下文
   目的：验证模型在多轮对话中保持思考上下文的能力

...

Token 计数

☑ 短文本
   目的：验证短文本的 Token 计数准确性

☑ 长文本
   目的：验证长文本的 Token 计数准确性

☑ 工具调用
   目的：验证带工具定义的 Token 计数准确性
```

### Result Table with Tooltips

User hovers over "Thinking" column header:

```
Tooltip: "验证模型的深度思考能力是否正常工作"
```

The column header has a dashed underline and help cursor to indicate it's hoverable.

## Verification

```bash
# Start server
node app.mjs

# Check API includes descriptions
curl http://localhost:3000/api/config | \
  jq '.testDescriptions | length'
# Expected: 11

# Check specific description
curl http://localhost:3000/api/config | \
  jq '.testDescriptions.connectivity'
# Expected: { name, purpose, what }

# Open in browser
# http://localhost:3000
# Verify descriptions appear below checkboxes
# Hover over table headers to see tooltips
```

## Files Changed

- ✅ Created `lib/test-descriptions.mjs` (new module)
- ✅ Modified `app.mjs` (import and expose descriptions)
- ✅ Modified `public/app.js` (load and display descriptions)
- ✅ Modified `public/style.css` (styling for descriptions)

---

**Feature Added**: 2024-11-25  
**Purpose**: Improve user understanding of test cases  
**Impact**: Enhanced usability and discoverability
