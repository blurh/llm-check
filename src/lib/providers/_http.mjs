/**
 * Low-level HTTP helpers shared by all provider adapters.
 * No provider-specific logic lives here.
 */

/** 网关（one-api 系）在响应头里返回的请求 ID */
const REQUEST_ID_HEADER = 'x-oneapi-request-id';

export async function request(provider, target, payload, method = 'POST') {
  const baseUrl = target.endpoint ?? provider.endpoint;
  const url = baseUrl.replaceAll('{model}', encodeURIComponent(target.model));
  const started = performance.now();
  let status = null;
  let requestId = null;
  let body = null;
  let error = null;
  const headers = {};

  if (process.env.DEBUG_REQUESTS === '1') {
    console.log('\n[DEBUG] 发送请求:', method, url, target.model);
  }

  try {
    const opts = {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(target.timeoutMs ?? 120_000),
      headers: { ...provider.headers(target.key) },
    };
    if (method === 'POST' && payload !== null) {
      opts.headers['content-type'] = 'application/json';
      opts.body = JSON.stringify(payload);
    }
    const response = await fetch(url, opts);
    status = response.status;
    requestId = response.headers.get(REQUEST_ID_HEADER);
    // 保留 Kimi (Moonshot) 的 msh-usage-* 用量响应头，缓存检查要用
    for (const [k, v] of response.headers.entries()) {
      if (/^msh-usage-/i.test(k)) headers[k.toLowerCase()] = v;
    }
    const raw = await response.text();
    try { body = JSON.parse(raw); } catch { body = raw; }
    if (!response.ok) error = `HTTP ${status}`;
    else if (!body || typeof body !== 'object' || Array.isArray(body)) error = '响应不是 JSON 对象';
    else if (body.error) error = '响应包含 API 错误';
  } catch (cause) {
    error = `${cause.name}: ${cause.message}`;
  }
  return { status, durationMs: Math.round(performance.now() - started), body, error, headers, requestId };
}

export async function requestStream(provider, target, payload) {
  const baseUrl = target.endpoint ?? provider.endpoint;
  const url = baseUrl.replaceAll('{model}', encodeURIComponent(target.model));
  const started = performance.now();
  let status = null;
  let requestId = null;
  let error = null;
  let firstChunkMs = null;
  const chunks = [];

  try {
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(target.timeoutMs ?? 120_000),
      headers: { 'content-type': 'application/json', ...provider.headers(target.key) },
      body: JSON.stringify(payload),
    });
    status = response.status;
    requestId = response.headers.get(REQUEST_ID_HEADER);
    if (!response.ok) {
      const raw = await response.text();
      let body; try { body = JSON.parse(raw); } catch { body = raw; }
      return { status, durationMs: Math.round(performance.now() - started), body, error: `HTTP ${status}`, firstChunkMs: null, chunks: [], requestId };
    }
    if (!response.body) {
      return { status, durationMs: Math.round(performance.now() - started), body: null, error: '响应不支持流式读取', firstChunkMs: null, chunks: [], requestId };
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (firstChunkMs === null) firstChunkMs = Math.round(performance.now() - started);
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') continue;
        try { chunks.push(JSON.parse(data)); } catch { /* 忽略非 JSON 行 */ }
      }
    }
  } catch (cause) {
    error = `${cause.name}: ${cause.message}`;
  }
  return { status, durationMs: Math.round(performance.now() - started), chunks, error, firstChunkMs, requestId };
}

export async function requestWithHeaders(provider, target, payload) {
  const baseUrl = target.endpoint ?? provider.endpoint;
  const url = baseUrl.replaceAll('{model}', encodeURIComponent(target.model));
  const started = performance.now();
  let status = null;
  let requestId = null;
  let body = null;
  let error = null;
  let headers = {};

  try {
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(target.timeoutMs ?? 120_000),
      headers: { 'content-type': 'application/json', ...provider.headers(target.key) },
      body: JSON.stringify(payload),
    });
    status = response.status;
    requestId = response.headers.get(REQUEST_ID_HEADER);
    for (const [k, v] of response.headers.entries()) {
      if (/ratelimit|retry-after|prompt-caching|^msh-usage-/i.test(k)) headers[k] = v;
    }
    const raw = await response.text();
    try { body = JSON.parse(raw); } catch { body = raw; }
    if (!response.ok) error = `HTTP ${status}`;
    else if (!body || typeof body !== 'object' || Array.isArray(body)) error = '响应不是 JSON 对象';
    else if (body.error) error = '响应包含 API 错误';
  } catch (cause) {
    error = `${cause.name}: ${cause.message}`;
  }
  return { status, durationMs: Math.round(performance.now() - started), body, error, headers, requestId };
}
