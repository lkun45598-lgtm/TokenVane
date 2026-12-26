import { invoke } from "@tauri-apps/api/core";
import dayjs from "dayjs";
import { rateKey, resolveRates, type RateOverrides, type ReferencePrices } from "./estimate-pricing";

export type UsageRecord = {
  id: string;
  sourceId: string;
  sourceLabel: string;
  date: string;
  timestamp?: number;
  client: string;
  model: string;
  project: string;
  usage: [number, number, number, number];
};
export type UnifiedSnapshot = {
  records: UsageRecord[];
  warnings: string[];
  scannedAt: string;
  timezone: string;
  sources: {
    id: string;
    label: string;
    updatedAt: string;
    roots?: string[];
    files?: number;
    warnings?: string[];
    historicalSummaries?: {
      path: string;
      model: string;
      periodStart: string;
      periodEnd: string;
      usage: number[];
    }[];
  }[];
  overrides: RateOverrides;
};
export const fetchUnifiedUsage = () => invoke<UnifiedSnapshot>("fetch_unified_usage");
export const saveEstimateRates = (overrides: RateOverrides) =>
  invoke<void>("save_estimate_rates", { overrides });

export function deduplicateUsage(records: UsageRecord[]) {
  const unique = new Map<string, UsageRecord>();
  let duplicates = 0,
    invalid = 0,
    conflicts = 0;
  for (const raw of records) {
    const record = raw.model?.trim() ? raw : { ...raw, model: "unknown" };
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(record.date) ||
      record.usage.length !== 4 ||
      record.usage.some((value) => !Number.isSafeInteger(value) || value < 0)
    ) {
      invalid++;
      continue;
    }
    // Only response IDs and explicit Codex session/cumulative IDs are global.
    // Path/line fallbacks remain scoped to a source; equal counts aren't identity.
    const global = record.id.startsWith("response:") || record.id.startsWith("codex:");
    const key = JSON.stringify([global ? "global" : record.sourceId, record.id]);
    const previous = unique.get(key);
    if (!previous) {
      unique.set(key, { ...record, usage: [...record.usage] });
      continue;
    }
    if (previous.model !== record.model) {
      conflicts++;
      const modelKey = JSON.stringify([key, record.model]);
      const existing = unique.get(modelKey);
      if (existing) {
        existing.usage = existing.usage.map((value, i) =>
          Math.max(value, record.usage[i]),
        ) as UsageRecord["usage"];
        existing.timestamp = [existing.timestamp, record.timestamp]
          .filter((value): value is number => Number.isFinite(value))
          .sort((a, b) => a - b)[0];
        duplicates++;
      } else unique.set(modelKey, { ...record, usage: [...record.usage] });
      continue;
    }
    duplicates++;
    previous.usage = previous.usage.map((value, i) =>
      Math.max(value, record.usage[i]),
    ) as UsageRecord["usage"];
    previous.date = previous.date < record.date ? previous.date : record.date;
    previous.timestamp = [previous.timestamp, record.timestamp]
      .filter((value): value is number => Number.isFinite(value))
      .sort((a, b) => a - b)[0];
    // Stable ownership: prefer local originals, then the lexically first source.
    // Done before filtering so source subtotals always add up to the total.
    const priority = (row: UsageRecord) =>
      `${row.sourceId.endsWith("local") ? "0" : "1"}:${row.sourceId}:${row.client === "claude-code" ? "0" : "1"}`;
    if (priority(record) < priority(previous)) {
      previous.sourceId = record.sourceId;
      previous.sourceLabel = record.sourceLabel;
      previous.client = record.client;
      previous.project = record.project;
    }
  }
  return { records: [...unique.values()], duplicates, invalid, conflicts };
}

export type EstimateFilter = { range: string; source: string; client: string; model: string };
export function selectEstimateRows(rows: UsageRecord[], filter: EstimateFilter, now = dayjs()) {
  let start = "0000-01-01",
    end = now.format("YYYY-MM-DD");
  if (filter.range.startsWith("custom:")) [start, end] = filter.range.slice(7).split("_");
  else if (filter.range !== "all")
    start = now.subtract(Math.max(0, Number.parseInt(filter.range, 10) - 1), "day").format("YYYY-MM-DD");
  return rows.filter(
    (row) =>
      row.date >= start &&
      row.date <= end &&
      (filter.source === "all" || row.sourceId === filter.source) &&
      (filter.client === "all" || row.client === filter.client) &&
      (filter.model === "all" || row.model === filter.model),
  );
}

const isPriced = (rate: number | null): rate is number => rate !== null && Number.isFinite(rate) && rate >= 0;

export function priceUsage(row: UsageRecord, overrides: RateOverrides, prices?: ReferencePrices) {
  const resolved = resolveRates(
    row.sourceId,
    row.model,
    row.usage[0] + row.usage[1] + row.usage[2],
    overrides,
    prices,
  );
  let cost = 0,
    pricedTokens = 0,
    unpricedTokens = 0;
  row.usage.forEach((tokens, i) => {
    const rate = resolved.rates[i];
    if (!isPriced(rate)) unpricedTokens += tokens;
    else {
      cost += (tokens * rate) / 1_000_000;
      pricedTokens += tokens;
    }
  });
  return { ...resolved, cost, pricedTokens, unpricedTokens, totalTokens: pricedTokens + unpricedTokens };
}
export type EstimateGroup = {
  key: string;
  sourceId: string;
  sourceLabel: string;
  model: string;
  client: string;
  date: string;
  cost: number;
  pricedTokens: number;
  unpricedTokens: number;
  totalTokens: number;
  calls: number;
  usage: number[];
  unpricedUsage: number[];
};
export function summarizeEstimate(rows: UsageRecord[], overrides: RateOverrides, prices?: ReferencePrices) {
  const models = new Map<string, EstimateGroup>(),
    daily = new Map<string, EstimateGroup>(),
    sources = new Map<string, EstimateGroup>();
  const total = {
    cost: 0,
    pricedTokens: 0,
    unpricedTokens: 0,
    totalTokens: 0,
    calls: 0,
    uncachedInputTokens: 0,
    cachedInputTokens: 0,
    cacheWriteTokens: 0,
    inputTokens: 0,
    outputTokens: 0,
  };
  for (const row of rows) {
    const priced = priceUsage(row, overrides, prices);
    total.cost += priced.cost;
    total.pricedTokens += priced.pricedTokens;
    total.unpricedTokens += priced.unpricedTokens;
    total.totalTokens += priced.totalTokens;
    total.calls++;
    total.uncachedInputTokens += row.usage[0];
    total.cachedInputTokens += row.usage[1];
    total.cacheWriteTokens += row.usage[2];
    total.inputTokens += row.usage[0] + row.usage[1] + row.usage[2];
    total.outputTokens += row.usage[3];
    for (const [map, key] of [
      [models, rateKey(row.sourceId, row.model)],
      [daily, row.date],
      [sources, row.sourceId],
    ] as const) {
      const group = map.get(key) ?? {
        key,
        sourceId: row.sourceId,
        sourceLabel: row.sourceLabel,
        model: row.model,
        client: row.client,
        date: row.date,
        cost: 0,
        pricedTokens: 0,
        unpricedTokens: 0,
        totalTokens: 0,
        calls: 0,
        usage: [0, 0, 0, 0],
        unpricedUsage: [0, 0, 0, 0],
      };
      if (row.date > group.date) group.date = row.date;
      group.cost += priced.cost;
      group.pricedTokens += priced.pricedTokens;
      group.unpricedTokens += priced.unpricedTokens;
      group.totalTokens += priced.totalTokens;
      group.calls++;
      row.usage.forEach((tokens, i) => {
        group.usage[i] += tokens;
        if (priced.unpricedTokens && !isPriced(priced.rates[i])) group.unpricedUsage[i] += tokens;
      });
      map.set(key, group);
    }
  }
  return {
    ...total,
    cacheHitRate: total.inputTokens ? total.cachedInputTokens / total.inputTokens : null,
    coverage: total.totalTokens ? total.pricedTokens / total.totalTokens : null,
    models: [...models.values()].sort((a, b) => b.cost - a.cost || b.totalTokens - a.totalTokens),
    daily: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
    sources: [...sources.values()],
  };
}

// Price each request before combining identical model IDs across sources.
// Applying one source's overrides to the combined usage would change the bill.
export function modelBreakdown(groups: EstimateGroup[]) {
  type Model = Pick<
    EstimateGroup,
    "model" | "date" | "totalTokens" | "pricedTokens" | "unpricedTokens" | "cost" | "calls"
  > & {
    sources: EstimateGroup[];
  };
  const models = new Map<string, Model>();
  for (const group of groups) {
    const item: Model = models.get(group.model) ?? {
      model: group.model,
      date: group.date,
      totalTokens: 0,
      pricedTokens: 0,
      unpricedTokens: 0,
      cost: 0,
      calls: 0,
      sources: [],
    };
    if (group.date > item.date) item.date = group.date;
    item.totalTokens += group.totalTokens;
    item.pricedTokens += group.pricedTokens;
    item.unpricedTokens += group.unpricedTokens;
    item.cost += group.cost;
    item.calls += group.calls;
    item.sources.push(group);
    models.set(group.model, item);
  }
  return [...models.values()].sort((a, b) => b.totalTokens - a.totalTokens || a.model.localeCompare(b.model));
}

// Looser matching is only for search. The displayed ID and rate key stay exact.
export const modelSearchKey = (value: string) => value.toLowerCase().replace(/[\s._\-/]+/g, "");
