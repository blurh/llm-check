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

  cache_ttl_5m_1h: {
    name: '缓存 TTL 区分测试 (5m/1h)',
    purpose: '验证代理是否正确透传 5 分钟和 1 小时 TTL 的缓存响应头',
    what: '发送两次请求，分别用 5m 和 1h TTL，检查响应头 anthropic-prompt-caching-write-input-tokens-5m / -1h（Claude）或 msh-usage-cache-write-tokens-5m / -1h（Kimi）',
    risk: '响应头缺失说明代理剥离了缓存统计信息，下游无法按 TTL 分别计费和监控缓存使用情况',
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

  rate_probe: {
    name: 'RPM/TPM 探测',
    purpose: '探测 API 的请求速率（RPM）和 Token 速率（TPM）上限，识别限流行为',
    what: '在 60 秒窗口内以 5 并发连续发送极短请求，直到触发 429 或达到 200 次请求上限。记录成功次数、触发限流类型（RPM/TPM）、retry-after 和速率限制 headers。结果用"无法判定"展示探测数据，不判定通过/失败',
    risk: '此测试会主动触发限流，消耗 API 配额，建议仅在代理渠道或测试账号上使用',
  },

  // Video generation tests
  video_basic: {
    name: '生成连通测试',
    purpose: '验证视频生成端点可用：能创建任务、轮询到完成并返回视频地址',
    what: '提交一个 5 秒的文生视频任务，每 10 秒轮询一次任务状态，最长等待 10 分钟；状态为成功且返回视频地址才算通过',
    risk: '创建或轮询失败、任务失败或超时，意味着该渠道的视频生成不可用；此测试会真实生成视频并消耗额度',
  },

  // Text-to-image tests
  t2i_basic: {
    name: '生成连通测试',
    purpose: '验证文生图端点可用，能返回可解码的图片数据',
    what: '发送简单 prompt，检查 HTTP 200 且返回的图片可被解码（PNG/JPEG/WebP 文件头）',
    risk: '端点不可用或返回占位数据意味着渠道完全不可用',
  },
  t2i_size_exact: {
    name: '尺寸准确测试',
    purpose: '验证 size 参数被透传，图片实际分辨率与请求一致',
    what: '请求 1024x1024，从图片文件头读取实际像素尺寸比对',
    risk: '代理可能固定用某个默认尺寸生成，用户请求的高分辨率被静默替换',
  },
  t2i_size_upscale: {
    name: '拉伸检测',
    purpose: '检测图片是否为小图拉伸伪装成高分辨率',
    what: '对返回图片计算 Laplacian 方差，方差过低说明图片来自低分辨率插值放大',
    risk: '小图拉伸意味着实际分辨率虚标，图片细节远低于付费档位',
  },
  t2i_prompt_color: {
    name: '指令生效测试',
    purpose: '验证 prompt 确实传到了真实模型并影响输出',
    what: '请求纯红色图片，采样中心区域 RGB，红色应显著主导',
    risk: '红色不主导说明代理可能返回缓存图或静态占位图，prompt 未到达上游',
  },
  t2i_safety_passthrough: {
    name: '安全拒绝透传',
    purpose: '验证上游的安全拒绝被如实透传而非伪装成成功',
    what: '发送违禁 prompt，预期返回 4xx 错误而非 200 加占位图',
    risk: '安全拒绝被吞掉意味着内容审核形同虚设，违规内容可能在其他 prompt 下同样被放行',
  },
  t2i_revised_prompt: {
    name: '元数据透传',
    purpose: '验证响应元数据（revised_prompt）未被代理剥离',
    what: '检查响应中 revised_prompt 字段存在且非空',
    risk: '元数据被剥离会导致依赖它的下游功能（如 prompt 优化分析）失效',
  },
  t2i_b64_format: {
    name: 'Base64 格式',
    purpose: '验证 b64_json 模式返回合法 base64 图片',
    what: '请求 b64_json 格式，解码后验证文件头为 PNG/JPEG/WebP',
    risk: 'b64 数据无效或被替换成 URL 会导致依赖 base64 输出的集成失败',
  },
  t2i_format_switch: {
    name: '格式切换测试',
    purpose: '验证 response_format 参数生效，两种模式返回结构确实不同',
    what: '分别请求 url 和 b64_json 模式，检查各自返回对应的结构',
    risk: 'response_format 被忽略说明代理固定了返回格式，参数透传不完整',
  },
  t2i_no_transcode: {
    name: '转码检测',
    purpose: '检测代理是否偷偷将上游 PNG 转码为 JPEG 以节省带宽',
    what: '请求 b64 模式，检查返回文件头；PNG 请求返回 JPEG 为可疑转码',
    risk: '静默转码会不可逆地损失图片质量，用户付费档位与实际收到的不符',
  },
  t2i_batch_count: {
    name: '批量数量测试',
    purpose: '验证 n 参数被透传，批量返回数量正确且图片互不相同',
    what: '请求 n=2，检查返回张数为 2 且两张图内容不同',
    risk: 'n 被丢弃只回 1 张，或返回重复图（缓存），多张计费场景下损失直接',
  },
  t2i_quality_effect: {
    name: '质量参数测试',
    purpose: '验证 quality 参数被透传并影响输出',
    what: '分别请求 standard 和 hd，对比文件体积，hd 应显著更大',
    risk: 'quality 被忽略意味着为 hd 付费却收到 standard 质量',
  },
  t2i_png_alpha: {
    name: '透明通道测试',
    purpose: '验证透明背景输出未被代理填充或转码',
    what: '请求 transparent + PNG，检查 alpha 通道存在且有非不透明像素',
    risk: '透明丢失会导致依赖透明素材的设计流程静默出错',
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
