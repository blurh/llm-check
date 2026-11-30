import { randomUUID } from 'node:crypto';
import { providers, request, requestStream } from './providers.mjs';

export const featureCases = [
  ['connectivity', '连通性'], ['streaming', '流式输出'], ['image_vision', '图片理解'],
  ['thinking', 'Thinking'], ['tool_call', '工具调用'],
  ['thinking_context', '多轮上下文'], ['tampered_signature', '篡改签名'],
  ['cache_write', '缓存写入'], ['cache_read_multiround', '缓存读取（多轮）'],
  ['message_id_consistency', 'Message ID 前缀一致性'],
];

const TEST_IMAGE_B64 = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAI0lEQVR4nGO4Y2REEmKgr4b/uMFAaUDTRqynRzUMdFoiBgEAXI+TgFIzyEQAAAAASUVORK5CYII=';
// 16×16 PNG: red background with white cross

const longText = Array.from({ length: 220 }, (_, i) =>
  `Section ${i + 1}. Review the API contract for consistent naming, stable identifiers, clear error messages, accurate examples, and explicit retry limits.`,
).join('\n');
const reasoningPrompt = 'Prove that there are infinitely many primes. Give a concise proof.';
const toolPrompt = 'Call both get_weather and get_current_time for Paris, France in this turn. Use the tools rather than guessing.';
const tokenSamples = [
  ['short', '短文本', 'Reply with the number 7.', false],
  ['long', '长文本', longText.slice(0, 1400) + '\nReply with the number 7.', false],
  ['tools', '工具调用', toolPrompt, true],
];

export const tokenCases = tokenSamples.map(([sample, label]) => [`token_${sample}`, label]);

const result = (status, detail) => ({ status, detail });
const skip = detail => result('unsupported', detail);
const unknown = detail => result('inconclusive', detail);
const pass = detail => result('pass', detail);
const fail = detail => result('fail', detail);
const observed = value => Number.isSafeInteger(value) && value >= 0;
const usageDetail = usage => Object.entries(usage).filter(([, value]) => observed(value))
  .map(([key, value]) => `${key}=${value}`).join(' · ') || 'usage 缺失';
const isSignatureError = body => {
  const message = typeof body === 'string' ? body : body?.error?.message ?? body?.message ?? '';
  return typeof message === 'string' && /(?:invalid|incorrect|mismatch|malformed|verification failed|could not verify).{0,45}signatur|signatur.{0,45}(?:invalid|incorrect|mismatch|malformed|failed|could not be verified)/i.test(message);
};

export async function runTarget(target, selectedTests, report, onChange, cancelSignal = { cancelled: false }) {
  const provider = providers[target.provider];
  const selected = new Set(selectedTests);
  report.state = 'running';
  onChange();

  async function call(label, history, options = {}) {
    const payload = provider.request(target, history, options);
    const exchange = await request(provider, target, payload);
    let reply;
    if (!exchange.error) {
      try {
        reply = provider.parse(exchange.body);
      } catch {
        exchange.error = '响应结构与所选协议不符';
      }
    }
    report.exchanges.push({
      label, request: structuredClone(payload), response: exchange.body, status: exchange.status,
      durationMs: exchange.durationMs, error: exchange.error, id: reply?.id, usage: reply?.usage,
    });
    onChange();
    return { ...exchange, reply };
  }

  async function check(id, test) {
    if (!selected.has(id)) return;
    if (cancelSignal.cancelled) {
      report.checks[id] = result('cancelled', '任务已取消');
      onChange();
      return;
    }
    if (report._aborted) {
      report.checks[id] = result('skipped', '连通性测试失败，已跳过');
      onChange();
      return;
    }
    try {
      report.checks[id] = await test();
    } catch {
      report.checks[id] = unknown('无法解析响应或构造后续请求，详见请求记录');
    }
    onChange();
  }

  await check('connectivity', async () => {
    const { error, reply, durationMs, body, status } = await call('connectivity', provider.user('Reply with a short greeting.'));
    if (error) {
      report._aborted = true;
      // 提取响应体中的错误详情
      let detail = error;
      if (body && typeof body === 'object') {
        const msg = body?.error?.message ?? body?.error ?? body?.message;
        if (typeof msg === 'string' && msg.trim()) detail = `${error} · ${msg.slice(0, 200)}`;
      } else if (typeof body === 'string' && body.trim()) {
        detail = `${error} · ${body.slice(0, 200)}`;
      }
      return fail(detail);
    }
    if (!reply.text.trim()) {
      report._aborted = true;
      return fail('响应缺少文本');
    }
    return pass(`${durationMs} ms · ${reply.text.slice(0, 120)}`);
  });

  await check('streaming', async () => {
    const payload = provider.request(target, provider.user('Reply with a short greeting.'), { max: 256 });
    const streamPayload = provider.streamPayload(payload);
    const streamTarget = { ...target, endpoint: provider.streamEndpoint(target.endpoint) };
    const { error, firstChunkMs, durationMs, chunks } = await requestStream(provider, streamTarget, streamPayload);
    report.exchanges.push({
      label: 'streaming', request: structuredClone(streamPayload),
      response: { chunkCount: chunks.length },
      status: error ? null : 200, durationMs, error,
    });
    onChange();
    if (error) return fail(error);
    if (chunks.length === 0) return fail('未收到任何 SSE 数据块');
    if (chunks.length === 1) return unknown(`仅收到 1 个数据块，可能为伪流式（${firstChunkMs} ms）`);
    const { text } = provider.parseStreamChunks(chunks);
    if (!text.trim()) return unknown(`收到 ${chunks.length} 个数据块，但未解析到文本内容`);
    return pass(`${chunks.length} 个数据块，首块 ${firstChunkMs} ms，总计 ${durationMs} ms`);
  });

  await check('image_vision', async () => {
    const history = provider.imageUser('This image contains a shape on a colored background. Describe the background color and the shape color in one sentence.', TEST_IMAGE_B64);
    const { error, reply, durationMs } = await call('image_vision', history);
    if (error) return fail(error);
    const text = reply.text.toLowerCase();
    const hasRed = /red|scarlet|crimson/.test(text);
    const hasWhite = /white|cross|shape/.test(text);
    if (!reply.text.trim()) return fail('响应缺少文本');
    if (hasRed && hasWhite) return pass(`${durationMs} ms · ${reply.text.slice(0, 120)}`);
    return unknown(`响应未提及预期颜色，实际返回：${reply.text.slice(0, 120)}`);
  });

  await check('thinking', async () => {
    if (target.thinking === false) return skip('此模型禁用了 Thinking 测试');
    const { error, reply } = await call('thinking', provider.user(reasoningPrompt), { thinking: true, max: 4096 });
    if (error) return fail(error);
    return reply.thinking ? pass(usageDetail(reply.usage)) : unknown('未观察到推理块或推理 token');
  });
  await check('tool_call', async () => {
    if (target.tools === false) return skip('此模型禁用了工具调用测试');
    const { error, reply } = await call('tool_call', provider.user(toolPrompt), { useTools: true, max: 1024 });
    if (error) return fail(error);
    const valid = ['get_weather', 'get_current_time'].every(name =>
      reply.tools.some(tool => tool.name === name && typeof tool.args?.city === 'string' && /\bParis\b/i.test(tool.args.city)),
    );
    return valid ? pass('两个工具均已调用，city 参数正确') :
      fail(`预期两个工具及 Paris 参数。实际调用 ${reply.tools.map(tool => tool.name).join('、') || '无'}`);
  });
  await check('thinking_context', async () => {
    if (target.thinking === false) return skip('此模型禁用了 Thinking 测试');
    const marker = `CTX-${randomUUID().slice(0, 8)}`;
    const history = provider.user(`Remember this reference code for my next question: ${marker}. Reply only with ACK.`);
    const options = { thinking: true, max: 4096 };
    const first = await call('thinking_context_turn1', history, options);
    if (first.error || !first.reply.assistant.length) return fail(first.error ?? '首轮没有可回传的助手消息');
    const second = await call('thinking_context_turn2',
      [...history, ...first.reply.assistant, ...provider.user('What reference code did I ask you to remember? Think briefly and reply with the code.')], options);
    if (second.error) return fail(second.error);
    if (!second.reply.text.includes(marker)) return fail('第二轮未复述首轮标识');
    return second.reply.thinking ? pass('第二轮保留上下文且返回推理信号') :
      unknown('第二轮保留上下文，未观察到推理信号');
  });
  await check('tampered_signature', async () => {
    if (target.provider !== 'claude' || target.thinking === false || target.tools === false) {
      return skip('此用例要求 Claude Messages 的 Thinking 和工具调用');
    }
    const options = { thinking: true, useTools: true, max: 4096 };
    const history = provider.user('Think briefly, then call get_weather for Paris. After receiving the result, quote its marker.');
    const first = await call('tampered_signature_turn1', history, options);
    if (first.error) return unknown(first.error);
    const blocks = first.reply.assistant[0].content;
    const index = blocks.findIndex(part => part.type === 'thinking' && typeof part.signature === 'string' && part.signature.length);
    if (index < 0 || !first.reply.tools.length) return unknown('首轮未同时返回可校验的签名和工具调用');
    const results = provider.toolResults(blocks);
    const control = await call('tampered_signature_control', [...history, ...first.reply.assistant, ...results], options);
    if (control.error || !control.reply.text.includes('MOCK_TOOL_RESULT')) {
      return unknown(`原始签名的对照请求未成功完成续写。 ${control.error ?? '未返回工具结果标记'}`);
    }
    const modified = blocks.map((part, i) => {
      if (i !== index) return part;
      const signature = part.signature;
      const middle = Math.floor(signature.length / 2);
      return { ...part, signature: signature.slice(0, middle) + (signature[middle] === 'A' ? 'B' : 'A') + signature.slice(middle + 1) };
    });
    const candidate = await call('tampered_signature_modified',
      [...history, { role: 'assistant', content: modified }, ...results], options);
    if (!candidate.error) return fail('改动签名后仍接受了请求');
    if ([400, 422].includes(candidate.status) && isSignatureError(candidate.body)) {
      return pass('原始签名续写成功，改动后返回明确的签名校验错误');
    }
    return unknown(`上游拒绝了请求，但没有明确指向签名校验。 ${candidate.error}`);
  });

  const cachePrefix = () => `Run reference ${randomUUID()}\n${longText}`;
  await check('cache_write', async () => {
    if (target.cache === false || target.provider === 'gemini') return skip('此适配器未启用可验证的缓存写入');
    const { error, reply } = await call('cache_write', provider.user('Reply only with OK.'), { system: cachePrefix(), max: 1024 });
    if (error) return fail(error);
    const { usage } = reply;
    if (!observed(usage.cacheWrite)) return unknown('响应未提供有效的缓存写入计数');
    if (!observed(usage.input) || (usage.cacheRead !== undefined && !observed(usage.cacheRead))) {
      return fail(`usage 计数字段异常。 ${usageDetail(usage)}`);
    }
    if (target.provider === 'openai' && usage.cacheWrite + (usage.cacheRead ?? 0) > usage.input) {
      return fail(`缓存用量超过总输入。 ${usageDetail(usage)}`);
    }
    return usage.cacheWrite > 0 ? pass(usageDetail(usage)) : fail(`未发生缓存写入。 ${usageDetail(usage)}`);
  });
  await check('cache_read_multiround', async () => {
    if (target.cache === false) return skip('此模型禁用了缓存测试');
    const options = { system: cachePrefix(), max: 1024 };
    const history = [];
    let hits = 0;
    let observedRounds = 0;
    for (let i = 0; i <= 5; i++) {
      history.push(...provider.user(`Round ${i + 1}. Reply only with OK.`));
      const { error, reply } = await call(`cache_read_multiround_turn${i + 1}`, history, options);
      if (error || !reply.assistant.length) {
        return unknown(`第 ${i + 1} 轮中断，已命中 ${hits}/5。 ${error ?? '缺少助手消息'}`);
      }
      if (i > 0 && observed(reply.usage.cacheRead)) {
        observedRounds++;
        if (reply.usage.cacheRead > 0) hits++;
      }
      history.push(...reply.assistant);
    }
    const detail = `命中 ${hits}/5 轮，${observedRounds}/5 轮提供读取计数。预热轮不计入`;
    if (hits === 5) return pass(detail);
    return observedRounds === 5 ? fail(detail) : unknown(detail);
  });
  await check('message_id_consistency', async () => {
    if (target.provider !== 'claude') return skip('此用例检查 Claude Messages 的消息 ID');
    const samples = report.exchanges.filter(item => !item.error);
    for (let i = 1; samples.length < 2 && i <= 2; i++) {
      await call(`message_id_sample_${i}`, provider.user('Reply with a short greeting.'));
      const exchange = report.exchanges.at(-1);
      if (!exchange.error) samples.push(exchange);
    }
    if (samples.length < 2) return unknown('至少需要两个成功响应');
    const prefixes = new Set();
    for (const { id, label } of samples) {
      if (typeof id !== 'string' || !/^.+_[^_]+$/.test(id)) return fail(`${label} 缺少可比较的消息 ID`);
      prefixes.add(id.slice(0, id.lastIndexOf('_')));
    }
    const detail = `${samples.length} 个响应，前缀 ${[...prefixes].join('、')}`;
    return prefixes.size === 1 ? pass(detail) : fail(detail);
  });

  for (const [sample, , prompt, useTools] of tokenSamples) {
    if (!selected.has(`token_${sample}`)) continue;
    if (cancelSignal.cancelled) {
      report.tokens.push({ sample, baseline: 'cancelled', consensus: 'cancelled', error: '任务已取消' });
      onChange();
      continue;
    }
    if (report._aborted) {
      report.tokens.push({ sample, baseline: 'skipped', consensus: 'skipped', error: '连通性测试失败，已跳过' });
      onChange();
      continue;
    }
    if (useTools && target.tools === false) {
      report.tokens.push({ sample, baseline: 'unsupported', consensus: 'unsupported', error: '此模型禁用了工具调用测试' });
      onChange();
      continue;
    }
    const { error, reply, status } = await call(`token_${sample}`, provider.user(prompt), { useTools, max: 512 });
    const input = reply?.usage.input;
    const expected = target.baseline?.[sample];
    report.tokens.push({ sample, httpStatus: status, input, thinking: reply?.usage.thinking, expected,
      baseline: !observed(expected) ? 'not_configured' : !observed(input) ? 'inconclusive' : input === expected ? 'pass' : 'fail',
      error: error ?? (observed(input) ? null : '缺少有效的输入 token 计数'),
    });
    onChange();
  }
  report.state = 'complete';
  onChange();
}

export function compareTokens(reports) {
  const groups = new Map();
  for (const report of reports) {
    for (const token of report.tokens) {
      if (token.consensus === 'unsupported') continue;
      const key = JSON.stringify([report.provider, report.comparisonModel, token.sample]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ channel: report.id, token });
    }
  }
  for (const entries of groups.values()) {
    const votes = new Map();
    const voters = new Set();
    for (const { channel, token } of entries) {
      if (token.error || voters.has(channel)) continue;
      voters.add(channel);
      votes.set(token.input, (votes.get(token.input) ?? 0) + 1);
    }
    const majority = [...votes].find(([, count]) => count > voters.size / 2)?.[0];
    for (const { token } of entries) {
      token.voters = voters.size;
      token.consensusValue = voters.size >= 3 ? majority : undefined;
      token.consensus = token.error ? 'inconclusive' : voters.size < 3 ? 'insufficient_channels' :
        majority === undefined ? 'no_majority' : token.input === majority ? 'pass' : 'fail';
    }
  }
}
