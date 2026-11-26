const loading = document.getElementById('loading');
const error = document.getElementById('error');
const empty = document.getElementById('empty');
const container = document.getElementById('history-container');
const refreshBtn = document.getElementById('refresh');
const totalCount = document.getElementById('total-count');
const completeCount = document.getElementById('complete-count');
const cancelledCount = document.getElementById('cancelled-count');

let historyData = [];
let sortColumn = 'startedAt';
let sortDirection = 'desc';

const labels = {
  pass: '通过', fail: '失败', unsupported: '不支持', inconclusive: '无法判定',
  insufficient_channels: '渠道不足', not_configured: '未配置', no_majority: '无多数共识',
  queued: '排队中', running: '运行中', complete: '已完成', error: '执行出错',
  cancelling: '取消中', cancelled: '已取消',
};

async function api(path) {
  const res = await fetch(path);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}

function formatDate(isoString) {
  const date = new Date(isoString);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  const second = String(date.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 / 1024).toFixed(2) + ' MB';
}

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function badge(status) {
  return node('span', labels[status] ?? status, 'badge ' + status);
}

function sortHistory(column) {
  if (sortColumn === column) {
    sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
  } else {
    sortColumn = column;
    sortDirection = 'desc';
  }

  historyData.sort((a, b) => {
    let aVal = a[column];
    let bVal = b[column];

    if (column === 'startedAt' || column === 'updatedAt') {
      aVal = new Date(aVal).getTime();
      bVal = new Date(bVal).getTime();
    }

    if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
    if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });

  renderHistory(historyData);
}

function updateStats(history) {
  totalCount.textContent = history.length;
  completeCount.textContent = history.filter(r => r.state === 'complete').length;
  cancelledCount.textContent = history.filter(r => r.state === 'cancelled').length;
}

function renderHistory(history) {
  loading.hidden = true;

  if (history.length === 0) {
    empty.hidden = false;
    return;
  }

  updateStats(history);

  const table = document.createElement('div');
  table.className = 'history-table';

  const tableEl = document.createElement('table');

  // 表头
  const thead = tableEl.createTHead();
  const headerRow = thead.insertRow();
  const columns = [
    { key: 'startedAt', label: '开始时间' },
    { key: 'state', label: '状态' },
    { key: 'mode', label: '测试模式' },
    { key: 'channelCount', label: '渠道数' },
    { key: 'channels', label: '渠道列表', nosort: true },
    { key: 'size', label: '报告大小' },
    { key: 'actions', label: '操作', nosort: true },
  ];

  columns.forEach(col => {
    const th = document.createElement('th');
    th.textContent = col.label;
    if (!col.nosort) {
      th.className = 'sortable';
      if (sortColumn === col.key) {
        th.classList.add(sortDirection === 'asc' ? 'sort-asc' : 'sort-desc');
      }
      th.onclick = () => sortHistory(col.key);
    }
    headerRow.appendChild(th);
  });

  // 表体
  const tbody = tableEl.createTBody();
  for (const record of history) {
    const row = tbody.insertRow();

    // 开始时间（链接到详情）
    const timeCell = row.insertCell();
    const link = document.createElement('a');
    link.href = `/#${record.id}`;
    link.className = 'task-link';
    link.textContent = formatDate(record.startedAt);
    timeCell.appendChild(link);

    // 状态
    const stateCell = row.insertCell();
    stateCell.appendChild(badge(record.state));

    // 测试模式
    const modeCell = row.insertCell();
    modeCell.textContent = record.mode === 'full' ? '完整测试' :
                           record.mode === 'tokens' ? 'Token 测试' :
                           record.mode === 'connectivity' ? '连通性测试' :
                           record.mode === 'custom' ? '自定义' :
                           record.mode;

    // 渠道数
    const countCell = row.insertCell();
    countCell.textContent = record.channelCount;

    // 渠道列表
    const channelsCell = row.insertCell();
    channelsCell.className = 'channels';
    channelsCell.title = record.channels;
    channelsCell.textContent = record.channels;

    // 报告大小
    const sizeCell = row.insertCell();
    sizeCell.textContent = formatSize(record.size);

    // 操作
    const actionsCell = row.insertCell();
    const downloadLink = document.createElement('a');
    downloadLink.href = `/api/runs/${encodeURIComponent(record.id)}/report`;
    downloadLink.className = 'download-btn';
    downloadLink.textContent = '下载';
    downloadLink.download = `llm-check-${record.id}.json`;
    actionsCell.appendChild(downloadLink);
  }

  table.appendChild(tableEl);
  container.replaceChildren(table);
  container.hidden = false;
}

async function loadHistory() {
  loading.hidden = false;
  error.hidden = true;
  container.hidden = true;
  empty.hidden = true;

  try {
    const { history } = await api('/api/history');
    historyData = history;
    sortHistory('startedAt'); // 默认按时间降序
  } catch (err) {
    loading.hidden = true;
    error.textContent = `加载失败: ${err.message}`;
    error.hidden = false;
  }
}

// 刷新按钮
refreshBtn.addEventListener('click', loadHistory);

// 初始加载
loadHistory();
