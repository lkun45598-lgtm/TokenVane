import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueries } from "@tanstack/react-query";
import dayjs from "dayjs";
import {
  ArrowRight,
  CalendarDays,
  ChartNoAxesCombined,
  Network,
  Database,
  Layers3,
  Coins,
  DatabaseZap,
  Boxes,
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
import { workspaceTimeWindow } from "./lib/workspace-time";
import { ModelPreview } from "./components/model-usage";
import { modelBreakdown } from "./lib/unified-usage";
import { formatCompactNumber, formatNumber, usd } from "./lib/formatters";
import { WorkspaceTrend } from "./components/workspace-charts";
import "./workspace.css";
import { ClientLogo } from "./components/client-logo";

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
    index,
    now,
    setRange,
    setScope,
    setAnalysisTab,
  } = useUsageWorkspace();
  const [period, setPeriod] = useState<"day" | "week" | "month">("day");
  const zone =
    data?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const localDate = dayjs(now).tz(zone);
  const today = localDate.format("YYYY-MM-DD");
  const dayStart = localDate.startOf("day").valueOf();
  const window = useMemo(
    () => workspaceTimeWindow(`${period}:${today}`, zone, dayStart),
    [period, today, zone, dayStart],
  );
  const recent = useMemo(
    () => workspaceTimeWindow("7d", zone, dayStart),
    [zone, dayStart],
  );
  const { summary, clients } = index.query(window);
  const models = useMemo(() => modelBreakdown(summary.models), [summary]);
  const { timeline } = index.query(recent);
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
  // Keep active services together even when one provider has many saved accounts.
  const accounts = accountQueries
    .flatMap((query, index) =>
      (query.data?.accounts ?? []).map((account) => ({
        ...account,
        provider: AUTH_SERVICES[index],
      })),
    )
    .sort((a, b) => Number(b.is_default) - Number(a.is_default));
  const analyze = (activity = false) => {
    setScope(EMPTY_SCOPE);
    setRange(`${period}:${today}`);
    setAnalysisTab(activity ? "activity" : "overview");
    onOpenPage("analytics");
  };
  const openModels = (model?: string) => {
    setScope({ ...EMPTY_SCOPE, model: model ?? "all" });
    setRange(model ? period + ":" + today : "all");
    setAnalysisTab(model ? "overview" : "models");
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
            variant="neutral"
            disabled={loading}
            onClick={() => void refresh()}
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            {text("刷新数据", "Refresh")}
          </Button>
        }
      />
      <main
        id="main-content"
        className="min-h-0 flex-1 overflow-y-auto scroll-stable"
      >
        <div
          className="tokenvane-workspace home-workspace"
          data-testid="home-workspace"
        >
          <div className="home-heading">
            <div>
              <h2>{text("用量概览", "Usage overview")}</h2>
              <p className="text-xs text-muted-foreground">
                <CalendarDays size={14} />
                {localDate.format(zh ? "YYYY年M月D日" : "MMM D, YYYY")} ·{" "}
                {text("全部设备", "All devices")}
                {data &&
                  ` · ${text("更新于", "Updated")} ${dayjs(data.scannedAt).tz(zone).format("MM-DD HH:mm")}`}
              </p>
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
              {data && !unique.records.length ? (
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
                {[
                  {
                    icon: Layers3, title: label + " Token", testId: "home-tokens",
                    value: data ? formatCompactNumber(summary.totalTokens) : "—",
                    exact: formatNumber(summary.totalTokens),
                    detail: formatNumber(summary.calls) + text(" 条已采集记录", " collected records"),
                  },
                  {
                    icon: Coins, title: label + text("估算费用", " estimated cost"), testId: "home-cost",
                    value: summary.pricedTokens ? usd(summary.cost, summary.cost > 0 && summary.cost < 0.01 ? 4 : 2) : "—",
                    exact: summary.pricedTokens ? usd(summary.cost, 6) : undefined,
                    detail: summary.unpricedTokens > 0
                      ? formatCompactNumber(summary.unpricedTokens) + text(" Token 未计价", " tokens unpriced")
                      : text("按模型单价估算 · 非实际账单", "Model-rate estimate · not an invoice"),
                  },
                  {
                    icon: DatabaseZap, title: text("缓存命中率", "Cache hit rate"),
                    value: summary.cacheHitRate === null ? "—" : (summary.cacheHitRate * 100).toFixed(1) + "%",
                    detail: text("缓存读取 ", "Cache read ") + formatCompactNumber(summary.cachedInputTokens) + " Token",
                  },
                  {
                    icon: Boxes, title: text("使用模型", "Models used"), value: data ? models.length : "—",
                    detail: summary.sources.length + text(" 个来源 · ", " sources · ") + clients.length + text(" 个客户端", " clients"),
                  },
                ].map(({ icon: Icon, title, testId, value, exact, detail }) => (
                  <section key={title} className="analytics-kpi">
                    <p>{title}<Icon aria-hidden="true" /></p>
                    <strong data-testid={testId} title={exact}>{value}</strong>
                    <span>{detail}</span>
                  </section>
                ))}
              </div>
              <div className="home-content-grid">
                <WorkspaceTrend
                  timeline={timeline}
                  timeWindow={recent}
                  onExplore={() => {
                    setScope(EMPTY_SCOPE);
                    setRange("7d");
                    setAnalysisTab("overview");
                    onOpenPage("analytics");
                  }}
                />
                <ModelPreview
                  models={models}
                  total={summary.totalTokens}
                  onOpen={openModels}
                />
              </div>
              <section className="workspace-panel home-accounts-panel flex min-w-0 flex-col p-5">
                <div className="panel-heading">
                  <h2>
                    {text("账号额度", "Account quotas")}{" "}
                    <span className="count-label">{accounts.length || ""}</span>
                  </h2>
                  <button
                    className="workspace-link"
                    onClick={() => onOpenPage("auth")}
                  >
                    {text("管理账号与额度", "Manage accounts & quotas")}
                    <ArrowRight size={14} />
                  </button>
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
                          {account.provider === "agy_oauth" ? (
                            <span className="shrink-0 text-sm font-medium">Antigravity</span>
                          ) : null}
                          <p className="truncate text-sm" title={account.login}>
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
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <p className="text-sm text-muted-foreground">
                      {text(
                        "连接账号后查看订阅剩余额度。",
                        "Connect an account to see its remaining subscription quota.",
                      )}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {text(
                        "已有日志仍可直接统计。",
                        "Usage logs work independently and do not determine subscription limits.",
                      )}
                    </p>
                  </div>
                )}
              </section>
              <div className="home-shortcuts">
                {[
                  { id: "activity", icon: CalendarDays, title: text("每日活动", "Daily activity"),
                    detail: text("按天回顾使用情况", "Explore usage day by day"), open: () => analyze(true) },
                  { id: "sources", icon: Network, title: text("数据来源", "Data sources"),
                    detail: index.sources + text(" 个有记录的来源", " sources with records"), open: () => onOpenPage("sources") },
                  { id: "details", icon: ChartNoAxesCombined, title: text("项目和模型明细", "Projects & model details"),
                    detail: text("比较项目与模型用量", "Compare projects and models"), open: () => analyze() },
                ].map(({ id, icon: Icon, title, detail, open }) => (
                  <button key={id} onClick={open} aria-label={title}>
                    <span className="home-shortcut-icon"><Icon data-home-shortcut-icon={id} size={19} /></span>
                    <span className="home-shortcut-copy"><strong>{title}</strong><small>{detail}</small></span>
                    <ArrowRight size={15} />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </main>
    </>
  );
}
