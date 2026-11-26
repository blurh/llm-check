export interface ProtocolConfig {
  id: string;
  name: string;
  models: string[];
}

/**
 * 协议与模型预设列表
 * 修改此文件来添加或调整协议/模型
 */
const protocols: ProtocolConfig[] = [
  {
    id: 'claude',
    name: 'Claude',
    models: [
      'claude-opus-5',
      'claude-opus-5-5',
      'claude-3-5-sonnet-20241022',
      'claude-3-5-haiku-20241022',
      'claude-3-opus-20240229',
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    models: [
      'gpt-4o',
      'gpt-4o-mini',
      'gpt-4-turbo',
      'gpt-3.5-turbo',
    ],
  },
  {
    id: 'gemini',
    name: 'Gemini',
    models: [
      'gemini-2.0-flash',
      'gemini-1.5-pro',
      'gemini-1.5-flash',
    ],
  },
  {
    id: 'openai-legacy',
    name: 'OpenAI Legacy',
    models: [
      'gpt-4',
      'gpt-4-32k',
    ],
  },
];

export default protocols;
