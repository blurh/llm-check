import { active, taskIdPattern, problem } from '@/lib/state';
import { readFile } from 'node:fs/promises';
import { reportPath } from '@/lib/runner';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!taskIdPattern.test(id)) return problem(400, '任务 ID 无效');

  const running = active.get(id);
  if (running) {
    return Response.json(running.task, {
      headers: { 'cache-control': 'no-store' },
    });
  }

  // 任务已完成，从文件读取
  try {
    const content = await readFile(reportPath(id), 'utf8');
    return Response.json(JSON.parse(content), {
      headers: { 'cache-control': 'no-store' },
    });
  } catch {
    return problem(404, '任务不存在');
  }
}
