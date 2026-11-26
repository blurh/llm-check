# Changelog

## 2024-11-25

### Added

#### Test Descriptions (v2 - Hover to Show)
- **Feature**: Each test case includes detailed purpose and explanation
- **UI**: Clean interface with ⓘ info icon next to each test name
- **UX**: Hover over ⓘ icon to see tooltip with purpose and test content
- **UX**: Hover over result table headers to see test purpose tooltips
- **Design**: Uncluttered interface, information available on demand
- **Files**: 
  - Created `lib/test-descriptions.mjs` (new module)
  - Modified `app.mjs`, `public/app.js`, `public/style.css`
- **Documentation**: `docs/features/TEST_DESCRIPTIONS.md`
- **Test**: `test-tooltip.html` (visual test file)

#### Documentation Reorganization
- **Structure**: Complete documentation reorganization for better clarity
- **New Docs**:
  - `docs/API.md` - Complete HTTP API reference
  - `docs/TROUBLESHOOTING.md` - Comprehensive troubleshooting guide
  - `docs/README.md` - Documentation index
- **Organized**:
  - `docs/features/` - Feature documentation
  - `docs/guides/` - User guides
  - `docs/updates/` - Historical updates (archived)
- **Root**: Professional `README.md` matching open-source standards
- **Documentation**: `docs/updates/DOCUMENTATION_REORGANIZATION.md`

---

# 修改总结

## 问题诊断

页面测试 Claude 渠道返回 403 错误的原因是：**用户未填写 API 端点的路径部分**（如 `/v1/messages`），导致请求发送到错误的 URL。

## 解决方案

实现了**智能端点补全功能**，用户只需填写域名，系统自动添加协议对应的路径。

## 核心改动

### 1. 修改 `app.mjs` 的端点处理逻辑

**位置**：`app.mjs` 第 38-77 行

**功能**：
- 如果用户留空 → 使用官方默认端点
- 如果用户只填域名（如 `https://api.example.com`）→ 自动添加路径（如 `/v1/messages`）
- 如果用户填完整路径 → 使用用户指定的路径

**关键代码**：
```javascript
// 提取默认端点的路径部分，保留 {model} 占位符
const defaultPath = new URL(defaultEndpoint.replace('{model}', 'MODEL_PLACEHOLDER')).pathname
  .replace('MODEL_PLACEHOLDER', '{model}');

// 检查用户输入是否包含路径
const userUrl = new URL(userEndpoint.replace('{model}', 'MODEL_PLACEHOLDER'));

// 如果用户只提供了域名（路径是 / 或空），自动添加默认路径
if (userUrl.pathname === '/' || userUrl.pathname === '') {
  endpoint = `${userUrl.origin}${defaultPath}`;
} else {
  // 用户提供了完整路径，使用用户的
  endpoint = userEndpoint;
}
```

### 2. 添加调试支持

**位置**：`lib/providers.mjs` 第 107-144 行

**功能**：通过环境变量 `DEBUG_REQUESTS=1` 启用详细的请求/响应日志

**使用方法**：
```bash
DEBUG_REQUESTS=1 node app.mjs
```

### 3. 添加额外主机白名单支持

**位置**：`app.mjs` 第 13-15 行和第 143 行

**功能**：通过环境变量允许从其他地址访问

**使用方法**：
```bash
ALLOWED_HOSTS=192.168.1.100:3000,myserver.local:3000 node app.mjs
```

### 4. 更新用户界面提示

**位置**：`public/index.html` 第 61 行

**改动**：
```html
<!-- 之前 -->
<input name="endpoint" placeholder="留空使用官方地址">

<!-- 之后 -->
<input name="endpoint" placeholder="留空使用官方地址，或只填域名自动补全路径">
```

### 5. 更新文档

**新增文件**：
- `ENDPOINT_CONFIG.md` - 详细的端点配置说明和使用示例
- `test-endpoint-logic.mjs` - 端点补全逻辑的单元测试
- `test-all-features.mjs` - 完整功能测试脚本

**更新文件**：
- `readme.md` - 添加智能端点补全说明

## 使用示例

### 场景 1：使用代理（最常见）
```
协议: claude
模型 ID: claude-sonnet-5
API Key: sk-xxxxx
API 端点: https://api.yourproxy.com
```
→ 自动补全为 `https://api.yourproxy.com/v1/messages`

### 场景 2：官方 API
```
协议: claude
模型 ID: claude-3-5-sonnet-20241022
API Key: sk-ant-xxxxx
API 端点: (留空)
```
→ 使用 `https://api.anthropic.com/v1/messages`

### 场景 3：自定义路径
```
协议: claude
模型 ID: custom-model
API Key: xxxxx
API 端点: https://gateway.company.com/ai/claude
```
→ 使用你指定的完整路径

## 测试验证

### 1. 单元测试
```bash
node test-endpoint-logic.mjs
```
测试结果：12/12 通过 ✅

### 2. 功能测试
```bash
node test-all-features.mjs YOUR_API_KEY YOUR_ENDPOINT YOUR_MODEL
```
测试涵盖：
- 基础连通性
- Thinking 功能
- 工具调用
- 缓存写入
- Token 计数

### 3. 实际应用测试
用户已验证：在页面上只填写域名后，测试成功通过 ✅

## 向后兼容性

✅ 完全兼容旧配置：
- 已填写完整端点的配置继续正常工作
- 留空的配置继续使用默认端点
- 不影响任何现有功能

## 新增的调试工具

### 1. 请求调试
```bash
DEBUG_REQUESTS=1 node app.mjs
```
显示每个请求的详细信息，包括：
- URL
- Headers
- Payload
- Response

### 2. 认证测试
```bash
node test-claude-auth.mjs API_KEY [ENDPOINT] [MODEL]
```

### 3. 完整功能测试
```bash
node test-all-features.mjs API_KEY ENDPOINT MODEL
```

## 总结

问题根源：用户需要手动填写完整的端点路径（如 `https://api.example.com/v1/messages`），容易遗漏路径部分。

解决方案：实现智能补全，只需填写域名（如 `https://api.example.com`），系统自动根据协议类型添加对应的路径。

优势：
1. ✅ 配置更简单，减少错误
2. ✅ 支持三种模式：留空、只填域名、填完整路径
3. ✅ 完全向后兼容
4. ✅ 添加了完整的测试和文档
5. ✅ 增强了调试能力

用户现在可以直接在页面上填写代理域名，无需关心具体的路径格式！
