#!/usr/bin/env node

// 测试 endpoint 自动补全逻辑

const providers = {
  claude: {
    endpoint: 'https://api.anthropic.com/v1/messages',
  },
  gemini: {
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
  },
  openai: {
    endpoint: 'https://api.openai.com/v1/responses',
  },
};

function processEndpoint(userEndpoint, provider) {
  if (!userEndpoint?.trim()) {
    return providers[provider].endpoint;
  }

  const userInput = userEndpoint.trim();
  const defaultEndpoint = providers[provider].endpoint;

  // 提取默认端点的路径部分，保留 {model} 占位符
  const defaultPath = new URL(defaultEndpoint.replace('{model}', 'MODEL_PLACEHOLDER')).pathname
    .replace('MODEL_PLACEHOLDER', '{model}');

  try {
    const userUrl = new URL(userInput.replace('{model}', 'MODEL_PLACEHOLDER'));

    // 如果用户只提供了域名（路径是 / 或空），自动添加默认路径
    if (userUrl.pathname === '/' || userUrl.pathname === '') {
      return `${userUrl.origin}${defaultPath}`;
    } else {
      // 用户提供了完整路径，使用用户的
      return userInput;
    }
  } catch (error) {
    throw new Error(`端点 URL 格式无效: ${error.message}`);
  }
}

// 测试用例
const tests = [
  // Claude 测试
  { provider: 'claude', input: '', expected: 'https://api.anthropic.com/v1/messages' },
  { provider: 'claude', input: 'https://api.example.com', expected: 'https://api.example.com/v1/messages' },
  { provider: 'claude', input: 'https://api.example.com/', expected: 'https://api.example.com/v1/messages' },
  { provider: 'claude', input: 'https://api.example.com/v1/messages', expected: 'https://api.example.com/v1/messages' },
  { provider: 'claude', input: 'https://api.example.com/custom/path', expected: 'https://api.example.com/custom/path' },
  { provider: 'claude', input: 'http://localhost:8080', expected: 'http://localhost:8080/v1/messages' },

  // Gemini 测试
  { provider: 'gemini', input: '', expected: 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent' },
  { provider: 'gemini', input: 'https://api.example.com', expected: 'https://api.example.com/v1beta/models/{model}:generateContent' },
  { provider: 'gemini', input: 'https://api.example.com/custom/{model}', expected: 'https://api.example.com/custom/{model}' },

  // OpenAI 测试
  { provider: 'openai', input: '', expected: 'https://api.openai.com/v1/responses' },
  { provider: 'openai', input: 'https://api.example.com', expected: 'https://api.example.com/v1/responses' },
  { provider: 'openai', input: 'https://api.example.com/v1/chat/completions', expected: 'https://api.example.com/v1/chat/completions' },
];

console.log('\n测试 Endpoint 自动补全逻辑\n');
console.log('='.repeat(100));

let passed = 0;
let failed = 0;

for (const test of tests) {
  try {
    const result = processEndpoint(test.input, test.provider);
    const status = result === test.expected ? '✅ PASS' : '❌ FAIL';

    if (result === test.expected) {
      passed++;
    } else {
      failed++;
      console.log(`\n${status}`);
      console.log(`  Provider: ${test.provider}`);
      console.log(`  Input:    ${test.input || '(空)'}`);
      console.log(`  Expected: ${test.expected}`);
      console.log(`  Got:      ${result}`);
    }
  } catch (error) {
    failed++;
    console.log(`\n❌ ERROR`);
    console.log(`  Provider: ${test.provider}`);
    console.log(`  Input:    ${test.input || '(空)'}`);
    console.log(`  Error:    ${error.message}`);
  }
}

console.log('\n' + '='.repeat(100));
console.log(`\n测试结果: ${passed} 通过, ${failed} 失败\n`);

if (failed === 0) {
  console.log('✅ 所有测试通过！\n');

  console.log('使用示例：');
  console.log('  - 只填域名: https://api.example.com → 自动添加 /v1/messages');
  console.log('  - 完整路径: https://api.example.com/custom/path → 使用你的路径');
  console.log('  - 留空:     使用官方默认端点\n');
} else {
  console.log('❌ 存在失败的测试用例\n');
  process.exit(1);
}
