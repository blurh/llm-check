import { providers } from '@/lib/providers/index.mjs';

/**
 * 根据报告里记录的请求生成可复现的 curl 命令。
 * API Key 永远不写入命令，统一用环境变量 $API_KEY 占位。
 */

// 测试项 ID → 其请求在 report.exchanges 里的 label（前缀匹配）
const LABEL_ALIASES: Record<string, string[]> = {
  cache_ttl_5m_1h: ['cache_ttl_5m', 'cache_ttl_1h'],
  message_id_consistency: ['message_id_sample'],
  t2i_format_switch: ['t2i_format_url', 't2i_format_b64'],
  t2i_size_upscale: ['t2i_basic'], // 拉伸检测复用基础测试生成的图片
};

const MAX_EXCHANGES = 3;

const isFailed = (ex: any) => Boolean(ex.error) || (typeof ex.status === 'number' && ex.status >= 400);

/** 找出与某个测试项对应、且带有完整请求体的 exchange；优先返回失败的那几次 */
export function pickExchanges(report: any, checkId: string): any[] {
  const labels = LABEL_ALIASES[checkId] ?? [checkId];
  const matched = (report?.exchanges ?? []).filter((ex: any) =>
    ex?.request && typeof ex.label === 'string' &&
    labels.some(l => ex.label === l || ex.label.startsWith(`${l}_`)),
  );
  if (!matched.length) return [];
  const failed = matched.filter(isFailed);
  return (failed.length ? failed : matched.slice(-1)).slice(0, MAX_EXCHANGES);
}

/** 该测试项对应请求的 ID（响应头 x-oneapi-request-id）；失败项优先，和 curl 导出选中的请求一致 */
export function requestIds(report: any, checkId: string): string[] {
  const ids = pickExchanges(report, checkId)
    .map((ex: any) => ex?.requestId)
    .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0);
  return [...new Set(ids)];
}

const shellSingleQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const shellDoubleQuote = (s: string) => s.replace(/(["\\`])/g, '\\$1'); // 不转义 $，让 $API_KEY 展开

/** body 是 JSON（对象/数组，或能解析为 JSON 的字符串）时缩进 2 空格，否则原样输出 */
function formatBody(body: unknown): string {
  if (typeof body === 'string') {
    try {
      return JSON.stringify(JSON.parse(body), null, 2);
    } catch {
      return body;
    }
  }
  return JSON.stringify(body, null, 2) ?? '';
}

export function buildCurl(report: any, exchange: any): string {
  const provider: any = (providers as any)[report?.provider];
  if (!provider) return '# 未知协议，无法生成 curl';

  let url: string = (report.endpoint ?? provider.endpoint)
    .replaceAll('{model}', encodeURIComponent(report.model ?? ''));
  const streaming = exchange.label === 'streaming';
  if (streaming && typeof provider.streamEndpoint === 'function') url = provider.streamEndpoint(url);

  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...provider.headers('$API_KEY'),
  };

  const lines = [
    '# 先在终端设置你的 API Key：export API_KEY=\'<你的 Key>\'',
    ...(report.endpoint ? [] : ['# 注意：该报告未记录 endpoint，这里使用协议默认地址，请按实际渠道替换']),
    `curl -sS -i ${streaming ? '-N ' : ''}-X POST ${shellSingleQuote(url)} \\`,
    ...Object.entries(headers).map(([k, v]) => `  -H "${shellDoubleQuote(`${k}: ${v}`)}" \\`),
    `  -d ${shellSingleQuote(formatBody(exchange.request))}`,
  ];
  return lines.join('\n');
}
