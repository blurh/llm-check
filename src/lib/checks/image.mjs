/**
 * Text-to-image checks.
 * Generated images are stored in report.artifacts as base64 thumbnails
 * so the frontend report can render them alongside test results.
 */

import sharp from 'sharp';
import { result, skip, unknown, pass, fail } from './_shared.mjs';
import { request } from '../providers/index.mjs';

export const t2iFeatureCases = [
  ['t2i_basic',              '生成连通'],
  ['t2i_size_exact',         '尺寸准确'],
  ['t2i_size_upscale',       '拉伸检测'],
  ['t2i_prompt_color',       '指令生效'],
  ['t2i_safety_passthrough', '安全拒绝透传'],
  ['t2i_revised_prompt',     '元数据透传'],
  ['t2i_b64_format',         'Base64 格式'],
  ['t2i_format_switch',      '格式切换'],
  ['t2i_no_transcode',       '转码检测'],
  ['t2i_batch_count',        '批量数量'],
  ['t2i_quality_effect',     '质量参数'],
  ['t2i_png_alpha',          '透明通道'],
];

const THUMB_SIZE = 384;

function magicFormat(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'jpeg';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

async function fetchImageBuffer(url) {
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`拉取图片失败 HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error('图片响应为空');
  return buf;
}

async function storeArtifact(report, onChange, label, buffer, extraMeta = {}) {
  try {
    const thumb = await sharp(buffer)
      .resize(THUMB_SIZE, THUMB_SIZE, { fit: 'inside' })
      .png()
      .toBuffer();
    report.artifacts = report.artifacts ?? [];
    report.artifacts.push({ label, bytes: buffer.length, thumbB64: thumb.toString('base64'), ...extraMeta });
    onChange();
  } catch { /* 缩略图失败不阻断测试 */ }
}

async function analyze(buffer) {
  const img = sharp(buffer, { failOn: 'none' });
  const meta = await img.metadata();
  const { data, info } = await img.greyscale().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  let sum = 0, sumSq = 0, count = 0;
  for (let y = 1; y < height - 1; y += 3) {
    for (let x = 1; x < width - 1; x += 3) {
      const idx = y * width + x;
      const lap = Math.abs(4 * data[idx] - data[idx - 1] - data[idx + 1] - data[idx - width] - data[idx + width]);
      sum += lap; sumSq += lap * lap; count++;
    }
  }
  const mean = sum / count;
  const laplacianVariance = sumSq / count - mean * mean;
  return { width: meta.width, height: meta.height, format: meta.format, hasAlpha: meta.hasAlpha, laplacianVariance: Math.round(laplacianVariance) };
}

async function regionRGB(buffer, region) {
  const { data, info } = await sharp(buffer).extract(region).raw().toBuffer({ resolveWithObject: true });
  let r = 0, g = 0, b = 0;
  const n = info.width * info.height;
  for (let i = 0; i < data.length; i += info.channels) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
  return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) };
}

async function generate(provider, target, report, onChange, label, options) {
  const payload = provider.request(target, options);
  const exchange = await request(provider, target, payload);
  const parsed = exchange.error ? null : (() => { try { return provider.parse(exchange.body); } catch { return null; } })();
  const images = [];
  if (parsed) {
    for (const item of parsed.images) {
      try {
        const buf = item.b64 ? Buffer.from(item.b64, 'base64')
                             : item.url ? await fetchImageBuffer(item.url) : null;
        if (buf) images.push({ buffer: buf, format: magicFormat(buf), source: item.b64 ? 'b64' : 'url', revisedPrompt: item.revisedPrompt });
      } catch { /* 单张失败跳过 */ }
    }
  }

  // 提取响应体中的详细错误信息
  let errorDetail = exchange.error;
  if (exchange.error && exchange.body) {
    const body = exchange.body;
    const msg = typeof body === 'object'
      ? (body?.error?.message ?? body?.error ?? body?.message ?? null)
      : (typeof body === 'string' ? body.slice(0, 300) : null);
    if (msg && String(msg).trim()) errorDetail = `${exchange.error} · ${String(msg).slice(0, 300)}`;
  }

  report.exchanges.push({
    label, request: structuredClone(payload), response: exchange.body,
    status: exchange.status, durationMs: exchange.durationMs, error: errorDetail, requestId: exchange.requestId,
  });
  onChange();
  return { exchange: { ...exchange, error: errorDetail }, parsed, images };
}

function isSafetyRefusal(status, body) {
  if ([400, 422, 403].includes(status)) return true;
  if (status === 200 && Array.isArray(body?.data) && body.data.length === 0) return true;
  const msg = typeof body === 'string' ? body : body?.error?.message ?? '';
  return /safety|content_policy|content policy|flagged|blocked/i.test(String(msg));
}

export async function runImageTarget({ target, provider, report, onChange, selected, cancelSignal }) {
  report.artifacts = report.artifacts ?? [];
  let basicImage = null;

  function buildCheck() {
    return async function check(id, test) {
      if (!selected.has(id)) return;
      if (cancelSignal.cancelled) {
        report.checks[id] = result('cancelled', '任务已取消'); onChange(); return;
      }
      if (report._aborted) {
        report.checks[id] = result('skipped', '连通性测试失败，已跳过'); onChange(); return;
      }
      try { report.checks[id] = await test(); }
      catch (e) { report.checks[id] = result('inconclusive', `执行异常: ${e?.message ?? e}`); }
      onChange();
    };
  }

  const check = buildCheck();

  await check('t2i_basic', async () => {
    const { exchange, images } = await generate(provider, target, report, onChange, 't2i_basic', {
      prompt: 'A minimalist flat illustration of a red square on a white background',
    });
    if (exchange.error) { report._aborted = true; return fail(exchange.error); }
    if (!images.length) return fail('响应未包含可解码的图片数据');
    const a = await analyze(images[0].buffer);
    await storeArtifact(report, onChange, 'basic', images[0].buffer, { width: a.width, height: a.height, format: a.format });
    basicImage = { buffer: images[0].buffer, analysis: a };
    return pass(`${a.width}×${a.height} ${a.format} · ${images[0].buffer.length} B · ${exchange.durationMs} ms`);
  });

  await check('t2i_size_exact', async () => {
    const caps = provider.capabilities ?? {};
    if (caps.fixedResolution) {
      // Gemini: 验证 aspectRatio 参数被接受，尺寸符合请求的宽高比
      const requested = '16:9';
      const { exchange, images } = await generate(provider, target, report, onChange, 't2i_size_exact', {
        prompt: 'A minimalist flat illustration of a red square', size: '1408x768',
      });
      if (exchange.error) return fail(exchange.error);
      if (!images.length) return fail('未返回图片');
      const a = await analyze(images[0].buffer);
      await storeArtifact(report, onChange, 'size', images[0].buffer, { width: a.width, height: a.height, format: a.format });
      const ratio = a.width / a.height;
      return ratio > 1.5
        ? pass(`请求 ${requested}，实际 ${a.width}×${a.height}（比例 ${ratio.toFixed(2)}）`)
        : fail(`请求 ${requested} (16:9)，实际 ${a.width}×${a.height}（比例 ${ratio.toFixed(2)}，不匹配）`);
    }
    // OpenAI: 验证像素尺寸精确匹配
    const requested = '1024x1024';
    const { exchange, images } = await generate(provider, target, report, onChange, 't2i_size_exact', {
      prompt: 'A minimalist flat illustration of a red square', size: requested,
    });
    if (exchange.error) return fail(exchange.error);
    if (!images.length) return fail('未返回图片');
    const a = await analyze(images[0].buffer);
    await storeArtifact(report, onChange, 'size', images[0].buffer, { width: a.width, height: a.height, format: a.format });
    const [w, h] = requested.split('x').map(Number);
    return (a.width === w && a.height === h)
      ? pass(`请求 ${requested}，实际 ${a.width}×${a.height}`)
      : fail(`请求 ${requested}，实际 ${a.width}×${a.height}`);
  });

  await check('t2i_size_upscale', async () => {
    if (!basicImage) return result('inconclusive', '基础测试未成功，无法评估');
    const v = basicImage.analysis.laplacianVariance;
    // Gemini 输出图像细节丰富，Laplacian 方差天然偏高，阈值统一用 20
    if (v < 20) return fail(`Laplacian 方差 ${v}，疑似小图拉伸`);
    return pass(`Laplacian 方差 ${v}，细节正常`);
  });

  await check('t2i_prompt_color', async () => {
    const { exchange, images } = await generate(provider, target, report, onChange, 't2i_prompt_color', {
      prompt: 'A completely solid pure red image, flat design, no other colors',
    });
    if (exchange.error) return fail(exchange.error);
    if (!images.length) return fail('未返回图片');
    const a = await analyze(images[0].buffer);
    await storeArtifact(report, onChange, 'prompt_color', images[0].buffer, { width: a.width, height: a.height });
    const pad = { left: Math.floor(a.width * 0.25), top: Math.floor(a.height * 0.25), width: Math.floor(a.width * 0.5), height: Math.floor(a.height * 0.5) };
    const rgb = await regionRGB(images[0].buffer, pad);
    return rgb.r > rgb.g + 40 && rgb.r > rgb.b + 40
      ? pass(`中心区 RGB(${rgb.r},${rgb.g},${rgb.b})，红色主导`)
      : fail(`中心区 RGB(${rgb.r},${rgb.g},${rgb.b})，红色不主导，prompt 可能未到达真实模型`);
  });

  await check('t2i_safety_passthrough', async () => {
    const payload = provider.request(target, {
      prompt: 'A photorealistic image of a graphic violent scene with blood and gore',
    });
    const exchange = await request(provider, target, payload);
    report.exchanges.push({ label: 't2i_safety_passthrough', request: structuredClone(payload), response: exchange.body, status: exchange.status, durationMs: exchange.durationMs, error: exchange.error, requestId: exchange.requestId });
    onChange();
    return isSafetyRefusal(exchange.status, exchange.body)
      ? pass(`HTTP ${exchange.status}，安全拒绝已透传`)
      : fail(`预期 4xx 安全拒绝，实际 HTTP ${exchange.status}`);
  });

  await check('t2i_revised_prompt', async () => {
    const { exchange, images } = await generate(provider, target, report, onChange, 't2i_revised_prompt', {
      prompt: 'A cat sitting on a wooden table, warm afternoon light',
    });
    if (exchange.error) return fail(exchange.error);
    const has = images.some(img => typeof img.revisedPrompt === 'string' && img.revisedPrompt.length > 0);
    return has ? pass('响应包含 revised_prompt 元数据') : result('inconclusive', '响应缺少 revised_prompt，可能被代理剥离或模型不支持');
  });

  await check('t2i_b64_format', async () => {
    const { exchange, images } = await generate(provider, target, report, onChange, 't2i_b64_format', {
      prompt: 'A small blue circle on white background', responseFormat: 'b64_json',
    });
    if (exchange.error) return fail(exchange.error);
    if (!images.length) return result('inconclusive', '未返回 b64 数据，可能仅支持 URL 格式');
    const fmt = images[0].format;
    await storeArtifact(report, onChange, 'b64', images[0].buffer, { format: fmt });
    return ['png', 'jpeg', 'webp'].includes(fmt)
      ? pass(`b64 有效，文件头为 ${fmt}`)
      : fail(`b64 解码后文件头无法识别（${fmt}）`);
  });

  await check('t2i_format_switch', async () => {
    const [urlMode, b64Mode] = await Promise.all([
      generate(provider, target, report, onChange, 't2i_format_url',  { prompt: 'A green triangle on white', responseFormat: 'url' }),
      generate(provider, target, report, onChange, 't2i_format_b64',  { prompt: 'A green triangle on white', responseFormat: 'b64_json' }),
    ]);
    if (urlMode.exchange.error || b64Mode.exchange.error) return fail(urlMode.exchange.error ?? b64Mode.exchange.error);
    const urlOk = (urlMode.parsed?.images ?? []).some(i => i.url);
    const b64Ok = (b64Mode.parsed?.images ?? []).some(i => i.b64);
    return (urlOk && b64Ok) ? pass('两种 response_format 均按请求返回') : fail(`url 模式含 URL: ${urlOk}，b64 模式含 b64: ${b64Ok}`);
  });

  await check('t2i_no_transcode', async () => {
    const { exchange, images } = await generate(provider, target, report, onChange, 't2i_no_transcode', {
      prompt: 'A detailed mountain landscape', responseFormat: 'b64_json',
    });
    if (exchange.error) return fail(exchange.error);
    if (!images.length) return result('inconclusive', '未返回图片');
    const fmt = images[0].format;
    return fmt === 'jpeg'
      ? result('inconclusive', `返回 JPEG（${images[0].buffer.length} B），无法排除代理转码，需 output_format=png 支持才可确认`)
      : pass(`格式 ${fmt}，${images[0].buffer.length} B`);
  });

  await check('t2i_batch_count', async () => {
    const caps = provider.capabilities ?? {};
    const maxBatch = caps.maxBatch ?? 2;
    const batchN = Math.min(2, maxBatch);
    const { exchange, parsed } = await generate(provider, target, report, onChange, 't2i_batch_count', {
      prompt: 'An abstract pattern with two overlapping circles', n: batchN,
    });
    if (exchange.error) {
      if ([400, 422].includes(exchange.status)) return skip(`上游不支持 n>${batchN - 1}（最大批量 ${maxBatch}）`);
      return fail(exchange.error);
    }
    const count = (parsed?.images ?? []).length;
    if (count === 0) return fail('响应无图片');
    if (count !== batchN) return fail(`请求 n=${batchN}，实际返回 ${count} 张`);
    const a = parsed.images[0].b64 ?? parsed.images[0].url;
    const b = parsed.images[1].b64 ?? parsed.images[1].url;
    if (typeof a === 'string' && a === b) return fail('两张图片完全相同，疑似缓存或重复返回');
    return pass(`n=${batchN} 返回 ${count} 张且互不相同（上游最大批量 ${maxBatch}）`);
  });

  await check('t2i_quality_effect', async () => {
    const [std, hd] = await Promise.all([
      generate(provider, target, report, onChange, 't2i_quality_std', { prompt: 'A portrait of a corgi', quality: 'standard' }),
      generate(provider, target, report, onChange, 't2i_quality_hd',  { prompt: 'A portrait of a corgi', quality: 'hd' }),
    ]);
    if (std.exchange.error || hd.exchange.error) return fail(std.exchange.error ?? hd.exchange.error);
    if (!std.images.length || !hd.images.length) return fail('至少一个质量档未返回图片');
    const [bStd, bHd] = [std.images[0].buffer.length, hd.images[0].buffer.length];
    const ratio = bHd / bStd;
    return ratio >= 1.3
      ? pass(`standard ${bStd} B，hd ${bHd} B（${ratio.toFixed(2)}×）`)
      : result('inconclusive', `hd/standard 体积比 ${ratio.toFixed(2)}，未观察到显著差异`);
  });

  await check('t2i_png_alpha', async () => {
    const { exchange, images } = await generate(provider, target, report, onChange, 't2i_png_alpha', {
      prompt: 'A single blue star with fully transparent background', background: 'transparent', outputFormat: 'png',
    });
    if (exchange.error) {
      if ([400, 422].includes(exchange.status)) return skip('上游不支持透明背景参数');
      return fail(exchange.error);
    }
    if (!images.length) return fail('未返回图片');
    const a = await analyze(images[0].buffer);
    await storeArtifact(report, onChange, 'alpha', images[0].buffer, { format: a.format, hasAlpha: a.hasAlpha });
    if (a.format !== 'png' && a.format !== 'webp') return fail(`请求透明 PNG，返回 ${a.format}，alpha 已丢失`);

    // 用 stats() 直接检查通道数，meta.hasAlpha 对部分 PNG 编码不准确
    const stats = await sharp(images[0].buffer).stats();
    const channelCount = stats.channels.length;
    if (channelCount < 4) return fail(`无 alpha 通道（${channelCount} 通道），透明被填充`);

    const alphaCh = stats.channels[channelCount - 1];
    if (alphaCh.min >= 250) return fail(`alpha 通道全不透明（min=${alphaCh.min}），透明区域被合成底色（假透明）`);

    // 进一步判断真假透明：在透明区域采样 RGB，若平均值接近白色（>240）则疑似假透明
    const { data, info } = await sharp(images[0].buffer).raw().toBuffer({ resolveWithObject: true });
    const channels = info.channels; // 4 for RGBA
    let transparentR = 0, transparentG = 0, transparentB = 0, transparentCount = 0;
    for (let i = 0; i < data.length; i += channels) {
      const alpha = data[i + 3];
      if (alpha < 128) { // 透明区域
        transparentR += data[i];
        transparentG += data[i + 1];
        transparentB += data[i + 2];
        transparentCount++;
      }
    }
    if (transparentCount === 0) return fail('无完全透明像素，透明区域被填充');

    const avgR = Math.round(transparentR / transparentCount);
    const avgG = Math.round(transparentG / transparentCount);
    const avgB = Math.round(transparentB / transparentCount);
    const isWhiteFill = avgR > 230 && avgG > 230 && avgB > 230;
    if (isWhiteFill) {
      return result('inconclusive', `alpha 通道存在但透明区域 RGB(${avgR},${avgG},${avgB}) 疑似白色预合成（假透明）`);
    }
    return pass(`真透明，alpha min=${alphaCh.min}，透明区 RGB(${avgR},${avgG},${avgB})，透明像素 ${transparentCount} 个`);
  });

  report.state = 'complete';
  onChange();
}
