'use client';

import { Table, Tag, Tooltip, Typography, Divider } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import ImageResultGrid from './ImageResultGrid';
import CurlButton from './CurlButton';

const { Text, Title } = Typography;

import { providerModalities } from '@/lib/providers/index.mjs';

interface ResultTableProps {
  result: any;
  featureCases?: Array<[string, string]>;
  t2iFeatureCases?: Array<[string, string]>;
  testDescriptions?: Record<string, { name: string; purpose: string; what: string; risk?: string }>;
}

const statusTag = (status: string) => {
  const map: Record<string, { color: string; text: string }> = {
    pass:                  { color: 'success', text: '通过' },
    fail:                  { color: 'error',   text: '失败' },
    probed:                { color: 'processing', text: '已完成' },
    cancelled:             { color: 'default', text: '已取消' },
    skipped:               { color: 'default', text: '已跳过' },
    unsupported:           { color: 'default', text: '不支持' },
    inconclusive:          { color: 'warning', text: '无法判定' },
    insufficient_channels: { color: 'default', text: '渠道不足' },
    not_configured:        { color: 'default', text: '未配置' },
    no_majority:           { color: 'warning', text: '无共识' },
  };
  const cfg = map[status] ?? { color: 'default', text: status ?? '—' };
  return <Tag color={cfg.color}>{cfg.text}</Tag>;
};

export default function ResultTable({ result, featureCases = [], t2iFeatureCases = [], testDescriptions = {} }: ResultTableProps) {
  if (!result?.reports?.length) return null;

  const reports: any[] = result.reports;
  const selectedTests: string[] = result.selectedTests ?? [];

  // split reports by modality
  const textReports = reports.filter(r => (providerModalities as any)[r.provider] !== 'image');
  const imageReports = reports.filter(r => (providerModalities as any)[r.provider] === 'image');

  const textFeatureCases = featureCases.filter(([id]) => !id.startsWith('t2i_'));
  const featureCols = textFeatureCases.filter(([id]) => selectedTests.includes(id));
  const tokenData = textReports.flatMap((r) =>
    (r.tokens ?? []).map((t: any, i: number) => ({
      key: `${r.id}-${i}`,
      channelId: r.id,
      model: r.model,
      sample: t.sample,
      httpStatus: t.httpStatus,
      input: t.input,
      thinking: t.thinking ?? '—',
      baseline: t.baseline,
      consensus: t.consensus,
      error: t.error,
      reportRef: r,
      checkId: `token_${t.sample}`,
    }))
  );
  const issues = textReports.flatMap((r) =>
    Object.entries(r.checks ?? {})
      .filter(([, v]: any) => ['fail', 'inconclusive'].includes(v.status))
      .map(([id, v]: any) => ({
        key: `${r.id}-${id}`,
        channelId: r.id,
        testName: featureCases.find(([k]) => k === id)?.[1] ?? id,
        status: v.status,
        detail: v.detail,
        risk: testDescriptions[id]?.risk ?? '',
        reportRef: r,
        checkId: id,
      }))
  );

  const abilityColumns: ColumnsType<any> = [
    {
      title: '渠道', dataIndex: 'channelId', key: 'channelId',
      fixed: 'left', width: 120,
      render: (v: string) => <Text strong>{v}</Text>,
    },
    {
      title: '模型', dataIndex: 'model', key: 'model',
      fixed: 'left', width: 150,
      render: (v: string) => <Text style={{ fontSize: 12 }} ellipsis={{ tooltip: v }}>{v}</Text>,
    },
    ...featureCols.map(([id, name]) => ({
      title: (
        <Tooltip title={testDescriptions[id]?.purpose}>
          <span style={{ borderBottom: testDescriptions[id] ? '1px dashed #aaa' : 'none', cursor: testDescriptions[id] ? 'help' : 'default' }}>
            {name}
          </span>
        </Tooltip>
      ),
      dataIndex: id,
      key: id,
      width: 150,
      align: 'center' as const,
      render: (cell: { status: string; detail: string } | undefined, record: any) => {
        if (record.reportState === 'queued') return <Tag color="default">等待中</Tag>;
        if (record.reportState === 'running' && !cell) return <Tag color="processing">测试中</Tag>;
        if (!cell) return <Tag color="default">—</Tag>;
        return (
          <span style={{ whiteSpace: 'nowrap' }}>
            <Tooltip title={cell.detail}>{statusTag(cell.status)}</Tooltip>
            <CurlButton report={record.reportRef} checkId={id} testName={name} hideWhenEmpty iconOnly />
          </span>
        );
      },
    })),
  ];

  const abilityData = textReports.map((r, i) => {
    const row: any = { key: i, channelId: r.id, model: r.model, reportState: r.state, reportRef: r };
    featureCols.forEach(([id]) => { row[id] = r.checks?.[id]; });
    return row;
  });

  const tokenColumns: ColumnsType<any> = [
    { title: '渠道', dataIndex: 'channelId', key: 'channelId', width: 120 },
    { title: '模型', dataIndex: 'model', key: 'model', width: 150 },
    { title: '样本', dataIndex: 'sample', key: 'sample', width: 90 },
    { title: 'HTTP', dataIndex: 'httpStatus', key: 'httpStatus', width: 70, align: 'center' as const },
    { title: 'Input', dataIndex: 'input', key: 'input', width: 90, align: 'right' as const },
    { title: 'Thinking', dataIndex: 'thinking', key: 'thinking', width: 90, align: 'right' as const },
    { title: '基线', dataIndex: 'baseline', key: 'baseline', width: 90, render: statusTag },
    { title: '共识', dataIndex: 'consensus', key: 'consensus', width: 90, render: statusTag },
    {
      title: '详情',
      key: 'detail',
      ellipsis: { showTitle: false },
      render: (_: any, record: any) => {
        let text = record.error ?? '';
        if (!text) {
          if (record.baseline === 'not_configured') {
            text = `将上次测试得到的 Input 值（${record.input ?? '—'}）填入渠道配置的"Token 基准"，下次测试即可对比`;
          } else if (record.consensus === 'insufficient_channels') {
            text = `共识需要至少 3 个相同协议和模型的渠道同时测试，当前仅 ${record.voters ?? 1} 个`;
          }
        }
        return text
          ? <Text type="secondary" ellipsis={{ tooltip: text }} style={{ fontSize: 12 }}>{text}</Text>
          : <Text type="secondary">—</Text>;
      },
    },
    {
      title: '验证', key: 'curl', width: 80, align: 'center' as const,
      // 无论通过与否都提供 curl，方便快速复现验证
      render: (_: any, record: any) => (
        <CurlButton report={record.reportRef} checkId={record.checkId} testName={`Token · ${record.sample}`} />
      ),
    },
  ];

  const issueColumns: ColumnsType<any> = [
    { title: '渠道', dataIndex: 'channelId', key: 'channelId', width: 120 },
    { title: '测试项', dataIndex: 'testName', key: 'testName', width: 150 },
    { title: '状态', dataIndex: 'status', key: 'status', width: 100, render: statusTag },
    { title: '详情', dataIndex: 'detail', key: 'detail', width: 220, ellipsis: true },
    {
      title: '风险',
      dataIndex: 'risk',
      key: 'risk',
      ellipsis: { showTitle: false },
      render: (v: string) => v
        ? <Text type="danger" ellipsis={{ tooltip: v }} style={{ fontSize: 12 }}>{v}</Text>
        : <Text type="secondary">—</Text>,
    },
    {
      title: '验证', key: 'curl', width: 80, align: 'center' as const,
      render: (_: any, record: any) => (
        <CurlButton report={record.reportRef} checkId={record.checkId} testName={record.testName} />
      ),
    },
  ];




  return (
    <div>
      {textReports.length > 0 && (
        <section id="result-ability">
          <Title level={5} style={{ marginTop: 0 }}>能力测试</Title>
          <Table columns={abilityColumns} dataSource={abilityData} pagination={false} scroll={{ x: 'max-content' }} bordered size="small" />
        </section>
      )}

      {tokenData.length > 0 && (
        <>
          <Divider />
          <section id="result-tokens">
            <Title level={5}>Token 计数</Title>
            <Table columns={tokenColumns} dataSource={tokenData} pagination={false} scroll={{ x: 'max-content' }} bordered size="small" />
          </section>
        </>
      )}

      {issues.length > 0 && (
        <>
          <Divider />
          <section id="result-issues">
            <Title level={5} style={{ color: '#cf1322' }}>问题 ({issues.length})</Title>
            <Table columns={issueColumns} dataSource={issues} pagination={false} bordered size="small" />
          </section>
        </>
      )}

      {imageReports.length > 0 && (
        <>
          {textReports.length > 0 && <Divider />}
          <section id="result-image">
            <Title level={5} style={{ marginTop: 0 }}>图像生成(T2I)</Title>
            <ImageResultGrid
              reports={imageReports}
              t2iFeatureCases={t2iFeatureCases}
              testDescriptions={testDescriptions}
              selectedTests={selectedTests}
            />
          </section>
        </>
      )}
    </div>
  );
}
