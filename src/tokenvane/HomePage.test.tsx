import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "./HomePage";
import { createUsageIndex } from "./lib/usage-workspace";
import type { UsageRecord } from "./lib/unified-usage";

const fixture = vi.hoisted(() => ({
  records: [] as UsageRecord[],
  services: [] as { data: { accounts: { id: string; login: string; is_default: boolean }[] } }[],
  setScope: vi.fn(),
  setRange: vi.fn(),
  setAnalysisTab: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ i18n: { language: "zh" } }) }));
vi.mock("@tanstack/react-query", () => ({ useQueries: () => fixture.services }));
vi.mock("./components/client-logo", () => ({ ClientLogo: () => null }));
vi.mock("@/components/shell/AppPageHeader", () => ({
  AppPageHeader: ({ title }: { title: string }) => <header>{title}</header>,
}));
vi.mock("@/components/CodexOauthAccountQuota", () => ({ default: () => null }));
vi.mock("@/components/settings/auth/AccountQuota", () => ({
  ClaudeAccountQuota: () => null,
  AgyAccountQuota: () => null,
}));
vi.mock("./components/workspace-charts", () => ({
  WorkspaceTrend: ({ onExplore }: { onExplore: () => void }) => (
    <button onClick={onExplore}>7d</button>
  ),
}));
vi.mock("./components/usage-workspace-context", () => ({
  useUsageWorkspace: () => ({
    data: { timezone: "Asia/Shanghai", scannedAt: "2026-12-02T12:00:00Z", sources: [] },
    loading: false,
    error: "",
    unique: { records: fixture.records },
    index: createUsageIndex(fixture.records, {}),
    now: Date.parse("2026-12-02T12:00:00Z"),
    refresh: fixture.refresh,
    setScope: fixture.setScope,
    setRange: fixture.setRange,
    setAnalysisTab: fixture.setAnalysisTab,
  }),
}));
const record = (date: string, amount: number): UsageRecord => ({
  id: date,
  date,
  sourceId: "codex-local",
  sourceLabel: "Local",
  client: "codex",
  model: "fixture-unknown",
  project: "C:/fixture",
  usage: [amount, 0, 0, 0],
});
beforeEach(() => {
  fixture.records = [];
  fixture.services = [];
  vi.clearAllMocks();
});
describe("Home", () => {
  it("keeps the active Antigravity account next to Codex ahead of inactive accounts", () => {
    fixture.services = [
      { data: { accounts: [
        { id: "other", login: "saved", is_default: false },
        { id: "codex", login: "current", is_default: true },
      ] } },
      { data: { accounts: [] } },
      { data: { accounts: [{ id: "agy", login: "desktop", is_default: true }] } },
    ];
    render(<HomePage onOpenPage={vi.fn()} />);
    const cards = screen.getByRole("region", { name: "账号额度列表" }).querySelectorAll("article");
    expect(Array.from(cards, (card) => card.querySelector("p")?.textContent))
      .toEqual(["current", "desktop", "saved"]);
    expect(cards[1]).toHaveTextContent("Antigravity");
  });
  it("gives new users a direct data-connection action without requiring provider setup", () => {
    const navigate = vi.fn();
    render(<HomePage onOpenPage={navigate} />);
    expect(screen.getByTestId("first-data-guide")).toBeVisible();
    expect(screen.getByText(/查看用量无需先配置供应商或代理/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "接入数据来源" }));
    expect(navigate).toHaveBeenCalledWith("sources");
  });
  it("starts with today across all sources and keeps estimates separate from quotas", () => {
    fixture.records = [record("2026-12-01", 100), record("2026-12-02", 200)];
    render(<HomePage onOpenPage={vi.fn()} />);
    expect(screen.queryByTestId("first-data-guide")).toBeNull();
    expect(screen.getByTestId("home-tokens")).toHaveAttribute("title", "200");
    expect(screen.getByTestId("home-cost")).toHaveTextContent("—");
    expect(screen.getByText(/200 Token 未计价/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "本周" }));
    expect(screen.getByTestId("home-tokens")).toHaveAttribute("title", "300");
  });
  it("opens analysis with matching dates and clears unrelated detail filters", () => {
    fixture.records = [record("2026-12-02", 200)];
    const navigate = vi.fn();
    render(<HomePage onOpenPage={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: "每日活动" }));
    expect(fixture.setRange).toHaveBeenCalledWith("day:2026-12-02");
    expect(fixture.setScope).toHaveBeenCalledWith({
      machine: "all",
      client: "all",
      project: "all",
      model: "all",
    });
    expect(fixture.setAnalysisTab).toHaveBeenCalledWith("activity");
    expect(navigate).toHaveBeenCalledWith("analytics");
  });
  it("opens the seven-day analysis independently of the selected metric period", () => {
    const navigate = vi.fn();
    fixture.records = [record("2026-12-02", 200)];
    render(<HomePage onOpenPage={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: "本月" }));
    fireEvent.click(screen.getByRole("button", { name: "7d" }));
    expect(fixture.setRange).toHaveBeenCalledWith("7d");
    expect(fixture.setAnalysisTab).toHaveBeenCalledWith("overview");
    expect(navigate).toHaveBeenCalledWith("analytics");
  });
  it("opens all historical models, or the period trend for a single model", () => {
    fixture.records = [record("2026-12-02", 1)];
    const navigate = vi.fn();
    render(<HomePage onOpenPage={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: "全部历史模型" }));
    expect(fixture.setRange).toHaveBeenLastCalledWith("all");
    expect(fixture.setScope).toHaveBeenLastCalledWith({
      machine: "all",
      client: "all",
      project: "all",
      model: "all",
    });
    expect(fixture.setAnalysisTab).toHaveBeenLastCalledWith("models");
    fireEvent.click(screen.getByRole("button", { name: /fixture-unknown/ }));
    expect(fixture.setScope).toHaveBeenLastCalledWith(expect.objectContaining({ model: "fixture-unknown" }));
    expect(fixture.setRange).toHaveBeenLastCalledWith("day:2026-12-02");
    expect(fixture.setAnalysisTab).toHaveBeenLastCalledWith("overview");
    expect(navigate).toHaveBeenLastCalledWith("analytics");
  });
});
