/**
 * Provider registry. New modality (e.g. video): create providers/video.mjs,
 * export its adapters, and merge them into the registry below.
 */

import * as http from './_http.mjs';
import { claude, gemini, openai, openaiChat } from './text.mjs';
import { openaiImage, geminiImage } from './image.mjs';
import { seedanceArk, seedanceByteplus, seedance } from './video.mjs';

export const providers = {
  claude,
  gemini,
  openai,
  'openai-chat': openaiChat,
  'openai-legacy': openai,
  'openai-image': openaiImage,
  'gemini-image': geminiImage,
  'seedance-ark': seedanceArk,
  'seedance-byteplus': seedanceByteplus,
  'seedance': seedance,
};

export const providerModalities = {
  claude: 'text',
  gemini: 'text',
  openai: 'text',
  'openai-chat': 'text',
  'openai-legacy': 'text',
  'openai-image': 'image',
  'gemini-image': 'image',
  'seedance-ark': 'video',
  'seedance-byteplus': 'video',
  'seedance': 'video',
};

export const { request, requestStream, requestWithHeaders } = http;
