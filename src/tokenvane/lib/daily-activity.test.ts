import { describe, expect, it } from "vitest";
import {
  activityLevel,
  activityThresholds,
  dailyActivity,
} from "./daily-activity";
import { deduplicateUsage, type UsageRecord } from "./unified-usage";
import { EMPTY_SCOPE, scopeRows } from "./usage-workspace";
import { rateKey } from "./estimate-pricing";

const row = (
  date: string,
  tokens = 100,
  extra: Partial<UsageRecord> = {},
): UsageRecord => ({
  id: `response:${date}`,
  sourceId: "codex-local",
  sourceLabel: "Local",
  date,
  client: "codex",
  model: "fixture-model",
  project: "C:/project",
  usage: [tokens, 0, 0, 0],
  ...extra,
});
describe("daily activity", () => {
  it("uses a real Monday-first calendar including leap day and non-leap years", () => {
    const leap = dailyActivity([row("2024-02-29")], {}, 2024, "2026-12-02");
    expect(leap.days).toHaveLength(366);
    expect(leap.days.find((day) => day.date === "2024-02-29")?.tokens).toBe(
      100,
    );
    expect(leap.cells[0]?.date).toBe("2024-01-01");
    expect(leap.cells.length % 7).toBe(0);
    const year = dailyActivity([], {}, 2026, "2026-12-02");
    expect(year.days).toHaveLength(365);
    expect(year.cells.slice(0, 3)).toEqual([null, null, null]);
    expect(year.cells[3]?.date).toBe("2026-01-01");
    expect(year.months).toHaveLength(12);
  });
  it("preserves deduplication, scope filters, all four token categories and partial prices", () => {
    const local = row("2026-12-01", 100, { usage: [100, 200, 50, 10] });
    const duplicate = {
      ...local,
      sourceId: "server-2202",
      sourceLabel: "Remote",
    };
    const other = row("2026-12-01", 5, {
      id: "response:other",
      client: "claude-code",
    });
    const unique = deduplicateUsage([local, duplicate, other]).records;
    const filtered = scopeRows(unique, { ...EMPTY_SCOPE, client: "codex" });
    const report = dailyActivity(
      filtered,
      {
        [rateKey("codex-local", "fixture-model")]: {
          rates: [1, 2, null, 4],
          note: "Test rates",
        },
      },
      2026,
      "2026-12-02",
    );
    expect(report.totalTokens).toBe(360);
    expect(report.records).toBe(1);
    expect(report.unpricedTokens).toBe(50);
    expect(report.cost).toBeCloseTo(0.00054);
    expect(report.activeDays).toBe(1);
  });
  it("counts annual peaks and longest streak separately from today's streak across New Year", () => {
    const rows = [
      row("2025-12-30"),
      row("2025-12-31"),
      row("2026-01-01"),
      row("2026-01-02", 900),
      row("2026-01-04"),
    ];
    const annual = dailyActivity(rows, {}, 2026, "2026-01-04");
    expect(annual.totalTokens).toBe(1100);
    expect(annual.activeDays).toBe(3);
    expect(annual.longestStreak).toBe(2);
    expect(annual.currentStreak).toBe(1);
    expect(annual.peak?.date).toBe("2026-01-02");
    expect(dailyActivity(rows, {}, 2026, "2026-01-03").currentStreak).toBe(4);
    expect(dailyActivity(rows, {}, 2025, "2026-01-02").currentStreak).toBe(4);
    expect(dailyActivity(rows, {}, 2026, "2026-01-06").currentStreak).toBe(0);
  });
  it("keeps date-only records while excluding future dates, invalid dates and zero-token activity", () => {
    const report = dailyActivity(
      [
        row("2026-12-01"),
        row("2026-12-02", 0),
        row("2026-12-03", 999),
        row("2026-02-30", 999),
      ],
      {},
      2026,
      "2026-12-02",
    );
    expect(report.totalTokens).toBe(100);
    expect(report.records).toBe(2);
    expect(report.activeDays).toBe(1);
    expect(report.currentStreak).toBe(1);
    expect(report.days.find((day) => day.date === "2026-12-03")?.future).toBe(
      true,
    );
    expect(report.days.find((day) => day.date === "2026-12-02")?.future).toBe(
      false,
    );
    expect(report.unpricedTokens).toBe(100);
    expect(report.cost).toBe(0);
  });
  it("renders an empty year and handles tied peaks and relative color levels", () => {
    const empty = dailyActivity([], {}, 2026, "2026-12-02");
    expect(empty.activeDays).toBe(0);
    expect(empty.currentStreak).toBe(0);
    expect(empty.peak).toBeNull();
    const tied = dailyActivity(
      [row("2026-01-02"), row("2026-01-01")],
      {},
      2026,
      "2026-12-02",
    );
    expect(tied.peak?.date).toBe("2026-01-01");
    const thresholds = activityThresholds([0, 1, 2, 3, 10000]);
    expect(
      [0, 1, 2, 3, 10000].map((value) => activityLevel(value, thresholds)),
    ).toEqual([0, 1, 2, 3, 4]);
    expect(activityLevel(5, activityThresholds([5]))).toBe(4);
    expect(activityLevel(0, [])).toBe(0);
  });
});
