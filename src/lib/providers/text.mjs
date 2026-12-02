/**
 * Text-model provider adapters (claude / gemini / openai).
 * Each adapter: headers, user, imageUser, request, parse, streamPayload,
 * streamEndpoint, parseStreamChunks, toolResults?
 */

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

export const claude = {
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
};

export const gemini = {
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
};

export const openai = {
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
};
