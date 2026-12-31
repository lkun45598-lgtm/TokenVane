import type { UsageRecord } from "./unified-usage";
import { priceUsage, summarizeEstimate, type Charge, type EstimateGroup } from "./unified-usage";
import type { RateOverrides, ReferencePrices } from "./estimate-pricing";
import { hourlyWorkspacePoints, selectWorkspaceRows, validTimestamp, type TimeWindow } from "./workspace-time";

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
type Dimension = "machine" | "client" | "project";
type Group = {
  key: string; label: string; tokens: number; cost: number; unpriced: number;
  calls: number; latest: string; models: Set<string>;
};

function groupsBy(dimension: Dimension, indexedProject?: string) {
  const groups = new Map<string, Group>();
  const projects = new Map<string, string>();
  function project(path: string) {
    let key = projects.get(path);
    if (!key) projects.set(path, key = projectKey(path));
    return key;
  }
  function add(row: UsageRecord, price: Charge) {
    const key = dimension === "machine" ? machineKey(row.sourceId)
      : dimension === "client" ? row.client : indexedProject ?? project(row.project);
    let group = groups.get(key);
    if (!group) {
      const label = dimension === "machine" ? (key === "local" ? "本机" : row.sourceLabel)
        : dimension === "project" ? projectName(key) : key;
      group = { key, label, tokens: 0, cost: 0, unpriced: 0, calls: 0, latest: "", models: new Set() };
      groups.set(key, group);
    }
    group.tokens += price.totalTokens;
    group.cost += price.cost;
    group.unpriced += price.unpricedTokens;
    group.calls++;
    if (row.date > group.latest) group.latest = row.date;
    group.models.add(row.model);
  }
  return { add, sorted: () => [...groups.values()].sort((a, b) => b.tokens - a.tokens) };
}

export function groupWorkspaceRows(
  rows: UsageRecord[], dimension: Dimension, overrides: RateOverrides, prices?: ReferencePrices,
) {
  const groups = groupsBy(dimension);
  for (const row of rows) groups.add(row, priceUsage(row, overrides, prices));
  return groups.sorted();
}

const point = (date: string) => ({ date, tokens: 0, cost: 0, input: 0, output: 0, cache: 0 });
function addPoint(target: ReturnType<typeof point>, usage: number[], tokens: number, cost: number) {
  target.tokens += tokens;
  target.cost += cost;
  target.input += usage[0] + usage[1] + usage[2];
  target.output += usage[3];
  target.cache += usage[1];
}

function calendarTimeline(days: EstimateGroup[], window?: TimeWindow) {
  // A sparse custom range can span years even when it has only one active day.
  const fixed = window && window.kind !== "all";
  const first = fixed ? window.startDate : days[0]?.date;
  const last = fixed ? window.endDate : days.at(-1)?.date;
  const span = first && last ? (Date.parse(last) - Date.parse(first)) / 86_400_000 : 0;
  const interval = window?.kind === "year" ? "month"
    : window?.kind === "week" || window?.kind === "month" ? "day"
    : span > 180 ? "month" : span > 45 ? "week" : "day";
  // Calendar labels are date keys, independent of the machine's current time zone.
  function bucketDate(date: string) {
    if (interval === "day") return date;
    if (interval === "month") return date.slice(0, 7) + "-01";
    const monday = new Date(date);
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    return monday.toISOString().slice(0, 10);
  }
  const buckets = new Map<string, ReturnType<typeof point>>();
  if (first && last) {
    const cursor = new Date(bucketDate(first));
    const end = Date.parse(last);
    while (cursor.getTime() <= end) {
      const date = cursor.toISOString().slice(0, 10);
      buckets.set(date, point(date));
      if (interval === "month") cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      else cursor.setUTCDate(cursor.getUTCDate() + (interval === "week" ? 7 : 1));
    }
  }
  for (const day of days) {
    const bucket = buckets.get(bucketDate(day.date));
    if (bucket) addPoint(bucket, day.usage, day.totalTokens, day.cost);
  }
  return { interval, points: [...buckets.values()], unassignedTokens: 0 };
}

function report(
  rows: UsageRecord[], overrides: RateOverrides, window?: TimeWindow,
  prices?: ReferencePrices, indexedProject?: string,
) {
  const machines = groupsBy("machine"), clients = groupsBy("client"), projects = groupsBy("project", indexedProject);
  const hours = window && (window.kind === "24h" || window.startDate === window.endDate)
    ? hourlyWorkspacePoints(window).map((hour) => ({ ...point(hour.date), ...hour }))
    : null;
  let unassignedTokens = 0;
  const summary = summarizeEstimate(rows, overrides, prices, (row, price) => {
    machines.add(row, price);
    clients.add(row, price);
    projects.add(row, price);
    if (!hours || !window) return;
    if (!validTimestamp(row) || row.timestamp < window.start || row.timestamp >= window.end) {
      unassignedTokens += price.totalTokens;
      return;
    }
    const index = Math.min(hours.length - 1, Math.floor((row.timestamp - window.start) / 3_600_000));
    addPoint(hours[index], row.usage, price.totalTokens, price.cost);
  });
  const timeline = hours ? { interval: "hour" as const, points: hours, unassignedTokens }
    : calendarTimeline(summary.daily, window);
  return { rows, summary, timeline, machines: machines.sorted(), clients: clients.sorted(), projects: projects.sorted() };
}

export function workspaceTimeline(
  rows: UsageRecord[], overrides: RateOverrides, window?: TimeWindow, prices?: ReferencePrices,
) {
  return report(rows, overrides, window, prices).timeline;
}

function buckets(records: UsageRecord[], key: (row: UsageRecord) => string) {
  const groups = new Map<string, UsageRecord[]>();
  for (const row of records) {
    const id = key(row);
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return groups;
}

// The snapshot and the price book are immutable for the lifetime of this index.
export function createUsageIndex(records: UsageRecord[], overrides: RateOverrides, prices?: ReferencePrices) {
  // Most sessions open on today's totals. Only pay for year-wide buckets
  // when browsing additional days or requesting the activity calendar.
  let days: Map<string, UsageRecord[]> | undefined;
  let projects: Map<string, UsageRecord[]> | undefined;
  let dates: string[] | undefined;
  let sources: number | undefined;
  let seenSingleDay = false;
  const byDay = () => days ??= buckets(records, row => row.date);
  function byProject() {
    if (projects) return projects;
    const paths = new Map<string, string>();
    projects = buckets(records, ({project}) => {
      let name = paths.get(project);
      if (name === undefined) paths.set(project, name = projectKey(project));
      return name;
    });
    return projects;
  }
  const cache = new Map<string, ReturnType<typeof report> & { missingTimes: number }>();
  function query(window: TimeWindow, scope: WorkspaceScope = EMPTY_SCOPE) {
    const { kind, startDate, endDate, start, end, timezone } = window;
    const key = JSON.stringify([kind, startDate, endDate, timezone, kind === "24h" && start, kind === "24h" && end,
      scope.machine, scope.client, scope.project, scope.model]);
    const hit = cache.get(key);
    if (hit) return hit;
    const single = kind !== "24h" && startDate === endDate;
    // Filter a single project before time selection, retaining the original
    // source order. No index is built for an unfiltered first-day query.
    const indexed = scope.project !== "all" && (!single || projects !== undefined);
    const candidates = indexed ? byProject().get(scope.project) ?? [] : records;
    const filters = indexed ? { ...scope, project: "all" } : scope;
    let dated: UsageRecord[];
    if (single && !indexed) {
      dated = days || seenSingleDay
        ? byDay().get(startDate) ?? []
        : records.filter(row => row.date === startDate);
      seenSingleDay = true;
    } else {
      dated = selectWorkspaceRows(candidates, window);
    }
    const rows = scopeRows(dated, filters);
    let missingTimes = 0;
    if (kind === "24h") {
      const undated = candidates.filter(row =>
        row.date >= startDate && row.date <= endDate && !validTimestamp(row));
      missingTimes = scopeRows(undated, filters).length;
    }
    const result = { ...report(rows, overrides, window, prices, indexed ? scope.project : undefined), missingTimes };
    if (cache.size >= 6) cache.delete(cache.keys().next().value!);
    cache.set(key, result);
    return result;
  }
  return {
    query,
    get dates() { return dates ??= [...byDay().keys()]; },
    get sources() {
      if (sources === undefined) {
        const ids = new Set<string>();
        for (const row of records) ids.add(row.sourceId);
        sources = ids.size;
      }
      return sources;
    },
  };
}
export type UsageReport = ReturnType<ReturnType<typeof createUsageIndex>["query"]>;
