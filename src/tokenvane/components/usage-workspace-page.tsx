import { ModelUsage } from "./model-usage";
import { WorkspaceFilters } from "./workspace-filters";
import { WorkspaceSourceSetup } from "./workspace-source-setup";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  ChevronRight,
  Folder,
  Monitor,
  RefreshCw,
  Server,
  TriangleAlert,
  Info,
} from "lucide-react";
import dayjs from "dayjs";
import { Button } from "@/tokenvane/components/ui/button";
import { WorkspaceTimeControls } from "./workspace-time-controls";
import { formatCompactNumber, formatNumber, usd } from "@/tokenvane/lib/formatters";
import { clientLabel } from "@/tokenvane/lib/remote-usage";
import { summarizeEstimate, type UsageRecord } from "@/tokenvane/lib/unified-usage";
import { selectWorkspaceRows, validTimestamp } from "@/tokenvane/lib/workspace-time";
import { CLIENT_COLORS, groupWorkspaceRows, machineKey, scopeRows } from "@/tokenvane/lib/usage-workspace";
import { useUsageWorkspace } from "./usage-workspace-context";
import { WorkspaceClients, WorkspaceTrend } from "./workspace-charts";
import { PricingPanel } from "./pricing-panel";
import { ServersPage } from "./servers-page";
import { SourceCoverage } from "./source-coverage";
import type { DashboardView } from "./dashboard-header";

export function EstimatePage({
  mode = "overview",
  onNavigate,
}: {
  mode?: "overview" | "models" | "pricing" | "sources";
  onNavigate?: (view: DashboardView) => void;
}) {
  const { i18n } = useTranslation(),
    zh = i18n.language.startsWith("zh");
  const text = (cn: string, en: string) => (zh ? cn : en);
  const { data, loading, error, unique, overrides, prices, timeWindow, now, scope, refresh } =
    useUsageWorkspace();
  useEffect(() => {
    void refresh(false);
  }, [refresh]);
  // Pricing is global. A project or model selected in analytics must never
  // narrow either the coverage figures or the available rate targets.
  const today = dayjs(now).tz(timeWindow.timezone).format("YYYY-MM-DD");
  const dated = useMemo(
    () =>
      mode === "sources"
        ? []
        : mode === "pricing"
          ? unique.records.filter((row) => row.date <= today)
          : selectWorkspaceRows(unique.records, timeWindow),
    [unique, mode, timeWindow, today],
  );
  const rows = useMemo(() => (mode === "pricing" ? dated : scopeRows(dated, scope)), [mode, dated, scope]);
  const missingTimes = useMemo(
    () =>
      (mode === "overview" || mode === "models") && timeWindow.kind === "24h"
        ? scopeRows(unique.records, scope).filter(
            (row) =>
              !validTimestamp(row) && row.date >= timeWindow.startDate && row.date <= timeWindow.endDate,
          ).length
        : 0,
    [mode, timeWindow, unique, scope],
  );
  const summary = useMemo(() => summarizeEstimate(rows, overrides, prices), [rows, overrides, prices]);
  const warnings = (data?.warnings.length ?? 0) + unique.invalid + unique.conflicts;
  const coverage = summary.coverage === null ? "—" : `${(summary.coverage * 100).toFixed(2)}%`;
  return (
    <section
      data-testid="estimate-page"
      data-workspace-mode={mode}
      className="workspace-page min-w-0 space-y-6"
    >
      {missingTimes > 0 ? (
        <div className="workspace-notice text-xs" data-testid="workspace-unknown-times">
          {text(
            `${missingTimes} 条候选记录仅有日期，无法确定是否在最近 24 小时内，未纳入此时间范围；按日、周、月或年查看时仍保留。`,
            `${missingTimes} date-only records cannot be placed within the last 24 hours. Calendar-period totals still retain them.`,
          )}
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="workspace-notice text-error-foreground">
          <TriangleAlert className="size-4 shrink-0" />
          {error}
        </div>
      ) : null}
      {loading && !data ? (
        <div className="workspace-panel flex items-center gap-3 p-8 text-sm text-muted-foreground">
          <RefreshCw className="size-4 animate-spin" />
          {text("正在加载用量数据", "Reading metadata and merging records…")}
        </div>
      ) : null}
      {mode === "sources" ? (
        <>
          <WorkspaceSourceSetup onNavigate={onNavigate} />
          <ServersPage onSynced={refresh} />
          <details className="workspace-panel p-5">
            <summary className="cursor-pointer text-sm font-semibold">
              {text("数据覆盖与诊断", "Coverage & diagnostics")}
            </summary>
            <div className="mt-5">
              <SourceCoverage />
            </div>
          </details>
        </>
      ) : mode === "pricing" ? (
        <>
          <div className="grid gap-4 content-md:grid-cols-3">
            <InfoCard label={text("单价覆盖率", "Pricing coverage")} value={coverage} />
            <InfoCard
              label={text("未计价 Token", "Unpriced tokens")}
              value={formatCompactNumber(summary.unpricedTokens)}
            />
            <InfoCard
              label={text("使用过的模型", "Models used")}
              value={formatNumber(new Set(summary.models.map((item) => item.model)).size)}
              description={text("全部历史 · 全部来源", "All time · All sources")}
            />
          </div>
          <PricingPanel groups={summary.models} />
        </>
      ) : (
        <>
          {data && !unique.records.length ? (
            <div className="workspace-notice flex flex-wrap items-center justify-between gap-3">
              <span>
                {text(
                  "尚未发现用量记录。先接入本机客户端，或添加自己的服务器。",
                  "No usage records found. Connect local clients or add your own server.",
                )}
              </span>
              <Button size="sm" onClick={() => onNavigate?.("servers")}>
                {text("接入数据", "Connect data")}
              </Button>
            </div>
          ) : null}
          <div className="workspace-toolbar">
            <WorkspaceTimeControls />
          </div>
          <WorkspaceFilters />
          <div className="analytics-kpi-grid">
            <Metric
              label={text("总 Token", "Total tokens")}
              value={data ? formatCompactNumber(summary.totalTokens) : "—"}
              exact={formatNumber(summary.totalTokens)}
              testId="estimate-tokens"
              detail={`${formatNumber(summary.calls)} ${text("条记录", "records")}`}
            />
            <Metric
              label={text("输入 Token", "Input tokens")}
              value={data ? formatCompactNumber(summary.inputTokens) : "—"}
              exact={formatNumber(summary.inputTokens)}
              testId="estimate-input"
              detail={text("含缓存读取与写入", "Includes cached input")}
            />
            <Metric
              label={text("输出 Token", "Output tokens")}
              value={data ? formatCompactNumber(summary.outputTokens) : "—"}
              exact={formatNumber(summary.outputTokens)}
              testId="estimate-output"
              detail={text("模型生成量", "Model generation")}
            />
            <Metric
              label={text("缓存命中率", "Cache hit rate")}
              value={
                data && summary.cacheHitRate !== null ? `${(summary.cacheHitRate * 100).toFixed(2)}%` : "—"
              }
              exact={summary.cacheHitRate === null ? "" : String(summary.cacheHitRate)}
              testId="estimate-cache-rate"
              detail={text("缓存读取 / 总输入", "Cache reads / total input")}
              accent
            />
            <Metric
              label={text("估算成本", "Estimated cost")}
              value={
                data && summary.pricedTokens
                  ? usd(summary.cost, summary.cost > 0 && summary.cost < 0.01 ? 4 : 2)
                  : "—"
              }
              exact={usd(summary.cost, 6)}
              testId="estimate-cost"
              detail={text("按模型单价 · USD", "Model token rates · USD")}
            />
          </div>
          <div className="analytics-meta">
            <span>
              {data
                ? `${text("更新于", "Updated")} ${dayjs(data.scannedAt).tz(timeWindow.timezone).format("MM-DD HH:mm")}`
                : text("等待数据", "Awaiting data")}
            </span>
            <span>
              {text("价格覆盖率", "Pricing coverage")}{" "}
              <strong data-testid="estimate-coverage">{coverage}</strong>
            </span>
            <span>
              {text("未计价", "Unpriced")}{" "}
              <strong data-testid="estimate-unpriced" title={formatNumber(summary.unpricedTokens)}>
                {formatCompactNumber(summary.unpricedTokens)}
              </strong>{" "}
              Token
            </span>
            {warnings ? (
              <button onClick={() => onNavigate?.("servers")}>
                <TriangleAlert className="size-3.5" />
                {text("查看数据状态", "Data status")}
                <ChevronRight className="size-3" />
              </button>
            ) : null}
          </div>
          {mode === "models" ? (
            <ModelUsage groups={summary.models} onPricing={() => onNavigate?.("pricing")} />
          ) : (
            <Overview dated={dated} rows={rows} summary={summary} onNavigate={onNavigate} />
          )}
        </>
      )}
    </section>
  );
}
function Metric({
  label,
  value,
  exact,
  testId,
  detail,
  accent = false,
}: {
  label: string;
  value: string;
  exact: string;
  testId: string;
  detail: string;
  accent?: boolean;
}) {
  return (
    <div className={`analytics-kpi${accent ? " analytics-kpi-accent" : ""}`}>
      <p>{label}</p>
      <strong data-testid={testId} title={exact}>
        {value}
      </strong>
      <span>{detail}</span>
    </div>
  );
}
function InfoCard({ label, value, description }: { label: string; value: string; description?: string }) {
  return (
    <div className="workspace-panel p-5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-4 text-2xl font-semibold tabular-nums">{value}</p>
      {description ? <p className="mt-2 text-xs text-muted-foreground">{description}</p> : null}
    </div>
  );
}
function Overview({
  dated,
  rows,
  summary,
  onNavigate,
}: {
  dated: UsageRecord[];
  rows: UsageRecord[];
  summary: ReturnType<typeof summarizeEstimate>;
  onNavigate?: (view: DashboardView) => void;
}) {
  const zh = useTranslation().i18n.language.startsWith("zh");
  const text = (cn: string, en: string) => (zh ? cn : en);
  const { data, overrides, prices, range, timeWindow, scope, setScope, setAnalysisTab } = useUsageWorkspace();
  const [page, setPage] = useState(0);
  const fleet = useMemo(() => {
    if (scope.machine !== "all") return [];
    const groups = groupWorkspaceRows(
      scopeRows(dated, { ...scope, machine: "all" }),
      "machine",
      overrides,
      prices,
    );
    for (const source of data?.sources ?? []) {
      const key = machineKey(source.id);
      if (!groups.some((group) => group.key === key))
        groups.push({
          key,
          label: key === "local" ? text("本机", "Local") : source.label,
          tokens: 0,
          cost: 0,
          unpriced: 0,
          calls: 0,
          latest: "",
          models: new Set<string>(),
        });
    }
    return groups.sort((a, b) =>
      (a.key === "local" ? "0" : a.key).localeCompare(b.key === "local" ? "0" : b.key),
    );
  }, [dated, overrides, prices, data, zh, scope]);
  const projects = useMemo(
    () => (scope.project === "all" ? groupWorkspaceRows(rows, "project", overrides, prices) : []),
    [rows, overrides, prices, scope.project],
  );
  const machineRows = useMemo(
    () => (scope.machine === "all" ? [] : scopeRows(dated, { ...scope, client: "all" })),
    [dated, scope],
  );
  const clients = useMemo(
    () => groupWorkspaceRows(machineRows, "client", overrides, prices),
    [machineRows, overrides, prices],
  );
  useEffect(() => {
    setPage(0);
  }, [range, scope]);
  const drill = (machine: string, client = scope.client, project = scope.project) => {
    setScope({ ...scope, machine, client, project });
  };
  return (
    <>
      <div className="analytics-chart-layout">
        <WorkspaceTrend rows={rows} overrides={overrides} prices={prices} timeWindow={timeWindow} />
        <WorkspaceClients
          rows={rows}
          overrides={overrides}
          prices={prices}
          onClient={(client) => drill(scope.machine, client, scope.project)}
        />
      </div>
      <section className="workspace-panel token-distribution">
        <div>
          <h2>{text("Token 构成", "Token composition")}</h2>
          <p>{text("输入、缓存与输出的分项计数", "Input, cache and output breakdown")}</p>
        </div>
        <div className="distribution-values">
          {(
            [
              [
                text("未缓存输入", "Uncached input"),
                summary.uncachedInputTokens,
                "#547aaf",
                "estimate-uncached",
              ],
              [text("缓存读取", "Cache reads"), summary.cachedInputTokens, "#228b7a", "estimate-cache-read"],
              [text("缓存写入", "Cache writes"), summary.cacheWriteTokens, "#91aa9e", "estimate-cache-write"],
              [text("输出", "Output"), summary.outputTokens, "#b58c58", "estimate-output-breakdown"],
            ] as const
          ).map(([label, count, color, id]) => (
            <div key={id}>
              <span>
                <i style={{ background: color }} />
                {label}
              </span>
              <strong data-testid={id} title={formatNumber(count)}>
                {formatCompactNumber(count)}
              </strong>
            </div>
          ))}
        </div>
        <div className="distribution-bar" aria-label={text("Token 构成比例", "Token composition share")}>
          {[
            summary.uncachedInputTokens,
            summary.cachedInputTokens,
            summary.cacheWriteTokens,
            summary.outputTokens,
          ].map((count, index) => (
            <span
              key={index}
              style={{
                width: `${summary.totalTokens ? (count / summary.totalTokens) * 100 : 0}%`,
                background: ["#547aaf", "#228b7a", "#91aa9e", "#b58c58"][index],
              }}
            />
          ))}
        </div>
      </section>
      {scope.machine === "all" ? (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[13px] font-semibold">{text("设备用量", "Usage by machine")}</h2>
            <span className="text-xs text-muted-foreground">{text("按设备查看", "Filter by machine")}</span>
          </div>
          <div className="grid gap-3 content-sm:grid-cols-4">
            {fleet.map((item, index) => (
              <button
                data-testid={`machine-${item.key}`}
                key={item.key}
                onClick={() => drill(item.key, scope.client)}
                className="workspace-machine group text-left"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[13px] font-medium">
                    {item.key === "local" ? (
                      <Monitor className="size-4 text-muted-foreground" />
                    ) : (
                      <Server className="size-4 text-muted-foreground" />
                    )}
                    {item.label}
                  </span>
                  <ArrowRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </div>
                <p className="mt-4 text-2xl font-semibold tabular-nums">{formatCompactNumber(item.tokens)}</p>
                <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    {item.models.size} {text("个模型", "models")}
                  </span>
                  <span>{item.latest ? dayjs(item.latest).format("MM-DD") : "—"}</span>
                </div>
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${item.tokens ? Math.max(2, (item.tokens / Math.max(...fleet.map((x) => x.tokens), 1)) * 100) : 0}%`,
                      background: ["#228b7a", "#547aaf", "#b58c58", "#91aa9e"][index % 4],
                    }}
                  />
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <div className="workspace-client-tabs">
          <button aria-pressed={scope.client === "all"} onClick={() => setScope({ ...scope, client: "all" })}>
            {text("全部客户端", "All clients")}
          </button>
          {clients.map((item) => (
            <button
              data-testid={`client-${item.key}`}
              key={item.key}
              aria-pressed={scope.client === item.key}
              onClick={() => setScope({ ...scope, client: item.key })}
            >
              <i className="size-1.5 rounded-full" style={{ background: CLIENT_COLORS[item.key] }} />
              {clientLabel(item.key)}
              <span>{formatCompactNumber(item.tokens)}</span>
            </button>
          ))}
        </div>
      )}
      {scope.project === "all" ? (
        <section className="workspace-panel overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h2 className="text-[13px] font-semibold">{text("项目用量", "Usage by project")}</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {text("按 Token 用量排序", "Ranked by tokens")}
              </p>
            </div>
            <button className="workspace-link" onClick={() => setAnalysisTab("models")}>
              {text("查看模型用量", "View models")}
              <ArrowRight size={14} />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>{text("项目", "Project")}</th>
                  <th>{text("模型", "Models")}</th>
                  <th>Token</th>
                  <th>{text("估算成本 · USD", "Est. cost · USD")}</th>
                  <th>{text("最近记录", "Latest record")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {projects.slice(page * 12, (page + 1) * 12).map((item) => (
                  <tr key={item.key} data-testid="workspace-project-row">
                    <td>
                      <button
                        className="flex max-w-96 items-center gap-2.5 text-left"
                        onClick={() => drill(scope.machine, scope.client, item.key)}
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                          <Folder className="size-3.5 text-muted-foreground" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium" title={item.key}>
                            {item.label}
                          </span>
                          <span className="mt-1 block max-w-72 truncate text-[11px] text-muted-foreground">
                            {item.key}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td>{item.models.size}</td>
                    <td className="font-medium tabular-nums">{formatCompactNumber(item.tokens)}</td>
                    <td className="tabular-nums">
                      {item.tokens > item.unpriced ? usd(item.cost) : text("未计价", "Unpriced")}
                      {item.unpriced > 0 ? (
                        <span className="mt-1 block text-[10px] text-muted-foreground">
                          {text("含未计价部分", "Includes unpriced usage")}
                        </span>
                      ) : null}
                    </td>
                    <td className="text-muted-foreground">{item.latest}</td>
                    <td>
                      <button
                        aria-label={`${text("查看项目", "Explore project")} ${item.label}`}
                        onClick={() => drill(scope.machine, scope.client, item.key)}
                      >
                        <ChevronRight className="size-4 text-muted-foreground" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length ? (
            <p className="p-8 text-center text-sm text-muted-foreground">
              {text("当前筛选范围暂无数据", "No collected records match. Check sources and filters.")}
            </p>
          ) : null}
          {projects.length > 12 ? (
            <div className="flex items-center justify-end gap-3 border-t border-border p-3 text-xs text-muted-foreground">
              <Button size="sm" variant="secondary" disabled={!page} onClick={() => setPage(page - 1)}>
                {text("上一页", "Previous")}
              </Button>
              {page + 1} / {Math.ceil(projects.length / 12)}
              <Button
                size="sm"
                variant="secondary"
                disabled={(page + 1) * 12 >= projects.length}
                onClick={() => setPage(page + 1)}
              >
                {text("下一页", "Next")}
              </Button>
            </div>
          ) : null}
        </section>
      ) : (
        <ModelUsage groups={summary.models} onPricing={() => onNavigate?.("pricing")} />
      )}
      <UsageRecords rows={rows} />
      <details className="analytics-methodology">
        <summary>
          <Info className="size-3.5" />
          {text("统计口径", "Metric definitions")}
        </summary>
        <div>
          <p>
            {text(
              "输入 Token = 未缓存输入 + 缓存读取 + 缓存写入；总 Token = 输入 + 输出。缓存命中率按 Token 加权计算，不是请求命中率。",
              "Input = uncached input + cache reads + cache writes. Total = input + output. Cache hit rate is weighted by tokens, not requests.",
            )}
          </p>
          <p>
            {text(
              "成本按已配置的模型单价估算，未计价记录单独展示。历史汇总和数据异常可在数据源查看。",
              "Costs use configured model rates. Unpriced records and historical aggregates remain separate.",
            )}
          </p>
        </div>
      </details>
    </>
  );
}

function UsageRecords({ rows }: { rows: UsageRecord[] }) {
  const { i18n } = useTranslation(),
    zh = i18n.language.startsWith("zh");
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [rows]);
  const [open, setOpen] = useState(false);
  const sorted = useMemo(
    () =>
      !open
        ? []
        : [...rows].sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0) || b.date.localeCompare(a.date)),
    [rows, open],
  );
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)} className="workspace-panel overflow-hidden">
      <summary className="cursor-pointer px-5 py-4 text-sm font-semibold">
        {zh ? "用量明细" : "Usage records"} · {formatNumber(rows.length)}
      </summary>
      <div className="overflow-x-auto">
        <table className="workspace-table">
          <thead>
            <tr>
              {[
                zh ? "时间" : "Time",
                zh ? "来源 / 客户端" : "Source / client",
                zh ? "项目 / 模型" : "Project / model",
                "Token",
              ].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(page * 50, (page + 1) * 50).map((row) => (
              <tr key={`${row.sourceId}:${row.id}:${row.model}`}>
                <td>{row.timestamp ? dayjs(row.timestamp).format("YYYY-MM-DD HH:mm") : row.date}</td>
                <td>
                  {row.sourceLabel}
                  <span className="block text-muted-foreground">{clientLabel(row.client)}</span>
                </td>
                <td>
                  {row.model}
                  <span className="block max-w-80 truncate text-muted-foreground" title={row.project}>
                    {row.project}
                  </span>
                </td>
                <td>{formatNumber(row.usage.reduce((a, b) => a + b, 0))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 50 ? (
        <div className="flex justify-end gap-3 p-3">
          <Button size="sm" variant="secondary" disabled={!page} onClick={() => setPage(page - 1)}>
            {zh ? "上一页" : "Previous"}
          </Button>
          <span>
            {page + 1}/{Math.ceil(rows.length / 50)}
          </span>
          <Button
            size="sm"
            variant="secondary"
            disabled={(page + 1) * 50 >= rows.length}
            onClick={() => setPage(page + 1)}
          >
            {zh ? "下一页" : "Next"}
          </Button>
        </div>
      ) : null}
    </details>
  );
}
