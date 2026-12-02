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
