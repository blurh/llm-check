'use client';

import { useState, useEffect, useRef } from 'react';
import { Card, Checkbox, Space, Tabs, Tooltip, Typography } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';
import type { Config } from '@/lib/api';

const { Text } = Typography;

interface TestSelectionProps {
  config: Config;
  selectedTests: string[];
  onChange: (tests: string[]) => void;
}

function CheckList({
  tests,
  selectedTests,
  descriptions,
  onChange,
}: {
  tests: Array<[string, string]>;
  selectedTests: string[];
  descriptions: Config['testDescriptions'];
  onChange: (tests: string[]) => void;
}) {
  const allSelected = tests.length > 0 && tests.every(([id]) => selectedTests.includes(id));
  const indeterminate = tests.some(([id]) => selectedTests.includes(id)) && !allSelected;

  const handleSelectAll = (checked: boolean) => {
    const ids = tests.map(([id]) => id);
    if (checked) {
      onChange([...new Set([...selectedTests, ...ids])]);
    } else {
      onChange(selectedTests.filter(id => !ids.includes(id)));
    }
  };

  const handleToggle = (testId: string, checked: boolean) => {
    if (checked) {
      onChange([...selectedTests, testId]);
    } else {
      onChange(selectedTests.filter(id => id !== testId));
    }
  };

  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Checkbox
        checked={allSelected}
        indeterminate={indeterminate}
        onChange={e => handleSelectAll(e.target.checked)}
      >
        <Text type="secondary" style={{ fontSize: 12 }}>全选</Text>
      </Checkbox>
      {tests.map(([id, name]) => {
        const desc = descriptions[id];
        return (
          <Checkbox
            key={id}
            checked={selectedTests.includes(id)}
            onChange={e => handleToggle(id, e.target.checked)}
          >
            <Space size={4}>
              <Text>{name}</Text>
              {desc && (
                <Tooltip
                  title={
                    <div>
                      <div><strong>目的：</strong>{desc.purpose}</div>
                      <div style={{ marginTop: 8 }}><strong>测试内容：</strong>{desc.what}</div>
                    </div>
                  }
                  overlayStyle={{ maxWidth: 400 }}
                >
                  <InfoCircleOutlined style={{ color: '#1890ff', cursor: 'help' }} />
                </Tooltip>
              )}
            </Space>
          </Checkbox>
        );
      })}
    </Space>
  );
}

export default function TestSelection({ config, selectedTests, onChange }: TestSelectionProps) {
  const textTests: Array<[string, string]> = [
    ...(config.textFeatureCases ?? config.featureCases.filter(([id]) => !id.startsWith('t2i_') && !id.startsWith('video_'))),
    ...config.tokenCases,
  ];
  const imageTests: Array<[string, string]> = config.t2iFeatureCases ?? config.featureCases.filter(([id]) => id.startsWith('t2i_'));

  const videoTests: Array<[string, string]> = config.videoFeatureCases ?? config.featureCases.filter(([id]) => id.startsWith('video_'));

  const textIds = new Set(textTests.map(([id]) => id));
  const imageIds = new Set(imageTests.map(([id]) => id));
  const videoIds = new Set(videoTests.map(([id]) => id));

  const [activeTab, setActiveTab] = useState<'text' | 'image' | 'video'>('text');

  // 每组独立保存勾选状态
  const [textSelected, setTextSelected] = useState<string[]>(() =>
    selectedTests.filter(id => textIds.has(id))
  );
  const [imageSelected, setImageSelected] = useState<string[]>(() => {
    // T2I 默认全选（排除 defaultOffCases）
    const offByDefault = new Set(config.defaultOffCases ?? []);
    return imageTests.map(([id]) => id).filter(id => !offByDefault.has(id));
  });
  const [videoSelected, setVideoSelected] = useState<string[]>(() => {
    const offByDefault = new Set(config.defaultOffCases ?? []);
    return videoTests.map(([id]) => id).filter(id => !offByDefault.has(id));
  });

  // 外部 selectedTests 变化时（如加载历史任务）同步进来
  const selfTriggered = useRef(false);
  const prevSelected = useRef(selectedTests);
  useEffect(() => {
    if (selfTriggered.current) {
      selfTriggered.current = false;
      prevSelected.current = selectedTests;
      return;
    }
    if (selectedTests === prevSelected.current) return;
    prevSelected.current = selectedTests;
    setTextSelected(selectedTests.filter(id => textIds.has(id)));
    setImageSelected(selectedTests.filter(id => imageIds.has(id)));
    setVideoSelected(selectedTests.filter(id => videoIds.has(id)));
  }, [selectedTests]);

  const handleTabChange = (key: string) => {
    const tab = key as 'text' | 'image' | 'video';
    setActiveTab(tab);
    selfTriggered.current = true;
    onChange(tab === 'text' ? textSelected : tab === 'image' ? imageSelected : videoSelected);
  };

  const handleTextChange = (tests: string[]) => {
    const next = tests.filter(id => textIds.has(id));
    setTextSelected(next);
    if (activeTab === 'text') {
      selfTriggered.current = true;
      onChange(next);
    }
  };

  const handleImageChange = (tests: string[]) => {
    const next = tests.filter(id => imageIds.has(id));
    setImageSelected(next);
    if (activeTab === 'image') {
      selfTriggered.current = true;
      onChange(next);
    }
  };

  const handleVideoChange = (tests: string[]) => {
    const next = tests.filter(id => videoIds.has(id));
    setVideoSelected(next);
    if (activeTab === 'video') {
      selfTriggered.current = true;
      onChange(next);
    }
  };

  const items = [
    {
      key: 'text',
      label: `文本模型(LLM)${textSelected.length > 0 ? ` · ${textSelected.length}` : ''}`,
      children: (
        <CheckList
          tests={textTests}
          selectedTests={textSelected}
          descriptions={config.testDescriptions}
          onChange={handleTextChange}
        />
      ),
    },
    {
      key: 'image',
      label: `图像生成(T2I)${imageSelected.length > 0 ? ` · ${imageSelected.length}` : ''}`,
      children: (
        <CheckList
          tests={imageTests}
          selectedTests={imageSelected}
          descriptions={config.testDescriptions}
          onChange={handleImageChange}
        />
      ),
    },
    {
      key: 'video',
      label: `视频生成${videoSelected.length > 0 ? ` · ${videoSelected.length}` : ''}`,
      children: (
        <CheckList
          tests={videoTests}
          selectedTests={videoSelected}
          descriptions={config.testDescriptions}
          onChange={handleVideoChange}
        />
      ),
    },
  ];

  return (
    <Card title="测试项" size="small">
      <Tabs size="small" activeKey={activeTab} onChange={handleTabChange} items={items} />
    </Card>
  );
}

