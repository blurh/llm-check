export interface ProtocolConfig {
  id: string;
  name: string;
  models: string[];
  modelPrefixes: string[];
}

/**
 * 协议与模型预设列表
 * 修改此文件来添加或调整协议/模型
 */
const protocols: ProtocolConfig[] = [
  {
    id: "claude",
    name: "Claude",
    modelPrefixes: ["claude-"],
    models: [
      "claude-opus-5",
      "claude-opus-5-5",
      "claude-3-5-sonnet-20241022",
      "claude-3-5-haiku-20241022",
      "claude-3-opus-20240229",
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    modelPrefixes: ["gpt-", "o1-", "o3-", "o4-", "chatgpt-"],
    models: [
      "gpt-4o",
      "gpt-4o-mini",
      "gpt-4-turbo",
      "gpt-3.5-turbo",
    ],
  },
  {
    id: "gemini",
    name: "Gemini",
    modelPrefixes: ["gemini-"],
    models: [
      "gemini-2.0-flash",
      "gemini-1.5-pro",
      "gemini-1.5-flash",
    ],
  },
  {
    id: "openai-legacy",
    name: "OpenAI Legacy",
    modelPrefixes: ["gpt-", "text-", "davinci", "curie", "babbage", "ada"],
    models: [
      "gpt-4",
      "gpt-4-32k",
    ],
  },
];

export default protocols;
