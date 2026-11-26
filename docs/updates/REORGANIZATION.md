# 项目重组完成 ✅

## 改动总结

### 文件移动
- **4个测试工具** → `tools/` 目录
- **4个文档文件** → `docs/` 目录

### 新增文件
- `tools/README.md` - 工具使用说明
- `docs/README.md` - 文档索引

### 更新文件
- `readme.md` - 添加目录结构和完整说明
- 所有文档的相对路径引用

---

## 新的使用方式

### 测试工具（原来在根目录，现在在 tools/）

```bash
# 之前
node test-claude-auth.mjs ...

# 现在
node tools/test-claude-auth.mjs ...
```

**所有工具：**
```bash
node tools/test-claude-auth.mjs YOUR_API_KEY YOUR_ENDPOINT [MODEL]
node tools/test-all-features.mjs YOUR_API_KEY YOUR_ENDPOINT YOUR_MODEL
node tools/diagnose-thinking.mjs YOUR_API_KEY YOUR_ENDPOINT YOUR_MODEL
node tools/test-endpoint-logic.mjs
```

### 文档（原来在根目录，现在在 docs/）

- `docs/QUICKREF.md` - 快速参考 ⭐
- `docs/ENDPOINT_CONFIG.md` - 端点配置
- `docs/THINKING_FIX.md` - Thinking 修复
- `docs/CHANGES.md` - 更新日志

---

## 目录结构

```
.
├── app.mjs                    # 主程序
├── readme.md                  # 主文档
├── lib/                       # 核心库
├── public/                    # 前端
├── tools/                     # 🆕 测试工具
│   ├── README.md
│   ├── test-claude-auth.mjs
│   ├── test-all-features.mjs
│   ├── diagnose-thinking.mjs
│   └── test-endpoint-logic.mjs
├── docs/                      # 🆕 文档
│   ├── README.md
│   ├── QUICKREF.md
│   ├── ENDPOINT_CONFIG.md
│   ├── THINKING_FIX.md
│   └── CHANGES.md
└── output/                    # 测试输出
```

---

## 快速上手

### 1. 启动服务
```bash
node app.mjs
# 访问 http://127.0.0.1:3000
```

### 2. 配置代理（如果使用）
- 端点：只填域名即可（如 `https://api.example.com`）
- 自动补全为：`https://api.example.com/v1/messages`

### 3. 遇到问题
```bash
# 403 错误
node tools/test-claude-auth.mjs YOUR_API_KEY YOUR_ENDPOINT

# Thinking 无法判定
node tools/diagnose-thinking.mjs YOUR_API_KEY YOUR_ENDPOINT YOUR_MODEL

# 完整测试
node tools/test-all-features.mjs YOUR_API_KEY YOUR_ENDPOINT YOUR_MODEL
```

### 4. 查看文档
- 先看：`docs/QUICKREF.md`
- 端点问题：`docs/ENDPOINT_CONFIG.md`
- Thinking 问题：`docs/THINKING_FIX.md`

---

搞定！ 🎉
