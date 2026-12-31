import { readFileSync } from "node:fs";
import path from "node:path";
import picomatch from "picomatch";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

type Step = { run?: string; if?: string; env?: Record<string, string> };
function workflow(name: string) {
  const file = path.resolve(__dirname, "../../.github/workflows", name + ".yml");
  return parse(readFileSync(file, "utf8"));
}

const checks = workflow("tokenvane-checks");
const mac = workflow("tokenvane-macos");
const steps: Step[] = mac.jobs.macos.steps;
const script = (steps: Step[]) => steps.map((step) => step.run).filter(Boolean).join("\n");

describe("TokenVane source checks", () => {
  it("checks pull requests and changes to both the product and its test harness", () => {
    expect(checks.on).toHaveProperty("pull_request");
    expect(checks.on).toHaveProperty("workflow_dispatch");
    const branch = picomatch(checks.on.push.branches);
    expect(branch("main")).toBe(true);
    expect(branch("release/v8.1.1")).toBe(true);
    const matches = picomatch(checks.on.push.paths);
    for (const file of [
      "src/tokenvane/HomePage.tsx", "tests/config/localeParity.test.ts",
      "e2e/pricing.spec.ts", "scripts/remote_usage_collector.py",
      "pnpm-lock.yaml", "tsconfig.e2e.json", ".github/workflows/tokenvane-checks.yml",
      "src/clients/Clients.tsx", "src-tauri/src/studio/state.rs", "src-tauri/Cargo.lock",
      "vitest.workspace.ts", "vitest.config.ts", "vite.config.ts",
    ]) expect(matches(file), file).toBe(true);
  });

  it("assembles the locked dependency before running either pipeline", () => {
    for (const job of [checks.jobs.frontend, mac.jobs.macos]) {
      // The checkout now contains all desktop sources. Only locked packages
      // must be installed before typechecking or building either target.
      expect(job.defaults.run["working-directory"]).toBe(".");
      const checkout = job.steps.findIndex((s: { uses?: string }) => s.uses?.startsWith("actions/checkout@"));
      const install = job.steps.findIndex((s: Step) => s.run === "pnpm install --frozen-lockfile");
      expect(checkout).toBeGreaterThan(-1);
      expect(install).toBeGreaterThan(checkout);
      expect(install).toBeLessThan(job.steps.findIndex((s: Step) => s.run?.includes("pnpm typecheck")));
      expect(script(job.steps)).not.toContain("tools/desktop.mjs");
    }
  });

  it("checks dependencies, types, application behavior, presets, collector and renderer", () => {
    const commands = script(checks.jobs.frontend.steps.filter((step: Step) => !step.if));
    for (const run of [
      "pnpm install --frozen-lockfile", "pnpm typecheck", "pnpm run test:unit",
      "unittest discover -s tests", "pnpm run build:renderer",
    ]) expect(commands).toContain(run);
    const pkg = JSON.parse(readFileSync(path.resolve(__dirname, "../../package.json"), "utf8"));
    expect(pkg.scripts["test:unit"]).toBe("vitest run");
    expect(commands).toMatch(/^pnpm run test:unit(?: --\w+=\d+)*$/m);
    for (const flow of [checks, mac]) expect(flow.permissions).toEqual({ contents: "read" });
  });

  it("covers both Mac targets and includes native changes in release builds", () => {
    const includes = mac.jobs.macos.strategy.matrix.include;
    for (const arch of ["aarch64", "x86_64"]) expect(includes).toContain(arch + "-apple-darwin");
    expect(picomatch(mac.on.push.paths)("src-tauri/src/tokenvane/unified_usage.rs")).toBe(true);
    expect(mac.on.workflow_dispatch.inputs.distribution_only.default).toBe(false);
  });

  it("isolates native fixtures, restores the keychain and tests pricing before packaging", () => {
    const e2e = steps.find((step) => step.env?.TAURI_CONFIG);
    expect(JSON.parse(e2e!.env!.TAURI_CONFIG)).toMatchObject({
      build: { frontendDist: "../dist-e2e" }, identifier: "com.tokenvane.desktop.e2e",
    });
    const commands = script(steps);
    expect(commands).toContain("cargo test --manifest-path src-tauri/Cargo.toml --locked");
    expect(commands).toContain("wdio run e2e/wdio.conf.ts\n");
    expect(commands).toMatch(/--spec e2e\/pricing\.spec\.ts[\s\S]+package-tokenvane-macos\.sh/);
    expect(commands).toMatch(/--spec e2e\/studio\.spec\.ts[\s\S]+package-tokenvane-macos\.sh/);
    expect(steps.find((s) => s.run?.includes("security delete-keychain"))?.if).toContain("always()");
    expect(commands).toContain("install_macos_distribution -- --exact --ignored");
  });
});
