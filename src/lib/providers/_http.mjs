/**
 * Low-level HTTP helpers shared by all provider adapters.
 * No provider-specific logic lives here.
 */

export async function request(provider, target, payload) {
  const url = target.endpoint.replaceAll('{model}', encodeURIComponent(target.model));
  const started = performance.now();
  let status = null;
  let body = null;
  let error = null;
  const headers = {};

  if (process.env.DEBUG_REQUESTS === '1') {
    console.log('\n[DEBUG] 发送请求:', url, target.model);
  }

  try {
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(target.timeoutMs),
      headers: { 'content-type': 'application/json', ...provider.headers(target.key) },
      body: JSON.stringify(payload),
    });
    status = response.status;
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
  return { status, durationMs: Math.round(performance.now() - started), body, error, headers };
}

export async function requestStream(provider, target, payload) {
  const url = target.endpoint.replaceAll('{model}', encodeURIComponent(target.model));
  const started = performance.now();
  let status = null;
  let error = null;
  let firstChunkMs = null;
  const chunks = [];

  try {
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(target.timeoutMs),
      headers: { 'content-type': 'application/json', ...provider.headers(target.key) },
      body: JSON.stringify(payload),
    });
    status = response.status;
    if (!response.ok) {
      const raw = await response.text();
      let body; try { body = JSON.parse(raw); } catch { body = raw; }
      return { status, durationMs: Math.round(performance.now() - started), body, error: `HTTP ${status}`, firstChunkMs: null, chunks: [] };
    }
    if (!response.body) {
      return { status, durationMs: Math.round(performance.now() - started), body: null, error: '响应不支持流式读取', firstChunkMs: null, chunks: [] };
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
  return { status, durationMs: Math.round(performance.now() - started), chunks, error, firstChunkMs };
}

export async function requestWithHeaders(provider, target, payload) {
  const url = target.endpoint.replaceAll('{model}', encodeURIComponent(target.model));
  const started = performance.now();
  let status = null;
  let body = null;
  let error = null;
  let headers = {};

  try {
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(target.timeoutMs),
      headers: { 'content-type': 'application/json', ...provider.headers(target.key) },
      body: JSON.stringify(payload),
    });
    status = response.status;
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
  return { status, durationMs: Math.round(performance.now() - started), body, error, headers };
}
