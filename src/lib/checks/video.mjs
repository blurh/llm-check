/**
 * Video generation checks (Seedance).
 * Generated video URLs are stored in report.artifacts.
 */

import { result, skip, unknown, pass, fail } from './_shared.mjs';
import { request } from '../providers/index.mjs';

export const videoFeatureCases = [
  ['video_basic', '生成连通'],
];

/**
 * Poll task until succeeded/failed or timeout.
 * @param {object} provider - video provider adapter
 * @param {object} target - { provider, model, apiKey, endpoint }
 * @param {string} taskId
 * @param {object} cancelSignal - { cancelled }
 * @param {object} report - for recording exchanges
 * @param {function} onChange
 * @param {string} label
 * @returns {Promise<{ status, videoUrl, error }>}
 */
async function pollTask(provider, target, taskId, cancelSignal, report, onChange, label) {
  const pollUrl = provider.pollEndpoint(taskId, target.endpoint);
  const maxAttempts = 60; // 10 分钟，每 10 秒一次
  const intervalMs = 10_000;

  for (let i = 0; i < maxAttempts; i++) {
    if (cancelSignal.cancelled) return { status: 'cancelled', videoUrl: null, error: '任务已取消' };

    await new Promise(r => setTimeout(r, intervalMs));

    try {
      const pollExchange = await request(provider, { ...target, endpoint: pollUrl }, null, 'GET');

      // Record poll exchange (sample: every 5 polls or final)
      if (i % 5 === 0 || pollExchange.error || pollExchange.body?.status === 'succeeded' || pollExchange.body?.status === 'failed') {
        report.exchanges.push({
          label: `video_poll_${i + 1}`,
          request: { method: 'GET', url: pollUrl },
          response: pollExchange.body,
          status: pollExchange.status,
          durationMs: pollExchange.durationMs,
          error: pollExchange.error,
          requestId: pollExchange.requestId,
        });
        onChange();
      }

      if (pollExchange.error) {
        return { status: 'failed', videoUrl: null, error: `轮询失败: ${pollExchange.error}` };
      }

      const pollResult = provider.parsePoll(pollExchange.body);
      if (pollResult.status === 'succeeded') {
        return { status: 'succeeded', videoUrl: pollResult.videoUrl, error: null };
      }
      if (pollResult.status === 'failed') {
        return { status: 'failed', videoUrl: null, error: pollResult.error };
      }
      // pending: continue polling
    } catch (err) {
      return { status: 'failed', videoUrl: null, error: `轮询异常: ${err.message}` };
    }
  }

  return { status: 'failed', videoUrl: null, error: '轮询超时（10 分钟）' };
}

/**
 * Generate a video.
 * @param {object} provider
 * @param {object} target
 * @param {object} report
 * @param {function} onChange
 * @param {string} label
 * @param {object} options - { prompt, duration, ratio, resolution, ... }
 * @param {object} cancelSignal
 * @returns {Promise<{ status, videoUrl, error }>}
 */
async function generate(provider, target, report, onChange, label, options, cancelSignal) {
  if (cancelSignal.cancelled) return { status: 'cancelled', videoUrl: null, error: '任务已取消' };

  report.exchanges = report.exchanges ?? [];

  const payload = provider.request(target, options);
  const exchange = await request(provider, target, payload);

  // Record create exchange
  report.exchanges.push({
    label: 'video_basic_create',
    request: structuredClone(payload),
    response: exchange.body,
    status: exchange.status,
    durationMs: exchange.durationMs,
    error: exchange.error,
    requestId: exchange.requestId,
  });
  onChange();

  if (exchange.error) {
    return { status: 'failed', videoUrl: null, error: exchange.error };
  }

  let parsed;
  try {
    parsed = provider.parseCreate(exchange.body);
  } catch (err) {
    return { status: 'failed', videoUrl: null, error: `解析创建响应失败: ${err.message}` };
  }

  if (!parsed?.taskId) {
    return { status: 'failed', videoUrl: null, error: '未获取到任务 ID' };
  }

  const taskId = parsed.taskId;
  const pollResult = await pollTask(provider, target, taskId, cancelSignal, report, onChange, label);

  // Store artifact
  if (pollResult.status === 'succeeded' && pollResult.videoUrl) {
    report.artifacts = report.artifacts ?? [];
    report.artifacts.push({ label, videoUrl: pollResult.videoUrl, taskId });
    onChange();
  }

  return pollResult;
}

export async function runVideoTarget({ target, provider, report, onChange, selected, cancelSignal }) {
  report.artifacts = report.artifacts ?? [];
  report.checks = report.checks ?? {};

  function buildCheck() {
    return async function check(id, test) {
      if (!selected.has(id)) return;
      if (cancelSignal.cancelled) {
        report.checks[id] = result('cancelled', '任务已取消'); onChange(); return;
      }
      if (report._aborted) {
        report.checks[id] = result('skipped', '连通性测试失败，已跳过'); onChange(); return;
      }
      try { report.checks[id] = await test(); }
      catch (e) { report.checks[id] = result('inconclusive', `执行异常: ${e?.message ?? e}`); }
      onChange();
    };
  }

  const check = buildCheck();

  await check('video_basic', async () => {
    const r = await generate(
      provider,
      target,
      report,
      onChange,
      '生成连通',
      { prompt: '一只猫在草地上奔跑', duration: 5, ratio: '16:9', resolution: '720p' },
      cancelSignal
    );

    if (cancelSignal.cancelled) {
      return skip('已取消');
    }

    if (r.status === 'succeeded' && r.videoUrl) {
      return pass('生成成功', { videoUrl: r.videoUrl });
    } else {
      report._aborted = true;
      return fail(`生成失败: ${r.error ?? '未知错误'}`);
    }
  });
}
