# API 端点配置说明

## 功能说明

API 端点字段支持智能补全，让配置更简单：

## 三种使用方式

### 1. 留空（推荐用于官方 API）
**不填写任何内容**，系统自动使用官方默认端点。

| 协议 | 自动使用的端点 |
|------|---------------|
| Claude | `https://api.anthropic.com/v1/messages` |
| Gemini | `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` |
| OpenAI | `https://api.openai.com/v1/responses` |

### 2. 只填域名（推荐用于代理/网关）
**只填写域名部分**，系统自动添加协议对应的路径。

**示例：**

输入：
```
https://api.example.com
```

根据协议自动补全为：
- Claude → `https://api.example.com/v1/messages`
- Gemini → `https://api.example.com/v1beta/models/{model}:generateContent`
- OpenAI → `https://api.example.com/v1/responses`

**常见代理配置：**
```
https://your-proxy.com
http://localhost:8080
https://api.internal.company.com
```

### 3. 填完整路径（用于自定义端点）
**填写完整 URL 路径**，系统使用你指定的端点。

**示例：**
```
https://api.example.com/custom/claude/v1
https://gateway.example.com/ai/messages
http://localhost:3000/v1/chat/completions
```

适用场景：
- 使用非标准路径的网关
- 自定义的 API 转换层
- 特殊的内部服务

## 实际使用示例

### 场景 1：测试官方 Claude API
```
协议: claude
模型 ID: claude-3-5-sonnet-20241022
API Key: sk-ant-xxxxx
API 端点: (留空)
```
→ 自动使用 `https://api.anthropic.com/v1/messages`

### 场景 2：使用代理服务
```
协议: claude
模型 ID: claude-sonnet-5
API Key: sk-xxxxx
API 端点: https://api.proxy.com
```
→ 自动补全为 `https://api.proxy.com/v1/messages`

### 场景 3：使用自定义网关
```
协议: claude
模型 ID: claude-sonnet-5
API Key: custom-key-xxxxx
API 端点: https://gateway.company.com/ai/claude
```
→ 使用你指定的 `https://gateway.company.com/ai/claude`

### 场景 4：本地开发测试
```
协议: claude
模型 ID: test-model
API Key: test-key
API 端点: http://localhost:8080
```
→ 自动补全为 `http://localhost:8080/v1/messages`

## 注意事项

1. **域名识别规则**：
   - 路径为 `/` 或空 → 自动补全
   - 包含其他路径 → 使用你的路径

2. **{model} 占位符**：
   - Gemini 端点支持 `{model}` 占位符
   - 系统会自动将其替换为实际的模型 ID

3. **协议要求**：
   - 生产环境必须使用 HTTPS
   - 本地测试（localhost/127.0.0.1）可以使用 HTTP

4. **端口号**：
   - 可以包含端口号：`https://api.example.com:8443`
   - 自动补全时会保留端口号

## 故障排查

### 问题：403 Forbidden
可能原因：
- API Key 错误或过期
- 端点 URL 不正确
- 代理要求特殊的认证格式

**解决方法**：
1. 使用测试脚本验证：
   ```bash
   node test-claude-auth.mjs YOUR_API_KEY YOUR_ENDPOINT YOUR_MODEL
   ```

2. 启用调试模式查看实际请求：
   ```bash
   DEBUG_REQUESTS=1 node app.mjs
   ```

### 问题：404 Not Found
可能原因：
- 端点路径错误
- 模型名称拼写错误

**解决方法**：
填写完整的端点路径，不依赖自动补全。

### 问题：连接超时
可能原因：
- 代理服务不可达
- 防火墙阻止连接

**解决方法**：
1. 检查网络连接
2. 确认代理地址可访问
3. 增加超时时间（高级设置）
