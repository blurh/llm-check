import { active, taskIdPattern, problem } from '@/lib/state';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!taskIdPattern.test(id)) return problem(400, '任务 ID 无效');

  const running = active.get(id);
  if (!running) return problem(404, '任务不存在或已完成');

  // 已经在取消中，幂等返回成功
  if (running.task.state === 'cancelling') {
    return Response.json({ message: '正在取消任务' });
  }

  if (!['running', 'queued'].includes(running.task.state)) {
    return problem(400, `任务状态为 ${running.task.state}，无法取消`);
  }

  running.cancelSignal.cancelled = true;
  running.task.state = 'cancelling';
  running.task.updatedAt = new Date().toISOString();

  return Response.json({ message: '正在取消任务' });
}
