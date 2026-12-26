import type { ModelsDevResponse } from "@/lib/modelsDev";
import {
  PRICE_CHECKED_AT,
  REFERENCE_PRICES,
  type Rates,
  type ReferencePrice,
  type ReferencePrices,
} from "./estimate-pricing";

export const PRICE_CATALOG_KEY = "tokenvane-reference-prices-v1";
export type PriceCatalog = { builtinRevision: string; updatedAt: string; prices: ReferencePrices };
export const BUILTIN_PRICE_CATALOG: PriceCatalog = {
  builtinRevision: PRICE_CHECKED_AT,
  updatedAt: PRICE_CHECKED_AT,
  prices: REFERENCE_PRICES,
};
// Import only native text families. Aggregator routes and bare model weights
// can point at different deployments and must not acquire someone else's price.
const providers = {
  openai: {
    name: "OpenAI",
    url: "https://developers.openai.com/api/docs/pricing",
    prefix: /^(gpt-|o[134](?:-|$))/,
  },
  anthropic: {
    name: "Anthropic",
    url: "https://platform.claude.com/docs/en/about-claude/pricing",
    prefix: /^claude-/,
  },
  google: {
    name: "Google",
    url: "https://ai.google.dev/gemini-api/docs/pricing",
    prefix: /^gemini-(?!embedding)/,
  },
  xai: { name: "xAI", url: "https://docs.x.ai/docs/models", prefix: /^grok-/ },
  moonshotai: { name: "Moonshot AI", url: "https://platform.kimi.ai/docs/api/chat", prefix: /^kimi-/ },
  minimax: {
    name: "MiniMax",
    url: "https://platform.minimax.io/docs/guides/quickstart",
    prefix: /^MiniMax-M/,
  },
  zai: { name: "Z.ai", url: "https://docs.z.ai/guides/overview/pricing", prefix: /^glm-/ },
  alibaba: {
    name: "Alibaba Cloud",
    url: "https://www.alibabacloud.com/help/en/model-studio/models",
    prefix: /^qwen[\d.]*(?:-coder)?-(?:plus|flash|max|turbo)$/,
  },
};
const rate = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1_000_000 ? value : null;
const threshold = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const rates = (value: unknown): value is Rates =>
  Array.isArray(value) && value.length === 4 && value.every((item) => item === null || rate(item) !== null);

// Cache is untrusted. A corrupt or old cache must not erase the bundled fixes.
export function readPriceCatalog(raw: string | null): PriceCatalog {
  if (!raw) return BUILTIN_PRICE_CATALOG;
  try {
    const catalog: unknown = JSON.parse(raw);
    if (
      !object(catalog) ||
      typeof catalog.updatedAt !== "string" ||
      !Number.isFinite(Date.parse(catalog.updatedAt)) ||
      !object(catalog.prices)
    )
      return BUILTIN_PRICE_CATALOG;
    for (const [id, price] of Object.entries(catalog.prices)) {
      if (
        id === "__proto__" ||
        !object(price) ||
        !rates(price.rates) ||
        typeof price.provider !== "string" ||
        typeof price.url !== "string" ||
        !price.url.startsWith("https://")
      )
        return BUILTIN_PRICE_CATALOG;
      if ([price.source, price.note].some((value) => value !== undefined && typeof value !== "string"))
        return BUILTIN_PRICE_CATALOG;
      if (price.longThreshold !== undefined && (!threshold(price.longThreshold) || !rates(price.longRates)))
        return BUILTIN_PRICE_CATALOG;
      if ([price.writeShort, price.writeLong].some((value) => value !== undefined && rate(value) === null))
        return BUILTIN_PRICE_CATALOG;
    }
    const cached = catalog.prices as ReferencePrices;
    const current = catalog.builtinRevision === PRICE_CHECKED_AT;
    return {
      builtinRevision: PRICE_CHECKED_AT,
      updatedAt: current ? catalog.updatedAt : PRICE_CHECKED_AT,
      prices: current ? { ...REFERENCE_PRICES, ...cached } : { ...cached, ...REFERENCE_PRICES },
    };
  } catch {
    return BUILTIN_PRICE_CATALOG;
  }
}

// Only exact IDs listed under first-party providers are imported. Never normalize
// namespaces, thinking suffixes or reseller prices. Unknown cache TTL stays null.
export function updatePriceCatalog(
  data: ModelsDevResponse,
  previous: PriceCatalog,
  updatedAt = new Date().toISOString(),
): PriceCatalog {
  const prices = { ...previous.prices };
  let imported = 0;
  for (const [providerId, provider] of Object.entries(providers)) {
    for (const [id, model] of Object.entries(data?.[providerId]?.models ?? {})) {
      if (
        !provider.prefix.test(id) ||
        !/^[A-Za-z0-9.-]+$/.test(id) ||
        !model ||
        (model.id && model.id !== id)
      )
        continue;
      if (
        !Array.isArray(model.modalities?.output) ||
        model.modalities.output.length !== 1 ||
        model.modalities.output[0] !== "text"
      )
        continue;
      const cost: unknown = model.cost;
      if (!object(cost) || rate(cost.input) === null || rate(cost.output) === null) continue;
      const price: ReferencePrice = {
        provider: provider.name,
        url: provider.url,
        rates: [rate(cost.input), rate(cost.cache_read), null, rate(cost.output)],
        source: "models.dev",
      };
      if (cost.tiers !== undefined && !Array.isArray(cost.tiers)) continue;
      if (Array.isArray(cost.tiers) && cost.tiers.length) {
        if (cost.tiers.length !== 1) continue;
        const tier: unknown = cost.tiers[0];
        if (
          !object(tier) ||
          !object(tier.tier) ||
          tier.tier.type !== "context" ||
          !threshold(tier.tier.size) ||
          rate(tier.input) === null ||
          rate(tier.output) === null
        )
          continue;
        price.longThreshold = tier.tier.size;
        price.longRates = [rate(tier.input), rate(tier.cache_read), null, rate(tier.output)];
      } else if (object(cost.context_over_200k)) {
        // Older schema cannot distinguish 200k, 272k and other thresholds.
        continue;
      }
      // Keep bundled TTL-specific helpers only while their base rates agree.
      const builtin = REFERENCE_PRICES[id];
      const prior = previous.prices[id];
      if (prior?.longThreshold !== undefined && price.longThreshold !== prior.longThreshold) continue;
      if (prior?.rates[1] != null && price.rates[1] === null) continue;
      if (prior?.longRates?.[1] != null && price.longRates?.[1] == null) continue;
      if (builtin && builtin.rates.every((value, index) => value === price.rates[index])) {
        price.writeShort = builtin.writeShort;
        price.writeLong = builtin.writeLong;
      }
      prices[id] = price;
      imported++;
    }
  }
  if (!imported)
    throw new Error(
      "价格源没有可用的原厂文本模型价格，已保留原价格表 / No usable first-party text prices; existing prices retained",
    );
  return { builtinRevision: PRICE_CHECKED_AT, updatedAt, prices };
}
