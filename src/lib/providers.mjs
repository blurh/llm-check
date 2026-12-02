/**
 * Backward-compatibility shim.
 * All existing imports of '@/lib/providers.mjs' continue to work.
 * New code should import from './providers/index.mjs' directly.
 */
export { providers, request, requestStream, requestWithHeaders } from './providers/index.mjs';
export { tools } from './providers/text.mjs';
