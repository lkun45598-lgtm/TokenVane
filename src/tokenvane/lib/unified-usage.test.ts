import { describe, expect, it } from "vitest";
import dayjs from "dayjs";
import { formatPercent, usd } from "./formatters";
import {
  deduplicateUsage,
  priceUsage,
  selectEstimateRows,
  summarizeEstimate,
  modelBreakdown,
  modelSearchKey,
  type UsageRecord,
} from "./unified-usage";
import { parseRateFields, rateKey, referencePrice } from "./estimate-pricing";
const row: UsageRecord = {
  id: "response:one",
  sourceId: "server-2202",
  sourceLabel: "Server 2202",
  date: "2026-11-29",
  client: "api",
  model: "claude-sonnet-5-5",
  project: "/p",
  usage: [1_000_000, 2_000_000, 300_000, 500_000],
};
describe("unified token-value estimates", () => {
  it("distinguishes very small shares and prices from zero", () => {
    expect(formatPercent(1 / 1_000_000)).toBe("<0.1%");
    expect(formatPercent(0)).toBe("0%");
    expect(usd(0.0000002, 4)).toBe("<$0.0001");
    expect(usd(0, 4)).toBe("$0.0000");
  });
  it("keeps unknown model aliases unpriced without substring matching", () => {
    for (const name of [
      "Qwen3.5-9B",
      "codex-auto-review",
      "proxy/gpt-5.4",
      "claude-sonnet-5-5-thinking",
      "gpt-5.4-test",
      "__proto__",
    ]) {
      expect(referencePrice(name)).toBeUndefined();
      const priced = priceUsage({ ...row, model: name }, {});
      expect(priced.cost).toBe(0);
      expect(priced.unpricedTokens).toBe(3_800_000);
    }
  });
  it("prices disjoint input, reads and output and leaves unknown cache TTL unpriced", () => {
    const priced = priceUsage(row, {});
    expect(priced.cost).toBeCloseTo(7.2);
    expect(priced.pricedTokens).toBe(3_500_000);
    expect(priced.unpricedTokens).toBe(300_000);
    const unpriced = summarizeEstimate([row], {}).models[0].unpricedUsage;
    expect(unpriced).toEqual([0, 0, 300_000, 0]);
  });
  it("keeps missing rates separate from explicit zeroes across sources", () => {
    const custom = {
      [rateKey(row.sourceId, row.model)]: { rates: parseRateFields(["0", "", "", "1"]), note: "partial" },
    };
    const result = summarizeEstimate([row, { ...row, sourceId: "local" }], custom);
    const sources = modelBreakdown(result.models)[0].sources;
    expect(sources.find((s) => s.sourceId === row.sourceId)?.unpricedUsage).toEqual([
      0, 2_000_000, 300_000, 0,
    ]);
    expect(sources.flatMap((s) => s.unpricedUsage).reduce((sum, n) => sum + n, 0)).toEqual(
      result.unpricedTokens,
    );
  });
  it("uses four different rates and does not add reasoning output a second time", () => {
    const overrides = {
      [rateKey(row.sourceId, row.model)]: {
        rates: [2, 0.2, 2.5, 10] as [number, number, number, number],
        note: "5m",
      },
    };
    const priced = priceUsage(row, overrides);
    expect(priced.cost).toBeCloseTo(8.15);
    expect(priced.unpricedTokens).toBe(0);
    expect(priced.totalTokens).toBe(3_800_000);
  });
  it("applies long-context tiers to the complete per-record input including cache", () => {
    const priced = priceUsage({ ...row, model: "gpt-6.2-sol", usage: [50_000, 250_000, 0, 100_000] }, {});
    expect(priced.cost).toBeCloseTo(1.75);
    expect(
      priceUsage({ ...row, model: "claude-haiku-5-5", usage: [100_001, 0, 0, 1_000_000] }, {}).cost,
    ).toBeCloseTo(2.5500005);
  });
  it("preserves explicit free prices and unknown prices independently", () => {
    const overrides = {
      [rateKey(row.sourceId, row.model)]: {
        rates: parseRateFields(["0", "0", "", "0"]),
        note: "explicit free",
      },
    };
    const priced = priceUsage(row, overrides);
    expect(priced.cost).toBe(0);
    expect(priced.pricedTokens).toBe(3_500_000);
    expect(priced.unpricedTokens).toBe(300_000);
  });
  it("deduplicates stream copies and remote copies by response ID, taking component maxima", () => {
    const copy = {
      ...row,
      sourceId: "server-2201",
      sourceLabel: "Server 2201",
      usage: [1_000_000, 2_000_000, 300_000, 600_000] as UsageRecord["usage"],
    };
    const result = deduplicateUsage([row, copy, row]);
    expect(result.duplicates).toBe(2);
    expect(result.records).toHaveLength(1);
    expect(result.records[0].sourceId).toBe("server-2201");
    expect(result.records[0].usage[3]).toBe(600_000);
    expect(deduplicateUsage([copy, row]).records).toEqual(result.records);
  });
  it("deduplicates a migrated Codex record and gives ownership to local source", () => {
    const remote = { ...row, id: "codex:session:0:10,0,0,1", client: "codex" };
    const local = { ...remote, sourceId: "codex-local", sourceLabel: "Local" };
    expect(deduplicateUsage([remote, local]).records[0].sourceId).toBe("codex-local");
  });
  it("does not merge equal usage or source-scoped fallback identities across machines", () => {
    expect(deduplicateUsage([row, { ...row, id: "response:two" }]).records).toHaveLength(2);
    expect(
      deduplicateUsage([
        { ...row, id: "log:/p:1" },
        { ...row, id: "log:/p:1", sourceId: "server-2203" },
      ]).records,
    ).toHaveLength(2);
  });
  it("reports conflicting model IDs and invalid counters", () => {
    const result = deduplicateUsage([row, { ...row, model: "unknown" }, { ...row, usage: [-1, 0, 0, 0] }]);
    expect(result.records).toHaveLength(2);
    expect(result.conflicts).toBe(1);
    expect(result.invalid).toBe(1);
  });
  it("filters after global dedup so source subtotals reconcile", () => {
    const unique = deduplicateUsage([row, { ...row, sourceId: "server-2201" }]).records;
    const filter = { range: "all", source: "server-2202", client: "all", model: "all" };
    expect(selectEstimateRows(unique, filter, dayjs("2026-11-29"))).toHaveLength(0);
    expect(selectEstimateRows(unique, { ...filter, source: "server-2201" })).toHaveLength(1);
    expect(selectEstimateRows(unique, { ...filter, source: "all", client: "codex" })).toHaveLength(0);
    expect(
      selectEstimateRows(unique, { ...filter, source: "all", range: "custom:2026-11-01_2026-11-28" }),
    ).toHaveLength(0);
  });
  it("reconciles model, daily and source amounts and token coverage", () => {
    const rows = [
      row,
      { ...row, id: "response:two", date: "2026-11-28", sourceId: "server-2201", model: "Qwen3.5-9B" },
    ];
    const summary = summarizeEstimate(rows, {});
    for (const groups of [summary.models, summary.daily, summary.sources]) {
      expect(groups.reduce((sum, group) => sum + group.cost, 0)).toBeCloseTo(summary.cost);
      expect(groups.reduce((sum, group) => sum + group.totalTokens, 0)).toBe(summary.totalTokens);
    }
    expect(summary.coverage).toBeCloseTo(3_500_000 / 7_600_000);
    expect(summarizeEstimate([], {}).coverage).toBeNull();
  });
  it("scopes custom rates to one source and validates missing or invalid fields", () => {
    const overrides = {
      [rateKey(row.sourceId, row.model)]: { rates: parseRateFields(["1", "1", "1", "1"]), note: "custom" },
    };
    expect(priceUsage(row, overrides).cost).toBeCloseTo(3.8);
    expect(priceUsage({ ...row, sourceId: "server-2203" }, overrides).cost).toBeCloseTo(7.2);
    for (const value of ["-1", "Infinity", "NaN", "1000001"])
      expect(() => parseRateFields([value, "0", "0", "0"])).toThrow();
    expect(parseRateFields(["", "0", "2.5", "1"])).toEqual([null, 0, 2.5, 1]);
  });
  it("reconciles input, output and token-weighted cache hit rate after deduplication", () => {
    const records: UsageRecord[] = [
      { ...row, id: "response:cache-a", usage: [10, 70, 20, 5] },
      { ...row, id: "response:cache-a", sourceId: "codex-local", usage: [10, 70, 20, 5] },
      { ...row, id: "response:cache-b", usage: [900, 0, 0, 50] },
    ];
    const summary = summarizeEstimate(deduplicateUsage(records).records, {});
    expect(summary.inputTokens).toBe(1000);
    expect(summary.outputTokens).toBe(55);
    expect(summary.totalTokens).toBe(summary.inputTokens + summary.outputTokens);
    expect(summary.uncachedInputTokens + summary.cachedInputTokens + summary.cacheWriteTokens).toBe(
      summary.inputTokens,
    );
    expect(summary.cacheHitRate).toBeCloseTo(0.07);
    expect(summarizeEstimate([], {}).cacheHitRate).toBeNull();
    expect(summarizeEstimate([{ ...row, usage: [0, 0, 0, 10] }], {}).cacheHitRate).toBeNull();
  });
});

describe("model visibility", () => {
  it("ranks by tokens even without a price and reconciles source-level custom prices", () => {
    const local = { ...row, sourceId: "codex-local", model: "new-ID", date: "2026-12-10" };
    const rows = [
      row,
      local,
      { ...local, sourceId: "other", date: "2025-01-01" },
      { ...local, date: "2025-01-02" },
    ];
    const summary = summarizeEstimate(rows, {
      [rateKey("other", "new-ID")]: { rates: [0, 0, 0, 0], note: "free" },
    });
    const models = modelBreakdown(summary.models);
    expect(models.map((m) => m.model)).toEqual(["new-ID", row.model]);
    expect(models[0]).toMatchObject({
      date: "2026-12-10",
      calls: 3,
      cost: 0,
      totalTokens: 11_400_000,
      unpricedTokens: 7_600_000,
      pricedTokens: 3_800_000,
    });
    expect(models[0].sources).toHaveLength(2);
    expect(models.reduce((n, m) => n + m.totalTokens, 0)).toBe(summary.totalTokens);
    expect(models.reduce((n, m) => n + m.cost, 0)).toBeCloseTo(summary.cost);
  });
  it("preserves long-tail models and keeps fuzzy searching out of pricing", () => {
    const rows = Array.from({ length: 80 }, (_, i) => ({
      ...row,
      id: "response:" + i,
      model: "archive-" + i,
      usage: [0, 0, 0, i + 1] as UsageRecord["usage"],
    }));
    const models = modelBreakdown(summarizeEstimate(rows, {}).models);
    expect(models).toHaveLength(80);
    expect(models.at(-1)?.model).toBe("archive-0");
    expect(modelSearchKey("Claude Opus 5.6")).toBe(modelSearchKey("claude-opus-5-6"));
    expect(referencePrice("Claude Opus 5.6")).toBeUndefined();
    expect(deduplicateUsage([{ ...row, model: "  " }]).records[0].model).toBe("unknown");
  });
});
