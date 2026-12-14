import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import { priceUsage, type UsageRecord } from "./unified-usage";
import type { RateOverrides, ReferencePrices } from "./estimate-pricing";

dayjs.extend(utc);
export type ActivityDay = {
  date: string;
  tokens: number;
  cost: number;
  unpricedTokens: number;
  records: number;
  future: boolean;
};
const calendar = (date: string) => dayjs.utc(date);
const validDate = (date: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  calendar(date).isValid() &&
  calendar(date).format("YYYY-MM-DD") === date;

/** Input is already deduplicated and filtered by the workspace scope, before date filtering. */
export function dailyActivity(
  rows: UsageRecord[],
  overrides: RateOverrides,
  year: number,
  today: string,
  prices?: ReferencePrices,
) {
  const buckets = new Map<string, ActivityDay>();
  const dateValidity = new Map<string, boolean>();
  for (const row of rows) {
    if (!dateValidity.has(row.date))
      dateValidity.set(row.date, validDate(row.date));
    if (!dateValidity.get(row.date) || row.date > today) continue;
    const day = buckets.get(row.date) ?? {
      date: row.date,
      tokens: 0,
      cost: 0,
      unpricedTokens: 0,
      records: 0,
      future: false,
    };
    const priced = priceUsage(row, overrides, prices);
    day.tokens += priced.totalTokens;
    day.cost += priced.cost;
    day.unpricedTokens += priced.unpricedTokens;
    day.records++;
    buckets.set(day.date, day);
  }
  const start = calendar(`${year}-01-01`),
    end = start.endOf("year");
  const days: ActivityDay[] = [];
  let totalTokens = 0,
    cost = 0,
    unpricedTokens = 0,
    records = 0,
    activeDays = 0,
    longestStreak = 0,
    streak = 0;
  let peak: ActivityDay | null = null;
  for (
    let cursor = start;
    !cursor.isAfter(end);
    cursor = cursor.add(1, "day")
  ) {
    const date = cursor.format("YYYY-MM-DD");
    const day = buckets.get(date) ?? {
      date,
      tokens: 0,
      cost: 0,
      unpricedTokens: 0,
      records: 0,
      future: date > today,
    };
    days.push(day);
    totalTokens += day.tokens;
    cost += day.cost;
    unpricedTokens += day.unpricedTokens;
    records += day.records;
    if (day.tokens > 0) {
      activeDays++;
      streak++;
      longestStreak = Math.max(longestStreak, streak);
      if (!peak || day.tokens > peak.tokens) peak = day;
    } else streak = 0;
  }
  // A day that has just started does not break yesterday's streak. This can cross New Year.
  let currentStreak = 0,
    cursor = calendar(today);
  if (!buckets.get(today)?.tokens) cursor = cursor.subtract(1, "day");
  while ((buckets.get(cursor.format("YYYY-MM-DD"))?.tokens ?? 0) > 0) {
    currentStreak++;
    cursor = cursor.subtract(1, "day");
  }
  const padding = (start.day() + 6) % 7;
  const cells: (ActivityDay | null)[] = [
    ...Array<ActivityDay | null>(padding).fill(null),
    ...days,
  ];
  while (cells.length % 7) cells.push(null);
  const months = days
    .filter((day) => day.date.endsWith("-01"))
    .map((day) => ({
      month: Number(day.date.slice(5, 7)),
      column:
        Math.floor((padding + calendar(day.date).diff(start, "day")) / 7) + 1,
    }));
  return {
    days,
    cells,
    months,
    columns: cells.length / 7,
    totalTokens,
    cost,
    unpricedTokens,
    records,
    activeDays,
    longestStreak,
    currentStreak,
    peak,
  };
}

/** Relative quartiles keep quiet days visible alongside unusually large days. */
export function activityThresholds(values: number[]) {
  const positive = values.filter((value) => value > 0).sort((a, b) => a - b);
  return positive.length
    ? [0.25, 0.5, 0.75, 1].map(
        (q) => positive[Math.ceil(positive.length * q) - 1],
      )
    : [];
}
export function activityLevel(value: number, thresholds: number[]) {
  if (value <= 0 || !thresholds.length) return 0;
  if (value >= thresholds[3]) return 4;
  return thresholds.findIndex((threshold) => value <= threshold) + 1;
}
