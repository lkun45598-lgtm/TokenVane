import { describe, expect, it } from "vitest";
import type { ModelsDevResponse } from "@/lib/modelsDev";
import { BUILTIN_PRICE_CATALOG, readPriceCatalog, updatePriceCatalog } from "./estimate-price-catalog";
import { REFERENCE_PRICES, rateKey } from "./estimate-pricing";
import { priceUsage, summarizeEstimate, type UsageRecord } from "./unified-usage";
import { dailyActivity } from "./daily-activity";
import { groupWorkspaceRows, workspaceTimeline } from "./usage-workspace";

const row: UsageRecord = {
  id: "response:pricing",
  sourceId: "codex-local",
  sourceLabel: "Local",
  date: "2026-12-14",
  client: "codex",
  model: "gpt-6.3-astra",
  project: "/test",
  usage: [100_000, 50_000, 0, 10_000],
};
const model = (cost: object) => ({ modalities: { output: ["text"] }, cost });
describe("reference price updates", () => {
  it("reprices observed Astra, Opus, dated Claude and DeepSeek records without inventing proxy or local model prices", () => {
    expect(priceUsage(row, {}).cost).toBeCloseTo(1.22);
    expect(priceUsage({ ...row, model: "claude-opus-5" }, {}).cost).toBeCloseTo(0.775);
    expect(priceUsage({ ...row, model: "claude-opus-4-5-20251101" }, {}).cost).toBeCloseTo(0.775);
    expect(priceUsage({ ...row, model: "claude-sonnet-4-5-20250929" }, {}).cost).toBeCloseTo(0.465);
    expect(priceUsage({ ...row, model: "deepseek-flash" }, {}).cost).toBeCloseTo(0.0423);
    for (const name of [
      "codex-auto-review",
      "Qwen3.5-9B",
      "Qwen3.6-35B-A3B",
      "claude-opus-4-6-thinking",
      "anthropic/claude-haiku-5.5",
      "unknown",
    ]) {
      expect(priceUsage({ ...row, model: name }, {}).unpricedTokens).toBe(160_000);
    }
  });
  it("imports exact first-party text IDs, preserves unknown cache TTL and applies explicit context tiers", () => {
    const data: ModelsDevResponse = {
      openai: {
        models: {
          "gpt-6.3-astra": model({
            input: 8,
            output: 40,
            cache_read: 0.4,
            cache_write: 10,
            tiers: [{ input: 16, output: 60, cache_read: 0.8, tier: { type: "context", size: 272_000 } }],
          }),
        },
      },
      anthropic: { models: { "claude-new-official": model({ input: 2, output: 10 }) } },
      openrouter: { models: { "gpt-pretend": model({ input: 0, output: 0 }) } },
    };
    const next = updatePriceCatalog(data, BUILTIN_PRICE_CATALOG);
    expect(priceUsage({ ...row, usage: [300_000, 0, 0, 1_000_000] }, {}, next.prices).cost).toBeCloseTo(64.8);
    const writes = priceUsage({ ...row, usage: [0, 0, 100, 0] }, {}, next.prices);
    expect(writes.unpricedTokens).toBe(100);
    expect(next.prices["claude-new-official"].rates).toEqual([2, null, null, 10]);
    expect(next.prices["gpt-pretend"]).toBeUndefined();
    expect(next.prices["deepseek-flash"]).toEqual(REFERENCE_PRICES["deepseek-flash"]);
  });
  it("keeps manual rates and all views consistent after updating a historical model price", () => {
    const next = updatePriceCatalog(
      {
        openai: {
          models: {
            "gpt-6.3-astra": model({
              input: 1,
              output: 2,
              cache_read: 0.1,
              tiers: [{ input: 2, output: 3, cache_read: 0.2, tier: { type: "context", size: 272_000 } }],
            }),
          },
        },
      },
      BUILTIN_PRICE_CATALOG,
    );
    expect(summarizeEstimate([row], {}, next.prices).cost).toBeCloseTo(0.125);
    expect(groupWorkspaceRows([row], "project", {}, next.prices)[0].cost).toBeCloseTo(0.125);
    expect(workspaceTimeline([row], {}, undefined, next.prices).points[0].cost).toBeCloseTo(0.125);
    expect(dailyActivity([row], {}, 2026, "2026-12-15", next.prices).cost).toBeCloseTo(0.125);
    const manual = {
      [rateKey(row.sourceId, row.model)]: {
        rates: [10, 10, 10, 10] as [number, number, number, number],
        note: "provider rate",
      },
    };
    expect(priceUsage(row, manual, next.prices).cost).toBeCloseTo(1.6);
    expect(summarizeEstimate([row], {}, next.prices).totalTokens).toBe(160_000);
    expect(readPriceCatalog(JSON.stringify(next))).toEqual(next);
  });
  it("retains previous prices when feeds fail, contain invalid prices or omit required tiers", () => {
    const before = JSON.stringify(BUILTIN_PRICE_CATALOG);
    const invalidFeeds: ModelsDevResponse[] = [
      {},
      { openai: { models: { "gpt-6.3-astra": model({ input: -1, output: 0 }) } } },
      { openai: { models: { "gpt-6.3-astra": model({ input: 1, output: 2 }) } } },
    ];
    for (const data of invalidFeeds) {
      expect(() => updatePriceCatalog(data, BUILTIN_PRICE_CATALOG)).toThrow();
    }
    expect(JSON.stringify(BUILTIN_PRICE_CATALOG)).toBe(before);
    for (const raw of [
      "invalid",
      '{"updatedAt":"2026-12-15","prices":{"x":{"rates":[-1,0,0,0]}}}',
      '{"updatedAt":"2026-12-15","prices":{"__proto__":{}}}',
    ]) {
      expect(readPriceCatalog(raw)).toBe(BUILTIN_PRICE_CATALOG);
    }
    const stale = readPriceCatalog(
      JSON.stringify({
        updatedAt: "2026-11-29",
        prices: { "gpt-6.3-astra": { ...REFERENCE_PRICES["gpt-6.3-astra"], rates: [0, 0, 0, 0] } },
      }),
    );
    expect(stale.prices["gpt-6.3-astra"]).toEqual(REFERENCE_PRICES["gpt-6.3-astra"]);
  });
});

describe("current and archived model prices", () => {
  it("round-trips large thresholds and rejects ambiguous changes to known tiers", () => {
    const entry = (size: number) =>
      model({
        input: 1,
        output: 2,
        cache_read: 0.1,
        tiers: [{ input: 2, output: 3, cache_read: 0.2, tier: { type: "context", size } }],
      });
    const catalog = updatePriceCatalog(
      { google: { models: { "gemini-test": entry(2_000_000) } } },
      BUILTIN_PRICE_CATALOG,
    );
    expect(readPriceCatalog(JSON.stringify(catalog))).toEqual(catalog);
    for (const size of [0, -1, 1.2, 250_000]) {
      expect(() =>
        updatePriceCatalog({ google: { models: { "gemini-test": entry(size) } } }, catalog),
      ).toThrow();
    }
  });
  it("includes published IDs without inferring other dated versions", () => {
    expect(REFERENCE_PRICES["claude-sonnet-5-6"].rates).toEqual([2, 0.1, null, 10]);
    expect(REFERENCE_PRICES["claude-opus-5-6"].rates).toEqual([4, 0.2, null, 20]);
    expect(REFERENCE_PRICES["gpt-4.1-mini-2025-04-14"].rates).toEqual([0.4, 0.1, null, 1.6]);
    expect(REFERENCE_PRICES["gpt-4.1-mini-2025-04-15"]).toBeUndefined();
    expect(REFERENCE_PRICES["gemini-4-neon"].rates).toEqual([3, 0.15, null, 15]);
    expect(REFERENCE_PRICES["deepseek-v4-pro"].rates).toEqual([1.32, 0.044, null, 3.96]);
  });
  it("accepts native text families and excludes reseller entries, weights and embeddings", () => {
    const entry = model({ input: 1, output: 2 });
    const { prices } = updatePriceCatalog(
      {
        minimax: { models: { "MiniMax-M4": entry, "DeepSeek-Flash": entry } },
        moonshotai: { models: { "kimi-k3": entry } },
        xai: { models: { "grok-4.6": entry } },
        zai: { models: { "glm-5.4": entry } },
        alibaba: { models: { "qwen3.7-plus": entry, "qwen3.6-35b-a3b": entry } },
        google: { models: { "gemini-embedding-001": entry } },
      },
      BUILTIN_PRICE_CATALOG,
    );
    for (const id of ["MiniMax-M4", "kimi-k3", "grok-4.6", "glm-5.4", "qwen3.7-plus"])
      expect(prices[id].rates).toEqual([1, null, null, 2]);
    for (const id of ["DeepSeek-Flash", "qwen3.6-35b-a3b", "gemini-embedding-001"])
      expect(prices[id]).toBeUndefined();
  });
});
