export interface Config {
  featureCases: Array<[string, string]>;
  textFeatureCases: Array<[string, string]>;
  t2iFeatureCases: Array<[string, string]>;
  videoFeatureCases: Array<[string, string]>;
  tokenCases: Array<[string, string]>;
  testDescriptions: Record<string, { name: string; purpose: string; what: string }>;
  defaultOffCases: string[];
}

export interface Channel {
  id?: string;
  provider: string;
  models: string[];
  apiKey: string;
  endpoint?: string;
  comparisonModel?: string;
  timeoutMs?: number;
  thinking?: any;
  baseline?: Record<string, number>;
}

export interface ChannelRequest {
  id: string;
  provider: string;
  model: string;
  apiKey: string;
  endpoint?: string;
  baseline?: Record<string, number>;
}

export interface TestConfig {
  channels: ChannelRequest[];
  selectedTests: string[];
}

export interface TaskStatus {
  id: string;
  state: 'queued' | 'running' | 'complete' | 'error' | 'cancelling' | 'cancelled';
  report?: any;
  error?: string;
  [key: string]: any;
}

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(path, options);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}

export const getConfig = (): Promise<Config> =>
  apiFetch('/api/config');

export const startTest = (config: TestConfig): Promise<{ id: string }> =>
  apiFetch('/api/runs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(config),
  });

export const getTaskStatus = (taskId: string): Promise<TaskStatus> =>
  apiFetch(`/api/runs/${encodeURIComponent(taskId)}`);

export const cancelTask = (taskId: string): Promise<void> =>
  apiFetch(`/api/runs/${encodeURIComponent(taskId)}/cancel`, { method: 'POST' });

export const getHistory = (): Promise<{ history: any[] }> =>
  apiFetch('/api/history');

export const getTestResult = (taskId: string): Promise<any> =>
  apiFetch(`/api/runs/${encodeURIComponent(taskId)}/report`);
