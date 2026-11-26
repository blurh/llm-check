import { active, taskIdPattern, problem } from '@/lib/state';
import { readFile } from 'node:fs/promises';
import { reportPath } from '@/lib/runner';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!taskIdPattern.test(id)) return problem(400, '任务 ID 无效');

  if (active.has(id)) return problem(409, '报告尚未保存');

  try {
    const content = await readFile(reportPath(id), 'utf8');
    return new Response(content, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'content-disposition': `attachment; filename="llm-check-${id}.json"`,
      },
    });
  } catch {
    return problem(404, '报告不存在');
  }
}
