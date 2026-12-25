/**
 * Video-generation provider adapters (Seedance).
 * Async task model: create task → poll until succeeded/failed → download video.
 *
 * request(target, options) — options: prompt, duration, ratio, resolution, ...
 * parseCreate(body) — extract taskId
 * parsePoll(body) — extract { status, videoUrl, error }
 */

/**
 * 轮询地址 = 创建任务地址 + /{taskId}（去掉查询串和末尾斜杠）。
 * 必须基于用户实际使用的 endpoint 推导：用户可能填的是中转站，
 * 写死官方域名会把中转站的 key 发到官方，得到 401。
 */
function taskUrl(createUrl, taskId) {
  const u = new URL(createUrl);
  u.search = '';
  u.pathname = `${u.pathname.replace(/\/+$/, '')}/${encodeURIComponent(taskId)}`;
  return u.toString();
}

/** Seedance (火山方舟/BytePlus Ark) adapter */
function createArkAdapter(baseUrl) {
  return {
    endpoint: `${baseUrl}/contents/generations/tasks`,
    pollEndpoint: (taskId, createUrl = `${baseUrl}/contents/generations/tasks`) => taskUrl(createUrl, taskId),
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    request(target, { prompt, duration = 5, ratio = '16:9', resolution = '720p', generateAudio = true }) {
      return {
        model: target.model,
        content: [{ type: 'text', text: prompt }],
        duration,
        ratio,
        resolution,
        generate_audio: generateAudio,
      };
    },
    parseCreate(body) {
      return { taskId: body?.id };
    },
    parsePoll(body) {
      const status = body?.status; // queued, running, succeeded, failed
      if (status === 'succeeded') {
        return { status: 'succeeded', videoUrl: body?.content?.video_url, error: null };
      }
      if (status === 'failed') {
        const err = body?.error;
        return { status: 'failed', videoUrl: null, error: err ? `${err.Code ?? 'unknown'}: ${err.Message ?? ''}` : '任务失败' };
      }
      // queued / running
      return { status: 'pending', videoUrl: null, error: null };
    },
  };
}

export const seedanceArk = createArkAdapter('https://ark.cn-beijing.volces.com/api/v3');
export const seedanceByteplus = createArkAdapter('https://ark.ap-southeast.bytepluses.com/api/v3');

/** Seedancee 中转站 adapter */
export const seedance = {
  endpoint: 'https://seedancee.com/api/v1/videos/generations',
  pollEndpoint: (taskId, createUrl = 'https://seedancee.com/api/v1/videos/generations') => taskUrl(createUrl, taskId),
  headers: (key) => ({ authorization: `Bearer ${key}` }),
  request(target, { prompt, duration = 5, aspectRatio = '16:9', resolution = '720p', generateAudio = true }) {
    return {
      model: target.model,
      mode: 'text-to-video',
      prompt,
      duration,
      aspect_ratio: aspectRatio,
      resolution,
      generate_audio: generateAudio,
    };
  },
  parseCreate(body) {
    return { taskId: body?.id };
  },
  parsePoll(body) {
    const status = body?.status; // queued, processing, succeeded, failed, cancelled
    if (status === 'succeeded') {
      const videoUrl = body?.outputs?.[0]?.url ?? null;
      return { status: 'succeeded', videoUrl, error: null };
    }
    if (status === 'failed' || status === 'cancelled') {
      const err = body?.error;
      return { status: 'failed', videoUrl: null, error: err ? `${err.type ?? 'error'}: ${err.message ?? ''}` : '任务失败' };
    }
    // queued / processing
    return { status: 'pending', videoUrl: null, error: null };
  },
};
