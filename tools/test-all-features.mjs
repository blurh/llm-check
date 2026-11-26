#!/usr/bin/env node

// 完整测试 Claude 所有功能（模拟页面测试）
// 使用方法: node test-all-features.mjs YOUR_API_KEY ENDPOINT MODEL

const apiKey = process.argv[2];
const endpoint = process.argv[3];
const model = process.argv[4];

if (!apiKey || !endpoint || !model) {
  console.error('用法: node test-all-features.mjs YOUR_API_KEY ENDPOINT MODEL');
  console.error('');
  console.error('示例:');
  console.error('  node test-all-features.mjs sk-xxx https://api.example.com/v1/messages claude-3-5-sonnet-20241022');
  process.exit(1);
}

console.log('\n配置信息:');
console.log(`API Key: ${apiKey.slice(0, 10)}...${apiKey.slice(-6)}`);
console.log(`端点: ${endpoint}`);
console.log(`模型: ${model}`);

const longText = Array.from({ length: 220 }, (_, i) =>
  `Section ${i + 1}. Review the API contract for consistent naming, stable identifiers, clear error messages, accurate examples, and explicit retry limits.`,
).join('\n');

const tests = [
  {
    name: '1. 连通性测试',
    body: {
      model: model,
      max_tokens: 512,
      messages: [{ role: 'user', content: 'Reply with a short greeting.' }],
    },
  },
  {
    name: '2. Thinking 测试',
    body: {
      model: model,
      max_tokens: 4096,
      messages: [{ role: 'user', content: 'Prove that there are infinitely many primes. Give a concise proof.' }],
      thinking: { type: 'adaptive' },
    },
  },
  {
    name: '3. 工具调用测试',
    body: {
      model: model,
      max_tokens: 1024,
      messages: [{ role: 'user', content: 'Call both get_weather and get_current_time for Paris, France in this turn. Use the tools rather than guessing.' }],
      tools: [
        {
          name: 'get_weather',
          description: 'Get the weather in a city',
          input_schema: {
            type: 'object',
            properties: { city: { type: 'string' } },
            required: ['city'],
          },
        },
        {
          name: 'get_current_time',
          description: 'Get the local time in a city',
          input_schema: {
            type: 'object',
            properties: { city: { type: 'string' } },
            required: ['city'],
          },
        },
      ],
    },
  },
  {
    name: '4. 缓存写入测试',
    body: {
      model: model,
      max_tokens: 1024,
      system: [
        {
          type: 'text',
          text: `Run reference test-${Date.now()}\n${longText}`,
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [{ role: 'user', content: 'Reply only with OK.' }],
    },
  },
  {
    name: '5. Token 计数测试（短文本）',
    body: {
      model: model,
      max_tokens: 512,
      messages: [{ role: 'user', content: 'Reply with the number 7.' }],
    },
  },
  {
    name: '6. Token 计数测试（长文本）',
    body: {
      model: model,
      max_tokens: 512,
      messages: [{ role: 'user', content: longText.slice(0, 1400) + '\nReply with the number 7.' }],
    },
  },
];

async function runTest(test) {
  console.log(`\n${'='.repeat(70)}`);
  console.log(`测试: ${test.name}`);
  console.log(`${'='.repeat(70)}`);

  const hasThinking = test.body.thinking !== undefined;
  const hasTools = test.body.tools !== undefined;
  const hasCache = test.body.system !== undefined;

  console.log(`特殊功能: ${hasThinking ? 'Thinking ' : ''}${hasTools ? 'Tools ' : ''}${hasCache ? 'Cache ' : ''}${!hasThinking && !hasTools && !hasCache ? '无' : ''}`);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify(test.body),
    });

    console.log(`\n响应状态: ${response.status} ${response.statusText}`);

    const text = await response.text();
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }

    if (!response.ok) {
      console.log('\n❌ 请求失败');
      console.log('错误详情:');
      if (typeof body === 'string') {
        console.log(body.slice(0, 500));
      } else {
        console.log(JSON.stringify(body, null, 2));
      }

      if (response.status === 403) {
        console.log('\n💡 可能原因:');
        if (hasThinking) console.log('- 代理可能不支持 thinking 参数');
        if (hasTools) console.log('- 代理可能不支持 tools 参数');
        if (hasCache) console.log('- 代理可能不支持 cache_control 参数');
        console.log('- 代理可能限制了某些功能的访问权限');
      }

      return { success: false, status: response.status };
    } else {
      console.log('\n✅ 请求成功');

      if (body.usage) {
        const usage = body.usage;
        console.log('Token 使用:');
        console.log(`  - input: ${usage.input_tokens}`);
        console.log(`  - output: ${usage.output_tokens}`);
        if (usage.cache_creation_input_tokens !== undefined) {
          console.log(`  - cache_write: ${usage.cache_creation_input_tokens}`);
        }
        if (usage.cache_read_input_tokens !== undefined) {
          console.log(`  - cache_read: ${usage.cache_read_input_tokens}`);
        }
        // 检查 thinking tokens
        if (usage.thinking_tokens !== undefined) {
          console.log(`  - thinking: ${usage.thinking_tokens}`);
        }
        if (usage.extended_thinking_tokens !== undefined) {
          console.log(`  - extended_thinking: ${usage.extended_thinking_tokens}`);
        }
      }

      if (body.content) {
        const hasThinkingBlock = body.content.some(block =>
          block.type === 'thinking' || block.type === 'redacted_thinking'
        );
        const hasThinkingTokens = body.usage && (
          (typeof body.usage.thinking_tokens === 'number' && body.usage.thinking_tokens > 0) ||
          (typeof body.usage.extended_thinking_tokens === 'number' && body.usage.extended_thinking_tokens > 0)
        );
        const hasToolUse = body.content.some(block => block.type === 'tool_use');
        const textBlocks = body.content.filter(block => block.type === 'text');

        if (hasThinkingBlock) {
          console.log('包含 thinking 块: ✓');
        } else if (hasThinkingTokens) {
          console.log('包含 thinking tokens (但无 thinking 块): ✓');
        }
        if (hasToolUse) {
          const tools = body.content.filter(block => block.type === 'tool_use').map(b => b.name);
          console.log(`调用的工具: ${tools.join(', ')}`);
        }
        if (textBlocks.length > 0) {
          const preview = textBlocks[0].text.slice(0, 100);
          console.log(`响应预览: ${preview}${textBlocks[0].text.length > 100 ? '...' : ''}`);
        }
      }

      return { success: true, status: response.status };
    }
  } catch (error) {
    console.log('\n❌ 网络错误');
    console.log(`错误信息: ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function runAll() {
  const results = [];

  for (const test of tests) {
    const result = await runTest(test);
    results.push({ name: test.name, ...result });

    // 短暂延迟避免请求过快
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  console.log(`\n${'='.repeat(70)}`);
  console.log('测试总结');
  console.log(`${'='.repeat(70)}\n`);

  const passed = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;

  console.log(`总计: ${results.length} 个测试`);
  console.log(`通过: ${passed} 个`);
  console.log(`失败: ${failed} 个\n`);

  if (failed > 0) {
    console.log('失败的测试:');
    results.filter(r => !r.success).forEach(r => {
      console.log(`  - ${r.name} (HTTP ${r.status || 'N/A'})`);
    });
    console.log('\n建议: 检查代理是否支持失败测试中使用的功能参数');
  } else {
    console.log('✅ 所有测试通过！');
  }

  console.log(`\n${'='.repeat(70)}\n`);
}

runAll();
