'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Layout, Table, Tag, Button, Typography,
  Space, Statistic, Row, Col, message, Dropdown, Popconfirm,
} from 'antd';
import { ArrowLeftOutlined, DownloadOutlined, ReloadOutlined, DeleteOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import type { MenuProps } from 'antd';
import { getHistory } from '@/lib/api';
import { toJson, toCsv, toMarkdown, toHtml, downloadBlob } from '@/lib/export';

const { Header, Content } = Layout;
const { Title, Text } = Typography;

const stateTag = (state: string) => {
  const map: Record<string, { color: string; text: string }> = {
    complete:   { color: 'success',    text: '已完成' },
    cancelled:  { color: 'default',    text: '已取消' },
    error:      { color: 'error',      text: '出错' },
    running:    { color: 'processing', text: '运行中' },
    cancelling: { color: 'warning',    text: '取消中' },
  };
  const cfg = map[state] ?? { color: 'default', text: state };
  return <Tag color={cfg.color}>{cfg.text}</Tag>;
};

const modeLabel = (mode: string) =>
  ({ full: '完整测试', tokens: 'Token 测试', connectivity: '连通性测试', custom: '自定义' }[mode] ?? mode);

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', { hour12: false });
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export default function HistoryClient() {
  const router = useRouter();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [pageSize, setPageSize] = useState(20);
  const [msgApi, contextHolder] = message.useMessage();

  const [deleting, setDeleting] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const handleDelete = async (recordId: string) => {
    setDeleting(recordId);
    try {
      const res = await fetch(`/api/runs/${encodeURIComponent(recordId)}`, { method: 'DELETE' });
      const body = await res.json();
      if (!res.ok) { msgApi.error(body.error ?? '删除失败'); return; }
      setData(prev => prev.filter(r => r.id !== recordId));
      msgApi.success('已删除');
    } catch (err: any) {
      msgApi.error(`删除失败: ${err.message}`);
    } finally {
      setDeleting(null);
    }
  };

  const handleDownload = async (recordId: string, format: string) => {
    setDownloading(`${recordId}-${format}`);
    try {
      const res = await fetch(`/api/runs/${encodeURIComponent(recordId)}/report`);
      if (!res.ok) { msgApi.error('获取报告失败'); return; }
      const data = await res.json();
      const base = `llm-check-${recordId}`;
      if (format === 'json') { downloadBlob(toJson(data), `${base}.json`, 'application/json'); msgApi.info('JSON 格式可通过主页"导入结果"按钮重新加载'); }
      else if (format === 'csv') downloadBlob(toCsv(data), `${base}.csv`, 'text/csv;charset=utf-8');
      else if (format === 'md') downloadBlob(toMarkdown(data), `${base}.md`, 'text/markdown');
      else if (format === 'html') downloadBlob(toHtml(data), `${base}.html`, 'text/html');
    } catch (err: any) {
      msgApi.error(`下载失败: ${err.message}`);
    } finally {
      setDownloading(null);
    }
  };

  const exportMenuItems = (recordId: string): MenuProps['items'] => [
    { key: 'json', label: 'JSON（可导入）' },
    { key: 'csv', label: 'CSV（Excel）' },
    { key: 'md', label: 'Markdown' },
    { key: 'html', label: 'HTML（可视化）' },
  ].map(item => ({ ...item, onClick: () => handleDownload(recordId, item.key) }));

  const load = async () => {
    setLoading(true);
    try {
      const { history } = await getHistory();
      setData(history);
    } catch {
      msgApi.error('加载历史记录失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const columns: ColumnsType<any> = [
    {
      title: '开始时间',
      dataIndex: 'startedAt',
      key: 'startedAt',
      sorter: (a, b) => a.startedAt.localeCompare(b.startedAt),
      defaultSortOrder: 'descend',
      render: (v, record) => (
        <a
          style={{ fontWeight: 600 }}
          onClick={(e) => { e.preventDefault(); router.push(`/?task=${record.id}`); }}
          href={`/?task=${record.id}`}
        >
          {formatDate(v)}
        </a>
      ),
    },
    {
      title: '状态', dataIndex: 'state', key: 'state', width: 100,
      filters: [
        { text: '已完成', value: 'complete' },
        { text: '已取消', value: 'cancelled' },
        { text: '出错', value: 'error' },
      ],
      onFilter: (value, record) => record.state === value,
      render: stateTag,
    },
    { title: '模式', dataIndex: 'mode', key: 'mode', width: 100, render: modeLabel },
    {
      title: '渠道数', dataIndex: 'channelCount', key: 'channelCount',
      width: 80, align: 'center',
      sorter: (a, b) => a.channelCount - b.channelCount,
    },
    {
      title: '渠道', dataIndex: 'channels', key: 'channels', ellipsis: { showTitle: false },
      render: (v) => (
        <Text ellipsis={{ tooltip: v }} style={{ maxWidth: 300, fontSize: 12 }}>{v}</Text>
      ),
    },
    {
      title: '大小', dataIndex: 'size', key: 'size', width: 90, align: 'right',
      sorter: (a, b) => a.size - b.size,
      render: formatSize,
    },
    {
      title: '操作', key: 'actions', width: 160,
      render: (_, record) => (
        <Space size="small">
          <Dropdown
            menu={{ items: exportMenuItems(record.id) }}
            placement="bottomRight"
          >
            <Button
              size="small"
              icon={<DownloadOutlined />}
              loading={downloading?.startsWith(record.id)}
            >
              下载
            </Button>
          </Dropdown>
          <Popconfirm
            title="确认删除"
            description="将永久删除该报告，无法恢复"
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            onConfirm={() => handleDelete(record.id)}
          >
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              loading={deleting === record.id}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const complete = data.filter(r => r.state === 'complete').length;
  const cancelled = data.filter(r => r.state === 'cancelled').length;

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {contextHolder}
      <Header style={{ background: '#001529', padding: '0 24px', height: 48, lineHeight: '48px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: '100%' }}>
          <Title level={4} style={{ color: 'white', margin: 0, lineHeight: 'inherit' }}>LLM Check</Title>
          <Button type="text" icon={<ArrowLeftOutlined />} style={{ color: 'white' }} onClick={() => router.push('/')}>
            返回测试
          </Button>
        </div>
      </Header>

      <Content style={{ padding: 24 }}>
        <Space direction="vertical" style={{ width: '100%' }} size="large">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Row gutter={32}>
              <Col><Statistic title="总计" value={data.length} /></Col>
              <Col><Statistic title="已完成" value={complete} valueStyle={{ color: '#3f8600' }} /></Col>
              <Col><Statistic title="已取消" value={cancelled} valueStyle={{ color: '#999' }} /></Col>
            </Row>
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>刷新</Button>
          </div>
          <Table
            columns={columns}
            dataSource={data}
            rowKey="id"
            loading={loading}
            pagination={{
              pageSize,
              showSizeChanger: true,
              onChange: (_page, size) => setPageSize(size),
              showTotal: (t) => `共 ${t} 条`,
            }}
            bordered
            size="small"
          />
        </Space>
      </Content>
    </Layout>
  );
}
