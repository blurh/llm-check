'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Layout, Row, Col, Button, Space, Card, Progress,
  Typography, Alert, Spin, message,
} from 'antd';
import {
  PlayCircleOutlined, StopOutlined, DownloadOutlined,
  PlusOutlined, HistoryOutlined,
} from '@ant-design/icons';
import ChannelConfig from '@/components/ChannelConfig';
import TestSelection from '@/components/TestSelection';
import ResultTable from '@/components/ResultTable';
import protocols from '@/config/protocols';
import {
  getConfig, startTest, getTaskStatus, cancelTask, getTestResult,
  type Config, type Channel, type TaskStatus,
} from '@/lib/api';

const { Header, Content } = Layout;
const { Title, Text } = Typography;
const MAX_CHANNELS = 20;

export default function HomeClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const taskIdParam = searchParams?.get('task') ?? null;
  const [config, setConfig] = useState<Config | null>(null);
  const [channels, setChannels] = useState<Channel[]>([
    { id: '渠道 1', provider: 'claude', model: '', apiKey: '', endpoint: '' },
  ]);
  const [selectedTests, setSelectedTests] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [currentTaskId, setCurrentTaskId] = useState<string | null>(null);
  const [taskStatus, setTaskStatus] = useState<TaskStatus | null>(null);
  const [result, setResult] = useState<any>(null);
  const [msgApi, contextHolder] = message.useMessage();

  // 加载配置
  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const cfg = await getConfig();
        setConfig(cfg);
        const allTests = [
          ...cfg.featureCases.map(([id]) => id),
          ...cfg.tokenCases.map(([id]) => id),
        ];
        setSelectedTests(allTests);
        setChannels([{
          id: '渠道 1',
          provider: protocols[0].id,
          model: protocols[0].models[0],
          apiKey: '',
          endpoint: '',
        }]);
      } catch {
        msgApi.error('加载配置失败');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // 从 URL 参数恢复历史任务
  useEffect(() => {
    if (!taskIdParam) return;
    (async () => {
      try {
        const report = await getTestResult(taskIdParam);
        setResult(report);
      } catch { /* 静默忽略 */ }
    })();
  }, [taskIdParam]);

  // 轮询任务状态
  useEffect(() => {
    if (!currentTaskId || !running) return;
    const interval = setInterval(async () => {
      try {
        const status = await getTaskStatus(currentTaskId);
        setTaskStatus(status);
        setResult(status);
        if (['complete', 'error', 'cancelled'].includes(status.state)) {
          setRunning(false);
          if (status.state === 'complete') msgApi.success('测试完成！');
          else if (status.state === 'error') msgApi.error(`测试失败: ${status.error}`);
          else if (status.state === 'cancelled') msgApi.info('测试已取消');
          clearInterval(interval);
        }
      } catch { /* 轮询失败静默忽略 */ }
    }, 1000);
    return () => clearInterval(interval);
  }, [currentTaskId, running]);

  const getProgress = useCallback(() => {
    const reports = (taskStatus as any)?.reports ?? [];
    const selectedTests: string[] = (taskStatus as any)?.selectedTests ?? [];
    const totalPerChannel = selectedTests.length;
    const total = totalPerChannel * reports.length;
    if (total === 0) return { completed: 0, total: 0, percent: 0 };
    const completed = reports.reduce((sum: number, r: any) => {
      const checksDone = Object.keys(r.checks ?? {}).length;
      const tokensDone = (r.tokens ?? []).length;
      return sum + checksDone + tokensDone;
    }, 0);
    return { completed, total, percent: Math.min(100, Math.round((completed / total) * 100)) };
  }, [taskStatus]);

  const handleAddChannel = () => {
    if (channels.length >= MAX_CHANNELS) { msgApi.warning(`最多 ${MAX_CHANNELS} 个渠道`); return; }
    setChannels([...channels, {
      id: `渠道 ${channels.length + 1}`,
      provider: protocols[0].id,
      model: protocols[0].models[0],
      apiKey: '', endpoint: '',
    }]);
  };

  const handleRemoveChannel = (index: number) =>
    setChannels(channels.filter((_, i) => i !== index));

  const handleChannelChange = (index: number, channel: Channel) => {
    const next = [...channels];
    next[index] = channel;
    setChannels(next);
  };

  const handleStartTest = async () => {
    if (channels.some(c => !c.apiKey)) { msgApi.warning('请填写所有渠道的 API Key'); return; }
    if (selectedTests.length === 0) { msgApi.warning('请至少选择一个测试项'); return; }
    setRunning(true);
    setResult(null);
    setTaskStatus(null);
    try {
      const { id } = await startTest({
        channels: channels.map((c, i) => ({
          id: c.id || `渠道 ${i + 1}`,
          provider: c.provider,
          model: c.model,
          apiKey: c.apiKey,
          ...(c.endpoint && { endpoint: c.endpoint }),
          ...(c.baseline && Object.keys(c.baseline).length > 0 && { baseline: c.baseline }),
        })),
        selectedTests,
      });
      setCurrentTaskId(id);
      router.replace(`/?task=${id}`);
      msgApi.info('测试已开始');
    } catch (err: any) {
      setRunning(false);
      msgApi.error(err.message || '启动测试失败');
    }
  };

  const handleCancelTest = async () => {
    if (!currentTaskId) return;
    try {
      await cancelTask(currentTaskId);
      msgApi.info('正在取消测试...');
    } catch { msgApi.error('取消失败'); }
  };

  const handleDownload = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `llm-check-${result.id ?? 'report'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading || !config) {
    return (
      <Layout style={{ minHeight: '100vh' }}>
        <Content style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Spin size="large" />
        </Content>
      </Layout>
    );
  }

  const p = getProgress();

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {contextHolder}
      <Header style={{ background: '#001529', padding: '0 24px', height: 48, lineHeight: '48px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: '100%' }}>
          <Title level={4} style={{ color: 'white', margin: 0, lineHeight: 'inherit' }}>LLM Check</Title>
          <Button type="text" icon={<HistoryOutlined />} style={{ color: 'white' }} onClick={() => router.push('/history')}>
            查看历史
          </Button>
        </div>
      </Header>

      <Content style={{ padding: 24 }}>
        <Row gutter={24}>
          {/* 左侧配置区 */}
          <Col xs={24} lg={6}>
            <Space direction="vertical" style={{ width: '100%' }} size="large">
              <Card title="渠道与模型" size="small">
                {channels.map((channel, index) => (
                  <ChannelConfig
                    key={index}
                    channel={channel}
                    index={index}
                    onChange={handleChannelChange}
                    onRemove={handleRemoveChannel}
                    canRemove={channels.length > 1}
                    lastTokens={
                      result?.reports?.find((r: any) => r.id === channel.id)?.tokens ?? []
                    }
                  />
                ))}
                <Button block icon={<PlusOutlined />} onClick={handleAddChannel} disabled={running}>
                  添加渠道
                </Button>
              </Card>

              <TestSelection config={config} selectedTests={selectedTests} onChange={setSelectedTests} />

              <Card size="small">
                <Space direction="vertical" style={{ width: '100%' }}>
                  <Button type="primary" size="large" block icon={<PlayCircleOutlined />}
                    onClick={handleStartTest} disabled={running} loading={running}>
                    {running ? '测试中...' : '开始测试'}
                  </Button>
                  {running && (
                    <Button danger size="large" block icon={<StopOutlined />} onClick={handleCancelTest}>
                      取消测试
                    </Button>
                  )}
                </Space>
              </Card>
            </Space>
          </Col>

          {/* 右侧结果区 */}
          <Col xs={24} lg={18}>
            <Card
              title="测试结果"
              size="small"
              extra={result && (
                <Button size="small" icon={<DownloadOutlined />} onClick={handleDownload}>
                  导出结果
                </Button>
              )}
            >
              {running && (
                <Alert
                  message={`测试进行中 (${p.completed}/${p.total})`}
                  type="info"
                  showIcon
                  style={{ marginBottom: 16 }}
                  description={
                    <Progress percent={p.percent} status="active"
                      strokeColor={{ from: '#108ee9', to: '#87d068' }} />
                  }
                />
              )}
              {!result && !running && (
                <div style={{ textAlign: 'center', padding: '48px 0' }}>
                  <Text type="secondary">配置好渠道和测试项后，点击“开始测试”</Text>
                </div>
              )}
              {result && (
                <ResultTable
                  result={result}
                  featureCases={config.featureCases}
                  testDescriptions={config.testDescriptions}
                />
              )}
            </Card>
          </Col>
        </Row>
      </Content>
    </Layout>
  );
}
