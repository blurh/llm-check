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
export const usageDetail = usage =>
  Object.entries(usage).filter(([, v]) => observed(v))
    .map(([k, v]) => `${k}=${v}`).join(' · ') || 'usage 缺失';
