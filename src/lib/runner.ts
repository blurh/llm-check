import { mkdir, writeFile, rename } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { active, newTaskId, type Task, type ActiveTask } from './state';

// 动态导入 .mjs 文件
async function getChecks() {
  return import('./checks/index.mjs') as any;
}

async function getProviders() {
  return import('./providers.mjs') as any;
}

const output = resolve(process.env.LLM_CHECK_OUTPUT ?? 'output');
const maxConcurrentChannels = Math.max(1, Math.min(50, Number(process.env.MAX_CONCURRENT_CHANNELS ?? 10)));

export const reportPath = (id: string) => resolve(output, id.slice(0, 8), id, 'report.json');

function redact(value: any, secrets: string[]): any {
  if (typeof value === 'string') {
    for (const secret of secrets) value = value.replaceAll(secret, '[REDACTED]');
    return value;
  }
  if (Array.isArray(value)) return value.map(entry => redact(entry, secrets));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [
      secrets.includes(key) ? '[REDACTED]' : key,
      /^(?:authorization|proxy-authorization|x-api-key|x-goog-api-key|api[-_]?key|access[-_]?token|cookie|set-cookie)$/i.test(key)
        ? '[REDACTED]' : redact(entry, secrets),
    ]));
  }
  return value;
}

function safeReport(task: Task, secrets: string[], includeBodies = false): any {
  const clean = (value: any) => redact(value, secrets);
  return {
    ...task,
    reports: task.reports.map(report => ({
      ...report,
      id: clean(report.id),
      model: clean(report.model),
      endpoint: (report as any).endpoint,
      comparisonModel: clean((report as any).comparisonModel),
      checks: Object.fromEntries(Object.entries(report.checks).map(([id, check]) =>
        [id, { ...check, detail: clean(check.detail) }])),
      tokens: report.tokens.map((token: any) => ({ ...token, error: clean(token.error) })),
      // t2i 生成图片的缩略图，随报告一起返回前端
      artifacts: (report as any).artifacts ?? [],
      exchanges: report.exchanges.map(({ request, response, ...exchange }: any) => ({
        ...exchange,
        id: clean(exchange.id),
        error: clean(exchange.error),
        ...(includeBodies && { request: clean(request), response: clean(response) }),
      })),
    })),
  };
}

export async function runTask(
  task: Task,
  targets: any[],
  secrets: string[],
  cancelSignal = { cancelled: false }
) {
  const { runTarget, compareTokens } = await getChecks();

  try {
    let next = 0;
    const workers = Array.from({ length: Math.min(maxConcurrentChannels, targets.length) }, async () => {
      while (next < targets.length && !cancelSignal.cancelled) {
        const i = next++;
        const report = task.reports[i];
        try {
          await runTarget(targets[i], task.selectedTests, report, () => {
            task.updatedAt = new Date().toISOString();
          }, cancelSignal);
        } catch {
          report.state = 'error';
          (report as any).error = '执行中断，详见已有请求记录';
        }
      }
    });

    await Promise.all(workers);

    if (cancelSignal.cancelled) {
      task.state = 'cancelled';
      task.error = '任务已被用户取消';
    } else {
      task.state = 'complete';
    }

    compareTokens(task.reports);

    const completed = { ...task, updatedAt: new Date().toISOString() };
    const path = reportPath(task.id);
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    await writeFile(path + '.tmp', JSON.stringify(safeReport(completed, secrets, true), null, 2), { mode: 0o600 });
    await rename(path + '.tmp', path);
    active.delete(task.id);
  } catch (err) {
    console.error('Task failed:', err);
    const failed = {
      ...task,
      state: 'error' as const,
      error: '报告保存失败，请检查输出目录权限',
      updatedAt: new Date().toISOString(),
    };
    active.set(task.id, { task: safeReport(failed, secrets) as Task, secrets: [], cancelSignal });
    setTimeout(() => active.delete(task.id), 600_000);
  }
}

export function parseChannel(channel: any, index: number, providers: any) {
  const field = `渠道 ${index + 1}`;
  if (!channel || typeof channel !== 'object' || Array.isArray(channel) ||
      typeof channel.id !== 'string' || !/^[\p{L}\p{N} ._\-()\[\]]{1,128}$/u.test(channel.id.trim()) ||
      typeof channel.provider !== 'string' || !Object.hasOwn(providers, channel.provider) ||
      typeof channel.model !== 'string' || !channel.model.trim() || channel.model.length > 200) {
    throw new Error(`${field}需填写有效的名称、协议和模型`);
  }
  const id = channel.id.trim();
  const model = channel.model.trim();
  const key = typeof channel.apiKey === 'string' ? channel.apiKey.trim() : '';
  if (!key || key.length > 2048 || !/^[!-~]+$/.test(key)) {
    throw new Error(`${field}需填写有效的 API Key`);
  }

  let endpoint: string;
  if (channel.endpoint?.trim()) {
    const userEndpoint = channel.endpoint.trim();
    const defaultEndpoint = providers[channel.provider].endpoint;
    const PH = 'MODEL_PLACEHOLDER';
    const defaultPath = new URL(defaultEndpoint.replace('{model}', PH)).pathname;
    // 默认路径的末段（gemini 取 ':generateContent'），用来判断用户填的是否已经是完整接口地址
    const lastSeg = defaultPath.split('/').pop() ?? '';
    const tail = lastSeg.includes(':') ? `:${lastSeg.split(':').pop()}` : lastSeg;
    try {
      const userUrl = new URL(userEndpoint.replace('{model}', PH));
      const userPath = userUrl.pathname.replace(/\/+$/, '');
      let finalPath = userPath;
      if (!/:(stream)?generateContent$/i.test(userPath) && !userPath.endsWith(tail)) {
        // 去掉用户路径末尾与默认路径开头重叠的部分，例如 /proxy/v1 + /v1/chat/completions
        const userSegs = userPath.split('/').filter(Boolean);
        const defSegs = defaultPath.split('/').filter(Boolean);
        let overlap = 0;
        for (let n = Math.min(userSegs.length, defSegs.length); n > 0; n--) {
          if (userSegs.slice(-n).join('/') === defSegs.slice(0, n).join('/')) { overlap = n; break; }
        }
        finalPath = `${userPath}/${defSegs.slice(overlap).join('/')}`;
      }
      endpoint = `${userUrl.origin}${finalPath}${userUrl.search}`.replace(PH, '{model}');
    } catch {
      throw new Error(`${field}的端点 URL 格式无效`);
    }
  } else {
    endpoint = providers[channel.provider].endpoint;
  }

  const timeoutMs = channel.timeoutMs ?? 150_000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 600_000) {
    throw new Error('timeoutMs 超出范围');
  }

  return {
    id, provider: channel.provider, model,
    comparisonModel: channel.comparisonModel?.trim(),
    key, endpoint, timeoutMs,
    baseline: channel.baseline,
    thinking: channel.thinking,
    tools: channel.tools,
    cache: channel.cache,
  };
}

export { newTaskId, safeReport, redact };
