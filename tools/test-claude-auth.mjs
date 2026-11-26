#!/usr/bin/env node

// 快速测试 Claude API 认证
// 使用方法: node test-claude-auth.mjs YOUR_API_KEY [ENDPOINT] [MODEL]

const apiKey = process.argv[2];
const customEndpoint = process.argv[3];
const customModel = process.argv[4];

if (!apiKey) {
  console.error('用法: node test-claude-auth.mjs YOUR_API_KEY [ENDPOINT] [MODEL]');
  console.error('');
  console.error('示例:');
  console.error('  node test-claude-auth.mjs sk-ant-xxx');
  console.error('  node test-claude-auth.mjs sk-ant-xxx https://api.example.com/v1/messages');
  console.error('  node test-claude-auth.mjs sk-ant-xxx https://api.example.com/v1/messages claude-3-5-sonnet-20241022');
  process.exit(1);
}

async function testAuth() {
  const endpoint = customEndpoint || 'https://api.anthropic.com/v1/messages';
  const model = customModel || 'claude-3-5-sonnet-20241022';

  console.log('\n配置信息:');
  console.log(`API Key: ${apiKey.slice(0, 10)}...${apiKey.slice(-6)}`);
  console.log(`端点: ${endpoint}`);
  console.log(`模型: ${model}`);

  const tests = [
    {
      name: '基础连通性测试（无 thinking）',
      endpoint: endpoint,
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: {
        model: model,
        max_tokens: 100,
        messages: [{ role: 'user', content: 'Reply with: OK' }],
      },
    },
    {
      name: 'Thinking 功能测试',
      endpoint: endpoint,
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: {
        model: model,
        max_tokens: 1000,
        messages: [{ role: 'user', content: 'Think about why the sky is blue.' }],
        thinking: { type: 'adaptive' },
      },
    },
  ];

  for (const test of tests) {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`测试: ${test.name}`);
    console.log(`${'='.repeat(60)}`);
    console.log(`端点: ${test.endpoint}`);
    console.log(`模型: ${test.body.model}`);

    try {
      const response = await fetch(test.endpoint, {
        method: 'POST',
        headers: test.headers,
        body: JSON.stringify(test.body),
      });

      console.log(`\n响应状态: ${response.status} ${response.statusText}`);

      const contentType = response.headers.get('content-type');
      console.log(`Content-Type: ${contentType}`);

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
        console.log(JSON.stringify(body, null, 2));

        // 分析常见错误
        if (response.status === 403) {
          console.log('\n💡 403 错误分析:');
          console.log('- 检查 API Key 是否正确（应以 sk-ant- 开头，或代理要求的格式）');
          console.log('- 检查账户是否有余额');
          console.log('- 检查是否有权限访问该模型');
          if (customEndpoint) {
            console.log('- 检查代理/网关是否正确配置');
            console.log('- 检查代理是否要求特殊的认证头（如 Authorization 而非 x-api-key）');
            console.log('- 检查端点 URL 是否完整正确');
          }
        } else if (response.status === 400) {
          console.log('\n💡 400 错误分析:');
          console.log('- 请求格式可能有误');
          console.log('- 模型名称可能不正确');
          console.log('- 功能可能不支持（如 thinking）');
          if (customEndpoint) {
            console.log('- 代理可能不支持该请求格式或参数');
          }
        } else if (response.status === 401) {
          console.log('\n💡 401 错误分析:');
          console.log('- API Key 无效或格式错误');
          if (customEndpoint) {
            console.log('- 代理可能需要不同的认证方式（如 Bearer token）');
          }
        } else if (response.status === 404) {
          console.log('\n💡 404 错误分析:');
          console.log('- 端点 URL 可能不正确');
          console.log('- 模型名称可能拼写错误');
        } else if (response.status === 502 || response.status === 503 || response.status === 504) {
          console.log('\n💡 5xx 错误分析:');
          console.log('- 上游服务暂时不可用');
          console.log('- 代理/网关配置可能有问题');
        }
      } else {
        console.log('\n✅ 请求成功');
        console.log(`模型响应: ${body.content?.[0]?.text?.slice(0, 100) || '(无文本内容)'}`);
        if (body.usage) {
          console.log(`Token 使用: input=${body.usage.input_tokens}, output=${body.usage.output_tokens}`);
        }
      }
    } catch (error) {
      console.log('\n❌ 网络错误');
      console.log(`错误信息: ${error.message}`);
    }
  }

  console.log(`\n${'='.repeat(60)}`);
  console.log('测试完成');
  console.log(`${'='.repeat(60)}\n`);
}

testAuth();
