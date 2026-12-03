/**
 * Image-generation provider adapters.
 * API shape follows the OpenAI Images API (POST /v1/images/generations),
 * which most relays expose for t2i models.
 *
 * request(target, options) — options: prompt, n, size, quality, responseFormat
 * parse(body) — normalizes to { images: [{ url, b64, revisedPrompt }], usage }
 */

export const openaiImage = {
  endpoint: 'https://api.openai.com/v1/images/generations',
  headers: key => ({ authorization: `Bearer ${key}` }),
  request(target, { prompt, n, size, quality, responseFormat, background, outputFormat, style }) {
    return {
      model: target.model,
      prompt,
      ...(n && { n }),
      ...(size && { size }),
      ...(quality && { quality }),
      ...(style && { style }),
      ...(responseFormat && { response_format: responseFormat }),
      ...(background && { background }),
      ...(outputFormat && { output_format: outputFormat }),
    };
  },
  parse(body) {
    const data = body?.data ?? [];
    return {
      created: body?.created,
      images: data.map(item => ({
        url: item?.url ?? null,
        b64: item?.b64_json ?? null,
        revisedPrompt: item?.revised_prompt ?? null,
      })),
      usage: body?.usage ?? null,
    };
  },
};

/**
 * Gemini image generation adapter.
 * Uses the same generateContent endpoint as text, but with
 * responseModalities: ["IMAGE"] and reads inlineData from response parts.
 */
export const geminiImage = {
  endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
  headers: key => ({ 'x-goog-api-key': key }),
  request(target, { prompt, size, n }) {
    // Gemini imagen models use aspectRatio instead of size
    const aspectRatio = size ? sizeToAspectRatio(size) : '1:1';
    return {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ['IMAGE'],
        ...(n && { candidateCount: n }),
        imageGenerationConfig: { aspectRatio },
      },
    };
  },
  parse(body) {
    const candidates = body?.candidates ?? [];
    const images = [];
    for (const candidate of candidates) {
      const parts = candidate?.content?.parts ?? [];
      for (const part of parts) {
        if (part?.inlineData?.data) {
          images.push({
            url: null,
            b64: part.inlineData.data,
            mimeType: part.inlineData.mimeType ?? 'image/png',
            revisedPrompt: null,
          });
        }
      }
    }
    return { images, usage: body?.usageMetadata ?? null };
  },
};

function sizeToAspectRatio(size) {
  const map = {
    '1024x1024': '1:1',
    '1792x1024': '16:9',
    '1024x1792': '9:16',
    '1280x720':  '16:9',
    '720x1280':  '9:16',
    '1024x768':  '4:3',
    '768x1024':  '3:4',
  };
  return map[size] ?? '1:1';
}
