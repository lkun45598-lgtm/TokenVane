import { invoke } from "@tauri-apps/api/core";
import dayjs from "dayjs";

export type RemoteSource = {
  id: string; label: string; host: string; port: number; user: string;
  identityFile: string; projectRoots: string[]; extraRoots: string[];
};
export type RemoteUsageRow = {
  date: string; client: string; model: string; project: string;
  inputTokens: number; cachedInputTokens: number; cacheWriteInputTokens: number;
  outputTokens: number; totalTokens: number; requests: number;
};
export type RemoteStatus = {
  source: RemoteSource; hostName: string; scannedAt: string; roots: string[];
  warnings: string[]; filesScanned: number; filesReused: number; elapsedMs: number;
  rows: RemoteUsageRow[];
  historicalSummaries?: {path: string; model: string; periodStart: string; periodEnd: string; usage: number[]}[];
};
export type SelectedRemoteRow = RemoteUsageRow & { sourceId: string; sourceLabel: string };
export const fetchRemoteUsage = () => invoke<RemoteStatus[]>("fetch_remote_usage");
export const syncRemoteUsage = (sourceId: string) => invoke<RemoteStatus>("sync_remote_usage", { sourceId });
export const saveRemoteSources = (sources: RemoteSource[]) => invoke<void>("save_remote_sources", { sources });
export const clientLabel = (client: string) => ({ codex: "Codex", "claude-code": "Claude Code", api: "API", antigravity: "Antigravity", "deepseek-harness": "DeepSeek Harness" })[client] ?? client;

export function selectRemoteRows(statuses: RemoteStatus[], range: string, sourceId: string, client: string, model: string, now = dayjs()) {
  let start = "0000-01-01", end = now.format("YYYY-MM-DD");
  if (range.startsWith("custom:")) [start, end] = range.slice(7).split("_");
  else if (range !== "all") start = now.subtract(Math.max(0, Number.parseInt(range, 10) - 1), "day").format("YYYY-MM-DD");
  return statuses.flatMap(status => status.rows.map(row => ({ ...row, sourceId: status.source.id, sourceLabel: status.source.label })))
    .filter(row => row.date >= start && row.date <= end && (sourceId === "all" || row.sourceId === sourceId)
      && (client === "all" || row.client === client) && (model === "all" || row.model === model));
}

export function sumRemoteRows(rows: RemoteUsageRow[]) {
  return rows.reduce((sum, row) => ({
    inputTokens: sum.inputTokens + row.inputTokens,
    cachedInputTokens: sum.cachedInputTokens + row.cachedInputTokens,
    cacheWriteInputTokens: sum.cacheWriteInputTokens + row.cacheWriteInputTokens,
    outputTokens: sum.outputTokens + row.outputTokens,
    totalTokens: sum.totalTokens + row.totalTokens,
    requests: sum.requests + row.requests,
  }), { inputTokens: 0, cachedInputTokens: 0, cacheWriteInputTokens: 0, outputTokens: 0, totalTokens: 0, requests: 0 });
}

export function remoteDailyTrend(rows: RemoteUsageRow[]) {
  const days = new Map<string, { date: string; codex: number; "claude-code": number; api: number }>();
  for (const row of rows) {
    const day = days.get(row.date) ?? { date: row.date, codex: 0, "claude-code": 0, api: 0 };
    if (row.client === "codex" || row.client === "claude-code" || row.client === "api") day[row.client] += row.totalTokens;
    days.set(row.date, day);
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}
