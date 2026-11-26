#!/usr/bin/env node

// 诊断 Thinking 响应结构
// 使用方法: node diagnose-thinking.mjs API_KEY ENDPOINT MODEL

const apiKey = process.argv[2];
const endpoint = process.argv[3];
const model = process.argv[4];

if (!apiKey || !endpoint || !model) {
  console.error('用法: node diagnose-thinking.mjs API_KEY ENDPOINT MODEL');
  console.error('');
  console.error('示例:');
  console.error('  node diagnose-thinking.mjs sk-xxx https://api.example.com/v1/messages claude-sonnet-5');
  process.exit(1);
}

console.log('\n配置信息:');
console.log(`API Key: ${apiKey.slice(0, 10)}...${apiKey.slice(-6)}`);
console.log(`端点: ${endpoint}`);
console.log(`模型: ${model}`);

const reasoningPrompt = 'Prove that there are infinitely many primes. Give a concise proof.';

async function testThinking() {
  console.log('\n' + '='.repeat(80));
  console.log('测试 Thinking 功能');
  console.log('='.repeat(80));

  const payload = {
    model: model,
    max_tokens: 4096,
    messages: [{ role: 'user', content: reasoningPrompt }],
    thinking: { type: 'adaptive' },
  };

  console.log('\n发送的请求体:');
  console.log(JSON.stringify(payload, null, 2));

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    console.log(`\n响应状态: ${response.status} ${response.statusText}`);

    if (!response.ok) {
      const text = await response.text();
      console.log('\n❌ 请求失败');
      console.log('错误响应:');
      try {
        console.log(JSON.stringify(JSON.parse(text), null, 2));
      } catch {
        console.log(text);
      }
      return;
    }

    const body = await response.json();

    console.log('\n✅ 请求成功');
    console.log('\n' + '-'.repeat(80));
    console.log('响应结构分析:');
    console.log('-'.repeat(80));

    // 分析 content blocks
    console.log('\n1. Content Blocks:');
    if (body.content && Array.isArray(body.content)) {
      console.log(`   总计: ${body.content.length} 个块`);
      body.content.forEach((block, index) => {
        console.log(`   [${index}] type: ${block.type}`);
        if (block.type === 'thinking') {
          console.log(`       ✅ 发现 thinking 块！`);
          console.log(`       内容长度: ${block.thinking?.length || 0} 字符`);
          if (block.signature) {
            console.log(`       签名: ${block.signature.slice(0, 20)}...`);
          }
        } else if (block.type === 'redacted_thinking') {
          console.log(`       ✅ 发现 redacted_thinking 块！`);
        } else if (block.type === 'text') {
          console.log(`       文本长度: ${block.text?.length || 0} 字符`);
          console.log(`       预览: ${block.text?.slice(0, 80)}...`);
        }
      });

      const hasThinkingBlock = body.content.some(b =>
        b.type === 'thinking' || b.type === 'redacted_thinking'
      );
      console.log(`\n   结论: ${hasThinkingBlock ? '✅ 包含 thinking 块' : '❌ 不包含 thinking 块'}`);
    } else {
      console.log('   ❌ 没有 content 数组');
    }

    // 分析 usage
    console.log('\n2. Usage Tokens:');
    if (body.usage) {
      console.log(`   input_tokens: ${body.usage.input_tokens ?? 'N/A'}`);
      console.log(`   output_tokens: ${body.usage.output_tokens ?? 'N/A'}`);
      console.log(`   cache_creation_input_tokens: ${body.usage.cache_creation_input_tokens ?? 'N/A'}`);
      console.log(`   cache_read_input_tokens: ${body.usage.cache_read_input_tokens ?? 'N/A'}`);

      // 检查各种可能的 thinking tokens 字段
      const thinkingFields = [
        'thinking_tokens',
        'extended_thinking_tokens',
        'reasoning_tokens',
      ];

      let foundThinkingTokens = false;
      thinkingFields.forEach(field => {
        if (body.usage[field] !== undefined) {
          console.log(`   ${field}: ${body.usage[field]}`);
          foundThinkingTokens = true;
        }
      });

      console.log(`\n   结论: ${foundThinkingTokens ? '✅ 包含 thinking tokens' : '❌ 不包含 thinking tokens'}`);
    } else {
      console.log('   ❌ 没有 usage 对象');
    }

    // 分析其他字段
    console.log('\n3. 其他字段:');
    console.log(`   id: ${body.id ?? 'N/A'}`);
    console.log(`   model: ${body.model ?? 'N/A'}`);
    console.log(`   stop_reason: ${body.stop_reason ?? 'N/A'}`);
    console.log(`   role: ${body.role ?? 'N/A'}`);

    // 完整响应
    console.log('\n' + '-'.repeat(80));
    console.log('完整响应 (前 2000 字符):');
    console.log('-'.repeat(80));
    const fullResponse = JSON.stringify(body, null, 2);
    console.log(fullResponse.slice(0, 2000));
    if (fullResponse.length > 2000) {
      console.log('\n...(响应过长，已截断)');
    }

    // 给出诊断结果
    console.log('\n' + '='.repeat(80));
    console.log('诊断结果:');
    console.log('='.repeat(80));

    const hasThinkingBlock = body.content?.some(b =>
      b.type === 'thinking' || b.type === 'redacted_thinking'
    );

    const hasThinkingTokens = body.usage && (
      body.usage.thinking_tokens !== undefined ||
      body.usage.extended_thinking_tokens !== undefined ||
      body.usage.reasoning_tokens !== undefined
    );

    if (hasThinkingBlock) {
      console.log('\n✅ 检测到 thinking 块 - 当前代码应该能正确识别');
    } else if (hasThinkingTokens) {
      console.log('\n⚠️  有 thinking tokens 但没有 thinking 块');
      console.log('   这可能是代理剥离了 thinking 块但保留了 token 计数');
      console.log('   建议: 修改代码同时检查 thinking 块和 token 计数');
    } else {
      console.log('\n❌ 没有任何 thinking 相关信息');
      console.log('   可能原因:');
      console.log('   1. 代理不支持 thinking 参数');
      console.log('   2. 代理剥离了所有 thinking 相关字段');
      console.log('   3. 模型不支持 extended thinking');
      console.log('   4. 请求参数格式不正确');
    }

    // 检查是否是代理问题
    if (body.model && body.model !== model) {
      console.log(`\n⚠️  注意: 返回的模型名 (${body.model}) 与请求的模型名 (${model}) 不同`);
      console.log('   这表明代理可能做了模型映射');
    }

    console.log('\n' + '='.repeat(80) + '\n');

  } catch (error) {
    console.log('\n❌ 请求异常');
    console.log(`错误: ${error.message}`);
    console.log(`堆栈: ${error.stack}`);
  }
}

testThinking();
