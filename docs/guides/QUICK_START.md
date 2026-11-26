# 快速参考 - API 端点配置

## 三种使用方式

| 填写方式 | 示例 | 实际使用的端点 |
|---------|------|---------------|
| **留空** | _(不填)_ | `https://api.anthropic.com/v1/messages` |
| **只填域名** | `https://api.example.com` | `https://api.example.com/v1/messages` |
| **填完整路径** | `https://api.example.com/custom/path` | `https://api.example.com/custom/path` |

## 常见配置

### 官方 API
```
端点: (留空)
```

### 代理服务
```
端点: https://your-proxy.com
或
端点: https://api.proxy.io
```

### 本地测试
```
端点: http://localhost:8080
```

## 故障排查

### 403 错误
1. 检查 API Key 是否正确
2. 运行测试：`node test-claude-auth.mjs KEY ENDPOINT MODEL`
3. 启用调试：`DEBUG_REQUESTS=1 node app.mjs`

### 404 错误
填写完整端点路径（不依赖自动补全）

## 测试脚本

```bash
# 基础认证测试
node test-claude-auth.mjs YOUR_API_KEY [ENDPOINT] [MODEL]

# 完整功能测试
node test-all-features.mjs YOUR_API_KEY ENDPOINT MODEL

# 端点逻辑测试
node test-endpoint-logic.mjs
```

## 环境变量

```bash
# 启用请求调试
DEBUG_REQUESTS=1 node app.mjs

# 允许额外主机访问
ALLOWED_HOSTS=192.168.1.100:3000 node app.mjs
```
