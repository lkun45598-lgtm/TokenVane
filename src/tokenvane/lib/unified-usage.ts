import { invoke } from "@tauri-apps/api/core";
import dayjs from "dayjs";
import { validDate, validTimestamp } from "./workspace-time";
import { rateKey, ratesForInput, resolveRates, type Rates, type RateOverrides, type ReferencePrices } from "./estimate-pricing";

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

// The raw snapshot is also used by per-source diagnostics. Copy only when
// merging a duplicate, and never modify records owned by that snapshot.
export function deduplicateUsage(records: UsageRecord[]) {
  const unique = new Map<string, UsageRecord>();
  const dates = new Map<string, boolean>();
  let duplicates = 0, invalid = 0, conflicts = 0;
  for (const raw of records) {
    if (!dates.has(raw.date)) dates.set(raw.date, validDate(raw.date));
    if (!dates.get(raw.date) || !Array.isArray(raw.usage) || raw.usage.length !== 4 ||
        raw.usage.some((value) => !Number.isSafeInteger(value) || value < 0)) {
      invalid++;
      continue;
    }
    const row = raw.model?.trim() ? raw : { ...raw, model: "unknown" };
    // Only explicit response and cumulative session IDs are global.
    const global = row.id.startsWith("response:") || row.id.startsWith("codex:");
    let key = global ? row.id : JSON.stringify([row.sourceId, row.id]);
    let previous = unique.get(key);
    if (previous && previous.model !== row.model) {
      key = "model:" + JSON.stringify([key, row.model]);
      previous = unique.get(key);
      if (!previous) conflicts++;
    }
    if (!previous) {
      unique.set(key, row);
      continue;
    }
    duplicates++;
    const earlier = validTimestamp(row) && (!validTimestamp(previous) || row.timestamp < previous.timestamp);
    const owner = priority(row) < priority(previous) ? row : previous;
    unique.set(key, {
      ...owner,
      date: row.date < previous.date ? row.date : previous.date,
      timestamp: earlier ? row.timestamp : previous.timestamp,
      usage: previous.usage.map((v, i) => Math.max(v, row.usage[i])) as UsageRecord["usage"],
    });
  }
  return { records: [...unique.values()], duplicates, invalid, conflicts };
}

const priority = (row: UsageRecord) =>
  `${row.sourceId.endsWith("-local") ? "0" : "1"}:${row.sourceId}:${row.client === "claude-code" ? "0" : "1"}`;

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
  return { ...resolved, ...charge(row.usage, resolved.rates) };
}

function charge(usage: UsageRecord["usage"], rates: Rates) {
  let cost = 0, pricedTokens = 0, unpricedTokens = 0;
  for (let i = 0; i < 4; i++) {
    const rate = rates[i];
    if (!isPriced(rate)) unpricedTokens += usage[i];
    else {
      cost += (usage[i] * rate) / 1_000_000;
      pricedTokens += usage[i];
    }
  }
  return { cost, pricedTokens, unpricedTokens, totalTokens: pricedTokens + unpricedTokens };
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
function newGroup(key: string, row: UsageRecord): EstimateGroup {
  return {
    key, sourceId: row.sourceId, sourceLabel: row.sourceLabel, model: row.model,
    client: row.client, date: row.date, cost: 0, pricedTokens: 0, unpricedTokens: 0,
    totalTokens: 0, calls: 0, usage: [0, 0, 0, 0], unpricedUsage: [0, 0, 0, 0],
  };
}

export type Charge = ReturnType<typeof charge>;
function add(group: EstimateGroup, row: UsageRecord, price: Charge, rates: Rates) {
  if (row.date > group.date) group.date = row.date;
  group.cost += price.cost;
  group.pricedTokens += price.pricedTokens;
  group.unpricedTokens += price.unpricedTokens;
  group.totalTokens += price.totalTokens;
  group.calls++;
  for (let i = 0; i < 4; i++) {
    group.usage[i] += row.usage[i];
    if (price.unpricedTokens && !isPriced(rates[i])) group.unpricedUsage[i] += row.usage[i];
  }
}

export function summarizeEstimate(
  rows: UsageRecord[],
  overrides: RateOverrides,
  prices?: ReferencePrices,
  collect?: (row: UsageRecord, price: Charge) => void,
) {
  const models: EstimateGroup[] = [];
  const daily = new Map<string, EstimateGroup>();
  const sources = new Map<string, EstimateGroup>();
  type Entry = { group: EstimateGroup; base: ReturnType<typeof resolveRates> };
  const catalog = new Map<string, Map<string, Entry>>();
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
    let source = sources.get(row.sourceId);
    if (!source) {
      sources.set(row.sourceId, source = newGroup(row.sourceId, row));
      catalog.set(row.sourceId, new Map());
    }
    const byModel = catalog.get(row.sourceId)!;
    let entry = byModel.get(row.model);
    if (!entry) {
      const group = newGroup(rateKey(row.sourceId, row.model), row);
      entry = { group, base: resolveRates(row.sourceId, row.model, 0, overrides, prices) };
      byModel.set(row.model, entry);
      models.push(group);
    }
    let day = daily.get(row.date);
    if (!day) daily.set(row.date, day = newGroup(row.date, row));

    // Resolve the source's tariff once, but select the tier per request.
    const input = row.usage[0] + row.usage[1] + row.usage[2];
    const rates = ratesForInput(entry.base, input);
    const priced = charge(row.usage, rates);
    add(entry.group, row, priced, rates);
    add(source, row, priced, rates);
    add(day, row, priced, rates);
    collect?.(row, priced);
    total.cost += priced.cost;
    total.pricedTokens += priced.pricedTokens;
    total.unpricedTokens += priced.unpricedTokens;
    total.totalTokens += priced.totalTokens;
    total.calls++;
    total.uncachedInputTokens += row.usage[0];
    total.cachedInputTokens += row.usage[1];
    total.cacheWriteTokens += row.usage[2];
    total.inputTokens += input;
    total.outputTokens += row.usage[3];
  }
  return {
    ...total,
    cacheHitRate: total.inputTokens ? total.cachedInputTokens / total.inputTokens : null,
    coverage: total.totalTokens ? total.pricedTokens / total.totalTokens : null,
    models: models.sort((a, b) => b.cost - a.cost || b.totalTokens - a.totalTokens),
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
