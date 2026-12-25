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
 * Kimi (Moonshot) 把缓存写入量放在响应头里，这里只读取这两个头：
 *   msh-usage-cache-write-tokens-5m
 *   msh-usage-cache-write-tokens-1h
 * cacheWrite = 5m + 1h；其余字段（含缓存读取、输入 token）一律沿用响应体里的 usage，
 * 不读 msh-usage-cached-tokens / -prompt-tokens / -template-cached-tokens。
 * 响应里没有这两个头时原样返回 usage。
 */
export function applyMshUsage(usage, headers) {
  if (!headers) return usage;
  const num = key => (headers[key] === undefined || headers[key] === '' ? undefined : Number(headers[key]));
  const write5m = num('msh-usage-cache-write-tokens-5m');
  const write1h = num('msh-usage-cache-write-tokens-1h');
  if (write5m === undefined && write1h === undefined) return usage;
  return { ...usage, cacheWrite: (write5m ?? 0) + (write1h ?? 0) };
}
export const usageDetail = usage =>
  Object.entries(usage).filter(([, v]) => observed(v))
    .map(([k, v]) => `${k}=${v}`).join(' · ') || 'usage 缺失';
