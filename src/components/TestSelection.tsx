'use client';

import { Card, Checkbox, Space, Tooltip, Typography } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';
import type { Config } from '@/lib/api';

const { Text } = Typography;

interface TestSelectionProps {
  config: Config;
  selectedTests: string[];
  onChange: (tests: string[]) => void;
}

export default function TestSelection({
  config,
  selectedTests,
  onChange,
}: TestSelectionProps) {
  // 转换数组格式为对象格式
  const allTests = [
    ...config.featureCases.map(([id, name]) => ({ id, name })),
    ...config.tokenCases.map(([id, name]) => ({ id, name })),
  ];

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      onChange(allTests.map(t => t.id));
    } else {
      onChange([]);
    }
  };

  const handleTestChange = (testId: string, checked: boolean) => {
    if (checked) {
      onChange([...selectedTests, testId]);
    } else {
      onChange(selectedTests.filter(id => id !== testId));
    }
  };

  const allSelected = allTests.length > 0 && selectedTests.length === allTests.length;
  const indeterminate = selectedTests.length > 0 && selectedTests.length < allTests.length;

  return (
    <Card
      title="测试项"
      size="small"
      extra={
        <Checkbox
          checked={allSelected}
          indeterminate={indeterminate}
          onChange={(e) => handleSelectAll(e.target.checked)}
        >
          全选
        </Checkbox>
      }
    >
      <Space direction="vertical" style={{ width: '100%' }}>
        {allTests.map((test) => {
          const desc = config.testDescriptions[test.id];
          return (
            <Checkbox
              key={test.id}
              checked={selectedTests.includes(test.id)}
              onChange={(e) => handleTestChange(test.id, e.target.checked)}
            >
              <Space size={4}>
                <Text>{test.name}</Text>
                {desc && (
                  <Tooltip
                    title={
                      <div>
                        <div><strong>目的：</strong>{desc.purpose}</div>
                        <div style={{ marginTop: 8 }}>
                          <strong>测试内容：</strong>{desc.what}
                        </div>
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
    </Card>
  );
}
