import { Download, FileSpreadsheet, FileText, Info, Cpu, CalendarDays, User, Sparkles, Building2, Wallet, Layers, Database, Activity } from "lucide-react";
import { RangeSwitcher } from "@/components/range-switcher";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { CodexLimitsResponse, ExportFormat, OverviewResponse, RangeKey } from "@/lib/api";
import { formatCompactNumber, formatCurrencyShort, formatPercent } from "@/lib/formatters";
import { getRangeLabel } from "@/lib/usage-dashboard";
import type { MetricCardData } from "@/lib/usage-dashboard";
import { UsageTrendsCard } from "@/components/usage-trends-card";
import { useState } from "react";
import { cn } from "@/lib/utils";
import dayjs from "dayjs";
import { useTranslation } from "react-i18next";
import { projectLabel } from "@/lib/project-reference";

type DashboardHeroCardProps = {
  overview: OverviewResponse;
  range: RangeKey;
  isBusy: boolean;
  isExporting: ExportFormat | null;
  onRangeChange: (range: RangeKey) => void;
  onExport: (format: ExportFormat) => void;
  metrics: MetricCardData[];
  codexLimits: CodexLimitsResponse | null;
};

export function DashboardHeroCard({
  overview,
  range,
  isBusy,
  isExporting,
  onRangeChange,
  onExport,
  metrics,
  codexLimits,
}: DashboardHeroCardProps) {
  const { t } = useTranslation();

  const [activeTab, setActiveTab] = useState<"projects" | "models" | "dates">("projects");

  const totalCost = overview.totals.costUSD;
  const models = overview.models ?? [];
  const projects = overview.projects ?? [];

  const buildCostDrivers = (items: Array<{ label: string; costUSD: number }>) =>
    [...items]
      .sort((left, right) => right.costUSD - left.costUSD)
      .slice(0, 3)
      .map((item) => ({
        label: item.label,
        costUSD: item.costUSD,
        share: totalCost > 0 ? item.costUSD / totalCost : 0,
      }));

  const topModels = buildCostDrivers(models.map((model) => ({ label: model.model, costUSD: model.costUSD })));
  const topProjects = buildCostDrivers(projects.map((project) => ({ label: projectLabel(project), costUSD: project.costUSD })));
  const topDates = buildCostDrivers(overview.daily.map((day) => ({ label: day.date, costUSD: day.costUSD })));
  const subscriptionExpiryLabel = formatSubscriptionExpiry(codexLimits?.subscriptionExpiresAt ?? null, t);
  const membershipLevel = codexLimits?.membershipLevel?.toLowerCase();
  const membershipLabel = membershipLevel === "team" || membershipLevel === "business"
    ? "Business"
    : codexLimits?.membershipLevel;
  const credits = codexLimits?.credits;
  const creditsBalance = credits?.unlimited
    ? t("limits.credits_unlimited")
    : credits?.balance?.trim() || (credits?.hasCredits === false ? "0" : t("limits.credits_unavailable"));

  const activeTabDrivers = activeTab === "models" 
    ? topModels 
    : activeTab === "projects" 
    ? topProjects 
    : topDates;

  const summary = [
    { key: "cost", label: t("hero.total_cost_label") + " (USD)", value: formatCurrencyShort(totalCost), detail: t("hero.subtitle"), icon: Wallet },
    ...metrics.filter((metric) => metric.kind !== "costPerMillion").map((metric) => ({
      key: metric.kind,
      label: metric.kind === "tokens" ? t("trends.total_tokens") : metric.label,
      value: metric.kind === "average" ? formatCompactNumber(overview.totals.avgTokensPerDay) : metric.value,
      detail: metric.kind === "average" ? `${formatCurrencyShort(overview.totals.avgCostPerDay)} · ${metric.detail}` : metric.detail,
      icon: metric.kind === "tokens" ? Layers : metric.kind === "cache" ? Database : Activity,
    })),
  ];

  return (
    <section data-testid="dashboard-hero" className="dashboard-overview space-y-5">
      <div className="dashboard-heading">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground">{t("hero.overview_label", { defaultValue: "Overview" })}</p>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2.5xl font-bold tracking-display text-foreground sm:text-3xl">
                {t("hero.title")}
              </h1>
              <Popover>
                <PopoverTrigger asChild>
                  <button type="button" aria-label={t("hero.total_cost_label")} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted">
                    <Info className="h-4 w-4" aria-hidden="true" />
                  </button>
                </PopoverTrigger>
                <PopoverContent aria-label={t("hero.total_cost_label")} className="text-sm">
                  <p className="font-semibold">{t("hero.total_cost_label")} (USD)</p>
                  <p className="mt-1 leading-relaxed text-muted-foreground">{t("hero.subtitle")}</p>
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 lg:justify-end">
            <RangeSwitcher value={range} onChange={onRangeChange} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="lg" disabled={isBusy}>
                  <Download className="h-4 w-4" />
                  {isExporting === null ? t("hero.export") : t("hero.exporting")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onExport("xlsx")}>
                  <FileSpreadsheet className="mr-2 h-4 w-4" />
                  {t("hero.export_excel")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onExport("markdown")}>
                  <FileText className="mr-2 h-4 w-4" />
                  {t("hero.export_markdown")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <p className="mt-2 text-xs text-muted-foreground">{overview.startDate} — {overview.endDate}<span className="mx-2 text-border">/</span>{overview.timezone}</p>
      </div>

      <div className="dashboard-kpis grid grid-cols-2 gap-4 content-md:grid-cols-4">
        {summary.map(({ key, label, value, detail, icon: Icon }) => (
          <Card key={key} className={cn("dashboard-kpi relative min-w-0 overflow-hidden p-5", key === "cost" && "dashboard-kpi-featured")}>
            <div className="mb-5 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">{label}</span>
              <span className="kpi-icon flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-primary"><Icon className="size-4" aria-hidden="true" /></span>
            </div>
            <p className="kpi-value break-words font-display text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
            <p className="mt-3 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground" title={detail}>{key === "cost" ? getRangeLabel(range, t) : detail}</p>
          </Card>
        ))}
      </div>

      <div className="dashboard-analysis grid min-w-0 gap-5 content-lg:grid-cols-[minmax(0,1fr)_290px]">
        <UsageTrendsCard
          daily={overview.daily}
          metrics={metrics}
          cacheHitRate={overview.totals.cacheHitRate}
          chartHeight={300}
          showMetrics={false}
          title={t("trends.title")}
          className="dashboard-trend min-w-0"
        />
        <div className="dashboard-drivers min-w-0">
            {/* Cost Drivers tabbed view */}
            <div className="space-y-5">
              <div className="dashboard-driver-header flex flex-col items-start gap-3">
                <div className="flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5 text-primary" />
                  <span className="text-xs font-bold uppercase tracking-wider text-foreground">{t("hero.cost_drivers", { defaultValue: "Cost Drivers" })}</span>
                </div>
                
                {/* Tabs */}
                <div className="flex p-0.5 bg-muted/40 rounded-md border border-border/40 text-xs font-medium">
                  {(["projects", "models", "dates"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      aria-pressed={activeTab === tab}
                      onClick={() => setActiveTab(tab)}
                      className={cn(
                        "min-h-8 px-2 py-1 rounded-sm capitalize transition-colors",
                        activeTab === tab 
                          ? "bg-background text-foreground shadow-sm font-semibold" 
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {tab === "projects" ? t("common.project") : tab === "models" ? t("common.model") : t("common.date")}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tab Contents */}
              <div className="space-y-6">
                {activeTabDrivers.length > 0 ? (
                  activeTabDrivers.map((item, index) => (
                    <div key={`${item.label}-${index}`} className="flex items-center gap-2">
                      <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-muted/50 border border-border/40 text-xs font-bold text-muted-foreground">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-xs font-semibold text-foreground" title={item.label}>
                            {item.label}
                          </p>
                          <p className="shrink-0 font-mono text-xs font-bold text-foreground">
                            {formatCurrencyShort(item.costUSD)}
                          </p>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted/60">
                            <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${Math.min(Math.max(item.share, 0), 1) * 100}%` }} />
                          </div>
                          <span className="w-8 shrink-0 text-right text-xs font-semibold text-muted-foreground">
                            {formatPercent(item.share)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-2 text-center text-xs text-muted-foreground">{t("project_modal.no_sessions")}</p>
                )}
              </div>
            </div>
          <div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground"><span>{t("metrics.costPerMillion.label")}</span><span className="font-mono font-medium text-foreground">{formatCurrencyShort(overview.totals.costPerMillionTokens)}</span></div>
        </div>
      </div>
      <div className="dashboard-account">
              {/* Account and Membership Info */}
              {codexLimits && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-xs">
                  {codexLimits?.account && (
                    <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
                      <User className="h-3.5 w-3.5 text-muted-foreground/60" />
                      <span>{codexLimits.account}</span>
                    </div>
                  )}
                  {codexLimits?.workspaceName && (
                    <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground/60" />
                      <span>{codexLimits.workspaceName}</span>
                    </div>
                  )}
                  {membershipLevel && (
                    <div className="flex items-center gap-1.5">
                      <span className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wider flex items-center gap-1 border",
                        membershipLevel === "plus" || membershipLevel === "pro" || membershipLevel === "prolite"
                          ? "bg-primary/10 border-primary/20 text-primary"
                          : membershipLevel === "team" || membershipLevel === "business" || membershipLevel === "enterprise"
                          ? "bg-purple-500/10 border-purple-500/25 text-purple-700 dark:text-purple-300"
                          : "bg-muted/50 border-border/40 text-muted-foreground"
                      )}>
                        {["plus", "pro", "prolite", "team", "business", "enterprise"].includes(membershipLevel) && (
                          <Sparkles className="h-2.5 w-2.5" />
                        )}
                        {membershipLabel}
                      </span>
                    </div>
                  )}
                  {subscriptionExpiryLabel && (
                    <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
                      <CalendarDays className="h-3.5 w-3.5 text-muted-foreground/60" />
                      <span>{subscriptionExpiryLabel}</span>
                      {codexLimits?.subscriptionWillRenew === false && (
                        <span className="text-muted-foreground/50">· {t("limits.auto_renew_off", { defaultValue: "Auto-renew off" })}</span>
                      )}
                    </div>
                  )}
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-muted-foreground font-medium" data-testid="credits-balance">
                    <Wallet className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                    <span className="min-w-0">{t("limits.credits_balance")}: <span className="break-all font-mono text-foreground">{creditsBalance}</span></span>
                    {codexLimits.creditsIsMock ? (
                      <span className="rounded border border-warning/30 bg-warning/10 px-1.5 py-0.5 text-xs text-warning-foreground">{t("limits.credits_mock")}</span>
                    ) : null}
                  </div>
                </div>
              )}
      </div>
    </section>
  );
}

function formatSubscriptionExpiry(expiresAt: string | null, t?: any) {
  if (!expiresAt) {
    return null;
  }

  // ChatGPT's API includes a 24-hour grace period on the token entitlement.
  // Subtract 1 day to match the user's actual billing cycle date.
  const expiresDate = dayjs(expiresAt).subtract(1, "day");
  if (!expiresDate.isValid()) {
    return null;
  }

  const daysLeft = Math.max(0, Math.ceil(expiresDate.diff(dayjs(), "day", true)));
  const daysLeftLabel = t
    ? (daysLeft === 1 ? t("limits.days_left_one") : t("limits.days_left_other", { count: daysLeft }))
    : (daysLeft === 1 ? "1 day left" : `${daysLeft} days left`);

  return t
    ? t("limits.subscription_expires", { date: expiresDate.format("YYYY-MM-DD"), timeLeft: daysLeftLabel })
    : `Expires ${expiresDate.format("YYYY-MM-DD")} (${daysLeftLabel})`;
}
