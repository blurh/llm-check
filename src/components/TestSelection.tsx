'use client';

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
    ...(config.textFeatureCases ?? config.featureCases.filter(([id]) => !id.startsWith('t2i_'))),
    ...config.tokenCases,
  ];
  const imageTests: Array<[string, string]> = config.t2iFeatureCases ?? config.featureCases.filter(([id]) => id.startsWith('t2i_'));

  const textSelected = selectedTests.filter(id => textTests.some(([tid]) => tid === id)).length;
  const imageSelected = selectedTests.filter(id => imageTests.some(([tid]) => tid === id)).length;

  const items = [
    {
      key: 'text',
      label: `文本模型(LLM)${textSelected > 0 ? ` · ${textSelected}` : ''}`,
      children: (
        <CheckList
          tests={textTests}
          selectedTests={selectedTests}
          descriptions={config.testDescriptions}
          onChange={onChange}
        />
      ),
    },
    {
      key: 'image',
      label: `图像生成(T2I)${imageSelected > 0 ? ` · ${imageSelected}` : ''}`,
      children: (
        <CheckList
          tests={imageTests}
          selectedTests={selectedTests}
          descriptions={config.testDescriptions}
          onChange={onChange}
        />
      ),
    },
  ];

  return (
    <Card title="测试项" size="small">
      <Tabs size="small" items={items} />
    </Card>
  );
}
