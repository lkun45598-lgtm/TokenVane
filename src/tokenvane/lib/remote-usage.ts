import { invoke } from "@tauri-apps/api/core";

export type RemoteSource = {
  id: string;
  label: string;
  host: string;
  port: number;
  user: string;
  identityFile: string;
  projectRoots: string[];
  extraRoots: string[];
};
export type RemoteUsageRow = {
  date: string;
  client: string;
  model: string;
  project: string;
  inputTokens: number;
  cachedInputTokens: number;
  cacheWriteInputTokens: number;
  outputTokens: number;
  totalTokens: number;
  requests: number;
};
export type RemoteStatus = {
  source: RemoteSource;
  hostName: string;
  scannedAt: string;
  roots: string[];
  warnings: string[];
  filesScanned: number;
  filesReused: number;
  elapsedMs: number;
  rows: RemoteUsageRow[];
  historicalSummaries?: {
    path: string;
    model: string;
    periodStart: string;
    periodEnd: string;
    usage: number[];
  }[];
};
export const fetchRemoteUsage = () => invoke<RemoteStatus[]>("fetch_remote_usage");
export const syncRemoteUsage = (sourceId: string) => invoke<RemoteStatus>("sync_remote_usage", { sourceId });
export const saveRemoteSources = (sources: RemoteSource[]) =>
  invoke<void>("save_remote_sources", { sources });
export const clientLabel = (client: string) =>
  ({
    codex: "Codex",
    "claude-code": "Claude Code",
    api: "API",
    antigravity: "Antigravity",
    "deepseek-harness": "DeepSeek Harness",
  })[client] ?? client;

export function sumRemoteRows(rows: RemoteUsageRow[]) {
  return rows.reduce(
    (sum, row) => ({
      inputTokens: sum.inputTokens + row.inputTokens,
      cachedInputTokens: sum.cachedInputTokens + row.cachedInputTokens,
      cacheWriteInputTokens: sum.cacheWriteInputTokens + row.cacheWriteInputTokens,
      outputTokens: sum.outputTokens + row.outputTokens,
      totalTokens: sum.totalTokens + row.totalTokens,
      requests: sum.requests + row.requests,
    }),
    {
      inputTokens: 0,
      cachedInputTokens: 0,
      cacheWriteInputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      requests: 0,
    },
  );
}
