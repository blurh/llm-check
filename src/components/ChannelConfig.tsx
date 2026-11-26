'use client';

import { useState, useEffect } from 'react';
import { Card, Form, Input, Button, Space, Select, AutoComplete, message, Collapse, InputNumber, Typography } from 'antd';
import { DeleteOutlined, ReloadOutlined, CloseCircleOutlined } from '@ant-design/icons';
import type { Channel } from '@/lib/api';
import protocols from '@/config/protocols';

interface ChannelConfigProps {
  channel: Channel;
  index: number;
  onChange: (index: number, channel: Channel) => void;
  onRemove: (index: number) => void;
  canRemove: boolean;
  lastTokens?: Array<{ sample: string; input?: number }>;
}

export default function ChannelConfig({
  channel,
  index,
  onChange,
  onRemove,
  canRemove,
  lastTokens = [],
}: ChannelConfigProps) {
  const [models, setModels] = useState<string[]>([]);
  const [fetchedModels, setFetchedModels] = useState<Set<string>>(new Set());
  const [loadingModels, setLoadingModels] = useState(false);
  const [msgApi, contextHolder] = message.useMessage();

  useEffect(() => {
    const protocol = protocols.find(p => p.id === channel.provider);
    setModels(protocol?.models || []);
  }, [channel.provider]);

  const handleChange = (field: keyof Channel, value: string) => {
    onChange(index, { ...channel, [field]: value });
  };

  const handleProtocolChange = (value: string) => {
    const protocol = protocols.find(p => p.id === value);
    onChange(index, {
      ...channel,
      provider: value,
      model: protocol?.models[0] || channel.model,
    });
  };

  const handleLoadModels = async () => {
    if (!channel.apiKey?.trim()) { msgApi.warning('请先填写 API Key'); return; }
    setLoadingModels(true);
    try {
      const res = await fetch('/api/probe-models', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          provider: channel.provider,
          apiKey: channel.apiKey,
          endpoint: channel.endpoint,
        }),
      });
      const body = await res.json();
      if (!res.ok) { msgApi.error(body.error ?? '加载失败'); return; }
      const fetched: string[] = body.models ?? [];
      setFetchedModels(new Set(fetched));
      setModels(prev => {
        const merged = [...new Set([...fetched, ...prev])];
        return merged.sort((a, b) => a.localeCompare(b));
      });
      msgApi.success(`已加载 ${fetched.length} 个模型`);
    } catch (err: any) {
      msgApi.error(`请求失败: ${err.message}`);
    } finally {
      setLoadingModels(false);
    }
  };

  return (
    <Card
      title={channel.id || `渠道 ${index + 1}`}
      size="small"
      extra={
        canRemove && (
          <Button type="text" danger size="small" icon={<DeleteOutlined />} onClick={() => onRemove(index)}>
            删除
          </Button>
        )
      }
      style={{ marginBottom: 16 }}
    >
      {contextHolder}
      <Form layout="horizontal" labelCol={{ span: 6 }} wrapperCol={{ span: 18 }} size="small">
        <Form.Item label="渠道名称" style={{ marginBottom: 8 }}>
          <Input value={channel.id} onChange={(e) => handleChange('id', e.target.value)} placeholder="渠道 1" />
        </Form.Item>

        <Form.Item label="协议" style={{ marginBottom: 8 }}>
          <Select
            value={channel.provider}
            onChange={handleProtocolChange}
            options={protocols.map(p => ({ label: p.name, value: p.id }))}
          />
        </Form.Item>

        <Form.Item label="模型" style={{ marginBottom: 8 }}>
          <Space.Compact style={{ width: '100%' }}>
            <AutoComplete
              value={channel.model}
              onChange={(value) => handleChange('model', value)}
              options={models.map(m => ({
                label: (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }} title={m}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m}</span>
                    {fetchedModels.has(m) && <span style={{ color: '#aaa', fontSize: 11, flexShrink: 0 }}>API</span>}
                  </div>
                ),
                value: m,
              }))}
              placeholder="选择或输入模型 ID"
              filterOption={(input, option) =>
                (option?.value as string)?.toLowerCase().includes(input.toLowerCase())
              }
              style={{ flex: 1 }}
            >
              <Input
                suffix={
                  channel.model
                    ? <CloseCircleOutlined style={{ color: '#ccc', cursor: 'pointer' }} onClick={() => handleChange('model', '')} />
                    : <span />
                }
              />
            </AutoComplete>
            <Button icon={<ReloadOutlined />} loading={loadingModels} onClick={handleLoadModels} title="从 API 加载模型列表">
              加载
            </Button>
          </Space.Compact>
        </Form.Item>

        <Form.Item label="API Key" style={{ marginBottom: 8 }}>
          <Input.Password value={channel.apiKey} onChange={(e) => handleChange('apiKey', e.target.value)} placeholder="sk-ant-..." />
        </Form.Item>

        <Form.Item label="Endpoint" style={{ marginBottom: 8 }}>
          <Input value={channel.endpoint} onChange={(e) => handleChange('endpoint', e.target.value)} placeholder="https://api.anthropic.com（可选）" />
        </Form.Item>

        <Collapse
          ghost
          size="small"
          style={{ marginTop: 4 }}
          items={[{
            key: 'baseline',
            label: <Typography.Text type="secondary" style={{ fontSize: 12 }}>Token 基准（可选）</Typography.Text>,
            children: (
              <Space direction="vertical" style={{ width: '100%' }} size={4}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    填入 Input token 数，下次测试将与之对比
                  </Typography.Text>
                  {lastTokens.length > 0 && (
                    <Button
                      size="small" type="link" style={{ padding: 0, fontSize: 11, height: 'auto' }}
                      onClick={() => {
                        const next: Record<string, number> = { ...channel.baseline };
                        for (const t of lastTokens) {
                          if (typeof t.input === 'number') next[t.sample] = t.input;
                        }
                        onChange(index, { ...channel, baseline: next });
                        msgApi.success('已从上次结果填充');
                      }}
                    >
                      从上次结果填充
                    </Button>
                  )}
                </div>
                {[['short', '短文本'], ['long', '长文本'], ['tools', '工具调用']].map(([key, label]) => (
                  <Form.Item key={key} label={label} style={{ marginBottom: 4 }} labelCol={{ span: 6 }} wrapperCol={{ span: 18 }}>
                    <InputNumber
                      style={{ width: '100%' }} min={0} placeholder="未设置"
                      value={channel.baseline?.[key]}
                      onChange={(val) => {
                        const next = { ...channel.baseline };
                        if (val == null) delete next[key]; else next[key] = val;
                        onChange(index, { ...channel, baseline: next });
                      }}
                    />
                  </Form.Item>
                ))}
              </Space>
            ),
          }]}
        />
      </Form>
    </Card>
  );
}
