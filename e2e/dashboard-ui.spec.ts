import { $, $$, browser, expect } from "@wdio/globals";
import { resolve } from "node:path";

describe("redesigned dashboard in the native WebView", () => {
  let previousPreferences: Record<string, string | null>;
  before(async () => {
    await $("#root").waitForDisplayed();
    previousPreferences = await browser.execute(() => Object.fromEntries(["language", "sidebar_width", "sidebar_collapsed"].map(key => [key, localStorage.getItem(key)])));
    await browser.execute(async () => {
      localStorage.setItem("language", "zh");
      localStorage.setItem("sidebar_width", "240");
      localStorage.setItem("sidebar_collapsed", "false");
      const runtime = (window as unknown as { __TAURI_INTERNALS__: { invoke: (command: string) => Promise<unknown> } }).__TAURI_INTERNALS__;
      await runtime.invoke("scan_usage");
    });
    await browser.refresh();
    await $('[data-testid="dashboard-hero"]').waitForDisplayed({ timeout: 90_000 });
    // Usage comes from the real scanner. Only remote quota data is a fixture.
    await browser.execute(() => {
      const runtime = (window as unknown as { __TAURI_INTERNALS__: { convertFileSrc: (path: string, protocol: string) => string } }).__TAURI_INTERNALS__;
      const url = runtime.convertFileSrc("fetch_codex_limits", "ipc");
      const originalFetch = window.fetch.bind(window);
      window.fetch = (input, options) => String(input) === url
        ? Promise.resolve(new Response(JSON.stringify({
          session: { usedPercent: 28, remainingPercent: 72, windowMinutes: 300, resetsAt: new Date(Date.now() + 132 * 60_000).toISOString() },
          weekly: { usedPercent: 46, remainingPercent: 54, windowMinutes: 10080, resetsAt: new Date(Date.now() + 4 * 86_400_000).toISOString() },
          account: "界面验收 · 示例账户", membershipLevel: "pro", credits: { hasCredits: false, unlimited: false, balance: "0" },
          source: "ui-fixture", updatedAt: new Date().toISOString(),
        }), { headers: { "Content-Type": "application/json", "Tauri-Response": "ok" } }))
        : originalFetch(input, options);
    });
    await $('button[aria-label="查询限额"]').waitForEnabled();
    await $('button[aria-label="查询限额"]').click();
    await $('[data-testid="limit-row-5-hour"]').waitForDisplayed();
  });

  after(async () => {
    if (previousPreferences) await browser.execute((preferences) => {
      for (const [key, value] of Object.entries(preferences)) {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
    }, previousPreferences);
  });

  it("keeps metrics, charts and navigation within the window in both themes", async () => {
    for (const theme of ["light", "dark"]) {
      await browser.tauri.execute(({ core }, value) => core.invoke("plugin:window|set_theme", { label: "main", value }), theme);
      await browser.waitUntil(() => browser.execute(value => matchMedia("(prefers-color-scheme: dark)").matches === (value === "dark"), theme));
      for (const width of [1100, 1280, 1440]) {
        await browser.setWindowSize(width, 960);
        await browser.waitUntil(() => browser.execute(() => document.querySelector(".dashboard-kpis")!.getBoundingClientRect().width > 0));
        const layout = await browser.execute(() => {
          const content = document.querySelector("[data-app-content]")!.getBoundingClientRect();
          const panels = Array.from(document.querySelectorAll(".dashboard-kpi, .dashboard-trend, .dashboard-drivers"));
          return {
            count: document.querySelector(".dashboard-kpis")!.children.length,
            overflow: panels.some(panel => { const box = panel.getBoundingClientRect(); return box.left < content.left - 1 || box.right > content.right + 1 || panel.scrollWidth > panel.clientWidth + 1; }),
            chartWidth: document.querySelector(".recharts-surface")!.getBoundingClientRect().width,
            costBackground: getComputedStyle(document.querySelector(".dashboard-kpi-featured")!).backgroundColor,
          };
        });
        expect(layout.count).toBe(4);
        expect(layout.overflow).toBe(false);
        expect(layout.chartWidth).toBeGreaterThan(300);
        expect(layout.costBackground).toBe("rgb(38, 61, 137)");
        await browser.saveScreenshot(resolve(`docs/design/dashboard-${theme}-${width}.png`));
      }
    }
  });

  it("preserves interactive chart filtering, cost rankings and sidebar navigation", async () => {
    const driverTabs = await $$(".dashboard-drivers button[aria-pressed]");
    await driverTabs[1].click();
    await expect(driverTabs[1]).toHaveAttribute("aria-pressed", "true");
    await expect($(".dashboard-drivers")).toHaveText(expect.stringContaining("gpt-5"));
    const groups = await $$(".dashboard-trend [role='group']");
    const series = groups[1].$("button[aria-pressed]");
    const previous = await series.getAttribute("aria-pressed");
    await series.click();
    await expect(series).toHaveAttribute("aria-pressed", previous === "true" ? "false" : "true");
    await $('button[aria-label="收起侧栏"]').click();
    await expect($("[data-app-sidebar]")).toHaveAttribute("data-collapsed", "true");
    await $('[data-testid="models-nav-tab"]').click();
    await expect($("#page-models")).toBeDisplayed();
    await $('[data-testid="dashboard-nav-tab"]').click();
    await expect($(".dashboard-kpis")).toBeDisplayed();
    await $('button[aria-label="展开侧栏"]').click();
    await expect($("[data-app-sidebar]")).toHaveAttribute("data-collapsed", "false");
  });

  it("keeps quota panels inside the minimum sidebar width", async () => {
    const separator = $('[role="separator"][aria-orientation="vertical"]');
    await separator.click();
    for (let index = 0; index < 10; index++) await browser.keys("ArrowLeft");
    await expect(separator).toHaveAttribute("aria-valuenow", "160");
    const fits = await browser.execute(() => {
      const sidebar = document.querySelector("[data-app-sidebar]")!;
      const bounds = sidebar.getBoundingClientRect();
      return Array.from(sidebar.querySelectorAll("[data-testid^='limit-row-']")).every(panel => {
        const box = panel.getBoundingClientRect();
        return box.left >= bounds.left && box.right <= bounds.right && panel.scrollWidth <= panel.clientWidth + 1;
      });
    });
    expect(fits).toBe(true);
  });
});
