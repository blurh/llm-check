export interface ProtocolConfig {
  id: string;
  name: string;
  models: string[];
  modelPrefixes: string[];
  type?: 'text' | 'image' | 'video';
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
    id: "openai-chat",
    name: "OpenAI Chat (兼容接口)",
    modelPrefixes: ["gpt-", "o1-", "o3-", "moonshot-", "kimi-", "deepseek-", "glm-"],
    models: [
      "gpt-4o",
      "gpt-4o-mini",
      "kimi-k3.1-pro",
      "kimi-k3.1-pro-highspeed",
      "kimi-k2.7-code",
      "moonshot-v1-128k",
      "deepseek-chat",
      "glm-4",
    ],
  },
  {
    id: "gemini-image",
    name: "Gemini Images",
    type: "image",
    modelPrefixes: ["imagen-", "gemini-"],
    models: ["imagen-3.0-generate-002", "imagen-3.0-fast-generate-001"],
  },
  {
    id: "openai-image",
    name: "OpenAI Images",
    type: "image",
    modelPrefixes: ["dall-e", "gpt-image"],
    models: ["dall-e-3", "dall-e-2", "gpt-image-1"],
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
  {
    id: "seedance-ark",
    name: "Seedance (火山方舟)",
    type: "video",
    modelPrefixes: ["doubao-seedance-", "seedance-"],
    models: [
      "doubao-seedance-2-5-260628",
      "doubao-seedance-2-0-260628",
    ],
  },
  {
    id: "seedance-byteplus",
    name: "Seedance (BytePlus)",
    type: "video",
    modelPrefixes: ["dreamina-seedance-", "seedance-"],
    models: [
      "dreamina-seedance-2-5-260628",
      "dreamina-seedance-2-0-260628",
    ],
  },
  {
    id: "seedance",
    name: "Seedance (中转站)",
    type: "video",
    modelPrefixes: ["seedance-"],
    models: [
      "seedance-2.5",
      "seedance-2.0",
      "seedance-2.0-fast",
    ],
  },
];

export default protocols;
