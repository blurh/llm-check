'use client';

import { Card, Tag, Tooltip, Typography, Space } from 'antd';
import Image from 'next/image';
import CurlButton from './CurlButton';

const { Text } = Typography;

const statusTag = (status: string) => {
  const map: Record<string, { color: string; text: string }> = {
    pass:         { color: 'success', text: '通过' },
    fail:         { color: 'error',   text: '失败' },
    inconclusive: { color: 'warning', text: '存疑' },
    unsupported:  { color: 'default', text: '不支持' },
    skipped:      { color: 'default', text: '已跳过' },
    cancelled:    { color: 'default', text: '已取消' },
  };
  const cfg = map[status] ?? { color: 'default', text: status ?? '—' };
  return <Tag color={cfg.color} style={{ fontSize: 11 }}>{cfg.text}</Tag>;
};

interface Artifact {
  label: string;
  thumbB64: string;
  bytes: number;
  width?: number;
  height?: number;
  format?: string;
  hasAlpha?: boolean;
}

interface ImageReportCardProps {
  report: any;
  t2iFeatureCases: Array<[string, string]>;
  testDescriptions: Record<string, any>;
  selectedTests: string[];
}

function ArtifactThumb({ artifact }: { artifact: Artifact }) {
  return (
    <Tooltip title={`${artifact.label} · ${artifact.width ? `${artifact.width}×${artifact.height} ` : ''}${artifact.format ?? ''} · ${(artifact.bytes / 1024).toFixed(1)} KB`}>
      <div style={{ position: 'relative', width: 80, height: 80, borderRadius: 4, overflow: 'hidden', border: '1px solid #f0f0f0', flexShrink: 0, background: 'repeating-conic-gradient(#e0e0e0 0% 25%, #fff 0% 50%) 0 0 / 12px 12px' }}>
        <Image
          src={`data:image/png;base64,${artifact.thumbB64}`}
          alt={artifact.label}
          fill
          style={{ objectFit: 'contain' }}
          unoptimized
        />
      </div>
    </Tooltip>
  );
}

export function ImageReportCard({ report, t2iFeatureCases, testDescriptions, selectedTests }: ImageReportCardProps) {
  const checks = report.checks ?? {};
  const artifacts: Artifact[] = report.artifacts ?? [];
  const relevantCases = t2iFeatureCases.filter(([id]) => selectedTests.includes(id));

  const passCount = relevantCases.filter(([id]) => checks[id]?.status === 'pass').length;
  const failCount = relevantCases.filter(([id]) => checks[id]?.status === 'fail').length;
  const runCount = relevantCases.filter(([id]) => checks[id]).length;

  const headerExtra = (
    <Space size={4}>
      {failCount > 0 && <Tag color="error">{failCount} 失败</Tag>}
      {passCount > 0 && <Tag color="success">{passCount} 通过</Tag>}
      {runCount === 0 && report.state === 'running' && <Tag color="processing">测试中</Tag>}
    </Space>
  );

  return (
    <Card
      size="small"
      title={
        <Space size={6}>
          <Text strong>{report.id}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{report.model}</Text>
        </Space>
      }
      extra={headerExtra}
      style={{ marginBottom: 12 }}
    >
      {/* 生成图片缩略图行 */}
      {artifacts.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {artifacts.map((a, i) => <ArtifactThumb key={i} artifact={a} />)}
        </div>
      )}

      {/* 测试项结果列表 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {relevantCases.map(([id, name]) => {
          const chk = checks[id];
          const desc = testDescriptions[id];
          if (!chk && report.state !== 'running') return null;
          return (
            <div key={id} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13 }}>
              <Tooltip title={desc?.purpose}>
                <Text style={{ minWidth: 100, flexShrink: 0 }}>{name}</Text>
              </Tooltip>
              {chk ? (
                <>
                  {statusTag(chk.status)}
                  <Text type="secondary" style={{ fontSize: 12, flex: 1 }} ellipsis={{ tooltip: chk.detail }}>
                    {chk.detail}
                  </Text>
                  <CurlButton report={report} checkId={id} testName={name} hideWhenEmpty />
                </>
              ) : (
                <Tag color="processing" style={{ fontSize: 11 }}>测试中</Tag>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

interface ImageResultGridProps {
  reports: any[];
  t2iFeatureCases: Array<[string, string]>;
  testDescriptions: Record<string, any>;
  selectedTests: string[];
}

export default function ImageResultGrid({ reports, t2iFeatureCases, testDescriptions, selectedTests }: ImageResultGridProps) {
  if (!reports.length) return null;
  return (
    <div>
      {reports.map((r, i) => (
        <ImageReportCard
          key={i}
          report={r}
          t2iFeatureCases={t2iFeatureCases}
          testDescriptions={testDescriptions}
          selectedTests={selectedTests}
        />
      ))}
    </div>
  );
}
