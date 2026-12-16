'use client';
import React from 'react';

import { useState, useEffect } from 'react';
import { Card, Form, Input, Button, Space, Select, message, Collapse, InputNumber, Typography } from 'antd';
import { DeleteOutlined, ReloadOutlined } from '@ant-design/icons';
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
  const [fetchedGroups, setFetchedGroups] = useState<{ matched: string[]; other: string[] } | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [search, setSearch] = useState('');
  const [msgApi, contextHolder] = message.useMessage();

  useEffect(() => {
    const protocol = protocols.find(p => p.id === channel.provider);
    setModels([...(protocol?.models || [])].sort((a, b) => a.localeCompare(b)));
  }, [channel.provider]);

  const handleChange = (field: keyof Channel, value: string) => {
    onChange(index, { ...channel, [field]: value });
  };

  const handleProtocolChange = (value: string) => {
    const protocol = protocols.find(p => p.id === value);
    const presets = protocol?.models ?? [];
    const prefixes = protocol?.modelPrefixes ?? [];
    const matchFn = (m: string) => prefixes.some(px => m.toLowerCase().startsWith(px.toLowerCase()));
    // 合并预设和已拉取的模型
    const fetched = [...fetchedModels];
    const all = [...new Set([...fetched, ...presets])].sort((a, b) => a.localeCompare(b));
    setModels(all);
    // 按新协议前缀重新分组（保留已拉取的模型）
    if (fetched.length > 0) {
      setFetchedGroups({
        matched: fetched.filter(matchFn),
        other: fetched.filter(m => !matchFn(m)),
      });
    }
    onChange(index, {
      ...channel,
      provider: value,
      models: presets.slice(0, 1),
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
      // 按协议前缀分组
      const protocol = protocols.find(p => p.id === channel.provider);
      const prefixes = protocol?.modelPrefixes ?? [];
      const matchFn = (m: string) => prefixes.some(px => m.toLowerCase().startsWith(px.toLowerCase()));
      setModels(prev => {
        const presets = protocols.find(p => p.id === channel.provider)?.models ?? [];
        const all = [...new Set([...fetched, ...prev, ...presets])];
        return all.sort((a, b) => a.localeCompare(b));
      });
      setFetchedGroups({ matched: fetched.filter(matchFn), other: fetched.filter(m => !matchFn(m)) });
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
          <div style={{ display: 'flex', gap: 0 }}>
            {(() => {
              const kw = search.trim().toLowerCase();
              const hit = (m: string) => !kw || m.toLowerCase().includes(kw);
              const allKnown = new Set([...models, ...fetchedModels].map(m => m.toLowerCase()));
              const uniq = (arr: string[]) => [...new Set(arr)];
              const presetOptions = models.filter(m => !fetchedModels.has(m) && hit(m)).map(m => ({ label: m as React.ReactNode, value: m }));
              const mkOption = (m: string, tag?: React.ReactNode) => ({
                label: (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }} title={m}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m}</span>
                    {tag}
                  </div>
                ) as React.ReactNode,
                value: m,
              });
              const groupedOptions = fetchedGroups ? [
                ...(fetchedGroups.matched.length > 0 ? [{
                  label: <span style={{ fontSize: 11, color: '#888' }}>符合协议</span> as React.ReactNode,
                  options: uniq(fetchedGroups.matched).filter(hit).sort((a, b) => a.localeCompare(b)).map(m =>
                    mkOption(m, <span style={{ color: '#aaa', fontSize: 11, flexShrink: 0 }}>API</span>)),
                }] : []),
                ...(fetchedGroups.other.length > 0 ? [{
                  label: <span style={{ fontSize: 11, color: '#faad14' }}>命名不符合协议</span> as React.ReactNode,
                  options: uniq(fetchedGroups.other).filter(hit).sort((a, b) => a.localeCompare(b)).map(m =>
                    mkOption(m, <span style={{ color: '#faad14', fontSize: 11, flexShrink: 0 }}>API</span>)),
                }] : []),
                ...(presetOptions.length > 0 ? [{
                  label: <span style={{ fontSize: 11, color: '#888' }}>预设</span> as React.ReactNode,
                  options: presetOptions,
                }] : []),
              ] : null;
              const hasSelection = channel.models && channel.models.length > 0;
              return (
                <Select
                  mode="multiple"
                  optionLabelProp="value"
                  autoClearSearchValue
                  value={channel.models}
                  onChange={(value: string[]) => onChange(index, { ...channel, models: value })}
                  options={([
                    ...(kw && !allKnown.has(kw) && !(channel.models ?? []).some(x => x.toLowerCase() === kw)
                      ? [{ label: <span>使用 <b>{search.trim()}</b></span> as React.ReactNode, value: search.trim() }] : []),
                    ...((groupedOptions ?? models.filter(hit).map(m => mkOption(m,
                    fetchedModels.has(m) ? <span style={{ color: '#aaa', fontSize: 11, flexShrink: 0 }}>API</span> : undefined))) as any[]),
                  ]) as any}
                  dropdownRender={(menu) => (
                    <>
                      {menu}
                      {hasSelection && !kw && (
                        <div
                          style={{
                            borderTop: '1px solid #d9d9d9',
                            padding: '8px 12px',
                            color: '#ff4d4f',
                            textAlign: 'center',
                            cursor: 'pointer',
                            background: '#fff',
                          }}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            onChange(index, { ...channel, models: [] });
                            setSearch('');
                          }}
                        >
                          清空全部（已选 {channel.models.length} 个）
                        </div>
                      )}
                    </>
                  )}
                  placeholder="选择或输入模型 ID，回车确认"
                  filterOption={false}
                  searchValue={search}
                  onSearch={setSearch}
                  onBlur={() => setSearch('')}
                  onSelect={() => setSearch('')}
                  style={{ flex: 1, minWidth: 0, borderRadius: '6px 0 0 6px' }}
                />
              );
            })()}
            <Button
              icon={<ReloadOutlined />}
              loading={loadingModels}
              onClick={handleLoadModels}
              title="从 API 加载模型列表"
              style={{ flexShrink: 0, borderRadius: '0 6px 6px 0', borderLeft: 'none' }}
            >
              加载
            </Button>
          </div>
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
