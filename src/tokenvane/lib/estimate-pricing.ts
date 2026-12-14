// Public reference catalog updated 2026-12-15, USD / 1M tokens.
// This catalog is deliberately separate from legacy fuzzy LiteLLM pricing.
export type Rates = [number | null, number | null, number | null, number | null];
export type ReferencePrice = {
  provider: string; url: string; rates: Rates;
  writeShort?: number; writeLong?: number;
  longThreshold?: number; longRates?: Rates;
  source?: string; note?: string;
};
export type ReferencePrices = Record<string, ReferencePrice>;
export const PRICE_CHECKED_AT = "2026-12-15";
const openai = "https://developers.openai.com/api/docs/pricing";
const claude = "https://platform.claude.com/docs/en/about-claude/pricing";
const google = "https://ai.google.dev/gemini-api/docs/pricing";
const gpt = (input: number, cached: number, output: number, writes?: [number, number], tiered = false): ReferencePrice => ({
  provider: "OpenAI", url: openai, rates: [input, cached, null, output],
  writeShort: writes?.[0], writeLong: writes?.[1],
  ...(tiered ? { longThreshold: 272_000, longRates: [input * 2, cached * 2, null, output * 1.5] as Rates } : {}),
});
const anthropic = (input: number, cached: number, output: number): ReferencePrice => ({
  provider: "Anthropic", url: claude, rates: [input, cached, null, output], writeShort: input * 1.25, writeLong: input * 2,
});
export const REFERENCE_PRICES: ReferencePrices = {
  "gpt-6.3-astra": gpt(8, .4, 40, [10, 20], true),
  "gpt-6.2-astra": gpt(8, .4, 40, [10, 20], true),
  "gpt-6.2-sol": gpt(2, .1, 10, [2.5, 5], true),
  "gpt-6-astra": gpt(10, 1, 50, [12.5, 25], true),
  "gpt-6.1-sol": gpt(2, .1, 10, [2.5, 5], true),
  "gpt-6.1-terra": gpt(1, .05, 5, [1.25, 2.5], true),
  "gpt-6-luna": gpt(.1, .01, .5, [.125, .25], true),
  "gpt-6-sol": gpt(2, .2, 10, [2.5, 5], true),
  "gpt-5.6-sol": gpt(5, .5, 30, [6.25, 12.5], true),
  "gpt-5.6-terra": gpt(2, .2, 12, [2.5, 5], true),
  "gpt-5.6-luna": gpt(.2, .02, 1.2, [.25, .5], true),
  "gpt-5.5": gpt(5, .5, 30, undefined, true),
  "gpt-5.4": gpt(2.5, .25, 15, undefined, true),
  "gpt-5.4-mini": gpt(.75, .075, 4.5),
  "gpt-5.2": gpt(1.75, .175, 14),
  "gpt-5.3-codex": gpt(1.75, .175, 14),
  "gpt-5.2-codex": { ...gpt(1.75, .175, 14), url: "https://developers.openai.com/api/docs/models/gpt-5.2-codex" },
  "gpt-5.1-codex": { ...gpt(1.25, .125, 10), url: "https://developers.openai.com/api/docs/models/gpt-5.1-codex" },
  "gpt-5-codex": { ...gpt(1.25, .125, 10), url: "https://developers.openai.com/api/docs/models/gpt-5-codex" },
  "claude-sonnet-5-5": anthropic(2, .1, 10),
  "claude-sonnet-5": anthropic(2, .2, 10),
  "claude-opus-5-5": anthropic(4, .2, 20),
  "claude-opus-5": anthropic(5, .5, 25),
  "claude-fable-5-2": anthropic(8, .2, 40),
  "claude-fable-5-1": anthropic(10, .25, 50),
  "claude-fable-5": anthropic(10, 1, 50),
  "claude-opus-4-8": anthropic(5, .5, 25),
  "claude-opus-4-7": anthropic(5, .5, 25),
  "claude-opus-4-6": anthropic(5, .5, 25),
  "claude-opus-4-5": anthropic(5, .5, 25),
  "claude-opus-4-5-20251101": anthropic(5, .5, 25),
  "claude-sonnet-4-6": anthropic(3, .3, 15),
  "claude-sonnet-4-5": anthropic(3, .3, 15),
  "claude-sonnet-4-5-20250929": anthropic(3, .3, 15),
  "claude-haiku-4-5": anthropic(1, .1, 5),
  "claude-haiku-4-5-20251001": anthropic(1, .1, 5),
  "claude-haiku-5-5": { ...anthropic(.1, .01, .5), longThreshold: 100_000, longRates: [.5, .05, null, 2.5] },
  "gemini-3.1-pro-preview": { provider: "Google", url: google, rates: [2, .2, null, 12], longThreshold: 200_000, longRates: [4, .4, null, 18] },
  "deepseek-flash": { provider: "DeepSeek", url: "https://api-docs.deepseek.com/quick_start/pricing/", rates: [.3, .006, null, 1.2], note: "Peak reference rates; off-peak is 50% lower. Historical estimates use this reference, not an invoice." },
  "deepseek-v4-flash": { provider: "DeepSeek", url: "https://api-docs.deepseek.com/quick_start/pricing/", rates: [.3, .006, null, 1.2], note: "Legacy API alias, current peak reference rates; off-peak is 50% lower." },
  "deepseek-v4-flash-vision-exp": { provider: "DeepSeek", url: "https://api-docs.deepseek.com/quick_start/pricing/", rates: [.3, .006, null, 1.2], note: "Legacy API alias, current peak reference rates; off-peak is 50% lower." },
};

export type RateOverride = { rates: Rates; note: string };
export type RateOverrides = Record<string, RateOverride>;
export const rateKey = (source: string, model: string) => JSON.stringify([source, model]);
export function referencePrice(model: string, prices: ReferencePrices = REFERENCE_PRICES): ReferencePrice | undefined {
  // No substring, date-suffix or proxy-name guessing.
  return Object.hasOwn(prices, model) ? prices[model] : undefined;
}
export function resolveRates(source: string, model: string, input: number, overrides: RateOverrides, prices: ReferencePrices = REFERENCE_PRICES) {
  const custom = overrides[rateKey(source, model)];
  if (custom) return { rates: custom.rates, basis: "manual" as const, note: custom.note, reference: undefined };
  const reference = referencePrice(model, prices);
  const rates = reference && reference.longThreshold !== undefined && input > reference.longThreshold ? reference.longRates! : reference?.rates;
  return { rates: rates ?? [null, null, null, null] as Rates, basis: reference ? "reference" as const : "unknown" as const, note: reference?.note ?? "", reference };
}
export function parseRateFields(values: string[]): Rates {
  if (values.length !== 4) throw new Error("需要四项单价");
  return values.map(value => {
    if (!value.trim()) return null;
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || number > 1_000_000) throw new Error("单价必须为空或 0–1000000 之间的数值");
    return number;
  }) as Rates;
}
