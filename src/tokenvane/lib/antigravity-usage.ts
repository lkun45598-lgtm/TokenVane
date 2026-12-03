import { invoke } from "@tauri-apps/api/core";
import dayjs from "dayjs";
import type { RemoteUsageRow } from "@/tokenvane/lib/remote-usage";

export type AntigravityQuota = {
  checkedAt: string; plan: string;
  models: { label: string; modelId: string; remainingFraction: number | null; resetTime: string | null }[];
};
export type AntigravityUsage = {
  scannedAt: string; roots: string[]; databasesFound: number; databasesRead: number;
  warnings: string[]; rows: RemoteUsageRow[]; quota: AntigravityQuota | null;
};
export const fetchAntigravityUsage = () => invoke<AntigravityUsage>("fetch_antigravity_usage");
export const refreshAntigravityQuota = () => invoke<AntigravityQuota>("refresh_antigravity_quota");

export function selectAntigravityRows(rows: RemoteUsageRow[], range: string, model: string, project: string, now = dayjs()) {
  let start = "0000-01-01", end = now.format("YYYY-MM-DD");
  if (range.startsWith("custom:")) [start, end] = range.slice(7).split("_");
  else if (range !== "all") start = now.subtract(Math.max(0, Number.parseInt(range, 10) - 1), "day").format("YYYY-MM-DD");
  return rows.filter(row => row.date >= start && row.date <= end && (model === "all" || row.model === model) && (project === "all" || row.project === project));
}

export function antigravityTrend(rows: RemoteUsageRow[]) {
  const days = new Map<string, { date: string; input: number; cache: number; output: number }>();
  for (const row of rows) {
    const day = days.get(row.date) ?? { date: row.date, input: 0, cache: 0, output: 0 };
    day.input += row.inputTokens - row.cachedInputTokens - row.cacheWriteInputTokens;
    day.cache += row.cachedInputTokens + row.cacheWriteInputTokens;
    day.output += row.outputTokens;
    days.set(row.date, day);
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}
