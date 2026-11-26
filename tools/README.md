# 测试工具集

这个目录包含了用于诊断和测试 LLM API 连通性、功能和配置的工具脚本。

## 工具列表

### 1. 基础认证测试 (`test-claude-auth.mjs`)

测试 API Key 和端点的基础连通性，支持自定义端点。

**使用方法：**
```bash
# 使用官方端点
node tools/test-claude-auth.mjs YOUR_API_KEY

# 使用自定义端点
node tools/test-claude-auth.mjs YOUR_API_KEY https://api.example.com/v1/messages

# 指定模型
node tools/test-claude-auth.mjs YOUR_API_KEY https://api.example.com/v1/messages claude-3-5-sonnet-20241022
```

**测试内容：**
- 基础连通性（无 thinking）
- Thinking 功能

**适用场景：**
- 快速验证 API Key 是否有效
- 测试代理配置是否正确
- 检查基本功能支持

---

### 2. 完整功能测试 (`test-all-features.mjs`)

模拟页面测试的所有功能，完整覆盖各种参数组合。

**使用方法：**
```bash
node tools/test-all-features.mjs YOUR_API_KEY YOUR_ENDPOINT YOUR_MODEL
```

**示例：**
```bash
node tools/test-all-features.mjs sk-xxx https://api.example.com/v1/messages claude-sonnet-5
```

**测试内容：**
1. 连通性测试
2. Thinking 功能
3. 工具调用（get_weather, get_current_time）
4. 缓存写入（prompt caching）
5. Token 计数（短文本）
6. Token 计数（长文本）

**输出信息：**
- HTTP 状态码
- Token 使用统计
- Thinking 块检测
- 工具调用结果
- 响应内容预览

**适用场景：**
- 全面测试代理功能支持
- 对比官方 API 和代理的差异
- 排查特定功能问题

---

### 3. Thinking 诊断工具 (`diagnose-thinking.mjs`)

深度分析 Thinking 功能的响应结构，诊断为什么 thinking 检测失败。

**使用方法：**
```bash
node tools/diagnose-thinking.mjs YOUR_API_KEY YOUR_ENDPOINT YOUR_MODEL
```

**示例：**
```bash
node tools/diagnose-thinking.mjs sk-xxx https://api.example.com/v1/messages claude-sonnet-5
```

**诊断内容：**
- 检查 `content` 数组中的 thinking 块
- 检查 `usage` 中的 thinking tokens
- 分析完整的响应结构
- 给出诊断结果和建议

**可能的诊断结果：**
- ✅ 检测到 thinking 块 - 当前代码应该能正确识别
- ⚠️  有 thinking tokens 但没有 thinking 块 - 代理剥离了块但保留了计数
- ❌ 没有任何 thinking 相关信息 - 代理不支持或完全剥离

**适用场景：**
- 页面显示 "Thinking 无法判定"
- 验证代理是否支持 extended thinking
- 分析代理对 thinking 参数的处理方式

---

### 4. 端点逻辑测试 (`test-endpoint-logic.mjs`)

测试端点自动补全逻辑的正确性。

**使用方法：**
```bash
node tools/test-endpoint-logic.mjs
```

**测试内容：**
- 留空使用默认端点
- 只填域名自动补全路径
- 填完整路径使用用户的
- Gemini 的 `{model}` 占位符处理

**适用场景：**
- 验证端点补全功能是否正常
- 开发调试
- 单元测试

---

## 常见使用场景

### 场景 1: 新配置一个代理

**步骤：**
```bash
# 1. 测试基础连通性
node tools/test-claude-auth.mjs YOUR_API_KEY https://your-proxy.com/v1/messages

# 2. 如果成功，运行完整测试
node tools/test-all-features.mjs YOUR_API_KEY https://your-proxy.com/v1/messages YOUR_MODEL
```

### 场景 2: Thinking 测试失败

**步骤：**
```bash
# 运行诊断工具
node tools/diagnose-thinking.mjs YOUR_API_KEY YOUR_ENDPOINT YOUR_MODEL

# 查看输出的诊断结果
```

根据结果：
- 如果有 thinking 块或 tokens → 应该通过（确保代码已更新）
- 如果什么都没有 → 在页面高级设置中取消勾选 Thinking 测试

### 场景 3: 对比官方 API 和代理

**步骤：**
```bash
# 测试官方 API
node tools/test-all-features.mjs sk-ant-xxx https://api.anthropic.com/v1/messages claude-3-5-sonnet-20241022

# 测试代理
node tools/test-all-features.mjs sk-proxy-xxx https://your-proxy.com/v1/messages claude-sonnet-5

# 对比两者的输出差异
```

### 场景 4: 403 错误排查

**步骤：**
```bash
# 1. 基础认证测试
node tools/test-claude-auth.mjs YOUR_API_KEY YOUR_ENDPOINT

# 2. 如果失败，启用主程序调试模式
DEBUG_REQUESTS=1 node app.mjs

# 3. 在页面重新测试，查看终端日志
```

---

## 调试技巧

### 1. 查看详细请求日志

在主程序中启用调试：
```bash
DEBUG_REQUESTS=1 node app.mjs
```

然后在页面测试，终端会显示：
- 请求 URL
- 请求头（包括 API Key）
- 请求体
- 响应状态和内容

### 2. 保存响应用于分析

修改测试脚本，将响应保存到文件：
```javascript
// 在任何测试脚本中添加
const fs = require('fs');
fs.writeFileSync('response.json', JSON.stringify(body, null, 2));
```

### 3. 对比两个端点的响应

```bash
# 官方 API
node tools/test-all-features.mjs KEY1 URL1 MODEL1 > official.log

# 代理
node tools/test-all-features.mjs KEY2 URL2 MODEL2 > proxy.log

# 对比
diff official.log proxy.log
```

---

## 环境变量

这些工具支持的环境变量：

| 变量 | 说明 | 示例 |
|------|------|------|
| `DEBUG_REQUESTS` | 启用主程序的详细请求日志 | `DEBUG_REQUESTS=1 node app.mjs` |
| `ALLOWED_HOSTS` | 允许额外的访问地址 | `ALLOWED_HOSTS=192.168.1.100:3000 node app.mjs` |

---

## 故障排查流程图

```
API 测试失败
    │
    ├─→ 403 错误
    │       └─→ 运行 test-claude-auth.mjs
    │               ├─→ 成功：问题在主程序，检查端点配置
    │               └─→ 失败：API Key 或端点错误
    │
    ├─→ Thinking 无法判定
    │       └─→ 运行 diagnose-thinking.mjs
    │               ├─→ 有 thinking 块/tokens：代码应该能识别
    │               └─→ 什么都没有：代理不支持，禁用该测试
    │
    ├─→ 其他功能失败
    │       └─→ 运行 test-all-features.mjs
    │               └─→ 查看具体哪个测试失败
    │
    └─→ 端点配置问题
            └─→ 运行 test-endpoint-logic.mjs
                    └─→ 验证自动补全逻辑
```

---

## 注意事项

1. **API Key 安全**
   - 不要将包含 API Key 的命令历史提交到版本控制
   - 测试后清理终端历史：`history -c`

2. **速率限制**
   - 完整测试会发送多个请求，注意 API 速率限制
   - 两次测试之间建议间隔几秒

3. **成本**
   - Thinking 测试会消耗较多 tokens
   - 注意账户余额

4. **代理特性**
   - 有些代理可能修改请求/响应
   - 有些代理可能不支持某些功能
   - 使用诊断工具了解代理的行为

---

## 相关文档

- [docs/ENDPOINT_CONFIG.md](../docs/ENDPOINT_CONFIG.md) - 端点配置详细说明
- [docs/THINKING_FIX.md](../docs/THINKING_FIX.md) - Thinking 检测问题修复
- [docs/QUICKREF.md](../docs/QUICKREF.md) - 快速参考
- [docs/CHANGES.md](../docs/CHANGES.md) - 完整改动说明
