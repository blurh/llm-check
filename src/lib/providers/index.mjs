/**
 * Provider registry. New modality (e.g. video): create providers/video.mjs,
 * export its adapters, and merge them into the registry below.
 */

import * as http from './_http.mjs';
import { claude, gemini, openai, openaiChat } from './text.mjs';
import { openaiImage, geminiImage } from './image.mjs';

export const providers = {
  claude,
  gemini,
  openai,
  'openai-chat': openaiChat,
  'openai-legacy': openai,
  'openai-image': openaiImage,
  'gemini-image': geminiImage,
};

export const providerModalities = {
  claude: 'text',
  gemini: 'text',
  openai: 'text',
  'openai-chat': 'text',
  'openai-legacy': 'text',
  'openai-image': 'image',
  'gemini-image': 'image',
};

export const { request, requestStream, requestWithHeaders } = http;
