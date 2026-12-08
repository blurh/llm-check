/**
 * Shared result primitives for all check modules.
 * Keep this file free of business logic.
 */

export const result = (status, detail) => ({ status, detail });
export const skip    = detail => result('unsupported', detail);
export const unknown = detail => result('inconclusive', detail);
export const pass    = detail => result('pass', detail);
export const fail    = detail => result('fail', detail);
export const probed  = detail => result('probed', detail);

export const observed = value => Number.isSafeInteger(value) && value >= 0;

/**
 * Kimi (Moonshot) 把缓存用量放在 msh-usage-* 响应头里，用它覆盖 body 里缺失/不准的缓存字段：
 *   cacheWrite = msh-usage-cache-write-tokens-5m + msh-usage-cache-write-tokens-1h
 *   cacheRead  = msh-usage-cached-tokens
 *   input      = body 没给时用 msh-usage-prompt-tokens
 * msh-usage-template-cached-tokens 是模板缓存，不计入读写，只作为附加信息保留。
 * 响应里没有这些头时原样返回 usage。
 */
export function applyMshUsage(usage, headers) {
  if (!headers) return usage;
  const num = key => (headers[key] === undefined || headers[key] === '' ? undefined : Number(headers[key]));
  const write5m = num('msh-usage-cache-write-tokens-5m');
  const write1h = num('msh-usage-cache-write-tokens-1h');
  const cached = num('msh-usage-cached-tokens');
  const prompt = num('msh-usage-prompt-tokens');
  const template = num('msh-usage-template-cached-tokens');
  if ([write5m, write1h, cached, prompt, template].every(v => v === undefined)) return usage;
  const merged = { ...usage };
  if (write5m !== undefined || write1h !== undefined) merged.cacheWrite = (write5m ?? 0) + (write1h ?? 0);
  if (cached !== undefined) merged.cacheRead = cached;
  if (merged.input === undefined && prompt !== undefined) merged.input = prompt;
  if (template !== undefined) merged.templateCached = template;
  return merged;
}
export const usageDetail = usage =>
  Object.entries(usage).filter(([, v]) => observed(v))
    .map(([k, v]) => `${k}=${v}`).join(' · ') || 'usage 缺失';
