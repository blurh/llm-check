import { active, newTaskId, problem, send } from '@/lib/state';
import { parseChannel, runTask } from '@/lib/runner';
import { providers } from '@/lib/providers.mjs';
import { featureCases, tokenCases } from '@/lib/checks.mjs';

const allTests: string[] = [
  ...featureCases.map(c => c[0] as string),
  ...tokenCases.map(c => c[0] as string),
];
const maxConcurrentTasks = Math.max(1, Math.min(100, Number(process.env.MAX_CONCURRENT_TASKS ?? 10)));

export async function POST(request: Request) {
  let input: any;
  try {
    input = await request.json();
  } catch {
    return problem(400, 'JSON 格式错误');
  }

  if (!Array.isArray(input?.channels) || !input.channels.length || input.channels.length > 100) {
    return problem(400, '请填写 1 至 100 个渠道');
  }

  const selected: string[] = Array.isArray(input.selectedTests) ? input.selectedTests : allTests;
  if (!selected.length || selected.some((id: string) => !allTests.includes(id))) {
    return problem(400, '请至少勾选一项有效的测试');
  }

  const runningTasks = [...active.values()].filter(({ task }) => task.state === 'running').length;
  if (runningTasks >= maxConcurrentTasks) {
    return problem(429, `当前有 ${runningTasks} 个任务运行中，已达到并发上限 ${maxConcurrentTasks}`);
  }

  let targets: any[];
  const secrets: string[] = [];
  try {
    targets = input.channels.map((ch: any, i: number) => {
      const parsed = parseChannel(ch, i, providers);
      secrets.push(parsed.key);
      return parsed;
    });
  } catch (err: any) {
    return problem(400, err.message);
  }

  const id = newTaskId();
  const now = new Date().toISOString();
  const task = {
    id,
    startedAt: now,
    updatedAt: now,
    state: 'running' as const,
    mode: input.selectedTests === undefined ? (input.mode ?? 'full') : 'custom',
    selectedTests: selected,
    reports: targets.map((t: any) => ({
      id: t.id,
      provider: t.provider,
      model: t.model,
      endpoint: t.endpoint,
      comparisonModel: t.comparisonModel ?? t.model,
      state: 'queued' as const,
      checks: {},
      tokens: [],
      exchanges: [],
    })),
  };

  const cancelSignal = { cancelled: false };
  active.set(id, { task, secrets: secrets as unknown as Record<string, string>, cancelSignal });
  void runTask(task, targets, secrets, cancelSignal);

  return send(202, { id });
}
