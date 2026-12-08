'use client';

import { useMemo, useState } from 'react';
import { Button, Input, Modal, Space, Tag, Typography, message } from 'antd';
import { CodeOutlined, CopyOutlined } from '@ant-design/icons';
import { buildCurl, pickExchanges } from '@/lib/curl';

const { Text } = Typography;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 非 https / 非 localhost 时 clipboard 不可用，退回 execCommand
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

interface CurlButtonProps {
  report: any;
  checkId: string;
  testName?: string;
  /** 没有可复现的请求时完全不渲染（默认显示 "—" 占位） */
  hideWhenEmpty?: boolean;
  /** 只显示图标（用于表格单元格等空间紧凑的位置） */
  iconOnly?: boolean;
}

/** 测试项旁边的"curl 验证"入口（通过/失败/存疑都可用）；没有可复现的请求时显示占位或不渲染 */
export default function CurlButton({ report, checkId, testName, hideWhenEmpty, iconOnly }: CurlButtonProps) {
  const [open, setOpen] = useState(false);
  const [msgApi, contextHolder] = message.useMessage();
  const exchanges = useMemo(() => pickExchanges(report, checkId), [report, checkId]);

  if (!exchanges.length) return hideWhenEmpty ? null : <Text type="secondary">—</Text>;

  const handleCopy = async (text: string) => {
    if (await copyText(text)) msgApi.success('已复制 curl 命令');
    else msgApi.error('复制失败，请手动选择文本复制');
  };

  return (
    <>
      {contextHolder}
      <Button size="small" type={iconOnly ? 'text' : 'default'} icon={<CodeOutlined />} title="curl 验证" onClick={() => setOpen(true)}>
        {iconOnly ? null : 'curl'}
      </Button>
      <Modal
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        width={760}
        title={`curl 验证 · ${report.id}${testName ? ` · ${testName}` : ''}`}
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            命令不含 API Key，请先在终端设置 <Text code>API_KEY</Text> 环境变量。<Text code>-i</Text> 会输出响应状态行和响应头，便于核对。
          </Text>
          {exchanges.map((ex, i) => {
            const cmd = buildCurl(report, ex);
            return (
              <div key={i}>
                <Space size={6} style={{ marginBottom: 6 }}>
                  <Text strong style={{ fontSize: 12 }}>{ex.label}</Text>
                  {ex.status != null && <Tag color={ex.status >= 400 ? 'error' : 'success'}>HTTP {ex.status}</Tag>}
                  {ex.error && <Text type="danger" style={{ fontSize: 12 }}>{String(ex.error).slice(0, 200)}</Text>}
                  <Button size="small" type="link" icon={<CopyOutlined />} onClick={() => handleCopy(cmd)}>复制</Button>
                </Space>
                <Input.TextArea
                  readOnly
                  value={cmd}
                  autoSize={{ minRows: 4, maxRows: 24 }}
                  style={{ fontFamily: 'monospace', fontSize: 12 }}
                  onFocus={e => e.target.select()}
                />
              </div>
            );
          })}
        </Space>
      </Modal>
    </>
  );
}
