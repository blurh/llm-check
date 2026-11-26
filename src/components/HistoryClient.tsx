'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Layout, Table, Tag, Button, Typography,
  Space, Statistic, Row, Col, message,
} from 'antd';
import { ArrowLeftOutlined, DownloadOutlined, ReloadOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { getHistory } from '@/lib/api';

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
  const [msgApi, contextHolder] = message.useMessage();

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
      title: '操作', key: 'actions', width: 90,
      render: (_, record) => (
        <Button
          size="small"
          icon={<DownloadOutlined />}
          href={`/api/runs/${encodeURIComponent(record.id)}/report`}
          download={`llm-check-${record.id}.json`}
        >
          下载
        </Button>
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
            pagination={{ pageSize: 20, showSizeChanger: true, showTotal: (t) => `共 ${t} 条` }}
            bordered
            size="small"
          />
        </Space>
      </Content>
    </Layout>
  );
}
