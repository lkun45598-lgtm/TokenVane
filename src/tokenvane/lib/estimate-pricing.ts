// Text rates in USD per 1M tokens. Cache writes with unknown retention stay unpriced.
// This catalog is deliberately separate from legacy fuzzy LiteLLM pricing.
export type Rates = [number | null, number | null, number | null, number | null];
export type ReferencePrice = {
  provider: string;
  url: string;
  rates: Rates;
  writeShort?: number;
  writeLong?: number;
  longThreshold?: number;
  longRates?: Rates;
  source?: string;
  note?: string;
};
export type ReferencePrices = Record<string, ReferencePrice>;
export const PRICE_CHECKED_AT = "2026-12-26";
const openai = "https://developers.openai.com/api/docs/pricing";
const claude = "https://platform.claude.com/docs/en/about-claude/pricing";
const google = "https://ai.google.dev/gemini-api/docs/pricing";
const gpt = (
  input: number,
  cached: number,
  output: number,
  writes?: [number, number],
  tiered = false,
): ReferencePrice => ({
  provider: "OpenAI",
  url: openai,
  rates: [input, cached, null, output],
  writeShort: writes?.[0],
  writeLong: writes?.[1],
  ...(tiered
    ? { longThreshold: 272_000, longRates: [input * 2, cached * 2, null, output * 1.5] as Rates }
    : {}),
});
const anthropic = (input: number, cached: number, output: number): ReferencePrice => ({
  provider: "Anthropic",
  url: claude,
  rates: [input, cached, null, output],
  writeShort: input * 1.25,
  writeLong: input * 2,
});
const gemini = (input: number, cached: number, output: number): ReferencePrice => ({
  provider: "Google",
  url: google,
  rates: [input, cached, null, output],
});
const deepseek = (input: number, cached: number, output: number): ReferencePrice => ({
  provider: "DeepSeek",
  url: "https://api-docs.deepseek.com/quick_start/pricing/",
  rates: [input, cached, null, output],
  note: "Peak reference rates. Off-peak is 50% lower.",
});
export const REFERENCE_PRICES: ReferencePrices = {
  "gpt-6.3-astra": gpt(8, 0.4, 40, [10, 20], true),
  "gpt-6.2-astra": gpt(8, 0.4, 40, [10, 20], true),
  "gpt-6.2-sol": gpt(2, 0.1, 10, [2.5, 5], true),
  "gpt-6-astra": gpt(10, 1, 50, [12.5, 25], true),
  "gpt-6.1-sol": gpt(2, 0.1, 10, [2.5, 5], true),
  "gpt-6.1-terra": gpt(1, 0.05, 5, [1.25, 2.5], true),
  "gpt-6-luna": gpt(0.1, 0.01, 0.5, [0.125, 0.25], true),
  "gpt-6-sol": gpt(2, 0.2, 10, [2.5, 5], true),
  "gpt-5.6-sol": gpt(5, 0.5, 30, [6.25, 12.5], true),
  "gpt-5.6-terra": gpt(2, 0.2, 12, [2.5, 5], true),
  "gpt-5.6-luna": gpt(0.2, 0.02, 1.2, [0.25, 0.5], true),
  "gpt-5.5": gpt(5, 0.5, 30, undefined, true),
  "gpt-5.4": gpt(2.5, 0.25, 15, undefined, true),
  "gpt-5.4-mini": gpt(0.75, 0.075, 4.5),
  "gpt-5.4-nano": gpt(0.2, 0.02, 1.25),
  "gpt-5.1-codex-max": gpt(1.25, 0.125, 10),
  "gpt-5.1-codex-mini": gpt(0.25, 0.025, 2),
  "gpt-5.1": gpt(1.25, 0.125, 10),
  "gpt-5": gpt(1.25, 0.125, 10),
  "gpt-5-mini": gpt(0.25, 0.025, 2),
  "gpt-5-nano": gpt(0.05, 0.005, 0.4),
  "gpt-4.1": gpt(2, 0.5, 8),
  "gpt-4.1-mini": gpt(0.4, 0.1, 1.6),
  "gpt-4.1-nano": gpt(0.1, 0.025, 0.4),
  "gpt-4o": gpt(2.5, 1.25, 10),
  "gpt-4o-mini": gpt(0.15, 0.075, 0.6),
  o3: gpt(2, 0.5, 8),
  "o4-mini": gpt(1.1, 0.275, 4.4),
  "gpt-5.2": gpt(1.75, 0.175, 14),
  "gpt-5.3-codex": gpt(1.75, 0.175, 14),
  "gpt-5.2-codex": {
    ...gpt(1.75, 0.175, 14),
    url: "https://developers.openai.com/api/docs/models/gpt-5.2-codex",
  },
  "gpt-5.1-codex": {
    ...gpt(1.25, 0.125, 10),
    url: "https://developers.openai.com/api/docs/models/gpt-5.1-codex",
  },
  "gpt-5-codex": {
    ...gpt(1.25, 0.125, 10),
    url: "https://developers.openai.com/api/docs/models/gpt-5-codex",
  },
  "claude-sonnet-5-6": anthropic(2, 0.1, 10),
  "claude-opus-5-6": anthropic(4, 0.2, 20),
  "claude-opus-4-1-20250805": anthropic(15, 1.5, 75),
  "claude-opus-4-20250514": anthropic(15, 1.5, 75),
  "claude-sonnet-4-20250514": anthropic(3, 0.3, 15),
  "claude-sonnet-5-5": anthropic(2, 0.1, 10),
  "claude-sonnet-5": anthropic(2, 0.2, 10),
  "claude-opus-5-5": anthropic(4, 0.2, 20),
  "claude-opus-5": anthropic(5, 0.5, 25),
  "claude-fable-5-2": anthropic(8, 0.2, 40),
  "claude-fable-5-1": anthropic(10, 0.25, 50),
  "claude-fable-5": anthropic(10, 1, 50),
  "claude-opus-4-8": anthropic(5, 0.5, 25),
  "claude-opus-4-7": anthropic(5, 0.5, 25),
  "claude-opus-4-6": anthropic(5, 0.5, 25),
  "claude-opus-4-5": anthropic(5, 0.5, 25),
  "claude-opus-4-5-20251101": anthropic(5, 0.5, 25),
  "claude-sonnet-4-6": anthropic(3, 0.3, 15),
  "claude-sonnet-4-5": anthropic(3, 0.3, 15),
  "claude-sonnet-4-5-20250929": anthropic(3, 0.3, 15),
  "claude-haiku-4-5": anthropic(1, 0.1, 5),
  "claude-haiku-4-5-20251001": anthropic(1, 0.1, 5),
  "claude-haiku-5-5": {
    ...anthropic(0.1, 0.01, 0.5),
    longThreshold: 100_000,
    longRates: [0.5, 0.05, null, 2.5],
  },
  "gemini-4-carbon": gemini(4, 0.2, 20),
  "gemini-4-neon": gemini(3, 0.15, 15),
  "gemini-4-hydrogen": gemini(1.5, 0.075, 7.5),
  "gemini-3.5-flash-lite": gemini(0.3, 0.03, 2.5),
  "gemini-3.1-flash-lite": gemini(0.25, 0.025, 1.5),
  "gemini-3-flash-preview": gemini(0.5, 0.05, 3),
  "gemini-3.1-pro-preview": {
    provider: "Google",
    url: google,
    rates: [2, 0.2, null, 12],
    longThreshold: 200_000,
    longRates: [4, 0.4, null, 18],
  },
  "deepseek-flash": deepseek(0.3, 0.006, 1.2),
  "deepseek-v4-flash": deepseek(0.3, 0.006, 1.2),
  "deepseek-v4-flash-vision-exp": deepseek(0.3, 0.006, 1.2),
  "deepseek-v4-pro": deepseek(1.32, 0.044, 3.96),
};

// Only published snapshot IDs. A new suffix is never treated as the same model.
for (const [model, date] of Object.entries({
  "gpt-5.4-nano": "2026-03-17",
  "gpt-5.1": "2025-11-13",
  "gpt-5": "2025-08-07",
  "gpt-5-mini": "2025-08-07",
  "gpt-5-nano": "2025-08-07",
  "gpt-4.1": "2025-04-14",
  "gpt-4.1-mini": "2025-04-14",
  "gpt-4.1-nano": "2025-04-14",
  "gpt-4o-mini": "2024-07-18",
  o3: "2025-04-16",
  "o4-mini": "2025-04-16",
})) {
  REFERENCE_PRICES[model + "-" + date] = REFERENCE_PRICES[model];
}

export type RateOverride = { rates: Rates; note: string };
export type RateOverrides = Record<string, RateOverride>;
export const rateKey = (source: string, model: string) => JSON.stringify([source, model]);
export function referencePrice(
  model: string,
  prices: ReferencePrices = REFERENCE_PRICES,
): ReferencePrice | undefined {
  // No substring, date-suffix or proxy-name guessing.
  return Object.hasOwn(prices, model) ? prices[model] : undefined;
}
export function resolveRates(
  source: string,
  model: string,
  input: number,
  overrides: RateOverrides,
  prices: ReferencePrices = REFERENCE_PRICES,
) {
  const custom = overrides[rateKey(source, model)];
  if (custom)
    return { rates: custom.rates, basis: "manual" as const, note: custom.note, reference: undefined };
  const reference = referencePrice(model, prices);
  return {
    rates: ratesForInput({ reference, rates: reference?.rates ?? [null, null, null, null] }, input),
    basis: reference ? ("reference" as const) : ("unknown" as const),
    note: reference?.note ?? "",
    reference,
  };
}
export function ratesForInput(
  plan: { reference?: ReferencePrice; rates: Rates },
  input: number,
): Rates {
  const ref = plan.reference;
  return ref?.longThreshold !== undefined && input > ref.longThreshold
    ? ref.longRates ?? [null, null, null, null]
    : plan.rates;
}

export function parseRateFields(values: string[]): Rates {
  if (values.length !== 4) throw new Error("需要四项单价");
  return values.map((value) => {
    if (!value.trim()) return null;
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || number > 1_000_000)
      throw new Error("单价必须为空或 0–1000000 之间的数值");
    return number;
  }) as Rates;
}
