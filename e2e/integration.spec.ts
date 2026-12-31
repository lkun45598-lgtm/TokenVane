import { $, $$, browser, expect } from "@wdio/globals";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { createServer } from "node:net";

const root = () =>
  JSON.parse(readFileSync(resolve(".e2e/latest.json"), "utf8")).root as string;
const total = async () =>
  Number(
    (await $('[data-testid="estimate-tokens"]').getAttribute(
      "title",
    ))!.replaceAll(",", ""),
  );
const nav = async (label: string) => {
  await $(`button=${label}`).click();
};
const waitForTheme = async (theme: "dark" | "light", afterReload = false) => {
  await browser.waitUntil(
    async () => {
      try {
        const html = await $("html");
        if (
          afterReload &&
          (await html.getAttribute("data-e2e-document")) === "before-reload"
        ) return false;
        const classes = await html.getAttribute("class");
        return (classes ?? "").split(/\s+/).includes(theme);
      } catch (error) {
        // WKWebView can discard an in-flight read while a reload replaces its document.
        // Retry only this read; clicks and account/proxy writes are never repeated.
        if (String(error).includes("Request timed out")) return false;
        throw error;
      }
    },
    { timeout: 90_000, timeoutMsg: `The reloaded application did not restore ${theme} theme` },
  );
};
const ensureFilters = async () => {
  if (!(await $('button[aria-label="客户端筛选"]').isDisplayed()))
    await $('[data-testid="workspace-filter-toggle"]').click();
};
const invoke = async <T>(
  command: string,
  args: Record<string, unknown> = {},
): Promise<T> => {
  const result = await browser.executeAsync(
    (input, done: (result: { value?: unknown; error?: string }) => void) => {
      const ipc = window as unknown as {
        __TAURI_INTERNALS__: {
          invoke: (
            command: string,
            args: Record<string, unknown>,
          ) => Promise<unknown>;
        };
      };
      ipc.__TAURI_INTERNALS__.invoke(input.command, input.args).then(
        (value) => done({ value }),
        (error) => done({ error: String(error) }),
      );
    },
    { command, args },
  );
  if (result.error) throw new Error(result.error);
  return result.value as T;
};
describe("TokenVane integrated desktop application", () => {
  before(async () => {
    await $("#root").waitForDisplayed();
    await browser.execute(() => {
      localStorage.setItem("language", "zh");
      localStorage.setItem("tokenvane-workbench-view", "analytics");
    });
    await browser.refresh();
    await $('[data-testid="tokenvane-workspace"]').waitForDisplayed();
  });
  afterEach(async function () {
    if (this.currentTest?.state !== "failed") return;
    try {
      await browser.keys("Escape");
      const back = await $("button=返回");
      if (await back.isExisting()) await back.click();
    } catch (error) {
      console.warn("Could not restore navigation after the failed test:", String(error));
    }
  });
  it("combines local and retained remote records without changing their counting rules", async () => {
    await browser.waitUntil(async () => (await total()) === 1133, {
      timeout: 90_000,
    });
    expect(
      await $('[data-testid="estimate-input"]').getAttribute("title"),
    ).toBe("1,030");
    expect(
      await $('[data-testid="estimate-output"]').getAttribute("title"),
    ).toBe("103");
    await ensureFilters();
    await $('button[aria-label="客户端筛选"]').click();
    await $(
      '//*[@role="option"][.//span[normalize-space(text())="Claude Code"]]',
    ).click();
    await browser.waitUntil(async () => (await total()) === 33);
    await nav("清除筛选");
    await browser.waitUntil(async () => (await total()) === 1133);
    await $('[data-testid="period-day"]').click();
    await browser.waitUntil(async () => (await total()) === 1133);
    await $('[data-testid="period-all"]').click();
  });
  it("switches themes from settings, persists them, and renders a readable popup", async () => {
    await nav("设置");
    await $("button=深色").waitForDisplayed();
    await $("button=深色").click();
    await waitForTheme("dark");
    // Embedded refresh returns before WKWebView replaces the old document.
    // Do not accept its already-dark html as evidence of restored state.
    await browser.execute(() => {
      document.documentElement.setAttribute("data-e2e-document", "before-reload");
    });
    expect(await $("html").getAttribute("data-e2e-document")).toBe("before-reload");
    await browser.refresh();
    await waitForTheme("dark", true);
    await nav("返回");
    await nav("用量分析");
    await browser.waitUntil(async () => (await total()) === 1133);
    await ensureFilters();
    await $('button[aria-label="客户端筛选"]').click();
    await $('[role="listbox"]').waitForDisplayed();
    const contrast = await browser.execute(() => {
      const node = document.querySelector('[role="listbox"]')!;
      const style = getComputedStyle(node);
      return { background: style.backgroundColor, color: style.color };
    });
    expect(contrast.background).not.toBe("rgb(255, 255, 255)");
    expect(contrast.background).not.toBe(contrast.color);
    await browser.saveScreenshot(
      resolve("artifacts/tokenvane-dark-dropdown.png"),
    );
    await browser.keys("Escape");
    for (const width of [1440, 1100]) {
      await browser.setWindowSize(width, 960);
      expect(
        await browser.execute(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await browser.saveScreenshot(
        resolve(`artifacts/tokenvane-dark-${width}.png`),
      );
    }
    await nav("设置");
    await $("button=浅色").click();
    await waitForTheme("light");
    await browser.saveScreenshot(
      resolve("artifacts/tokenvane-settings-light.png"),
    );
    await $("button=跟随系统").click();
    expect(
      await browser.execute(() => localStorage.getItem("cc-switch-theme")),
    ).toBe("system");
    await $("button=浅色").click();
    await nav("返回");
    await nav("用量分析");
    await browser.setWindowSize(1440, 960);
    await browser.waitUntil(async () => (await total()) === 1133);
    const surfaces = await browser.execute(() => {
      // WebView2 and WKWebView can serialize color-mix() differently.
      const swatch = document.createElement("canvas").getContext("2d")!;
      return [".desktop-sidebar", "#content-area", "#main-content", ".analytics-kpi-grid"].map(
        (selector) => {
          swatch.clearRect(0, 0, 1, 1);
          swatch.fillStyle = getComputedStyle(document.querySelector(selector)!).backgroundColor;
          swatch.fillRect(0, 0, 1, 1);
          return Array.from(swatch.getImageData(0, 0, 1, 1).data);
        },
      );
    });
    const white = [255, 255, 255, 255];
    expect(surfaces).toEqual([white, white, [245, 251, 250, 255], white]);
    await browser.saveScreenshot(resolve("artifacts/tokenvane-light-1440.png"));
  });
  it("switches a provider and forwards an actual request through the local proxy", async () => {
    const port = JSON.parse(readFileSync(join(root(), "upstream.json"), "utf8"))
      .port as number;
    const endpoint = `http://127.0.0.1:${port}`;
    await invoke("add_provider", {
      app: "claude",
      addToLive: false,
      provider: {
        id: "fixture-provider",
        name: "本地测试供应商",
        settingsConfig: {
          env: {
            ANTHROPIC_BASE_URL: endpoint,
            ANTHROPIC_AUTH_TOKEN: "synthetic-test-key",
          },
        },
      },
    });
    await invoke("switch_provider", { app: "claude", id: "fixture-provider" });
    let live = JSON.parse(
      readFileSync(join(root(), ".claude/settings.json"), "utf8"),
    );
    expect(live.env.ANTHROPIC_BASE_URL).toBe(endpoint);
    expect(live.env.TOKENVANE_PRESERVE).toBe("fixture-sentinel");
    const probe = createServer();
    await new Promise<void>((done) => probe.listen(0, "127.0.0.1", done));
    const address = probe.address();
    if (!address || typeof address === "string")
      throw new Error("no proxy port");
    const proxyPort = address.port;
    await new Promise<void>((done) => probe.close(() => done()));
    const config = await invoke<Record<string, unknown>>(
      "get_global_proxy_config",
    );
    await invoke("update_global_proxy_config", {
      config: {
        ...config,
        listenAddress: "127.0.0.1",
        listenPort: proxyPort,
        proxyEnabled: true,
      },
    });
    try {
      await invoke("set_proxy_takeover_for_app", {
        appType: "claude",
        enabled: true,
        stack: false,
        route: "fixture-provider",
      });
      const health = await fetch(`http://127.0.0.1:${proxyPort}/health`);
      expect(health.status).toBe(200);
      const response = await fetch(
        `http://127.0.0.1:${proxyPort}/v1/messages`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-api-key": "synthetic-test-key",
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: "fixture-model",
            max_tokens: 10,
            messages: [{ role: "user", content: "test" }],
          }),
        },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body.content[0].text).toBe("native proxy verified");
      expect(existsSync(join(root(), "upstream-request.json"))).toBe(true);
    } finally {
      await invoke("stop_proxy_with_restore");
    }
    live = JSON.parse(
      readFileSync(join(root(), ".claude/settings.json"), "utf8"),
    );
    expect(live.env.ANTHROPIC_BASE_URL).toBe(endpoint);
    expect(live.env.TOKENVANE_PRESERVE).toBe("fixture-sentinel");
  });
  it("writes MCP configuration and imports a local Skill into isolated client directories", async () => {
    await invoke("upsert_mcp_server", {
      server: {
        id: "tokenvane-fixture",
        name: "本地测试 MCP",
        server: { command: "node", args: ["--version"] },
        apps: { claude: false, codex: false, gemini: false },
      },
    });
    await invoke("toggle_mcp_app", {
      serverId: "tokenvane-fixture",
      app: "claude",
      enabled: true,
    });
    await invoke("toggle_mcp_app", {
      serverId: "tokenvane-fixture",
      app: "codex",
      enabled: true,
    });
    const servers =
      await invoke<
        Record<string, { apps: { claude: boolean; codex: boolean } }>
      >("get_mcp_servers");
    expect(servers["tokenvane-fixture"].apps.claude).toBe(true);
    expect(servers["tokenvane-fixture"].apps.codex).toBe(true);
    expect(readFileSync(join(root(), ".codex/config.toml"), "utf8")).toContain(
      "tokenvane-fixture",
    );
    let skills = await invoke<{ id: string; directory: string }[]>(
      "get_installed_skills",
    );
    if (!skills.some((skill) => skill.directory === "tokenvane-fixture"))
      await invoke("import_skills_from_apps", {
        imports: [
          {
            directory: "tokenvane-fixture",
            apps: {
              claude: true,
              codex: true,
              gemini: false,
              opencode: false,
              openclaw: false,
              hermes: false,
              pi: false,
            },
          },
        ],
      });
    skills = await invoke<{ id: string; directory: string }[]>(
      "get_installed_skills",
    );
    const skill = skills.find((item) => item.directory === "tokenvane-fixture");
    expect(skill).toBeDefined();
    await invoke("toggle_skill_app", {
      id: skill!.id,
      app: "codex",
      enabled: true,
    });
    expect(
      existsSync(join(root(), ".codex/skills/tokenvane-fixture/SKILL.md")),
    ).toBe(true);
    await nav("客户端管理");
    await nav("MCP");
    await browser.waitUntil(() =>
      browser.execute(() => document.body.innerText.includes("本地测试 MCP")),
    );
    await browser.saveScreenshot(resolve("artifacts/tokenvane-mcp.png"));
    await nav("Skills");
    await browser.waitUntil(() =>
      browser.execute(() =>
        document.body.innerText.includes("tokenvane-fixture"),
      ),
    );
    await browser.saveScreenshot(resolve("artifacts/tokenvane-skills.png"));
    const snapshot = {
      total: 1133,
      providerSwitch: true,
      proxyForwarding: true,
      proxyRestoration: true,
      mcp: true,
      skill: true,
      fixture: root(),
    };
    writeFileSync(
      resolve("artifacts/native-verification.json"),
      JSON.stringify(snapshot, null, 2),
    );
    expect((await $$("button")).length).toBeGreaterThan(0);
  });
  it("imports saved accounts and switches the actual native Codex login", async () => {
    await nav("账号与额度");
    await $('[data-testid="accounts-workspace"]').waitForDisplayed();
    const first =
      'button[aria-label="切换 Codex 登录到 native-b@example.test"]';
    await $(first).waitForDisplayed();
    const authPath = join(root(), ".codex/auth.json");
    const configPath = join(root(), ".codex/config.toml");
    const configuration = readFileSync(configPath, "utf8");
    const legacy = readFileSync(
      join(root(), "legacy-codex-accounts/accounts.json"),
      "utf8",
    );
    const before = await invoke<{
      default_account_id: string;
      accounts: { id: string; login: string }[];
    }>("auth_get_status", { authProvider: "codex_oauth" });
    const b = before.accounts.find(
      (account) => account.login === "native-b@example.test",
    );
    expect(b).toBeDefined();
    await $(first).click();
    await browser.waitUntil(async () => {
      const status = await invoke<{ currentAccountId: string }>(
        "get_codex_native_login",
      );
      return status.currentAccountId === b!.id;
    });
    expect(
      JSON.parse(readFileSync(authPath, "utf8")).tokens.refresh_token,
    ).toBe("synthetic-refresh-native-b");
    expect(readFileSync(configPath, "utf8")).toBe(configuration);
    expect(
      readFileSync(join(root(), "legacy-codex-accounts/accounts.json"), "utf8"),
    ).toBe(legacy);
    const after = await invoke<{ default_account_id: string }>(
      "auth_get_status",
      { authProvider: "codex_oauth" },
    );
    expect(after.default_account_id).toBe(before.default_account_id);
    const imported = await invoke<{ imported: number }>(
      "import_legacy_codex_accounts",
    );
    expect(imported.imported).toBe(0);
    await browser.saveScreenshot(
      resolve("artifacts/tokenvane-codex-login.png"),
    );
    writeFileSync(
      resolve("artifacts/codex-login-verification.json"),
      JSON.stringify(
        {
          nativeSwitch: true,
          legacyImport: true,
          legacySourcePreserved: true,
          configPreserved: true,
          proxyDefaultPreserved: true,
          fixture: root(),
        },
        null,
        2,
      ),
    );
  });
});
