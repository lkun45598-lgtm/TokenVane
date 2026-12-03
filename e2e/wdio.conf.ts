import { createTauriCapabilities } from "@wdio/tauri-service";
import { browser } from "@wdio/globals";
import { mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";
import { createServer, type Server } from "node:http";
import { seedCodexAccounts } from "./codex-fixture";

const binary = resolve(
  process.env.TOKENVANE_E2E_BINARY ??
    "src-tauri/target/x86_64-pc-windows-gnu/debug/cc-switch.exe",
);
let upstream: Server;
export const config: WebdriverIO.Config = {
  runner: "local",
  framework: "mocha",
  specs: ["./integration.spec.ts"],
  maxInstances: 1,
  capabilities: [createTauriCapabilities(binary)],
  services: [
    [
      "@wdio/tauri-service",
      {
        appBinaryPath: binary,
        driverProvider: "embedded",
        logLevel: "error",
        captureBackendLogs: true,
      },
    ],
  ],
  reporters: [["spec", { onlyFailures: false }]],
  logLevel: "error",
  waitforTimeout: 20_000,
  connectionRetryTimeout: 30_000,
  connectionRetryCount: 0,
  mochaOpts: { timeout: 120_000 },
  async onPrepare() {
    mkdirSync(resolve(".e2e"), { recursive: true });
    mkdirSync(resolve("artifacts"), { recursive: true });
    const root = mkdtempSync(resolve(".e2e/native-"));
    process.env.CC_SWITCH_TEST_HOME = root;
    process.env.CODEX_HOME = join(root, ".codex");
    process.env.CLAUDE_CONFIG_DIR = join(root, ".claude");
    process.env.CODEX_USAGE_TEST_DATA_DIR = join(root, ".tokenvane/usage");
    process.env.CODEX_USAGE_CLAUDE_TEST_ROOT = join(root, ".claude");
    process.env.CODEX_USAGE_DEEPSEEK_TEST_ROOT = join(root, ".dsh");
    process.env.CODEX_USAGE_ANTIGRAVITY_TEST_ROOT = join(root, "antigravity");
    process.env.CODEX_USAGE_TIMEZONE = "Asia/Shanghai";
    for (const dir of [
      ".codex/sessions",
      ".claude/projects",
      ".dsh/sessions",
      "antigravity",
      ".tokenvane/usage/remote-usage-v1",
      ".claude/skills/tokenvane-fixture",
    ])
      mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(
      join(root, ".claude/skills/tokenvane-fixture/SKILL.md"),
      "---\nname: tokenvane-fixture\ndescription: Local integration test skill\n---\nPrint a test greeting.\n",
    );
    writeFileSync(
      join(root, ".claude/settings.json"),
      JSON.stringify({ env: { TOKENVANE_PRESERVE: "fixture-sentinel" } }),
    );
    writeFileSync(
      join(root, ".tokenvane/settings.json"),
      JSON.stringify({
        language: "zh",
        firstRunNoticeConfirmed: true,
        newLayoutNoticeConfirmed: true,
        whatsNewSeenVersion: "8.0.0",
        minimizeToTray: false,
        officialQuotaManualOnly: true,
      }),
    );
    seedCodexAccounts(root);
    writeFileSync(
      join(root, ".tokenvane/usage/workspace-sources-v1.json"),
      JSON.stringify({
        codexHome: join(root, ".codex"),
        claudeHomes: [join(root, ".claude")],
        deepseekHome: join(root, ".dsh"),
        antigravityHomes: [join(root, "antigravity")],
        apiRoots: [join(root, "api")],
      }),
    );
    const timestamp = new Date().toISOString();
    const entries = [
      {
        type: "session_meta",
        payload: { id: "fixture-session", cwd: "C:/fixture/project" },
      },
      { type: "turn_context", payload: { model: "gpt-5.4" } },
      {
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            last_token_usage: {
              input_tokens: 1000,
              cached_input_tokens: 600,
              output_tokens: 100,
              total_tokens: 1100,
            },
          },
        },
      },
    ];
    writeFileSync(
      join(root, ".codex/sessions/fixture.jsonl"),
      entries
        .map((entry) => JSON.stringify({ timestamp, ...entry }))
        .join("\n"),
    );
    const date = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const source = {
      id: "fixture-server",
      label: "测试服务器",
      host: "fixture.invalid",
      port: 22,
      user: "fixture",
      identityFile: "",
      projectRoots: [],
      extraRoots: [],
    };
    writeFileSync(
      join(root, ".tokenvane/usage/remote-usage-v1/sources.json"),
      JSON.stringify([source]),
    );
    writeFileSync(
      join(root, ".tokenvane/usage/remote-usage-v1/fixture-server.json"),
      JSON.stringify({
        version: 1,
        host: "fixture",
        scannedAt: timestamp,
        roots: [],
        warnings: [],
        files: {
          "/fixture/log": {
            fingerprint: [1, 1, 5],
            records: [
              {
                id: "response:remote-fixture",
                date,
                timestamp: Date.now(),
                client: "claude-code",
                model: "fixture-unpriced",
                project: "/fixture/remote",
                usage: [10, 20, 0, 3],
              },
            ],
          },
        },
      }),
    );
    writeFileSync(resolve(".e2e/latest.json"), JSON.stringify({ root }));
    upstream = createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += String(chunk);
      writeFileSync(
        join(root, "upstream-request.json"),
        JSON.stringify({ url: req.url, body: body ? JSON.parse(body) : null }),
      );
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "msg_fixture",
          type: "message",
          role: "assistant",
          model: "fixture-model",
          content: [{ type: "text", text: "native proxy verified" }],
          stop_reason: "end_turn",
          usage: { input_tokens: 10, output_tokens: 3 },
        }),
      );
    });
    await new Promise<void>((done) => upstream.listen(0, "127.0.0.1", done));
    const address = upstream.address();
    if (!address || typeof address === "string")
      throw new Error("fixture failed");
    writeFileSync(
      join(root, "upstream.json"),
      JSON.stringify({ port: address.port }),
    );
  },
  async before() {
    await browser.switchToWindow("main");
  },
  async afterTest(test, _context, result) {
    if (!result.passed) {
      const name = test.title.replace(/[^a-z0-9]+/gi, "-").slice(0, 100);
      await browser
        .saveScreenshot(resolve(`artifacts/failure-${name}.png`))
        .catch(() => {});
      const text = await browser
        .execute(() => document.body.innerText)
        .catch(() => "Unable to read the native view");
      writeFileSync(resolve(`artifacts/failure-${name}.txt`), String(text));
    }
  },
  async onComplete() {
    await new Promise<void>((done) => upstream?.close(() => done()) ?? done());
  },
};
