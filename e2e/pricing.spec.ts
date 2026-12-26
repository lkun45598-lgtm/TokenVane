import { $, browser, expect } from "@wdio/globals";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = () => JSON.parse(readFileSync(resolve(".e2e/latest.json"), "utf8")).root as string;
const modelRow = (model: string) =>
  $(`//*[@data-testid="estimate-model-table"]//tr[.//span[normalize-space(.)="${model}"]]`);
const page = async (view: string) => {
  await browser.execute((next) => localStorage.setItem("tokenvane-workbench-view", next), view);
  await browser.refresh();
  await $('[data-testid="tokenvane-workspace"]').waitForDisplayed();
};

describe("TokenVane reference pricing", () => {
  before(async () => {
    const timestamp = new Date().toISOString();
    const entries = [
      { type: "session_meta", payload: { id: "pricing-fixture", cwd: "C:/fixture/pricing" } },
      { type: "turn_context", payload: { model: "gpt-6.3-astra" } },
      {
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            last_token_usage: { input_tokens: 150_000, cached_input_tokens: 50_000, output_tokens: 10_000 },
          },
        },
      },
    ];
    writeFileSync(
      join(root(), ".codex/sessions/pricing.jsonl"),
      entries.map((entry) => JSON.stringify({ timestamp, ...entry })).join("\n") + "\n",
    );
    const remotePath = join(root(), ".tokenvane/usage/remote-usage-v1/fixture-server.json");
    const remote = JSON.parse(readFileSync(remotePath, "utf8"));
    remote.historicalSummaries = ["only-in-history", "only-in-history", "gpt-5.4"].map((model) => ({
      path: "/fixture/archive",
      model,
      periodStart: "2024-01-01",
      periodEnd: "2024-12-31",
      usage: [1000, 0, 0, 0],
    }));
    const date = remote.files["/fixture/log"].records[0].date;
    remote.files["/fixture/log"].records.push(
      {
        id: "response:old-model",
        date: "2025-08-10",
        client: "api",
        model: "gpt-4.1-mini-2025-04-14",
        project: "/fixture/archive",
        usage: [10000, 0, 0, 2000],
      },
      {
        id: "response:new-model",
        date,
        client: "api",
        model: "claude-sonnet-5-6",
        project: "/fixture/pricing",
        usage: [1000, 0, 0, 100],
      },
      {
        id: "response:opus-pricing",
        date,
        timestamp: Date.now(),
        client: "claude-code",
        model: "claude-opus-5",
        project: "/fixture/pricing",
        usage: [100_000, 50_000, 0, 10_000],
      },
      {
        id: "response:nano-pricing",
        date,
        timestamp: Date.now(),
        client: "api",
        model: "gpt-5.4-nano",
        project: "/fixture/pricing",
        usage: [1000, 0, 0, 100],
      },
    );
    writeFileSync(remotePath, JSON.stringify(remote));
    await $("#root").waitForDisplayed();
    await browser.execute(() => {
      localStorage.setItem("language", "zh");
      localStorage.removeItem("tokenvane-reference-prices-v1");
    });
    await page("analytics");
    await $('[data-testid="period-all"]').click();
    await $("button=模型用量").click();
  });

  it("prices native Astra and Opus records and keeps unknown models unpriced", async () => {
    await modelRow("gpt-6.3-astra").waitForDisplayed();
    expect(await modelRow("gpt-6.3-astra").getText()).toContain("$1.2200");
    expect(await modelRow("claude-opus-5").getText()).toContain("$0.7750");
    expect(await modelRow("gpt-5.4-nano").getText()).toContain("$0.0003");
    expect(await modelRow("claude-sonnet-5-6").getText()).toContain("$0.0030");
    expect(await modelRow("fixture-unpriced").getText()).toContain("未计价");
    const history = await $('[data-testid="summary-only-models"]').getText();
    expect(history).toContain("only-in-history");
    expect(history).not.toContain("gpt-5.4");
    expect(await modelRow("only-in-history").isExisting()).toBe(false);
    await modelRow("gpt-6.3-astra").scrollIntoView();
    await browser.saveScreenshot(resolve("artifacts/pricing-before-update.png"));
  });

  it("finds archived IDs, filters unpriced usage and opens the right source's rates", async () => {
    await $('[data-testid="period-day"]').click();
    expect(await modelRow("gpt-4.1-mini-2025-04-14").isExisting()).toBe(false);
    await $("button=查看全部历史模型").click();
    await $('input[aria-label="搜索模型或来源"]').setValue("4.1 mini");
    await modelRow("gpt-4.1-mini-2025-04-14").waitForDisplayed();
    expect(await modelRow("gpt-4.1-mini-2025-04-14").getText()).toContain("$0.0072");
    await $('input[aria-label="搜索模型或来源"]').clearValue();
    await $("button.model-toggle").click();
    expect(await modelRow("gpt-6.3-astra").isExisting()).toBe(false);
    await modelRow("fixture-unpriced").$("button").click();
    expect(await $(".model-source small.rate-missing").getText()).toContain("未计价");
    await $("button=设置单价").click();
    await $("#estimate-rates").waitForDisplayed();
    expect(await $('select[aria-label="设置价格的模型"]').getValue()).toBe(
      JSON.stringify(["fixture-server", "fixture-unpriced"]),
    );
    await $('input[aria-label="搜索参考模型"]').setValue("Opus 5.6");
    expect(await $(".price-catalog tbody").getText()).toContain("claude-opus-5-6");
    await page("analytics");
  });

  it("updates through the real native network command and preserves custom rates", async () => {
    await $("button=数据来源").click();
    await $("button=模型单价").click();
    await $("#estimate-rates").waitForDisplayed();
    await browser.waitUntil(
      async () =>
        (await $('select[aria-label="设置价格的模型"]').getValue()) ===
        JSON.stringify(["codex-local", "gpt-5.4"]),
    );
    await $('input[aria-label="单价 未缓存输入"]').setValue("9");
    await $('input[aria-label="单价 缓存读取"]').setValue("0.9");
    await $('input[aria-label="单价 输出"]').setValue("45");
    await $('input[aria-label="价格依据"]').setValue("synthetic custom provider rate");
    await $("button=保存并重新估价").click();
    const customPath = join(root(), ".tokenvane/usage/estimate-rates-v1.json");
    await browser.waitUntil(() => {
      try {
        return readFileSync(customPath, "utf8").includes("synthetic custom provider rate");
      } catch {
        return false;
      }
    });
    const before = readFileSync(customPath, "utf8");
    expect(JSON.parse(before)[JSON.stringify(["codex-local", "gpt-5.4"])].rates).toEqual([9, 0.9, null, 45]);
    await $("button=更新参考价格").waitForEnabled();
    const draft = $('input[aria-label="单价 未缓存输入"]');
    await draft.setValue("17");
    await $("button=更新参考价格").click();
    await $('#estimate-rates [role="status"]').waitForDisplayed({ timeout: 90_000 });
    expect(await draft.getValue()).toBe("17");
    expect(readFileSync(customPath, "utf8")).toBe(before);
    const catalog = await browser.execute(() =>
      JSON.parse(localStorage.getItem("tokenvane-reference-prices-v1")!),
    );
    expect(catalog.prices["gpt-5.4-nano"].source).toBe("models.dev");
    expect(catalog.prices["fixture-unpriced"]).toBeUndefined();
    writeFileSync(resolve("artifacts/pricing-updated-catalog.json"), JSON.stringify(catalog, null, 2));
    await browser.saveScreenshot(resolve("artifacts/pricing-online-update.png"));
    await page("analytics");
    await $('[data-testid="period-all"]').click();
    await $("button=模型用量").click();
    await modelRow("gpt-6.3-astra").waitForDisplayed();
    expect(await modelRow("gpt-6.3-astra").getText()).toContain("$1.2200");
    expect(await modelRow("gpt-5.4").getText()).toContain("$0.0086");
    expect(await modelRow("gpt-5.4-nano").getText()).not.toContain("未计价");
    expect(await modelRow("fixture-unpriced").getText()).toContain("未计价");
    await modelRow("gpt-6.3-astra").scrollIntoView();
    await browser.saveScreenshot(resolve("artifacts/pricing-after-reload.png"));
  });
});
