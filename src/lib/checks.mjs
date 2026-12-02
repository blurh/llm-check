/**
 * Backward-compatibility shim.
 * All existing imports of '@/lib/checks.mjs' continue to work.
 * New code should import from './checks/index.mjs' directly.
 */
export { featureCases, tokenCases, defaultOffCases, runTarget, compareTokens, t2iFeatureCases } from './checks/index.mjs';
