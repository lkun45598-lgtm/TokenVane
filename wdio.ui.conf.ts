import { config as base } from "./wdio.conf";
import { createTauriCapabilities } from "@wdio/tauri-service";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";

const nativeBinary = resolve(`src-tauri/target/debug/codex-usage-desktop${process.platform === "win32" ? ".exe" : ""}`);
const binary = resolve(process.env.TOKENVANE_E2E_BINARY ?? (process.platform === "win32" && !existsSync(nativeBinary) ? "src-tauri/target/x86_64-pc-windows-gnu/debug/codex-usage-desktop.exe" : nativeBinary));
const fixture = resolve(".ui-e2e");

export const config: WebdriverIO.Config = {
  ...base,
  specs: ["./e2e/dashboard-ui.spec.ts"],
  onPrepare() {
    process.env.CODEX_HOME = join(fixture, "codex");
    process.env.CODEX_USAGE_TEST_DATA_DIR = join(fixture, "data");
    mkdirSync(join(process.env.CODEX_HOME, "sessions"), { recursive: true });
    mkdirSync(resolve("docs/design"), { recursive: true });
    for (let day = 0; day < 14; day++) {
      for (const [index, project] of ["sst-reconstruction", "research-notes", "codex-dashboard"].entries()) {
        const date = new Date();
        date.setDate(date.getDate() - day);
        date.setHours(12, 0, 0, 0);
        const timestamp = date.toISOString();
        const input = Math.round((120_000 + (day * 19317 % 240_000)) / (index + 1));
        const output = Math.round(input * .16);
        const entries = [
          { type: "session_meta", payload: { cwd: `/ui-fixture/${project}` } },
          { type: "turn_context", payload: { model: index === 1 ? "gpt-5.4" : "gpt-5.3-codex" } },
          { type: "event_msg", payload: { type: "token_count", info: { last_token_usage: { input_tokens: input, cached_input_tokens: Math.round(input * .76), output_tokens: output, total_tokens: input + output } } } },
        ];
        writeFileSync(join(process.env.CODEX_HOME, "sessions", `${project}-${day}.jsonl`), entries.map(entry => JSON.stringify({ timestamp, ...entry })).join("\n"));
      }
    }
  },
  onComplete() {},
  capabilities: [createTauriCapabilities(binary)],
  services: [["@wdio/tauri-service", { appBinaryPath: binary, driverProvider: "embedded", logLevel: "error", captureBackendLogs: true }]],
};
