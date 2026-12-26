import dayjs from "dayjs";
import type { UsageRecord } from "./unified-usage";
import { priceUsage } from "./unified-usage";
import type { RateOverrides, ReferencePrices } from "./estimate-pricing";
import { hourlyWorkspacePoints, validTimestamp, type TimeWindow } from "./workspace-time";

export type WorkspaceScope = { machine: string; client: string; project: string; model?: string };
export const EMPTY_SCOPE: WorkspaceScope = { machine: "all", client: "all", project: "all", model: "all" };
export const CLIENT_COLORS: Record<string, string> = {
  codex: "#5b68db",
  "claude-code": "#ca8b6e",
  antigravity: "#8f79b8",
  api: "#47a89d",
  "deepseek-harness": "#4a9dc4",
};
export const machineKey = (sourceId: string) => (sourceId.endsWith("-local") ? "local" : sourceId);
export const projectKey = (path: string) => {
  const normalized = path.replaceAll("\\", "/").replace(/\/$/, "");
  const root = normalized.match(/^(\/home\/[^/]+\/|\/data1\/user\/[^/]+\/|\/mnt\/disk_[^/]+\/[^/]+\/)/)?.[0];
  if (root) return root + normalized.slice(root.length).split("/")[0];
  return normalized || "Unknown";
};
export const projectName = (path: string) => path.split("/").filter(Boolean).at(-1) ?? path;
export function scopeRows(rows: UsageRecord[], scope: WorkspaceScope) {
  if (Object.values(scope).every((value) => !value || value === "all")) return rows;
  return rows.filter(
    (row) =>
      (scope.machine === "all" || machineKey(row.sourceId) === scope.machine) &&
      (scope.client === "all" || row.client === scope.client) &&
      (scope.project === "all" || projectKey(row.project) === scope.project) &&
      (!scope.model || scope.model === "all" || row.model === scope.model),
  );
}
export function groupWorkspaceRows(
  rows: UsageRecord[],
  dimension: "machine" | "client" | "project",
  overrides: RateOverrides,
  prices?: ReferencePrices,
) {
  const groups = new Map<
    string,
    {
      key: string;
      label: string;
      tokens: number;
      cost: number;
      unpriced: number;
      calls: number;
      latest: string;
      models: Set<string>;
    }
  >();
  const projects = new Map<string, string>();
  function project(path: string) {
    let key = projects.get(path);
    if (!key) {
      key = projectKey(path);
      projects.set(path, key);
    }
    return key;
  }
  for (const row of rows) {
    const key =
      dimension === "machine"
        ? machineKey(row.sourceId)
        : dimension === "client"
          ? row.client
          : project(row.project);
    const group = groups.get(key) ?? {
      key,
      label:
        dimension === "machine"
          ? key === "local"
            ? "本机"
            : row.sourceLabel
          : dimension === "project"
            ? projectName(key)
            : key,
      tokens: 0,
      cost: 0,
      unpriced: 0,
      calls: 0,
      latest: "",
      models: new Set<string>(),
    };
    const price = priceUsage(row, overrides, prices);
    group.tokens += price.totalTokens;
    group.cost += price.cost;
    group.unpriced += price.unpricedTokens;
    group.calls++;
    group.latest = group.latest > row.date ? group.latest : row.date;
    group.models.add(row.model);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.tokens - a.tokens);
}
export function workspaceTimeline(
  rows: UsageRecord[],
  overrides: RateOverrides,
  window?: TimeWindow,
  prices?: ReferencePrices,
) {
  if (window && (window.kind === "day" || window.kind === "24h" || window.startDate === window.endDate)) {
    const points = hourlyWorkspacePoints(window).map((point) => ({
      ...point,
      input: 0,
      output: 0,
      cache: 0,
    }));
    let unassignedTokens = 0;
    for (const row of rows) {
      const priced = priceUsage(row, overrides, prices);
      if (!validTimestamp(row) || row.timestamp < window.start || row.timestamp >= window.end) {
        unassignedTokens += priced.totalTokens;
        continue;
      }
      const point =
        points[Math.min(points.length - 1, Math.floor((row.timestamp - window.start) / 3_600_000))];
      if (point) {
        point.tokens += priced.totalTokens;
        point.cost += priced.cost;
        point.input += row.usage[0] + row.usage[1] + row.usage[2];
        point.output += row.usage[3];
        point.cache += row.usage[1];
      }
    }
    return { interval: "hour" as const, points, unassignedTokens };
  }
  const dates = [...new Set(rows.map((row) => row.date))].sort();
  const span = dates.length ? dayjs(dates.at(-1)).diff(dayjs(dates[0]), "day") : 0;
  const interval =
    window?.kind === "year"
      ? "month"
      : window?.kind === "week" || window?.kind === "month"
        ? "day"
        : span > 180
          ? "month"
          : span > 45
            ? "week"
            : "day";
  const buckets = new Map<
    string,
    { date: string; tokens: number; cost: number; input: number; output: number; cache: number }
  >();
  // Many thousands of events share one calendar date. Resolve its bucket once.
  const byDay = new Map(
    dates.map((date) => [
      date,
      interval === "day" ? date : dayjs(date).startOf(interval).format("YYYY-MM-DD"),
    ]),
  );
  for (const row of rows) {
    const date = byDay.get(row.date)!;
    const bucket = buckets.get(date) ?? { date, tokens: 0, cost: 0, input: 0, output: 0, cache: 0 };
    const priced = priceUsage(row, overrides, prices);
    bucket.tokens += priced.totalTokens;
    bucket.cost += priced.cost;
    bucket.input += row.usage[0] + row.usage[1] + row.usage[2];
    bucket.output += row.usage[3];
    bucket.cache += row.usage[1];
    buckets.set(date, bucket);
  }
  if (dates.length || (window && window.kind !== "all")) {
    let cursor = dayjs(window && window.kind !== "all" ? window.startDate : dates[0]).startOf(interval),
      end = dayjs(window && window.kind !== "all" ? window.endDate : dates.at(-1)).startOf(interval);
    while (!cursor.isAfter(end)) {
      const date = cursor.format("YYYY-MM-DD");
      if (!buckets.has(date)) buckets.set(date, { date, tokens: 0, cost: 0, input: 0, output: 0, cache: 0 });
      cursor = cursor.add(1, interval);
    }
  }
  return {
    interval,
    points: [...buckets.values()].sort((a, b) => a.date.localeCompare(b.date)),
    unassignedTokens: 0,
  };
}
