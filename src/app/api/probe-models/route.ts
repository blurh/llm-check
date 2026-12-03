import { problem, send } from '@/lib/state';

const PROVIDERS: Record<string, {
  modelsUrl: (endpoint: string) => string;
  headers: (key: string) => Record<string, string>;
  parse: (body: any) => string[];
}> = {
  claude: {
    modelsUrl: (endpoint) => {
      const base = endpoint ? new URL(endpoint).origin : 'https://api.anthropic.com';
      return `${base}/v1/models`;
    },
    headers: (key) => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01' }),
    parse: (body) => (body.data ?? []).map((m: any) => m.id).filter(Boolean).sort(),
  },
  openai: {
    modelsUrl: (endpoint) => {
      const base = endpoint ? new URL(endpoint).origin : 'https://api.openai.com';
      return `${base}/v1/models`;
    },
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    parse: (body) => (body.data ?? []).map((m: any) => m.id).filter(Boolean).sort(),
  },
  'openai-legacy': {
    modelsUrl: (endpoint) => {
      const base = endpoint ? new URL(endpoint).origin : 'https://api.openai.com';
      return `${base}/v1/models`;
    },
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    parse: (body) => (body.data ?? []).map((m: any) => m.id).filter(Boolean).sort(),
  },
  'openai-image': {
    modelsUrl: (endpoint) => {
      const base = endpoint ? new URL(endpoint).origin : 'https://api.openai.com';
      return `${base}/v1/models`;
    },
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    parse: (body) => (body.data ?? [])
      .map((m: any) => m.id)
      .filter((id: string) => Boolean(id) && /dall-e|gpt-image/i.test(id))
      .sort(),
  },
  gemini: {
    modelsUrl: (endpoint) => {
      const base = endpoint ? new URL(endpoint).origin : 'https://generativelanguage.googleapis.com';
      return `${base}/v1beta/models?pageSize=1000`;
    },
    headers: (key) => ({ 'x-goog-api-key': key }),
    parse: (body) => (body.models ?? body.data ?? [])
      .filter((m: any) => !Array.isArray(m.supportedGenerationMethods) ||
        m.supportedGenerationMethods.includes('generateContent'))
      .map((m: any) => String(m.name ?? m.id ?? '').replace(/^models\//, ''))
      .filter(Boolean)
      .sort(),
  },
  'gemini-image': {
    modelsUrl: (endpoint) => {
      const base = endpoint ? new URL(endpoint).origin : 'https://generativelanguage.googleapis.com';
      return `${base}/v1beta/models?pageSize=1000`;
    },
    headers: (key) => ({ 'x-goog-api-key': key }),
    parse: (body) => (body.models ?? body.data ?? [])
      .filter((m: any) => !Array.isArray(m.supportedGenerationMethods) ||
        m.supportedGenerationMethods.some((method: string) =>
          ['generateContent', 'predict'].includes(method)))
      .map((m: any) => String(m.name ?? m.id ?? '').replace(/^models\//, ''))
      .filter((id: string) => /imagen|image|generate/i.test(id) || !id.includes('gemini'))
      .filter(Boolean)
      .sort(),
  },
};

export async function POST(request: Request) {
  let input: any;
  try { input = await request.json(); } catch { return problem(400, 'JSON 格式错误'); }

  const { provider, apiKey, endpoint } = input ?? {};
  if (typeof provider !== 'string' || !PROVIDERS[provider]) return problem(400, '不支持的协议');
  if (typeof apiKey !== 'string' || !apiKey.trim()) return problem(400, '请填写 API Key');

  const cfg = PROVIDERS[provider];
  let url: string;
  try {
    url = cfg.modelsUrl(endpoint?.trim() ?? '');
  } catch {
    return problem(400, 'Endpoint URL 格式无效');
  }

  let body: any;
  try {
    const res = await fetch(url, {
      headers: { 'content-type': 'application/json', ...cfg.headers(apiKey.trim()) },
      signal: AbortSignal.timeout(10_000),
    });
    const raw = await res.text();
    try { body = JSON.parse(raw); } catch { body = raw; }
    if (!res.ok) return problem(res.status, body?.error?.message ?? body?.error ?? `HTTP ${res.status}`);
  } catch (err: any) {
    return problem(502, `请求失败: ${err.message}`);
  }

  const models = cfg.parse(body);
  if (!models.length) return problem(502, '未获取到模型列表，接口可能不支持');
  return send(200, { models });
}
