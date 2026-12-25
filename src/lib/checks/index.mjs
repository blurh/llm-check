/**
 * Check dispatcher. Routes a target to the check module matching the
 * provider's modality. Adding video later: create checks/video.mjs with
 * runVideoTarget + featureCases, register the provider modality in
 * providers/index.mjs, and add one case below.
 */

import { providers, providerModalities } from '../providers/index.mjs';
import { runTextTarget, tokenSamples } from './text.mjs';
import { runImageTarget, t2iFeatureCases } from './image.mjs';
import { runVideoTarget, videoFeatureCases } from './video.mjs';
import { compareTokens } from './compare.mjs';

export const featureCases = [
  ['connectivity', '连通性'], ['streaming', '流式输出'], ['image_vision', '图片理解'],
  ['thinking', 'Thinking'], ['tool_call', '工具调用'],
  ['thinking_context', '多轮上下文'], ['tampered_signature', '篡改签名'],
  ['cache_write', '缓存写入'], ['cache_ttl_5m_1h', '缓存 TTL (5m/1h)'], ['cache_read_multiround', '缓存读取（多轮）'],
  ['message_id_consistency', 'Message ID 前缀一致性'],
  ['rate_probe', 'RPM/TPM 探测'],
  ...t2iFeatureCases,
  ...videoFeatureCases,
];

export const defaultOffCases = new Set(['rate_probe', 't2i_quality_effect', 'cache_ttl_5m_1h']);
export const tokenCases = tokenSamples.map(([sample, label]) => [`token_${sample}`, label]);

const modalityRunners = {
  text: runTextTarget,
  image: runImageTarget,
  video: runVideoTarget,
};

export async function runTarget(target, selectedTests, report, onChange, cancelSignal = { cancelled: false }) {
  const provider = providers[target.provider];
  const selected = new Set(selectedTests);
  const modality = providerModalities[target.provider] ?? 'text';
  const runner = modalityRunners[modality] ?? runTextTarget;
  report.state = 'running';
  onChange();
  try {
    await runner({ target, provider, report, onChange, selected, cancelSignal });
  } catch (err) {
    report.state = 'error';
    report.error = '执行中断，详见已有请求记录';
  }
  if (report.state !== 'error') report.state = 'complete';
  onChange();
}

export { compareTokens, t2iFeatureCases, videoFeatureCases };
