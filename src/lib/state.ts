/**
 * 服务端全局状态 - 保存运行中的任务
 * Next.js 在开发模式下会热重载，生产模式下是长驻进程
 */

import { randomUUID } from 'node:crypto';

export interface TaskReport {
  id: string;
  provider: string;
  model: string;
  endpoint?: string;
  comparisonModel?: string;
  state: 'queued' | 'running' | 'complete' | 'error' | 'cancelled';
  checks: Record<string, { status: string; detail: string | null }>;
  tokens: any[];
  exchanges: any[];
}

export interface Task {
  id: string;
  startedAt: string;
  updatedAt: string;
  state: 'queued' | 'running' | 'complete' | 'error' | 'cancelling' | 'cancelled';
  mode: string;
  selectedTests: string[];
  reports: TaskReport[];
  error?: string;
}

export interface ActiveTask {
  task: Task;
  secrets: string[] | Record<string, string>;
  cancelSignal: { cancelled: boolean };
}

// 全局 Map，保存运行中的任务
declare global {
  // eslint-disable-next-line no-var
  var __llmCheckActive: Map<string, ActiveTask> | undefined;
}

export const active: Map<string, ActiveTask> =
  globalThis.__llmCheckActive ?? (globalThis.__llmCheckActive = new Map());

export const taskIdPattern = /^\d{8}_[a-f0-9-]{36}$/;

export function newTaskId(): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, '');
  return `${date}_${randomUUID()}`;
}

export function problem(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

export function send(status: number, body: unknown): Response {
  return Response.json(body, { status });
}
