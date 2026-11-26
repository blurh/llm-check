import { readdir, stat, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { taskIdPattern } from '@/lib/state';

const output = resolve(process.env.LLM_CHECK_OUTPUT ?? 'output');

export async function GET() {
  try {
    const history: any[] = [];
    let dateDirs: string[];
    try {
      dateDirs = await readdir(output);
    } catch {
      return Response.json({ history: [] });
    }

    for (const dateDir of dateDirs.sort().reverse()) {
      if (!/^\d{8}$/.test(dateDir)) continue;
      const datePath = join(output, dateDir);
      let taskDirs: string[];
      try {
        taskDirs = await readdir(datePath);
      } catch {
        continue;
      }

      for (const taskDir of taskDirs) {
        if (!taskIdPattern.test(taskDir)) continue;
        const rp = join(datePath, taskDir, 'report.json');
        try {
          const [stats, content] = await Promise.all([stat(rp), readFile(rp, 'utf8')]);
          const report = JSON.parse(content);
          history.push({
            id: report.id,
            startedAt: report.startedAt,
            updatedAt: report.updatedAt,
            state: report.state,
            channelCount: report.reports?.length ?? 0,
            channels: report.reports?.map((r: any) => r.id).join(', ') ?? '',
            mode: report.mode,
            size: stats.size,
          });
        } catch {
          // 跳过损坏的报告
        }
      }
    }

    return Response.json({ history });
  } catch {
    return Response.json({ history: [] });
  }
}
