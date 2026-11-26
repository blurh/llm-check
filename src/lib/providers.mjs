export const tools = [
  { name: 'get_weather', description: 'Get the weather in a city', parameters: {
    type: 'object', properties: { city: { type: 'string' } }, required: ['city'],
  } },
  { name: 'get_current_time', description: 'Get the local time in a city', parameters: {
    type: 'object', properties: { city: { type: 'string' } }, required: ['city'],
  } },
];

const partsText = (parts, predicate) => parts.filter(predicate).map(part => part.text ?? '').join('\n');
const configuredThinking = (target, fallback) => target.thinking ?? fallback;

export const providers = {
  claude: {
    endpoint: 'https://api.anthropic.com/v1/messages',
    headers: key => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01' }),
    user: text => [{ role: 'user', content: text }],
    imageUser(text, b64) {
      return [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: b64 } },
        { type: 'text', text },
      ]}];
    },
    request(target, history, { thinking, useTools, system, max = 512 }) {
      return {
        model: target.model, messages: history, max_tokens: max,
        ...(system && { system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }] }),
        ...(thinking && { thinking: configuredThinking(target, { type: 'adaptive' }) }),
        ...(useTools && { tools: tools.map(({ parameters, ...tool }) => ({ ...tool, input_schema: parameters })) }),
      };
    },
    parse(body) {
      const blocks = body.content ?? [];
      const usage = body.usage ?? {};

      // 检测 thinking：
      // 1. 检查是否有 thinking 或 redacted_thinking 块
      // 2. 检查 usage 中的 thinking tokens（有些代理可能剥离 thinking 块但保留 token 计数）
      const hasThinkingBlock = blocks.some(part => ['thinking', 'redacted_thinking'].includes(part.type));
      const hasThinkingTokens = (
        (typeof usage.thinking_tokens === 'number' && usage.thinking_tokens > 0) ||
        (typeof usage.extended_thinking_tokens === 'number' && usage.extended_thinking_tokens > 0)
      );

      return {
        id: body.id, text: partsText(blocks, part => part.type === 'text'),
        thinking: hasThinkingBlock || hasThinkingTokens,
        tools: blocks.filter(part => part.type === 'tool_use').map(part => ({ name: part.name, args: part.input })),
        assistant: [{ role: 'assistant', content: blocks }],
        usage: {
          input: usage.input_tokens,
          output: usage.output_tokens,
          cacheWrite: usage.cache_creation_input_tokens,
          cacheRead: usage.cache_read_input_tokens,
          thinking: usage.thinking_tokens ?? usage.extended_thinking_tokens,
        },
      };
    },
    streamPayload(payload) { return { ...payload, stream: true }; },
    streamEndpoint(endpoint) { return endpoint; },
    parseStreamChunks(chunks) {
      let text = '';
      for (const chunk of chunks) {
        if (chunk.type === 'content_block_delta' && chunk.delta?.type === 'text_delta') {
          text += chunk.delta.text ?? '';
        }
      }
      return { text };
    },
    toolResults(blocks) {
      return [{ role: 'user', content: blocks.filter(part => part.type === 'tool_use').map(part => ({
        type: 'tool_result', tool_use_id: part.id, content: JSON.stringify({ marker: 'MOCK_TOOL_RESULT', value: 'Sunny' }),
      })) }];
    },
  },
  gemini: {
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
    headers: key => ({ 'x-goog-api-key': key }),
    user: text => [{ role: 'user', parts: [{ text }] }],
    imageUser(text, b64) {
      return [{ role: 'user', parts: [
        { inlineData: { mimeType: 'image/png', data: b64 } },
        { text },
      ]}];
    },
    request(target, history, { thinking, useTools, system, max = 512 }) {
      return {
        contents: history,
        generationConfig: {
          maxOutputTokens: max,
          ...(thinking && { thinkingConfig: configuredThinking(target, { includeThoughts: true }) }),
        },
        ...(system && { systemInstruction: { parts: [{ text: system }] } }),
        ...(useTools && { tools: [{ functionDeclarations: tools }] }),
      };
    },
    parse(body) {
      const content = body.candidates?.[0]?.content;
      const parts = content?.parts ?? [];
      const usage = body.usageMetadata ?? {};
      return {
        id: body.responseId, text: partsText(parts, part => !part.thought),
        thinking: parts.some(part => part.thought || part.thoughtSignature) || usage.thoughtsTokenCount > 0,
        tools: parts.filter(part => part.functionCall).map(part => part.functionCall),
        assistant: content ? [content] : [],
        usage: { input: usage.promptTokenCount, output: usage.candidatesTokenCount,
          thinking: usage.thoughtsTokenCount, cacheRead: usage.cachedContentTokenCount },
      };
    },
    streamPayload(payload) { return payload; },
    streamEndpoint(endpoint) { return endpoint.replace(':generateContent', ':streamGenerateContent'); },
    parseStreamChunks(chunks) {
      let text = '';
      for (const chunk of chunks) {
        const parts = chunk.candidates?.[0]?.content?.parts ?? [];
        for (const part of parts) {
          if (!part.thought && typeof part.text === 'string') text += part.text;
        }
      }
      return { text };
    },
  },
  openai: {
    endpoint: 'https://api.openai.com/v1/responses',
    headers: key => ({ authorization: `Bearer ${key}` }),
    user: content => [{ role: 'user', content }],
    imageUser(text, b64) {
      return [{ role: 'user', content: [
        { type: 'image', image_url: { url: `data:image/png;base64,${b64}` } },
        { type: 'text', text },
      ]}];
    },
    request(target, history, { thinking, useTools, system, max = 512 }) {
      return {
        model: target.model, input: history, store: false, max_output_tokens: max,
        ...(thinking && { reasoning: configuredThinking(target, { effort: 'medium' }), include: ['reasoning.encrypted_content'] }),
        ...(system && { instructions: system }),
        ...(useTools && { tools: tools.map(tool => ({ type: 'function', ...tool })) }),
      };
    },
    parse(body) {
      const output = body.output ?? [];
      const usage = body.usage ?? {};
      return {
        id: body.id, text: partsText(output.flatMap(item => item.type === 'message' ? item.content ?? [] : []),
          part => part.type === 'output_text'),
        thinking: output.some(item => item.type === 'reasoning') || usage.output_tokens_details?.reasoning_tokens > 0,
        tools: output.filter(item => item.type === 'function_call').map(item => {
          let args;
          try { args = JSON.parse(item.arguments); } catch { args = null; }
          return { name: item.name, args };
        }),
        assistant: output,
        usage: { input: usage.input_tokens, output: usage.output_tokens,
          thinking: usage.output_tokens_details?.reasoning_tokens,
          cacheWrite: usage.input_tokens_details?.cache_write_tokens,
          cacheRead: usage.input_tokens_details?.cached_tokens },
      };
    },
    streamPayload(payload) { return { ...payload, stream: true }; },
    streamEndpoint(endpoint) { return endpoint; },
    parseStreamChunks(chunks) {
      let text = '';
      for (const chunk of chunks) {
        if (chunk.type === 'response.output_text.delta') text += chunk.delta ?? '';
      }
      return { text };
    },
  },
};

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
      let body;
      try { body = JSON.parse(raw); } catch { body = raw; }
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

export async function request(provider, target, payload) {
  const url = target.endpoint.replaceAll('{model}', encodeURIComponent(target.model));
  const started = performance.now();
  let status = null;
  let body = null;
  let error = null;

  // 调试日志（可通过环境变量启用）
  if (process.env.DEBUG_REQUESTS === '1') {
    console.log('\n[DEBUG] 发送请求:');
    console.log('  URL:', url);
    console.log('  Model:', target.model);
    console.log('  Headers:', JSON.stringify({ 'content-type': 'application/json', ...provider.headers(target.key) }, null, 2));
    console.log('  Payload:', JSON.stringify(payload, null, 2).slice(0, 500));
  }

  try {
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(target.timeoutMs),
      headers: { 'content-type': 'application/json', ...provider.headers(target.key) },
      body: JSON.stringify(payload),
    });
    status = response.status;
    const raw = await response.text();
    try { body = JSON.parse(raw); } catch { body = raw; }

    // 调试日志
    if (process.env.DEBUG_REQUESTS === '1') {
      console.log('\n[DEBUG] 收到响应:');
      console.log('  Status:', status);
      console.log('  Body:', typeof body === 'string' ? body.slice(0, 300) : JSON.stringify(body, null, 2).slice(0, 300));
    }

    if (!response.ok) error = `HTTP ${status}`;
    else if (!body || typeof body !== 'object' || Array.isArray(body)) error = '响应不是 JSON 对象';
    else if (body.error) error = '响应包含 API 错误';
  } catch (cause) {
    error = `${cause.name}: ${cause.message}`;
    if (process.env.DEBUG_REQUESTS === '1') {
      console.log('\n[DEBUG] 请求异常:', error);
    }
  }
  return { status, durationMs: Math.round(performance.now() - started), body, error };
}
