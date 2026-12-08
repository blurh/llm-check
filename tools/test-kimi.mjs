#!/usr/bin/env node
/**
 * Kimi (Moonshot) API 兼容性测试
 * 使用 openai-chat 适配器测试 Kimi API
 *
 * 用法: node tools/test-kimi.mjs <key> [endpoint] [model]
 */

import { openaiChat } from '../src/lib/providers/text.mjs';

const key = process.argv[2];
const endpoint = process.argv[3] || 'https://api.moonshot.ai/v1/chat/completions';
const model = process.argv[4] || 'kimi-k3.1-pro';

if (!key) {
  console.error('用法: node tools/test-kimi.mjs <key> [endpoint] [model]');
  console.error('示例: node tools/test-kimi.mjs sk-xxx https://api.moonshot.ai kimi-k3.1-pro');
  process.exit(1);
}

const target = { model, endpoint, key, timeoutMs: 30000 };

async function request(provider, target, payload) {
  const url = target.endpoint.replaceAll('{model}', encodeURIComponent(target.model));
  const headers = { 'content-type': 'application/json', ...provider.headers(target.key) };

  console.log(`\n→ POST ${url}`);
  console.log('Headers:', Object.keys(headers).join(', '));
  console.log('Payload:', JSON.stringify(payload, null, 2).slice(0, 500));

  const startMs = Date.now();
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(target.timeoutMs),
  });
  const durationMs = Date.now() - startMs;
  const body = await res.json();

  console.log(`\n← HTTP ${res.status} (${durationMs} ms)`);
  if (!res.ok) {
    console.error('Error:', JSON.stringify(body, null, 2));
    return { status: res.status, error: body.error?.message || `HTTP ${res.status}`, body, durationMs };
  }

  console.log('Response:', JSON.stringify(body, null, 2).slice(0, 800));
  return { status: res.status, body, durationMs };
}

async function test(name, fn) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`测试: ${name}`);
  console.log('='.repeat(60));
  try {
    await fn();
    console.log(`✓ ${name} 通过`);
  } catch (err) {
    console.error(`✗ ${name} 失败:`, err.message);
  }
}

await test('基础文本生成', async () => {
  const history = openaiChat.user('Reply with the number 7.');
  const payload = openaiChat.request(target, history, {});
  const exchange = await request(openaiChat, target, payload);
  if (exchange.error) throw new Error(exchange.error);

  const reply = openaiChat.parse(exchange.body);
  console.log('\n解析结果:');
  console.log('  ID:', reply.id);
  console.log('  文本:', reply.text);
  console.log('  Token 使用:', `${reply.usage.input} input, ${reply.usage.output} output`);
  if (!reply.text.includes('7')) throw new Error('响应内容不符合预期');
});

await test('Thinking (reasoning_effort)', async () => {
  const history = openaiChat.user('Prove that there are infinitely many primes. Be concise.');
  const payload = openaiChat.request(target, history, { thinking: true, max: 1024 });
  const exchange = await request(openaiChat, target, payload);
  if (exchange.error) throw new Error(exchange.error);

  const reply = openaiChat.parse(exchange.body);
  console.log('\n解析结果:');
  console.log('  Thinking 检测:', reply.thinking);
  console.log('  Thinking Token:', reply.usage.thinking ?? 0);
  console.log('  文本长度:', reply.text.length);
  if (!reply.thinking) throw new Error('未检测到 Thinking');
});

await test('工具调用', async () => {
  const history = openaiChat.user('Call get_weather for Paris.');
  const payload = openaiChat.request(target, history, { useTools: true });
  const exchange = await request(openaiChat, target, payload);
  if (exchange.error) throw new Error(exchange.error);

  const reply = openaiChat.parse(exchange.body);
  console.log('\n解析结果:');
  console.log('  工具调用数:', reply.tools.length);
  if (reply.tools.length > 0) {
    console.log('  工具名称:', reply.tools[0].name);
    console.log('  参数:', JSON.stringify(reply.tools[0].args));
  }
  if (reply.tools.length === 0) throw new Error('未检测到工具调用');
});

await test('图片理解', async () => {
  const testImageB64 = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAI0lEQVR4nGO4Y2REEmKgr4b/uMFAaUDTRqynRzUMdFoiBgEAXI+TgFIzyEQAAAAASUVORK5CYII=';
  const history = openaiChat.imageUser('What do you see? Reply briefly.', testImageB64);
  const payload = openaiChat.request(target, history, { max: 100 });
  const exchange = await request(openaiChat, target, payload);
  if (exchange.error) throw new Error(exchange.error);

  const reply = openaiChat.parse(exchange.body);
  console.log('\n解析结果:');
  console.log('  文本:', reply.text);
  if (reply.text.length < 5) throw new Error('响应过短');
});

await test('流式输出', async () => {
  const history = openaiChat.user('Count from 1 to 5.');
  const payload = openaiChat.streamPayload(openaiChat.request(target, history, {}));
  const url = target.endpoint.replaceAll('{model}', encodeURIComponent(target.model));
  const headers = { 'content-type': 'application/json', ...openaiChat.headers(target.key) };

  console.log(`\n→ POST ${url} (stream)`);
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(target.timeoutMs),
  });

  if (!res.ok) {
    const body = await res.json();
    throw new Error(body.error?.message || `HTTP ${res.status}`);
  }

  const chunks = [];
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();

    for (const line of lines) {
      if (!line.startsWith('data: ') || line === 'data: [DONE]') continue;
      try {
        const chunk = JSON.parse(line.slice(6));
        chunks.push(chunk);
        const delta = chunk.choices?.[0]?.delta;
        if (delta?.content) process.stdout.write(delta.content);
      } catch {}
    }
  }

  console.log(`\n\n接收 ${chunks.length} 个 chunk`);
  const result = openaiChat.parseStreamChunks(chunks);
  console.log('流式文本长度:', result.text.length);
  if (chunks.length < 3) throw new Error('流式 chunk 数量过少');
});

console.log('\n' + '='.repeat(60));
console.log('所有测试完成');
console.log('='.repeat(60));
