import { useId, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import dayjs from "dayjs";
import { useTranslation } from "react-i18next";
import { formatCompactNumber, formatNumber, formatPercent, usd } from "@/tokenvane/lib/formatters";
import { clientLabel } from "@/tokenvane/lib/remote-usage";
import { CLIENT_COLORS, groupWorkspaceRows, workspaceTimeline } from "@/tokenvane/lib/usage-workspace";
import type { UsageRecord } from "@/tokenvane/lib/unified-usage";
import type { RateOverrides, ReferencePrices } from "@/tokenvane/lib/estimate-pricing";
import type { TimeWindow } from "@/tokenvane/lib/workspace-time";

const tooltipStyle = {
  background: "var(--bg-card)",
  border: "1px solid hsl(var(--border))",
  borderRadius: 8,
  padding: 12,
  fontSize: 12,
  boxShadow: "0 8px 30px rgb(0 0 0 / .08)",
};
export function WorkspaceTrend({
  rows,
  overrides,
  prices,
  timeWindow,
  compact = false,
}: {
  rows: UsageRecord[];
  overrides: RateOverrides;
  prices?: ReferencePrices;
  timeWindow?: TimeWindow;
  compact?: boolean;
}) {
  const { i18n } = useTranslation(),
    zh = i18n.language.startsWith("zh");
  const [metric, setMetric] = useState<"tokens" | "input" | "output" | "cache" | "cost">("tokens");
  const timeline = useMemo(
    () => workspaceTimeline(rows, overrides, timeWindow, prices),
    [rows, overrides, timeWindow, prices],
  );
  const id = useId().replaceAll(":", "");
  const format =
    metric !== "cost" ? formatCompactNumber : (value: number) => `$${formatCompactNumber(value)}`;
  return (
    <section
      className="workspace-panel min-w-0 p-5"
      data-testid="workspace-trend"
      data-interval={timeline.interval}
      data-buckets={timeline.points.length}
      data-chart-tokens={timeline.points.reduce((sum, point) => sum + point.tokens, 0)}
    >
      <div className="panel-heading mb-4">
        <div>
          <h2 className="text-section font-semibold">
            {compact ? (zh ? "最近 7 天" : "Last 7 days") : zh ? "用量趋势" : "Usage over time"}
          </h2>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {zh
              ? `按${{ hour: "小时", day: "日", week: "周", month: "月" }[timeline.interval]}汇总`
              : `Grouped by ${timeline.interval}`}{" "}
            · {metric !== "cost" ? "Token" : "USD"}
          </p>
        </div>
        {!compact && (
          <div className="workspace-segment" aria-label={zh ? "图表指标" : "Chart metric"}>
            {(
              [
                ["tokens", zh ? "总量" : "Total"],
                ["input", zh ? "输入" : "Input"],
                ["output", zh ? "输出" : "Output"],
                ["cache", zh ? "缓存" : "Cache"],
                ["cost", zh ? "成本" : "Cost"],
              ] as const
            ).map(([key, label]) => (
              <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="workspace-trend-canvas h-[220px] min-w-0">
        {timeline.points.length ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={timeline.points} margin={{ top: 12, left: 0, right: 16, bottom: 0 }}>
              <defs>
                <linearGradient id={`usage-${id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-accent)" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="var(--chart-accent)" stopOpacity={0.015} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="2 5" />
              <XAxis
                dataKey={timeline.interval === "hour" ? "label" : "date"}
                axisLine={false}
                tickLine={false}
                minTickGap={compact ? 16 : 45}
                tickMargin={10}
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                tickFormatter={(value) =>
                  timeline.interval === "hour"
                    ? String(value).slice(-5)
                    : dayjs(value).format(timeline.interval === "month" ? "YY/MM" : "MM/DD")
                }
              />
              <YAxis
                width={compact ? 50 : 65}
                axisLine={false}
                tickLine={false}
                tickMargin={10}
                tickCount={4}
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                tickFormatter={format}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value) => [
                  metric !== "cost" ? formatNumber(Number(value)) : usd(Number(value), 4),
                  metric !== "cost"
                    ? {
                        tokens: "Token",
                        input: zh ? "输入 Token" : "Input tokens",
                        output: zh ? "输出 Token" : "Output tokens",
                        cache: zh ? "缓存读取" : "Cache reads",
                      }[metric]
                    : zh
                      ? "估算成本"
                      : "Estimated cost",
                ]}
                labelFormatter={(value) =>
                  `${timeline.interval === "hour" && timeWindow?.kind !== "24h" ? `${timeWindow?.startDate ?? ""} ` : ""}${value}${timeline.interval === "week" ? (zh ? " 起的一周" : " · week") : timeline.interval === "month" ? (zh ? " 所在月" : " · month") : ""}`
                }
              />
              <Area
                type="monotone"
                dataKey={metric}
                stroke="var(--chart-accent)"
                strokeWidth={2.5}
                fill={`url(#usage-${id})`}
                isAnimationActive={false}
                dot={
                  timeline.points.length === 1 || compact
                    ? { r: 3, fill: "var(--chart-accent)", stroke: "var(--bg-card)", strokeWidth: 1.5 }
                    : false
                }
                activeDot={{ r: 5, stroke: "var(--bg-card)", strokeWidth: 3 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {zh ? "当前筛选范围暂无数据" : "No collected records in this range"}
          </div>
        )}
      </div>
      {timeline.unassignedTokens > 0 ? (
        <p
          className="mt-3 text-xs leading-relaxed text-warning-foreground"
          data-testid="workspace-unassigned-hours"
        >
          {zh
            ? `${formatNumber(timeline.unassignedTokens)} Token 缺少小时信息，已计入总量。`
            : `${formatNumber(timeline.unassignedTokens)} tokens have a date only. They remain in the daily total but cannot be assigned to an hour. Re-sync to recover retained timestamps.`}
        </p>
      ) : null}
    </section>
  );
}
export function WorkspaceClients({
  rows,
  overrides,
  prices,
  onClient,
}: {
  rows: UsageRecord[];
  overrides: RateOverrides;
  prices?: ReferencePrices;
  onClient: (client: string) => void;
}) {
  const { i18n } = useTranslation(),
    zh = i18n.language.startsWith("zh");
  const groups = useMemo(
    () => groupWorkspaceRows(rows, "client", overrides, prices),
    [rows, overrides, prices],
  );
  const total = groups.reduce((sum, row) => sum + row.tokens, 0);
  return (
    <section className="workspace-panel p-5" data-testid="workspace-clients">
      <h2 className="text-[13px] font-semibold">{zh ? "客户端构成" : "Usage by client"}</h2>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {zh ? "按 Token 用量分布" : "Share of token usage"}
      </p>
      <div className="relative mx-auto mt-1 h-[132px] max-w-64">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={groups}
              dataKey="tokens"
              nameKey="key"
              innerRadius={42}
              outerRadius={54}
              paddingAngle={groups.length > 1 ? 4 : 0}
              stroke="none"
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
            >
              {groups.map((row) => (
                <Cell key={row.key} fill={CLIENT_COLORS[row.key] ?? "#8d99a8"} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value, name) => [formatCompactNumber(Number(value)), clientLabel(String(name))]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tabular-nums">{groups.length}</span>
          <span className="mt-1 text-xs text-muted-foreground">{zh ? "个客户端" : "clients"}</span>
        </div>
      </div>
      <div className="space-y-1">
        {groups.map((row) => (
          <button
            key={row.key}
            onClick={() => onClient(row.key)}
            className="flex w-full items-center justify-between gap-2 rounded-md px-1 py-1.5 text-xs hover:bg-muted"
          >
            <span className="flex min-w-0 items-center gap-2 text-left">
              <i
                className="size-2 shrink-0 rounded-full"
                style={{ background: CLIENT_COLORS[row.key] ?? "#8d99a8" }}
              />
              <span data-testid="workspace-client-name" className="truncate" title={clientLabel(row.key)}>
                {clientLabel(row.key)}
              </span>
            </span>
            <span className="flex shrink-0 gap-2 tabular-nums">
              <span className="text-muted-foreground">{formatPercent(total ? row.tokens / total : 0)}</span>
              <span className="w-12 text-right font-medium">{formatCompactNumber(row.tokens)}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
