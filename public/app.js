const form = document.querySelector('#run-form');
const channels = document.querySelector('#channels');
const notice = document.querySelector('#notice');
const emptyResult = document.querySelector('#result-empty');
const summary = document.querySelector('#summary');
const details = document.querySelector('#details');
const download = document.querySelector('#download');
const cancel = document.querySelector('#cancel');
const submit = form.querySelector('button[type="submit"]');
const addChannelButton = document.querySelector('#add-channel');
const channelTemplate = document.querySelector('#channel-template');
const selection = document.querySelector('.test-selection');
const selectAll = document.querySelector('#select-all');
let cases = [];
let tokenCases = [];
let testDescriptions = {};
let busy = false;
let channelNumber = 0;
let currentTaskId = null;
const maxChannels = 20;

const labels = {
  pass: '通过', fail: '失败', unsupported: '不支持', inconclusive: '无法判定',
  insufficient_channels: '渠道不足', not_configured: '未配置', no_majority: '无多数共识',
  queued: '排队中', running: '运行中', complete: '已完成', error: '执行出错',
  cancelling: '取消中', cancelled: '已取消',
};

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function table(headers, rows) {
  const frame = node('div', undefined, 'table-frame');
  const table = node('table');
  const head = table.createTHead().insertRow();
  for (const header of headers) {
    const cell = node('th');
    cell.scope = 'col';
    // Support both string and {text, title} format
    if (typeof header === 'string') {
      cell.textContent = header;
    } else {
      cell.textContent = header.text;
      if (header.title) cell.title = header.title;
    }
    head.append(cell);
  }
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) {
      const cell = row.insertCell();
      if (value instanceof Node) cell.append(value);
      else cell.textContent = value ?? '—';
    }
  }
  frame.append(table);
  return frame;
}

const badge = status => node('span', labels[status] ?? '—', 'badge ' + status);
const verdict = (status, value) => value === undefined ? badge(status) :
  node('span', `${labels[status]} · ${value}`, 'badge ' + status);

async function api(path, options) {
  const res = await fetch(path, options);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}

function syncChannelButtons() {
  const count = channels.children.length;
  addChannelButton.disabled = count >= maxChannels;
  for (const [index, channel] of [...channels.children].entries()) {
    channel.querySelector('legend').textContent = `渠道 ${index + 1}`;
    channel.querySelector('.remove-channel').disabled = count === 1;
  }
}

function addChannel() {
  if (channels.children.length >= maxChannels) return;
  const channel = channelTemplate.content.firstElementChild.cloneNode(true);
  channel.querySelector('[name="id"]').value = `渠道 ${++channelNumber}`;
  channel.querySelector('.remove-channel').addEventListener('click', () => {
    channel.remove();
    syncChannelButtons();
  });
  channels.append(channel);
  syncChannelButtons();
}

function readChannel(channel, index) {
  const field = name => channel.querySelector(`[name="${name}"]`);
  const value = name => field(name).value.trim();
  const config = {
    id: value('id'), provider: value('provider'), model: value('model'),
    apiKey: value('apiKey'), endpoint: value('endpoint'),
    comparisonModel: value('comparisonModel') || undefined,
    timeoutMs: value('timeout') ? field('timeout').valueAsNumber * 1000 : undefined,
    tools: field('tools').checked, cache: field('cache').checked,
  };
  const thinking = value('thinkingConfig');
  if (!field('thinking').checked) {
    config.thinking = false;
  } else if (thinking) {
    try {
      config.thinking = JSON.parse(thinking);
      if (!config.thinking || typeof config.thinking !== 'object' || Array.isArray(config.thinking)) throw new Error();
    } catch {
      field('thinkingConfig').focus();
      throw new Error(`渠道 ${index + 1}的 Thinking 配置必须是 JSON 对象`);
    }
  }
  config.baseline = {};
  for (const [sample, name] of [['short', 'short'], ['long', 'long'], ['tools', 'toolsBaseline']]) {
    if (value(name)) config.baseline[sample] = field(name).valueAsNumber;
  }
  return config;
}

function render(task) {
  emptyResult.hidden = true;
  notice.textContent = task.error ?? `${labels[task.state]} · ${task.reports.filter(r => ['complete', 'error'].includes(r.state)).length}/${task.reports.length} 个渠道`;

  // 控制取消按钮显示
  cancel.hidden = !['running', 'cancelling'].includes(task.state);
  cancel.disabled = task.state === 'cancelling';
  cancel.textContent = task.state === 'cancelling' ? '取消中...' : '取消任务';

  download.hidden = !['complete', 'cancelled'].includes(task.state);
  download.href = `/api/runs/${task.id}/report`;
  const selected = task.selectedTests ?? [
    ...(task.mode === 'tokens' ? [] : (task.mode === 'connectivity' ? cases.slice(0, 1) : cases).map(([id]) => id)),
    ...(task.mode === 'connectivity' ? [] : tokenCases.map(([id]) => id)),
  ];
  const columns = cases.filter(([id]) => selected.includes(id));
  const tokenLabels = new Map(tokenCases);
  const reports = task.reports;
  summary.replaceChildren();
  if (columns.length) {
    const headers = [
      '渠道 / 模型',
      ...columns.map(([id, label]) => {
        const desc = testDescriptions[id];
        return desc ? { text: label, title: desc.purpose } : label;
      })
    ];
    summary.append(table(headers,
      reports.map(report => [`${report.id} / ${report.model}`, ...columns.map(([id]) => badge(report.checks[id]?.status))])));
  }
  const findings = reports.flatMap(report => Object.entries(report.checks)
    .filter(([, value]) => ['fail', 'inconclusive'].includes(value.status))
    .map(([id, value]) => [badge(value.status), report.id, cases.find(([key]) => key === id)?.[1], value.detail]));
  for (const report of reports) {
    for (const token of report.tokens) {
      if (token.baseline === 'fail' || token.consensus === 'fail') {
        findings.push([badge('fail'), report.id, `Token / ${tokenLabels.get('token_' + token.sample) ?? token.sample}`,
          `实际 ${token.input}，基线 ${token.expected ?? '—'}，共识 ${token.consensusValue ?? '—'}`]);
      }
    }
  }
  findings.sort((a, b) => Number(b[0].classList.contains('fail')) - Number(a[0].classList.contains('fail')));
  if (findings.length) {
    summary.append(node('h3', '问题与待确认项'), table(['状态', '渠道', '用例', '详情'], findings));
  }
  if (tokenCases.some(([id]) => selected.includes(id))) {
    const rows = reports.flatMap(report => report.tokens.map(token => [
      report.id, report.comparisonModel, tokenLabels.get('token_' + token.sample) ?? token.sample, token.httpStatus, token.input, token.thinking,
      verdict(token.baseline, token.expected), verdict(token.consensus, token.consensusValue),
      token.voters, token.error,
    ]));
    if (rows.length) summary.append(node('h3', 'Token 消耗'), table(
      ['渠道', '模型', '样本', 'HTTP', '输入 token', '推理 token', '基线', '共识', '投票渠道', '错误'], rows));
  }
  const expanded = new Set([...details.querySelectorAll('details[open]')].map(el => el.dataset.channel));
  details.replaceChildren(...reports.map(report => {
    const pane = node('details');
    pane.dataset.channel = report.id;
    pane.open = expanded.has(report.id);
    pane.append(node('summary', `${report.id} · ${report.model} · ${labels[report.state]}`));
    if (report.error) pane.append(node('p', report.error));
    const checks = Object.entries(report.checks);
    if (checks.length) pane.append(table(['用例', '结果', '判定依据'], checks.map(([id, value]) => [
      cases.find(([key]) => key === id)?.[1] ?? id, badge(value.status), value.detail,
    ])));
    if (report.exchanges.length) pane.append(table(['请求', 'HTTP', '耗时（ms）', '消息 ID', '错误'],
      report.exchanges.map(item => [item.label, item.status, item.durationMs, item.id, item.error])));
    return pane;
  }));
}

function showTests(group, tests) {
  for (const [id, title] of tests) {
    const wrapper = node('div', undefined, 'test-item');
    const label = node('label');
    const input = node('input');
    input.type = 'checkbox';
    input.name = 'selectedTests';
    input.value = id;
    input.checked = true;

    const titleWrapper = node('span', undefined, 'test-title-wrapper');
    titleWrapper.append(node('span', title));

    // Add info icon with description tooltip
    const desc = testDescriptions[id];
    if (desc) {
      const icon = node('span', '?', 'test-info-icon');
      icon.title = `目的：${desc.purpose}\n\n测试内容：${desc.what}`;
      titleWrapper.append(icon);
    }

    label.append(input, titleWrapper);
    wrapper.append(label);
    group.append(wrapper);
  }
}

const testInputs = () => [...selection.querySelectorAll('[name="selectedTests"]')];

selection.addEventListener('change', event => {
  const inputs = testInputs();
  if (event.target === selectAll) {
    for (const input of inputs) input.checked = selectAll.checked;
  }
  const checked = inputs.filter(input => input.checked).length;
  selectAll.checked = checked === inputs.length;
  selectAll.indeterminate = checked > 0 && checked < inputs.length;
});

async function watch(id) {
  currentTaskId = id;
  try {
    while (true) {
      const task = await api(`/api/runs/${encodeURIComponent(id)}`);
      render(task);
      if (!['running', 'cancelling'].includes(task.state)) {
        currentTaskId = null;
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 900));
    }
  } catch (error) {
    notice.textContent = error.message;
    currentTaskId = null;
  }
}

cancel.addEventListener('click', async () => {
  if (!currentTaskId) return;
  if (!confirm('确定要取消当前任务吗？')) return;

  cancel.disabled = true;
  try {
    await api(`/api/runs/${encodeURIComponent(currentTaskId)}/cancel`, { method: 'POST' });
    notice.textContent = '正在取消任务...';
  } catch (error) {
    notice.textContent = `取消失败: ${error.message}`;
    cancel.disabled = false;
  }
});

addChannelButton.addEventListener('click', () => {
  addChannel();
  channels.lastElementChild.querySelector('[name="model"]').focus();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const selectedTests = testInputs().filter(input => input.checked).map(input => input.value);
  if (!selectedTests.length) {
    notice.textContent = '请至少勾选一项测试';
    selectAll.focus();
    return;
  }
  busy = true;
  submit.disabled = true;
  notice.textContent = '正在提交…';
  try {
    const chosen = [...channels.children].map(readChannel);
    const { id } = await api('/api/runs', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ channels: chosen, selectedTests }),
    });
    history.replaceState(null, '', `#${id}`);
    await watch(id);
  } catch (error) {
    notice.textContent = error.message;
  } finally {
    busy = false;
    submit.disabled = false;
  }
});

addChannel();
try {
  const config = await api('/api/config');
  cases = config.featureCases;
  tokenCases = config.tokenCases;
  testDescriptions = config.testDescriptions || {};
  showTests(document.querySelector('#feature-tests'), cases);
  showTests(document.querySelector('#token-tests'), tokenCases);
  selectAll.checked = true;
  selectAll.disabled = false;
  if (location.hash.length > 1) await watch(location.hash.slice(1));
  submit.disabled = false;
} catch (error) {
  notice.textContent = error.message;
}
