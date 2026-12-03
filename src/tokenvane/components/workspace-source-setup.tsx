import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";
import { useUsageWorkspace } from "./usage-workspace-context";
import type { DashboardView } from "./dashboard-header";
import { ClientLogo } from "./client-logo";

type Config = {
  codexHome: string;
  claudeHomes: string[];
  antigravityHomes: string[];
  deepseekHome: string;
  apiRoots: string[];
};
type Discovery = {
  config: Config;
  detected: { id: string; label: string; paths: string[]; found: boolean }[];
  sshAvailable: boolean;
};
export function WorkspaceSourceSetup({
  onNavigate,
}: {
  onNavigate?: (view: DashboardView) => void;
}) {
  const { i18n } = useTranslation(),
    zh = i18n.language.startsWith("zh");
  const { refresh } = useUsageWorkspace();
  const [data, setData] = useState<Discovery | null>(null),
    [config, setConfig] = useState<Config | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  const discover = useCallback(async () => {
    setError("");
    setBusy(true);
    try {
      const result = await invoke<Discovery>("get_workspace_sources");
      setData(result);
      setConfig(result.config);
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }, [refresh]);
  useEffect(() => {
    void discover();
  }, [discover]);
  const save = async () => {
    if (!config) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await invoke("save_workspace_sources", { config });
      await refresh();
      const next = await invoke<Discovery>("get_workspace_sources");
      setData(next);
      setSaved(true);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className="workspace-panel space-y-4 p-5"
      data-testid="workspace-source-setup"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">
            {zh ? "本机客户端" : "Local clients"}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {zh
              ? "自动识别标准日志目录，也可配置自定义路径。"
              : "Discover standard log directories or configure custom paths."}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => void discover()}
        >
          {busy
            ? zh
              ? "检查中…"
              : "Checking…"
            : zh
              ? "自动发现本机客户端"
              : "Discover local clients"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-error-foreground">
          {error}
        </p>
      ) : null}
      <div className="grid gap-3 content-md:grid-cols-2 content-lg:grid-cols-4">
        {data?.detected.map((item) => (
          <div
            key={item.id}
            data-source-client={item.id}
            className="rounded-lg border border-border p-4"
          >
            <div className="flex items-center justify-between gap-2 text-sm font-medium">
              <span className="inline-flex min-w-0 items-center gap-2.5">
                <ClientLogo client={item.id} size={20} />
                <span className="truncate">{item.label}</span>
              </span>
              <span
                className={
                  item.found ? "text-primary" : "text-muted-foreground"
                }
              >
                {item.found
                  ? zh
                    ? "已发现"
                    : "Found"
                  : zh
                    ? "未发现"
                    : "Not found"}
              </span>
            </div>
            <details className="mt-3 text-[11px] text-muted-foreground">
              <summary className="cursor-pointer">
                {zh ? "日志路径" : "Log paths"}
              </summary>
              {item.paths.map((path) => (
                <p key={path} className="mt-2 break-all">
                  {path}
                </p>
              ))}
            </details>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onNavigate?.("accounts")}
        >
          {zh ? "接入账号与额度" : "Connect accounts"}
        </Button>
        <span className="self-center text-xs text-muted-foreground">
          SSH ·{" "}
          {data?.sshAvailable
            ? zh
              ? "本机已安装"
              : "Installed"
            : zh
              ? "未在 PATH 中发现；服务器同步需要 SSH"
              : "Not found on PATH; required for servers"}
        </span>
      </div>
      <details className="border-t border-border pt-4">
        <summary className="cursor-pointer text-sm">
          {zh
            ? "自定义日志目录与 API 采集"
            : "Custom log paths & API collection"}
        </summary>
        {config ? (
          <div className="mt-4 grid gap-4 content-md:grid-cols-2">
            {(
              [
                ["codexHome", "Codex"],
                ["claudeHomes", "Claude Code"],
                ["deepseekHome", "DeepSeek Harness"],
                ["antigravityHomes", "Antigravity"],
                [
                  "apiRoots",
                  zh ? "API usage 日志目录" : "API usage log directories",
                ],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="text-xs text-muted-foreground">
                {label}
                <textarea
                  aria-label={`${label} ${zh ? "日志目录" : "log path"}`}
                  className="mt-2 min-h-20 w-full rounded-md border border-border bg-surface p-3 text-sm text-foreground"
                  placeholder={
                    zh ? "留空使用默认目录" : "Leave blank for default"
                  }
                  value={
                    Array.isArray(config[key])
                      ? (config[key] as string[]).join("\n")
                      : config[key]
                  }
                  onChange={(e) => {
                    setSaved(false);
                    setConfig({
                      ...config,
                      [key]:
                        key === "claudeHomes" ||
                        key === "antigravityHomes" ||
                        key === "apiRoots"
                          ? e.target.value
                              .split("\n")
                              .map((s) => s.trim())
                              .filter(Boolean)
                          : e.target.value.trim(),
                    });
                  }}
                />
              </label>
            ))}
            <p className="col-span-full text-xs leading-relaxed text-muted-foreground">
              {zh
                ? "API 调用需通过随包 api-tools/api_usage_proxy.py 留存 usage，再将输出目录填入这里。未经过采集的请求无法自动统计。"
                : "Route API calls through the bundled api-tools/api_usage_proxy.py and add its output directory here. Other requests are not automatically counted."}
            </p>
            <Button size="sm" disabled={busy} onClick={() => void save()}>
              {zh ? "保存目录并重新扫描" : "Save paths & rescan"}
            </Button>
            {saved ? (
              <span role="status" className="self-center text-xs text-primary">
                {zh ? "已保存并刷新" : "Saved & refreshed"}
              </span>
            ) : null}
          </div>
        ) : null}
      </details>
      <details className="border-t border-border pt-4">
        <summary className="cursor-pointer text-xs text-muted-foreground">
          {zh ? "客户端专用诊断" : "Client diagnostics"}
        </summary>
        <p className="mt-3 text-xs text-muted-foreground">
          {zh
            ? "统计明细已统一；Codex 会话内容等专用信息仍由对应客户端解析。"
            : "Usage records are shared; Codex session content uses its client-specific parser."}
        </p>
        <div className="mt-3 flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onNavigate?.("sessions")}
          >
            Codex · {zh ? "会话详情" : "Sessions"}
          </Button>
        </div>
      </details>
    </section>
  );
}
