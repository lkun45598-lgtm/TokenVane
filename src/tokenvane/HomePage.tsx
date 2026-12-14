import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueries } from "@tanstack/react-query";
import dayjs from "dayjs";
import {
  ArrowRight,
  Database,
  House,
  RefreshCw,
} from "lucide-react";
import { AppPageHeader } from "@/components/shell/AppPageHeader";
import { Button } from "@/components/ui/button";
import { authGetStatus, type ManagedAuthProvider } from "@/lib/api/auth";
import {
  ClaudeAccountQuota,
  AgyAccountQuota,
} from "@/components/settings/auth/AccountQuota";
import CodexOauthAccountQuota from "@/components/CodexOauthAccountQuota";
import type { GlobalPage } from "@/lib/navigation";
import { useUsageWorkspace } from "./components/usage-workspace-context";
import { EMPTY_SCOPE } from "./lib/usage-workspace";
import { selectWorkspaceRows, workspaceTimeWindow } from "./lib/workspace-time";
import { summarizeEstimate } from "./lib/unified-usage";
import { formatCompactNumber, formatNumber } from "./lib/formatters";
import { WorkspaceTrend, usd } from "./components/workspace-charts";
import "./workspace.css";
import { ClientLogo } from "./components/client-logo";
import { HomeShortcutIcon } from "./components/home-shortcut-icon";

const AUTH_SERVICES: ManagedAuthProvider[] = [
  "codex_oauth",
  "claude_official",
  "agy_oauth",
];
export default function HomePage({
  onOpenPage,
}: {
  onOpenPage: (page: GlobalPage) => void;
}) {
  const { i18n } = useTranslation(),
    zh = i18n.language.startsWith("zh");
  const text = (cn: string, en: string) => (zh ? cn : en);
  const {
    data,
    loading,
    error,
    refresh,
    unique,
    overrides,
    prices,
    now,
    setRange,
    setScope,
    setAnalysisTab,
  } = useUsageWorkspace();
  const [period, setPeriod] = useState<"day" | "week" | "month">("day");
  const zone =
    data?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = dayjs(now).tz(zone).format("YYYY-MM-DD");
  const window = useMemo(
    () => workspaceTimeWindow(`${period}:${today}`, zone, now),
    [period, today, zone, now],
  );
  const recent = useMemo(
    () => workspaceTimeWindow("7", zone, now),
    [zone, now],
  );
  const selected = useMemo(
    () => selectWorkspaceRows(unique.records, window),
    [unique, window],
  );
  const summary = useMemo(
    () => summarizeEstimate(selected, overrides, prices),
    [selected, overrides, prices],
  );
  const recentRows = useMemo(
    () => selectWorkspaceRows(unique.records, recent),
    [unique, recent],
  );
  useEffect(() => {
    void refresh(false);
  }, [refresh]);
  const accountQueries = useQueries({
    queries: AUTH_SERVICES.map((provider) => ({
      queryKey: ["managed-auth-status", provider],
      queryFn: () => authGetStatus(provider),
      staleTime: 60_000,
    })),
  });
  const accounts = accountQueries.flatMap((query, index) =>
    (query.data?.accounts ?? []).map((account) => ({
      ...account,
      provider: AUTH_SERVICES[index],
    })),
  );
  const sources = useMemo(
    () => new Set(unique.records.map((row) => row.sourceId)).size,
    [unique],
  );
  const analyze = (activity = false) => {
    setScope(EMPTY_SCOPE);
    setRange(`${period}:${today}`);
    setAnalysisTab(activity ? "activity" : "overview");
    onOpenPage("analytics");
  };
  const label = text(
    { day: "今日", week: "本周", month: "本月" }[period],
    { day: "Today", week: "This week", month: "This month" }[period],
  );
  return (
    <>
      <AppPageHeader
        icon={<House className="size-5" />}
        title={text("首页", "Home")}
        actions={
          <Button
            variant="secondary"
            disabled={loading}
            onClick={() => void refresh()}
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            {text("刷新", "Refresh")}
          </Button>
        }
      />
      <main
        id="main-content"
        className="min-h-0 flex-1 overflow-y-auto scroll-stable"
      >
        <div
          className="tokenvane-workspace home-workspace mx-auto w-full max-w-[1440px] space-y-6 p-6"
          data-testid="home-workspace"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 text-xs text-muted-foreground">
                {dayjs(now)
                  .tz(zone)
                  .format(zh ? "YYYY年M月D日" : "MMM D, YYYY")}{" "}
                · {text("全部设备", "All devices")}
              </p>
              <h1 className="text-2xl font-semibold tracking-tight">
                {text("用量与额度概览", "Usage & quota overview")}
              </h1>
            </div>
            <div
              className="workspace-segment"
              aria-label={text("首页时间范围", "Home period")}
            >
              {(["day", "week", "month"] as const).map((key) => (
                <button
                  key={key}
                  aria-pressed={period === key}
                  onClick={() => setPeriod(key)}
                >
                  {text(
                    { day: "今天", week: "本周", month: "本月" }[key],
                    { day: "Today", week: "This week", month: "This month" }[
                      key
                    ],
                  )}
                </button>
              ))}
            </div>
          </div>
          {error ? (
            <div role="alert" className="workspace-notice">
              {error}
              <Button variant="link" onClick={() => onOpenPage("sources")}>
                {text("检查数据来源", "Check data sources")}
              </Button>
            </div>
          ) : null}
          {loading && !data ? (
            <div className="workspace-panel flex items-center gap-3 p-8 text-sm text-muted-foreground">
              <RefreshCw className="size-4 animate-spin" />
              {text(
                "正在读取本机日志与已保存的服务器数据…",
                "Reading local logs and retained server data…",
              )}
            </div>
          ) : (
            <>
              {!unique.records.length ? (
                <section
                  className="home-onboarding workspace-panel p-6"
                  data-testid="first-data-guide"
                >
                  <div className="flex items-center gap-2 text-lg font-semibold">
                    <Database className="size-5" />
                    {text(
                      "从一份用量数据开始",
                      "Start with your first usage source",
                    )}
                  </div>
                  <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                    {text(
                      "使用过 Codex、Claude Code 等客户端？先检查本机日志；需要服务器统计时再添加 SSH 连接。查看用量无需先配置供应商或代理。",
                      "Check local client logs first. Add SSH when you need server usage. Analytics work without configuring a provider or proxy.",
                    )}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Button onClick={() => onOpenPage("sources")}>
                      {text("接入数据来源", "Connect data sources")}
                      <ArrowRight className="size-4" />
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => onOpenPage("auth")}
                    >
                      {text("连接账号查看额度", "Connect an account")}
                    </Button>
                  </div>
                </section>
              ) : null}
              <div className="home-metrics" data-testid="home-metrics">
                <section className="analytics-kpi">
                  <p>{label} Token</p>
                  <strong
                    data-testid="home-tokens"
                    title={formatNumber(summary.totalTokens)}
                  >
                    {data ? formatCompactNumber(summary.totalTokens) : "—"}
                  </strong>
                  <span>
                    {formatNumber(summary.calls)}{" "}
                    {text("条已采集记录", "collected records")}
                  </span>
                </section>
                <section className="analytics-kpi">
                  <p>
                    {label}
                    {text("估算费用", " estimated cost")}
                  </p>
                  <strong data-testid="home-cost">
                    {summary.pricedTokens
                      ? usd(
                          summary.cost,
                          summary.cost > 0 && summary.cost < 0.01 ? 4 : 2,
                        )
                      : "—"}
                  </strong>
                  <span>
                    {summary.unpricedTokens > 0
                      ? text(
                          `${formatCompactNumber(summary.unpricedTokens)} Token 未计价`,
                          `${formatCompactNumber(summary.unpricedTokens)} tokens unpriced`,
                        )
                      : text(
                          "按模型单价估算 · 非实际账单",
                          "Model-rate estimate · not an invoice",
                        )}
                  </span>
                </section>
              </div>
              <div className="home-content-grid">
                <div className="home-trend-column">
                  <WorkspaceTrend
                    rows={recentRows}
                    overrides={overrides}
                    prices={prices}
                    timeWindow={recent}
                    compact
                  />
                  <button
                    className="mt-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                    onClick={() => analyze()}
                  >
                    {text("打开完整用量分析", "Open full usage analysis")}
                    <ArrowRight className="size-3.5" />
                  </button>
                </div>
                <section className="workspace-panel home-accounts-panel flex min-w-0 flex-col p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold">
                      {text("账号额度", "Account quotas")}
                    </h2>
                    {accounts.length ? (
                      <span className="home-accounts-count">
                        {accounts.length} {text("个账号", "accounts")}
                      </span>
                    ) : null}
                  </div>
                  {accounts.length ? (
                    <div
                      className="home-accounts-list"
                      role="region"
                      aria-label={text("账号额度列表", "Account quota list")}
                      tabIndex={0}
                    >
                      {accounts.map((account) => (
                        <article
                          key={`${account.provider}:${account.id}`}
                          className="home-account-card"
                        >
                          <div className="mb-3 flex min-w-0 items-center gap-2">
                            <ClientLogo service={account.provider} size={20} />
                            <p
                              className="truncate text-sm"
                              title={account.login}
                            >
                              {account.login}
                            </p>
                          </div>
                          <div className="min-w-0">
                            {account.provider === "codex_oauth" ? (
                              <CodexOauthAccountQuota
                                variant="overview"
                                accountId={account.id}
                                login={account.login}
                              />
                            ) : account.provider === "claude_official" ? (
                              <ClaudeAccountQuota
                                variant="overview"
                                accountId={account.id}
                                login={account.login}
                              />
                            ) : (
                              <AgyAccountQuota
                                variant="overview"
                                accountId={account.id}
                                login={account.login}
                                isCurrent={account.is_default}
                              />
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="my-auto py-6">
                      <p className="text-sm text-muted-foreground">
                        {text(
                          "连接账号后查看订阅剩余额度。",
                          "Connect an account to see its remaining subscription quota.",
                        )}
                      </p>
                      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                        {text(
                          "用量日志不会推算订阅余量；已有日志可直接统计。",
                          "Usage logs work independently and do not determine subscription limits.",
                        )}
                      </p>
                    </div>
                  )}
                  <Button
                    variant="secondary"
                    className="home-accounts-manage"
                    onClick={() => onOpenPage("auth")}
                  >
                    {text("管理账号与额度", "Manage accounts & quotas")}
                    <ArrowRight className="size-4" />
                  </Button>
                </section>
              </div>
              <div className="home-shortcuts">
                <button
                  onClick={() => analyze(true)}
                  aria-label={text("每日活动", "Daily activity")}
                >
                  <span className="home-shortcut-icon">
                    <HomeShortcutIcon kind="activity" />
                  </span>
                  <span className="home-shortcut-copy">
                    <strong>{text("每日活动", "Daily activity")}</strong>
                    <small>
                      {text("按天回顾使用情况", "Explore usage day by day")}
                    </small>
                  </span>
                  <ArrowRight className="size-3.5" />
                </button>
                <button
                  onClick={() => onOpenPage("sources")}
                  aria-label={text("数据来源", "Data sources")}
                >
                  <span className="home-shortcut-icon">
                    <HomeShortcutIcon kind="sources" />
                  </span>
                  <span className="home-shortcut-copy">
                    <strong>{text("数据来源", "Data sources")}</strong>
                    <small>
                      {sources} {text("个有记录的来源", "sources with records")}
                    </small>
                  </span>
                  <ArrowRight className="size-3.5" />
                </button>
                <button
                  onClick={() => analyze()}
                  aria-label={text(
                    "项目和模型明细",
                    "Projects & model details",
                  )}
                >
                  <span className="home-shortcut-icon">
                    <HomeShortcutIcon kind="details" />
                  </span>
                  <span className="home-shortcut-copy">
                    <strong>
                      {text("项目和模型明细", "Projects & model details")}
                    </strong>
                    <small>
                      {text(
                        "比较项目与模型用量",
                        "Compare projects and models",
                      )}
                    </small>
                  </span>
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {text(
                  "Token 来自已采集日志，费用按模型单价估算，额度由账号服务返回；三者分别展示。",
                  "Tokens come from collected logs, costs use model rates, and quotas come from account services.",
                )}
                {data
                  ? ` · ${text("更新于", "Updated")} ${dayjs(data.scannedAt).format("MM-DD HH:mm")}`
                  : ""}
              </p>
            </>
          )}
        </div>
      </main>
    </>
  );
}
