import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { rateKey } from "../lib/estimate-pricing";
import type { UnifiedSnapshot } from "../lib/unified-usage";
import { UsageWorkspaceProvider, useUsageWorkspace } from "./usage-workspace-context";

const fetchUsage = vi.hoisted(() => vi.fn<() => Promise<UnifiedSnapshot>>());
vi.mock("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));
vi.mock("../lib/unified-usage", async (original) => ({
  ...(await original<typeof import("../lib/unified-usage")>()),
  fetchUnifiedUsage: fetchUsage,
}));

const snapshot: UnifiedSnapshot = {
  records: [{
    id: "test", sourceId: "local", sourceLabel: "Local", project: "test", client: "api",
    model: "custom", date: "2025-01-01", usage: [1000000, 0, 0, 0],
  }],
  scannedAt: "2026-01-01T00:00:00Z", timezone: "UTC",
  sources: [], warnings: [], overrides: {},
};

describe("workspace refresh", () => {
  it("coalesces overlapping scans and waits for the queued scan before reporting failure", async () => {
    fetchUsage.mockReset().mockResolvedValueOnce(snapshot).mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(useUsageWorkspace, { wrapper: UsageWorkspaceProvider });
    await act(async () => {
      const { refresh } = result.current;
      const results = await Promise.all([refresh(), refresh(false), refresh(), refresh()]);
      expect(results).toEqual([false, false, false, false]);
    });
    expect(fetchUsage).toHaveBeenCalledTimes(2);
    expect(result.current.error).toContain("offline");
    expect(result.current.unique.records).toHaveLength(1);
    expect(result.current.loading).toBe(false);
  });

  it("keeps edits made after a scan started and reprices an existing view", async () => {
    fetchUsage.mockReset().mockResolvedValue(snapshot);
    const { result } = renderHook(useUsageWorkspace, { wrapper: UsageWorkspaceProvider });
    await act(async () => { await result.current.refresh(); });
    const cost = () => result.current.index.query(result.current.allTime).summary.cost;
    expect(cost()).toBe(0);
    await act(async () => {
      const scan = result.current.refresh();
      result.current.setOverrides({ [rateKey("local", "custom")]: { rates: [3, 0, 0, 0], note: "test" } });
      await scan;
    });
    expect(cost()).toBe(3);
    act(() => result.current.setOverrides({}));
    expect(cost()).toBe(0);
  });
});
