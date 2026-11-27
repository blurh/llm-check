const STATUS_LABEL: Record<string, string> = {
  pass: '通过', fail: '失败', cancelled: '已取消', skipped: '已跳过',
  unsupported: '不支持', inconclusive: '无法判定',
  insufficient_channels: '渠道不足', not_configured: '未配置', no_majority: '无共识',
};

function statusLabel(s: string) { return STATUS_LABEL[s] ?? s ?? '—'; }

function escCsv(v: any): string {
  const s = v == null ? '' : String(v);
  if (/[,"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function escHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── JSON ────────────────────────────────────────────────────────────────────

export function toJson(result: any): string {
  return JSON.stringify(result, null, 2);
}

// ── CSV ─────────────────────────────────────────────────────────────────────

export function toCsv(result: any): string {
  const reports: any[] = result?.reports ?? [];
  const lines: string[] = [];

  // Section 1: ability checks
  lines.push('=== 能力测试 ===');
  lines.push(['渠道', '协议', '模型', '测试项', '状态', '详情'].map(escCsv).join(','));
  for (const r of reports) {
    for (const [id, check] of Object.entries(r.checks ?? {})) {
      const c = check as any;
      lines.push([r.id, r.provider, r.model, id, statusLabel(c.status), c.detail ?? ''].map(escCsv).join(','));
    }
  }

  lines.push('');
  // Section 2: token counts
  lines.push('=== Token 计数 ===');
  lines.push(['渠道', '协议', '模型', '样本', 'HTTP', 'Input', 'Thinking', '基线', '共识', '详情'].map(escCsv).join(','));
  for (const r of reports) {
    for (const t of r.tokens ?? []) {
      lines.push([
        r.id, r.provider, r.model, t.sample, t.httpStatus ?? '',
        t.input ?? '', t.thinking ?? '',
        statusLabel(t.baseline), statusLabel(t.consensus), t.error ?? '',
      ].map(escCsv).join(','));
    }
  }

  return lines.join('\r\n');
}

// ── Markdown ─────────────────────────────────────────────────────────────────

export function toMarkdown(result: any): string {
  const reports: any[] = result?.reports ?? [];
  const id = result?.id ?? '';
  const startedAt = result?.startedAt ?? '';
  const lines: string[] = [];

  lines.push(`# LLM Check 报告`);
  lines.push('');
  lines.push(`- **任务 ID**: \`${id}\``);
  lines.push(`- **开始时间**: ${startedAt}`);
  lines.push(`- **状态**: ${statusLabel(result?.state)}`);
  lines.push('');

  // Ability checks
  lines.push('## 能力测试');
  lines.push('');
  lines.push('| 渠道 | 协议 | 模型 | 测试项 | 状态 | 详情 |');
  lines.push('|------|------|------|--------|------|------|');
  for (const r of reports) {
    for (const [id, check] of Object.entries(r.checks ?? {})) {
      const c = check as any;
      lines.push(`| ${r.id} | ${r.provider} | ${r.model} | ${id} | ${statusLabel(c.status)} | ${c.detail ?? ''} |`);
    }
  }

  lines.push('');
  lines.push('## Token 计数');
  lines.push('');
  lines.push('| 渠道 | 模型 | 样本 | Input | Thinking | 基线 | 共识 |');
  lines.push('|------|------|------|-------|----------|------|------|');
  for (const r of reports) {
    for (const t of r.tokens ?? []) {
      lines.push(`| ${r.id} | ${r.model} | ${t.sample} | ${t.input ?? '—'} | ${t.thinking ?? '—'} | ${statusLabel(t.baseline)} | ${statusLabel(t.consensus)} |`);
    }
  }

  return lines.join('\n');
}

// ── HTML ─────────────────────────────────────────────────────────────────────

export function toHtml(result: any): string {
  const reports: any[] = result?.reports ?? [];
  const id = result?.id ?? '';
  const startedAt = result?.startedAt ?? '';

  const statusColor: Record<string, string> = {
    pass: '#52c41a', fail: '#ff4d4f', inconclusive: '#faad14',
    unsupported: '#999', cancelled: '#999', skipped: '#999',
    insufficient_channels: '#999', not_configured: '#999', no_majority: '#faad14',
  };

  const badge = (s: string) => {
    const color = statusColor[s] ?? '#999';
    return `<span style="background:${color};color:#fff;padding:1px 7px;border-radius:10px;font-size:12px;white-space:nowrap">${escHtml(statusLabel(s))}</span>`;
  };

  const thStyle = 'style="background:#fafafa;border:1px solid #e8e8e8;padding:6px 10px;text-align:left;white-space:nowrap"';
  const tdStyle = 'style="border:1px solid #e8e8e8;padding:6px 10px;vertical-align:top"';

  let abilityRows = '';
  for (const r of reports) {
    for (const [cid, check] of Object.entries(r.checks ?? {})) {
      const c = check as any;
      abilityRows += `<tr>
        <td ${tdStyle}>${escHtml(r.id)}</td>
        <td ${tdStyle}>${escHtml(r.provider)}</td>
        <td ${tdStyle}><code>${escHtml(r.model)}</code></td>
        <td ${tdStyle}>${escHtml(cid)}</td>
        <td ${tdStyle}>${badge(c.status)}</td>
        <td ${tdStyle} style="font-size:12px;color:#666;border:1px solid #e8e8e8;padding:6px 10px;vertical-align:top">${escHtml(c.detail ?? '')}</td>
      </tr>`;
    }
  }

  let tokenRows = '';
  for (const r of reports) {
    for (const t of r.tokens ?? []) {
      tokenRows += `<tr>
        <td ${tdStyle}>${escHtml(r.id)}</td>
        <td ${tdStyle}><code>${escHtml(r.model)}</code></td>
        <td ${tdStyle}>${escHtml(t.sample)}</td>
        <td ${tdStyle} style="text-align:right;border:1px solid #e8e8e8;padding:6px 10px;vertical-align:top">${t.input ?? '—'}</td>
        <td ${tdStyle} style="text-align:right;border:1px solid #e8e8e8;padding:6px 10px;vertical-align:top">${t.thinking ?? '—'}</td>
        <td ${tdStyle}>${badge(t.baseline)}</td>
        <td ${tdStyle}>${badge(t.consensus)}</td>
      </tr>`;
    }
  }

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>LLM Check 报告 — ${escHtml(id)}</title>
<style>
  body { font-family: -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; color:#333; max-width:1200px; margin:0 auto; padding:24px; }
  h1 { font-size:20px; margin-bottom:4px; }
  h2 { font-size:16px; margin-top:32px; }
  .meta { color:#888; font-size:13px; margin-bottom:24px; }
  table { border-collapse:collapse; width:100%; margin-top:12px; }
  code { background:#f5f5f5; padding:1px 5px; border-radius:3px; font-size:12px; }
</style>
</head>
<body>
<h1>LLM Check 报告</h1>
<div class="meta">任务 ID: <code>${escHtml(id)}</code> &nbsp;·&nbsp; 开始时间: ${escHtml(startedAt)} &nbsp;·&nbsp; 状态: ${badge(result?.state)}</div>

<h2>能力测试</h2>
<table>
  <thead><tr>
    <th ${thStyle}>渠道</th><th ${thStyle}>协议</th><th ${thStyle}>模型</th>
    <th ${thStyle}>测试项</th><th ${thStyle}>状态</th><th ${thStyle}>详情</th>
  </tr></thead>
  <tbody>${abilityRows}</tbody>
</table>

<h2>Token 计数</h2>
<table>
  <thead><tr>
    <th ${thStyle}>渠道</th><th ${thStyle}>模型</th><th ${thStyle}>样本</th>
    <th ${thStyle}>Input</th><th ${thStyle}>Thinking</th><th ${thStyle}>基线</th><th ${thStyle}>共识</th>
  </tr></thead>
  <tbody>${tokenRows}</tbody>
</table>
</body>
</html>`;
}

// ── download helper ──────────────────────────────────────────────────────────

export function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
