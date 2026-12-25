/**
 * Text-model checks (migrated from checks.mjs).
 * Exported as runTextTarget(ctx) so the dispatcher can call it.
 */

import { randomUUID } from 'node:crypto';
import { result, skip, unknown, pass, fail, probed, observed, usageDetail, applyMshUsage } from './_shared.mjs';
import { request, requestStream, requestWithHeaders } from '../providers/index.mjs';

const TEST_IMAGE_B64 = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAI0lEQVR4nGO4Y2REEmKgr4b/uMFAaUDTRqynRzUMdFoiBgEAXI+TgFIzyEQAAAAASUVORK5CYII=';
// 16×16 PNG: red background with white cross

const longText = Array.from({ length: 220 }, (_, i) =>
  `Section ${i + 1}. Review the API contract for consistent naming, stable identifiers, clear error messages, accurate examples, and explicit retry limits.`,
).join('\n');
const reasoningPrompt = 'Prove that there are infinitely many primes. Give a concise proof.';
const toolPrompt = 'Call both get_weather and get_current_time for Paris, France in this turn. Use the tools rather than guessing.';

export const tokenSamples = [
  ['short', '短文本', 'Reply with the number 7.', false],
  ['long', '长文本', longText.slice(0, 1400) + '\nReply with the number 7.', false],
  ['tools', '工具调用', toolPrompt, true],
];

const isSignatureError = body => {
  const message = typeof body === 'string' ? body : body?.error?.message ?? body?.message ?? '';
  return typeof message === 'string' && /(?:invalid|incorrect|mismatch|malformed|verification failed|could not verify).{0,45}signatur|signatur.{0,45}(?:invalid|incorrect|mismatch|malformed|failed|could not be verified)/i.test(message);
};

export async function runTextTarget({ target, provider, report, onChange, selected, cancelSignal }) {
  async function call(label, history, options = {}) {
    const payload = provider.request(target, history, options);
    const exchange = await request(provider, target, payload);
    let reply;
    if (!exchange.error) {
      try { reply = provider.parse(exchange.body); } catch {
        exchange.error = '响应结构与所选协议不符';
      }
    }
    if (reply) reply.usage = applyMshUsage(reply.usage, exchange.headers);
    report.exchanges.push({
      label, request: structuredClone(payload), response: exchange.body, status: exchange.status,
      durationMs: exchange.durationMs, error: exchange.error, id: reply?.id, usage: reply?.usage,
      headers: exchange.headers, requestId: exchange.requestId,
    });
    onChange();
    return { ...exchange, reply };
  }

  async function callWithHeaders(label, history, options = {}) {
    const payload = provider.request(target, history, options);
    const exchange = await requestWithHeaders(provider, target, payload);
    let reply;
    if (!exchange.error) {
      try { reply = provider.parse(exchange.body); } catch {
        exchange.error = '响应结构与所选协议不符';
      }
    }
    report.exchanges.push({
      label, request: structuredClone(payload), response: exchange.body, status: exchange.status,
      durationMs: exchange.durationMs, error: exchange.error, id: reply?.id, usage: reply?.usage,
      headers: exchange.headers, requestId: exchange.requestId,
    });
    onChange();
    return { ...exchange, reply };
  }

  async function check(id, test) {
    if (!selected.has(id)) return;
    if (cancelSignal.cancelled) {
      report.checks[id] = result('cancelled', '任务已取消'); onChange(); return;
    }
    if (report._aborted) {
      report.checks[id] = result('skipped', '连通性测试失败，已跳过'); onChange(); return;
    }
    try { report.checks[id] = await test(); } catch {
      report.checks[id] = unknown('无法解析响应或构造后续请求，详见请求记录');
    }
    onChange();
  }

  await check('connectivity', async () => {
    const { error, reply, durationMs, body, status } = await call('connectivity', provider.user('Reply with a short greeting.'));
    if (error) {
      report._aborted = true;
      let detail = error;
      if (body && typeof body === 'object') {
        const msg = body?.error?.message ?? body?.error ?? body?.message;
        if (typeof msg === 'string' && msg.trim()) detail = `${error} · ${msg.slice(0, 200)}`;
      } else if (typeof body === 'string' && body.trim()) {
        detail = `${error} · ${body.slice(0, 200)}`;
      }
      return fail(detail);
    }
    if (!reply.text.trim()) { report._aborted = true; return fail('响应缺少文本'); }
    return pass(`${durationMs} ms · ${reply.text.slice(0, 120)}`);
  });

  await check('streaming', async () => {
    const payload = provider.request(target, provider.user('Reply with a short greeting.'), { max: 256 });
    const streamPayload = provider.streamPayload(payload);
    const streamTarget = { ...target, endpoint: provider.streamEndpoint(target.endpoint) };
    const { error, firstChunkMs, durationMs, chunks, requestId } = await requestStream(provider, streamTarget, streamPayload);
    report.exchanges.push({
      label: 'streaming', request: structuredClone(streamPayload),
      response: { chunkCount: chunks.length }, status: error ? null : 200, durationMs, error, requestId,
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
    const history = provider.user(reasoningPrompt);
    // Claude：先强制思考（enabled），这样没有推理信号就不能归因于"模型自己选择不思考"。
    // 渠道自己配置了 thinking 参数、或非 Claude 协议时，保持原来的请求方式。
    const canForce = target.provider === 'claude' && target.thinking == null;
    let forced = canForce;
    let attempt = await call('thinking', history, { thinking: true, thinkingMode: canForce ? 'enabled' : undefined, max: 4096 });
    if (forced && attempt.error && [400, 422].includes(attempt.status)) {
      // 上游不接受强制模式（部分新模型只支持自适应）：回退到自适应重试
      forced = false;
      attempt = await call('thinking_fallback_adaptive', history, { thinking: true, max: 4096 });
    }
    const { error, reply } = attempt;
    if (error) return fail(error);
    const mode = forced ? '强制思考' : (canForce ? '自适应（强制模式不被接受，已回退）' : '自适应');
    if (reply.thinking) return pass(`${mode} · ${usageDetail(reply.usage)}`);
    // 强制思考却没有任何推理信号：不是模型选择不思考，而是上游不支持或把推理剥离了
    if (forced) return fail('已强制开启思考，响应仍无推理块且 thinking_tokens 为 0，上游可能不支持或剥离了推理');
    return unknown(`${mode} 下未观察到推理块或推理 token，无法区分"模型选择不思考"与"上游不支持"`);
  });

  await check('tool_call', async () => {
    if (target.tools === false) return skip('此模型禁用了工具调用测试');
    const { error, reply } = await call('tool_call', provider.user(toolPrompt), { useTools: true, max: 1024 });
    if (error) return fail(error);
    const valid = ['get_weather', 'get_current_time'].every(name =>
      reply.tools.some(tool => tool.name === name && typeof tool.args?.city === 'string' && /\bParis\b/i.test(tool.args.city)));
    return valid ? pass('两个工具均已调用，city 参数正确') :
      fail(`预期两个工具及 Paris 参数。实际调用 ${reply.tools.map(t => t.name).join('、') || '无'}`);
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
    return second.reply.thinking ? pass('第二轮保留上下文且返回推理信号') : unknown('第二轮保留上下文，未观察到推理信号');
  });

  await check('tampered_signature', async () => {
    if (target.provider !== 'claude' || target.thinking === false || target.tools === false)
      return skip('此用例要求 Claude Messages 的 Thinking 和工具调用');
    const options = { thinking: true, useTools: true, max: 4096 };
    const history = provider.user('Think briefly, then call get_weather for Paris. After receiving the result, quote its marker.');
    const first = await call('tampered_signature_turn1', history, options);
    if (first.error) return unknown(first.error);
    const blocks = first.reply.assistant[0].content;
    const index = blocks.findIndex(part => part.type === 'thinking' && typeof part.signature === 'string' && part.signature.length);
    if (index < 0 || !first.reply.tools.length) return unknown('首轮未同时返回可校验的签名和工具调用');
    const results = provider.toolResults(blocks);
    const control = await call('tampered_signature_control', [...history, ...first.reply.assistant, ...results], options);
    if (control.error || !control.reply.text.includes('MOCK_TOOL_RESULT'))
      return unknown(`原始签名的对照请求未成功完成续写。 ${control.error ?? '未返回工具结果标记'}`);
    const modified = blocks.map((part, i) => {
      if (i !== index) return part;
      const sig = part.signature, mid = Math.floor(sig.length / 2);
      return { ...part, signature: sig.slice(0, mid) + (sig[mid] === 'A' ? 'B' : 'A') + sig.slice(mid + 1) };
    });
    const candidate = await call('tampered_signature_modified',
      [...history, { role: 'assistant', content: modified }, ...results], options);
    if (!candidate.error) return fail('改动签名后仍接受了请求');
    if ([400, 422].includes(candidate.status) && isSignatureError(candidate.body))
      return pass('原始签名续写成功，改动后返回明确的签名校验错误');
    return unknown(`上游拒绝了请求，但没有明确指向签名校验。 ${candidate.error}`);
  });

  const cachePrefix = () => `Run reference ${randomUUID()}\n${longText}`;
  await check('cache_write', async () => {
    if (target.cache === false || target.provider === 'gemini') return skip('此适配器未启用可验证的缓存写入');
    const { error, reply } = await call('cache_write', provider.user('Reply only with OK.'), { system: cachePrefix(), max: 1024 });
    if (error) return fail(error);
    const { usage } = reply;
    if (!observed(usage.cacheWrite)) return unknown('响应未提供有效的缓存写入计数');
    if (!observed(usage.input) || (usage.cacheRead !== undefined && !observed(usage.cacheRead)))
      return fail(`usage 计数字段异常。 ${usageDetail(usage)}`);
    if (target.provider === 'openai' && usage.cacheWrite + (usage.cacheRead ?? 0) > usage.input)
      return fail(`缓存用量超过总输入。 ${usageDetail(usage)}`);
    return usage.cacheWrite > 0 ? pass(usageDetail(usage)) : fail(`未发生缓存写入。 ${usageDetail(usage)}`);
  });

  await check('cache_ttl_5m_1h', async () => {
    // 各协议的 TTL 写入量响应头前缀：Claude 与 Kimi (openai-chat)
    const ttlHeaderPrefix = {
      claude: 'anthropic-prompt-caching-write-input-tokens-',
      'openai-chat': 'msh-usage-cache-write-tokens-',
    }[target.provider];
    if (!ttlHeaderPrefix) return skip('此测试检查 Claude / Kimi 的缓存 TTL 响应头');
    if (target.cache === false) return skip('此模型禁用了缓存测试');
    const prefix5m = `Reference 5m ${randomUUID()}\n${longText}`;
    const prefix1h = `Reference 1h ${randomUUID()}\n${longText}`;
    const { error: err5m, reply: reply5m, headers: headers5m } = await callWithHeaders(
      'cache_ttl_5m', provider.user('Reply with OK.'), { system: prefix5m, cacheTTL: '5m', max: 1024 },
    );
    const { error: err1h, reply: reply1h, headers: headers1h } = await callWithHeaders(
      'cache_ttl_1h', provider.user('Reply with OK.'), { system: prefix1h, cacheTTL: '1h', max: 1024 },
    );
    if (err5m || err1h) return fail(`请求失败：${err5m ?? err1h}`);
    const header5m = headers5m?.[`${ttlHeaderPrefix}5m`];
    const header1h = headers1h?.[`${ttlHeaderPrefix}1h`];
    if (!header5m && !header1h) return unknown('响应头缺少 5m 和 1h 缓存写入量，可能被代理剥离');
    const write5m = Number(header5m) || 0;
    const write1h = Number(header1h) || 0;
    if (write5m > 0 && write1h > 0) return pass(`5m 写入 ${write5m} tokens，1h 写入 ${write1h} tokens`);
    if (write5m > 0 || write1h > 0) return unknown(`仅一个 TTL 透传：5m=${write5m}, 1h=${write1h}`);
    return fail('两个 TTL 的缓存写入量均为 0');
  });

  await check('cache_read_multiround', async () => {
    if (target.cache === false) return skip('此模型禁用了缓存测试');
    const options = { system: cachePrefix(), max: 1024 };
    const history = [];
    let hits = 0, observedRounds = 0;
    for (let i = 0; i <= 5; i++) {
      history.push(...provider.user(`Round ${i + 1}. Reply only with OK.`));
      const { error, reply } = await call(`cache_read_multiround_turn${i + 1}`, history, options);
      if (error || !reply.assistant.length)
        return unknown(`第 ${i + 1} 轮中断，已命中 ${hits}/5。 ${error ?? '缺少助手消息'}`);
      if (i > 0 && observed(reply.usage.cacheRead)) { observedRounds++; if (reply.usage.cacheRead > 0) hits++; }
      history.push(...reply.assistant);
    }
    const detail = `命中 ${hits}/5 轮，${observedRounds}/5 轮提供读取计数。预热轮不计入`;
    if (hits === 5) return pass(detail);
    // Kimi (openai-chat) 的缓存读取只能看响应体的 prompt_tokens_details.cached_tokens，
    // 缺失即视为未透传缓存读取信息，判失败；其他协议缺失仍判无法判定
    const missingIsFail = target.provider === 'openai-chat';
    if (observedRounds < 5 && missingIsFail)
      return fail(`${detail}。响应体缺少 prompt_tokens_details.cached_tokens，未提供缓存读取信息`);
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

  await check('rate_probe', async () => {
    if (!['claude', 'openai', 'openai-legacy'].includes(target.provider))
      return skip('RPM/TPM 探测仅支持 Claude 和 OpenAI 协议');

    const MAX_REQUESTS = 200, WINDOW_MS = 62_000, concurrency = 5;
    const probePayload = provider.request(target, provider.user('Reply with the number 1.'), { max: 8 });
    const started = performance.now();
    let successCount = 0, totalInputTokens = 0;
    let rpmLimitHit = false, tpmLimitHit = false;
    let retryAfterSec = null, rateHeaders = {}, firstLimitMs = null;
    let requestsSent = 0, done = false;

    function parseLimit(body, headers) {
      if (target.provider === 'claude') {
        const reqR = headers['anthropic-ratelimit-requests-remaining'];
        const tokR = headers['anthropic-ratelimit-tokens-remaining'] ?? headers['anthropic-ratelimit-input-tokens-remaining'];
        const isHard = body?.error?.details?.error_code === 'enforced_spend_limit_reached';
        return { isRpm: reqR === '0' || (!tokR && !isHard), isTPM: tokR === '0', isHard };
      }
      const reqR = headers['x-ratelimit-remaining-requests'], tokR = headers['x-ratelimit-remaining-tokens'];
      const code = body?.error?.code ?? '';
      const isHard = code === 'insufficient_quota' || code === 'billing_hard_limit_reached';
      return { isRpm: reqR === '0' || (!tokR && !isHard), isTPM: tokR === '0', isHard };
    }

    async function worker() {
      while (!done && requestsSent < MAX_REQUESTS && performance.now() - started < WINDOW_MS) {
        if (cancelSignal.cancelled) { done = true; break; }
        requestsSent++;
        const { status, body, error, headers } = await requestWithHeaders(provider, target, probePayload);
        const elapsed = performance.now() - started;
        if (status === 429) {
          if (firstLimitMs === null) firstLimitMs = elapsed;
          rateHeaders = headers;
          const retryRaw = headers['retry-after'] ?? null;
          if (retryRaw && !isNaN(Number(retryRaw))) retryAfterSec = Number(retryRaw);
          const { isRpm, isTPM, isHard } = parseLimit(body, headers);
          if (isRpm) rpmLimitHit = true;
          if (isTPM) tpmLimitHit = true;
          if (isHard) { done = true; break; }
        } else if (!error) {
          successCount++;
          totalInputTokens += body?.usage?.input_tokens ?? body?.usage?.prompt_tokens ?? 0;
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, worker));
    const elapsedMin = (performance.now() - started) / 60_000;
    const actualRpm = elapsedMin > 0 ? Math.round(successCount / elapsedMin) : 0;
    const actualTpm = elapsedMin > 0 ? Math.round(totalInputTokens / elapsedMin) : 0;

    const h = rateHeaders;
    const headerInfo = [
      h['anthropic-ratelimit-requests-limit'] ?? h['x-ratelimit-limit-requests'] ? `RPM 上限: ${h['anthropic-ratelimit-requests-limit'] ?? h['x-ratelimit-limit-requests']}` : null,
      h['anthropic-ratelimit-tokens-limit'] ?? h['x-ratelimit-limit-tokens'] ? `TPM 上限: ${h['anthropic-ratelimit-tokens-limit'] ?? h['x-ratelimit-limit-tokens']}` : null,
    ].filter(Boolean).join('，');

    const limitInfo = rpmLimitHit || tpmLimitHit
      ? `触发限流（${[rpmLimitHit && 'RPM', tpmLimitHit && 'TPM'].filter(Boolean).join('+')}）` +
        (retryAfterSec != null ? `，retry-after: ${retryAfterSec}s` : '') +
        (firstLimitMs != null ? `，限流触发于 ${(firstLimitMs / 1000).toFixed(1)}s` : '')
      : `未触发限流（${requestsSent} 次请求内）`;

    return probed([`成功 ${successCount} 次`, `实测 RPM ≈ ${actualRpm}`, `实测 TPM ≈ ${actualTpm}`, limitInfo, headerInfo || null].filter(Boolean).join(' · '));
  });

  for (const [sample, , prompt, useTools] of tokenSamples) {
    if (!selected.has(`token_${sample}`)) continue;
    if (cancelSignal.cancelled) {
      report.tokens.push({ sample, baseline: 'cancelled', consensus: 'cancelled', error: '任务已取消' }); onChange(); continue;
    }
    if (report._aborted) {
      report.tokens.push({ sample, baseline: 'skipped', consensus: 'skipped', error: '连通性测试失败，已跳过' }); onChange(); continue;
    }
    if (useTools && target.tools === false) {
      report.tokens.push({ sample, baseline: 'unsupported', consensus: 'unsupported', error: '此模型禁用了工具调用测试' }); onChange(); continue;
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
