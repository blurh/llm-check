'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Layout, Row, Col, Button, Space, Card, Progress,
  Typography, Alert, Spin, message, Dropdown, Tooltip,
} from 'antd';
import {
  PlayCircleOutlined, StopOutlined, DownloadOutlined,
  PlusOutlined, HistoryOutlined, UploadOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { toJson, toCsv, toMarkdown, toHtml, downloadBlob } from '@/lib/export';
import ChannelConfig from '@/components/ChannelConfig';
import TestSelection from '@/components/TestSelection';
import ResultTable from '@/components/ResultTable';
import protocols from '@/config/protocols';
import { getConfig, startTest, getTaskStatus, cancelTask, getTestResult,
  type Config, type Channel, type TaskStatus,
} from '@/lib/api';

const { Header, Content } = Layout;
const { Title, Text } = Typography;
const MAX_CHANNELS = 20;

const CHANNELS_STORAGE_KEY = 'llm-check-channels';
const KEYS_SESSION_KEY = 'llm-check-keys';

function saveChannels(channels: Channel[]) {
  try {
    // 渠道配置持久化，不含 apiKey
    const safe = channels.map(({ apiKey: _key, ...rest }) => rest);
    localStorage.setItem(CHANNELS_STORAGE_KEY, JSON.stringify(safe));
    // apiKey 仅存 sessionStorage（标签页关闭即清除）
    const keys = channels.map(c => c.apiKey ?? '');
    sessionStorage.setItem(KEYS_SESSION_KEY, JSON.stringify(keys));
  } catch { /* 存储失败静默忽略 */ }
}

function loadChannels(): Channel[] | null {
  try {
    const raw = localStorage.getItem(CHANNELS_STORAGE_KEY);
    if (!raw) return null;
    const configs = JSON.parse(raw) as Array<Omit<Channel, 'apiKey'>>;
    const keysRaw = sessionStorage.getItem(KEYS_SESSION_KEY);
    const keys: string[] = keysRaw ? JSON.parse(keysRaw) : [];
    return configs.map((c, i) => ({ ...c, apiKey: keys[i] ?? '' }));
  } catch { return null; }
}


export default function HomeClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const taskIdParam = searchParams?.get('task') ?? null;
  const [config, setConfig] = useState<Config | null>(null);
  const [channels, setChannels] = useState<Channel[]>([
    { id: '渠道 1', provider: 'claude', models: [], apiKey: '', endpoint: '' },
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
          ...(cfg.textFeatureCases ?? cfg.featureCases.filter(([id]: [string, string]) => !id.startsWith('t2i_') && !id.startsWith('video_'))).map(([id]: [string, string]) => id),
          ...cfg.tokenCases.map(([id]: [string, string]) => id),
        ];
        const offByDefault = new Set(cfg.defaultOffCases ?? []);
        setSelectedTests(allTests.filter(id => !offByDefault.has(id)));
        const saved = loadChannels();
        if (saved) {
          setChannels(saved);
        } else {
          setChannels([{
            id: '渠道 1',
            provider: protocols[0].id,
            models: [protocols[0].models[0]],
            apiKey: '',
            endpoint: '',
          }]);
        }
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
        // 只在本地没有保存的渠道配置时才从报告还原渠道
        const hasSaved = !!localStorage.getItem(CHANNELS_STORAGE_KEY);
        if (!hasSaved && Array.isArray(report?.reports) && report.reports.length > 0) {
          const channelMap = new Map<string, { provider: string; models: string[]; endpoint: string }>();
          for (const r of report.reports) {
            const name: string = r.id ?? '渠道 1';
            const match = name.match(/^(.+) \(([^)]+)\)$/);
            const baseName = match ? match[1] : name;
            const model: string = r.model ?? '';
            if (!channelMap.has(baseName)) {
              channelMap.set(baseName, { provider: r.provider ?? '', models: [], endpoint: r.endpoint ?? '' });
            }
            const entry = channelMap.get(baseName)!;
            if (model && !entry.models.includes(model)) entry.models.push(model);
          }
          const restored: Channel[] = [...channelMap.entries()].map(([id, cfg]) => ({
            id,
            provider: cfg.provider,
            models: cfg.models,
            apiKey: '',
            endpoint: cfg.endpoint,
          }));
          setChannels(restored);
        }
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
    const next = [...channels, {
      id: `渠道 ${channels.length + 1}`,
      provider: protocols[0].id,
      models: [protocols[0].models[0]],
      apiKey: '', endpoint: '',
    }];
    setChannels(next);
    saveChannels(next);
  };

  const handleRemoveChannel = (index: number) => {
    const next = channels.filter((_, i) => i !== index);
    setChannels(next);
    saveChannels(next);
  };

  const handleChannelChange = (index: number, channel: Channel) => {
    const next = [...channels];
    next[index] = channel;
    setChannels(next);
    saveChannels(next);
  };

  const handleStartTest = async () => {
    if (channels.some(c => !c.apiKey)) { msgApi.warning('请填写所有渠道的 API Key'); return; }
    if (channels.some(c => !c.models?.length)) { msgApi.warning('请为每个渠道至少选择一个模型'); return; }
    if (selectedTests.length === 0) { msgApi.warning('请至少选择一个测试项'); return; }
    setRunning(true);
    setResult(null);
    setTaskStatus(null);
    // 将多模型渠道展开为独立渠道
    const expandedChannels = channels.flatMap(c =>
      (c.models ?? []).map((m, mi) => ({
        id: (c.models?.length ?? 1) > 1 ? `${c.id || '渠道'} (${m})` : (c.id || '渠道'),
        provider: c.provider,
        model: m,
        apiKey: c.apiKey,
        ...(c.endpoint && { endpoint: c.endpoint }),
        ...(c.baseline && Object.keys(c.baseline).length > 0 && { baseline: c.baseline }),
      }))
    );
    try {
      const { id } = await startTest({ channels: expandedChannels, selectedTests });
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

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDownload = (format: string) => {
    if (!result) return;
    const base = `llm-check-${result.id ?? 'report'}`;
    if (format === 'json') {
      const content = toJson(result);
      downloadBlob(content, `${base}.json`, 'application/json');
      msgApi.info('JSON 格式可通过"导入结果"按钮重新加载');
    } else if (format === 'csv') {
      downloadBlob(toCsv(result), `${base}.csv`, 'text/csv;charset=utf-8');
    } else if (format === 'md') {
      downloadBlob(toMarkdown(result), `${base}.md`, 'text/markdown');
    } else if (format === 'html') {
      downloadBlob(toHtml(result), `${base}.html`, 'text/html');
    }
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = JSON.parse(evt.target?.result as string);
        // 生成新 id，避免导入文件携带攻击性 id
        data.id = `imported_${Date.now()}`;
        setResult(data);
        msgApi.success('报告已导入');
      } catch {
        msgApi.error('文件格式无效，请选择 JSON 报告文件');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const exportMenuItems: MenuProps['items'] = [
    { key: 'json', label: 'JSON（可导入）' },
    { key: 'csv', label: 'CSV（Excel）' },
    { key: 'md', label: 'Markdown' },
    { key: 'html', label: 'HTML（可视化）' },
  ];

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
                      result?.reports?.find((r: any) =>
                        r.id === channel.id ||
                        (channel.models ?? []).some((m: string) => r.id === `${channel.id} (${m})`)
                      )?.tokens ?? []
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
              extra={
                <Space size="small">
                  <Tooltip title="导入 JSON 报告文件">
                    <Button size="small" icon={<UploadOutlined />} onClick={() => fileInputRef.current?.click()}>
                      导入结果
                    </Button>
                  </Tooltip>
                  <input ref={fileInputRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleImport} />
                  {result && (
                    <Dropdown
                      menu={{ items: exportMenuItems, onClick: ({ key }) => handleDownload(key) }}
                      placement="bottomRight"
                    >
                      <Button size="small" icon={<DownloadOutlined />}>导出结果</Button>
                    </Dropdown>
                  )}
                </Space>
              }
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
                t2iFeatureCases={config.t2iFeatureCases}
                videoFeatureCases={config.videoFeatureCases}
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
