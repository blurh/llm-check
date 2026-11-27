import { rm, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { active, taskIdPattern, problem, send } from '@/lib/state';
import { reportPath } from '@/lib/runner';

const output = resolve(process.env.LLM_CHECK_OUTPUT ?? 'output');

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!taskIdPattern.test(id)) return problem(400, '任务 ID 无效');

  const live = active.get(id);
  if (live) return send(200, live.task);

  try {
    const raw = await readFile(reportPath(id), 'utf-8');
    return send(200, JSON.parse(raw));
  } catch {
    return problem(404, '任务不存在或报告未找到');
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // 1. 格式校验
  if (!taskIdPattern.test(id)) return problem(400, '任务 ID 无效');

  // 2. 路径边界校验
  const reportFile = reportPath(id);
  const taskDir = resolve(reportFile, '..');
  if (!taskDir.startsWith(resolve(output) + '/')) {
    return problem(400, '非法路径');
  }

  // 3. 运行中任务拒绝删除
  const running = active.get(id);
  if (running && ['running', 'cancelling', 'queued'].includes(running.task.state)) {
    return problem(409, '任务运行中，请先取消后再删除');
  }

  // 4. 报告内容校验：读取 report.json，验证 id 字段一致
  let reportData: any;
  try {
    const raw = await readFile(reportFile, 'utf-8');
    reportData = JSON.parse(raw);
  } catch {
    reportData = null;
  }

  if (reportData !== null) {
    if (typeof reportData.id !== 'string' || reportData.id !== id) {
      return problem(400, '报告内容与任务 ID 不符，拒绝删除');
    }
  }

  // 删除任务目录
  try {
    await rm(taskDir, { recursive: true, force: true });
  } catch (err: any) {
    return problem(500, `删除失败: ${err.message}`);
  }

  active.delete(id);
  return send(200, { message: '已删除' });
}
