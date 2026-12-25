import { problem, send } from '@/lib/state';

/** 从 Endpoint 提取路径前缀：host/xxx/v1/messages -> /xxx；host/xxx -> /xxx；host -> '' */
function pathPrefix(u: URL): string {
  return u.pathname
    .replace(/\/+$/, '')
    .replace(/\/v(1beta|\d+)(\/.*)?$/i, '')
    .replace(/\/(chat\/completions|completions|responses|messages|images\/generations|images\/edits|contents\/generations\/tasks|videos\/generations)$/i, '');
}

/** 候选 base 列表：先保留路径前缀，再回退到 origin（去重） */
function bases(endpoint: string, defaultBase: string): string[] {
  if (!endpoint) return [defaultBase];
  const u = new URL(endpoint);
  return [...new Set([`${u.origin}${pathPrefix(u)}`, u.origin])];
}

const parseOpenAI = (body: any): string[] =>
  (body.data ?? []).map((m: any) => m.id).filter(Boolean).sort();

const PROVIDERS: Record<string, {
  /** 按优先级排列的候选地址：先带前缀，再回退到 origin */
  urls: (endpoint: string) => string[];
  headers: (key: string) => Record<string, string>;
  parse: (body: any) => string[];
}> = {
  claude: {
    urls: (ep) => bases(ep, 'https://api.anthropic.com').map((b) => `${b}/v1/models`),
    headers: (key) => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01' }),
    parse: parseOpenAI,
  },
  openai: {
    urls: (ep) => bases(ep, 'https://api.openai.com').map((b) => `${b}/v1/models`),
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    parse: parseOpenAI,
  },
  // Chat Completions 兼容接口（Kimi / DeepSeek / 智谱等）：标准 /v1/models，不做模型名过滤
  'openai-chat': {
    urls: (ep) => bases(ep, 'https://api.openai.com').map((b) => `${b}/v1/models`),
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    parse: parseOpenAI,
  },
  'openai-legacy': {
    urls: (ep) => bases(ep, 'https://api.openai.com').map((b) => `${b}/v1/models`),
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    parse: parseOpenAI,
  },
  // 不在服务端按名称过滤：中转站的图像模型常用自定义名称，过滤后会变成空列表；
  // 前端会按 dall-e / gpt-image 前缀分到"符合协议"/"命名不符合协议"两组
  'openai-image': {
    urls: (ep) => bases(ep, 'https://api.openai.com').map((b) => `${b}/v1/models`),
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    parse: parseOpenAI,
  },
  // Seedance 视频协议：同样走 /v1/models；火山方舟官方是 /api/v3/models，作为每个 base 的备选
  'seedance-ark': {
    urls: (ep) => bases(ep, 'https://ark.cn-beijing.volces.com/api/v3')
      .flatMap((b) => [`${b}/v1/models`, `${b}/v3/models`]),
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    parse: parseOpenAI,
  },
  'seedance-byteplus': {
    urls: (ep) => bases(ep, 'https://ark.ap-southeast.bytepluses.com/api/v3')
      .flatMap((b) => [`${b}/v1/models`, `${b}/v3/models`]),
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    parse: parseOpenAI,
  },
  seedance: {
    urls: (ep) => bases(ep, 'https://seedancee.com/api').map((b) => `${b}/v1/models`),
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    parse: parseOpenAI,
  },
  // Gemini：每个 base 先 /v1beta/models，不支持再 /v1/models；先带前缀后 origin
  gemini: {
    urls: (ep) => bases(ep, 'https://generativelanguage.googleapis.com')
      .flatMap((b) => [`${b}/v1beta/models?pageSize=1000`, `${b}/v1/models?pageSize=1000`]),
    headers: (key) => ({ 'x-goog-api-key': key }),
    parse: (body) => (body.models ?? body.data ?? [])
      .filter((m: any) => !Array.isArray(m.supportedGenerationMethods) ||
        m.supportedGenerationMethods.includes('generateContent'))
      .map((m: any) => String(m.name ?? m.id ?? '').replace(/^models\//, ''))
      .filter(Boolean)
      .sort(),
  },
  'gemini-image': {
    urls: (ep) => bases(ep, 'https://generativelanguage.googleapis.com')
      .flatMap((b) => [`${b}/v1beta/models?pageSize=1000`, `${b}/v1/models?pageSize=1000`]),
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
  const ep = endpoint?.trim() ?? '';
  let urls: string[];
  try {
    urls = cfg.urls(ep);
  } catch {
    return problem(400, 'Endpoint URL 格式无效');
  }

  let firstError: { status: number; message: string } | null = null;
  for (const url of urls) {
    let body: any;
    let failure: { status: number; message: string } | null = null;
    try {
      const res = await fetch(url, {
        headers: { 'content-type': 'application/json', ...cfg.headers(apiKey.trim()) },
        signal: AbortSignal.timeout(10_000),
      });
      const raw = await res.text();
      try { body = JSON.parse(raw); } catch { body = raw; }
      if (!res.ok) {
        failure = { status: res.status, message: String(body?.error?.message ?? body?.error ?? `HTTP ${res.status}`) };
      }
    } catch (err: any) {
      failure = { status: 502, message: `请求失败: ${err.message}` };
    }

    if (!failure) {
      const models = cfg.parse(body);
      if (models.length) return send(200, { models });
      failure = { status: 502, message: '未获取到模型列表，接口可能不支持' };
    }
    firstError ??= failure;
  }

  return problem(firstError!.status, urls.length > 1
    ? `${firstError!.message}（已尝试 ${urls.length} 个地址）`
    : firstError!.message);
}
