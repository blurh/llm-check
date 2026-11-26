/**
 * Test case descriptions and purposes
 * Maps test ID to { name, purpose, what }
 */

export const testDescriptions = {
  // Feature tests
  connectivity: {
    name: '连通性测试',
    purpose: '验证 API 基础可用性，确认能正常建立连接并获得响应',
    what: '发送简单问候消息，检查是否返回 200 状态和有效内容',
    risk: '无法连通意味着所有功能均不可用，渠道完全不可用于生产',
  },

  streaming: {
    name: '流式输出测试',
    purpose: '验证 API 是否支持真正的流式响应，区分真流式与伪流式（一次性返回）',
    what: '发送带 stream 参数的请求，统计 SSE 数据块数量和首块到达时间，1 个块判定为伪流式',
    risk: '伪流式（一次性返回）会导致用户等待完整响应后才能看到输出，降低交互体验；长回复场景下首字延迟可达数十秒',
  },

  image_vision: {
    name: '图片理解测试',
    purpose: '验证模型是否具备多模态视觉能力，能正确解读图片内容',
    what: '发送一张 16×16 红色背景白色十字 PNG（base64 内嵌），要求描述颜色，检查回复是否提及 red 和 white',
    risk: '不支持图片输入的渠道在处理含图消息时会报错或忽略图片，导致依赖视觉的功能静默失效',
  },

  thinking: {
    name: 'Extended Thinking 测试',
    purpose: '验证模型的深度思考能力是否正常工作',
    what: '要求模型深度思考后回答问题，检查响应中是否包含 thinking 块和 thinking_tokens',
    risk: '代理可能剥离 thinking 块或伪造计数，导致下游依赖推理过程的功能（多轮签名续写等）静默异常',
  },

  tool_call: {
    name: '工具调用测试',
    purpose: '验证 Function Calling 能力，确认模型能正确理解和调用工具',
    what: '提供天气和时间工具，要求模型调用这些工具，检查 stop_reason 和调用记录',
    risk: '工具调用失败会导致 Agent 和 RAG 类应用无法正常运转，模型可能回退为猜测而非实际调用',
  },

  thinking_context: {
    name: '多轮上下文测试',
    purpose: '验证模型在多轮对话中保持思考上下文的能力',
    what: '进行两轮对话，检查第二轮是否正确引用第一轮的思考内容',
    risk: '上下文丢失会导致多轮推理中间结果失效，模型无法正确延续之前的思维链',
  },

  tampered_signature: {
    name: '篡改签名检测',
    purpose: '验证 API 的签名安全校验机制是否生效',
    what: '在 thinking + tool_use 场景下篡改 signature，预期后端拒绝请求',
    risk: '签名校验缺失意味着中间代理可篡改 thinking 内容而不被察觉，存在安全和数据完整性风险',
  },

  cache_write: {
    name: '缓存写入测试',
    purpose: '验证 Prompt Caching 的缓存创建功能',
    what: '发送带 cache_control 的长 system prompt，检查 cache_creation_input_tokens > 0',
    risk: '缓存写入失效会导致每次请求都重新计算长 system prompt，token 成本和延迟显著上升',
  },

  cache_read_multiround: {
    name: '缓存读取测试（多轮）',
    purpose: '验证缓存命中能力和多轮对话中的缓存复用',
    what: '1 轮预热 + 5 轮续写，统计缓存命中次数（cache_read_input_tokens）',
    risk: '缓存命中率低说明代理未正确透传缓存标记，多轮对话的 token 费用可能远高于预期',
  },

  message_id_consistency: {
    name: 'Message ID 前缀一致性',
    purpose: '检测代理是否保持消息 ID 格式一致，防止伪造或替换',
    what: '收集所有响应的 ID 前缀（最后一个下划线前），检查是否一致',
    risk: 'ID 前缀不一致表明代理可能转发了多个上游节点的响应，或伪造了 ID，影响请求追踪和审计',
  },

  // Token tests
  token_short: {
    name: 'Token 计数 - 短文本',
    purpose: '验证短文本的 Token 计数准确性',
    what: '发送简短消息，对比各渠道的 input_tokens 计数',
    risk: 'Token 计数偏差会导致账单与实际用量不符，或触发意外的上下文长度限制',
  },

  token_long: {
    name: 'Token 计数 - 长文本',
    purpose: '验证长文本的 Token 计数准确性',
    what: '发送长文本（约 1400 字符），对比各渠道的 input_tokens 计数',
    risk: '长文本计数偏差在高频调用下会累积为显著的费用误差，大上下文场景尤为明显',
  },

  token_tools: {
    name: 'Token 计数 - 工具定义',
    purpose: '验证带工具定义的 Token 计数准确性',
    what: '发送带工具定义的请求，对比各渠道的 input_tokens 计数',
    risk: '工具 Token 计数不准会影响带工具调用的 Agent 场景的成本估算，工具数量越多偏差越大',
  },
};

/**
 * Get test description by ID
 * @param {string} testId - Test case ID
 * @returns {object|null} Test description object or null
 */
export function getTestDescription(testId) {
  return testDescriptions[testId] || null;
}

/**
 * Format test description as HTML
 * @param {string} testId - Test case ID
 * @returns {string} HTML string
 */
export function formatTestDescription(testId) {
  const desc = testDescriptions[testId];
  if (!desc) return '';

  return `
    <div class="test-description">
      <div class="test-desc-purpose"><strong>目的：</strong>${desc.purpose}</div>
      <div class="test-desc-what"><strong>测试内容：</strong>${desc.what}</div>
    </div>
  `.trim();
}

/**
 * Get all test descriptions as a map
 * @returns {object} Map of test ID to description
 */
export function getAllDescriptions() {
  return { ...testDescriptions };
}
