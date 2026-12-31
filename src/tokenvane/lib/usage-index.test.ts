import { describe, expect, it } from "vitest";
import { rateKey } from "./estimate-pricing";
import { deduplicateUsage, type UsageRecord } from "./unified-usage";
import { createUsageIndex, EMPTY_SCOPE } from "./usage-workspace";
import { workspaceTimeWindow } from "./workspace-time";

const now = Date.parse("2026-12-01T12:00:00Z");
const range = (value: string, at = now) => workspaceTimeWindow(value, "UTC", at);
const row: UsageRecord = {
  id: "response:one", model: "gpt-5.4", sourceId: "server-1", sourceLabel: "Remote",
  date: "2026-12-01", client: "codex", project: "/home/alice/app/code",
  timestamp: now, usage: [10, 20, 0, 5],
};

describe("usage snapshot", () => {
  it("keeps insertion order and missing hours when filters use a project index", () => {
    const data = [
      { ...row, id: "different", project: "/home/alice/another" },
      { ...row, id: "undated", timestamp: undefined },
      { ...row, id: "api", client: "api", project: "/home/alice/app/jobs" },
      row,
    ];
    const workspace = createUsageIndex(data, {});
    const project = { ...EMPTY_SCOPE, project: "/home/alice/app" };
    expect(workspace.query(range("all"), project).rows.map(r => r.id))
      .toEqual(["undated", "api", "response:one"]);
    expect(workspace.query(range("all"), project).projects).toMatchObject([
      { key: project.project, label: "app", calls: 3, tokens: 105 },
    ]);
    expect(workspace.query(range("all"), { ...project, client: "absent" }).projects).toEqual([]);
    expect(workspace.query(range("all")).projects.map(p => p.calls)).toEqual([3, 1]);
    const recent = workspace.query(range("24h"), project);
    expect(recent.missingTimes).toBe(1);
    expect(recent.rows.map(r => r.id)).toEqual(["api", "response:one"]);
    expect(workspace.query(range("day:2026-12-01"), { ...project, client: "api" }).rows)
      .toEqual([data[2]]);
    expect(workspace.query(range("all"), { ...project, project: "/home/alice/missing" }).rows)
      .toEqual([]);
    expect(workspace.query(range("all")).rows).toEqual(data);
  });
  it("merges every model variant with deterministic ownership, time and per-field maxima", () => {
    const remote = { ...row, model: "other" };
    const local = { ...remote, sourceId: "codex-local", timestamp: now - 86400000,
      date: "2026-11-30", usage: [20, 10, 0, 1] as UsageRecord["usage"] };
    for (const input of [[row, remote, local], [local, remote, row], [remote, row, local]]) {
      const result = deduplicateUsage(input);
      expect(result).toMatchObject({ duplicates: 1, conflicts: 1 });
      expect(result.records.find((r) => r.model === "other")).toMatchObject({
        sourceId: "codex-local", date: local.date, timestamp: local.timestamp, usage: [20, 20, 0, 5],
      });
    }
    expect(remote.usage).toEqual([10, 20, 0, 5]);
    expect(local.usage).toEqual([20, 10, 0, 1]);
  });

  it("rejects impossible calendar days before any totals or charts are calculated", () => {
    const records = ["2026-02-29", "2024-02-29", "2026-13-01", "2026-00-11"].map((date) => ({ ...row, date }));
    const result = deduplicateUsage(records);
    expect(result.invalid).toBe(3);
    expect(result.records.map((r) => r.date)).toEqual(["2024-02-29"]);
  });

  it("does not collapse request tiers, unpriced writes or source-specific zeroes", () => {
    const records: UsageRecord[] = [
      { ...row, usage: [272000, 0, 0, 4] },
      { ...row, id: "b", usage: [272001, 0, 17, 8] },
      { ...row, id: "c", sourceId: "local-api", usage: [50, 0, 0, 1] },
    ];
    const index = createUsageIndex(records, {
      [rateKey("local-api", row.model)]: { rates: [0, 1, 1, 2], note: "test" },
    });
    const report = index.query(range("all"));
    const expected = (272000 * 2.5 + 4 * 15 + 272001 * 5 + 8 * 22.5 + 2) / 1e6;
    expect(report.summary.cost).toBeCloseTo(expected, 10);
    expect(report.summary.unpricedTokens).toBe(17);
    for (const groups of [report.clients, report.machines, report.projects, report.timeline.points]) {
      expect(groups.reduce((total, group) => total + group.cost, 0)).toBeCloseTo(expected, 10);
      expect(groups.reduce((total, group) => total + group.tokens, 0)).toBe(report.summary.totalTokens);
    }
    expect(index.query(range("all"), { ...EMPTY_SCOPE, machine: "server-1" }).summary.calls).toBe(2);
  });

  it("isolates prices, new snapshots, filters and advancing rolling windows", () => {
    const data = [row, { ...row, id: "unknown", timestamp: undefined }];
    const index = createUsageIndex(data, {});
    const today = index.query(range("day:2026-12-01"));
    expect(today.timeline.unassignedTokens).toBe(35);
    expect(index.query(range("24h")).missingTimes).toBe(1);
    expect(index.query(range("24h", now + 86400001)).summary.calls).toBe(0);
    expect(index.query(range("24h"), { ...EMPTY_SCOPE, model: "other" }).missingTimes).toBe(0);
    expect(index.query(range("day:2026-12-01"))).toBe(today);
    expect(createUsageIndex([], {}).query(range("all")).summary.calls).toBe(0);
    const free = { [rateKey(row.sourceId, row.model)]: { rates: [0, 0, 0, 0] as UsageRecord["usage"], note: "free" } };
    expect(createUsageIndex(data, free).query(range("all")).summary.cost).toBe(0);
    expect(today.summary.cost).toBeGreaterThan(0);
  });

  it("scales sparse custom ranges by calendar span and still excludes future records", () => {
    const index = createUsageIndex([row, { ...row, id: "later", date: "2027-01-01" }], {});
    expect(index.query(range("all")).summary.totalTokens).toBe(35);
    const { timeline } = index.query(range("custom:2025-01-01_2026-12-01"));
    expect(timeline.interval).toBe("month");
    expect(timeline.points).toHaveLength(24);
    expect(timeline.points.at(-1)?.tokens).toBe(35);
  });

  it("uses the same Monday boundary for long-range buckets and calendar weeks", () => {
    const { timeline } = createUsageIndex([row, { ...row, date: "2026-10-04" }], {}).query(range("all"));
    expect(timeline.interval).toBe("week");
    expect(timeline.points[0].date).toBe("2026-09-28");
    expect(timeline.points.at(-1)?.date).toBe("2026-11-30");
  });
});
