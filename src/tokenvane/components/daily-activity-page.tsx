import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { useTranslation } from "react-i18next";
import dayjs from "dayjs";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Info,
  RefreshCw,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Button } from "./ui/button";
import { WorkspaceFilters } from "./workspace-filters";
import { useUsageWorkspace } from "./usage-workspace-context";
import {
  activityLevel,
  activityThresholds,
  dailyActivity,
  type ActivityDay,
} from "../lib/daily-activity";
import { scopeRows } from "../lib/usage-workspace";
import { formatCompactNumber, formatNumber } from "../lib/formatters";
import { usd } from "./workspace-charts";

export function DailyActivityPage({
  onDay,
}: {
  onDay: (date: string) => void;
}) {
  const { i18n } = useTranslation(),
    zh = i18n.language.startsWith("zh");
  const text = (cn: string, en: string) => (zh ? cn : en);
  const { data, unique, overrides, prices, scope, now, refresh, loading, error } =
    useUsageWorkspace();
  const zone =
    data?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = dayjs(now).tz(zone).format("YYYY-MM-DD"),
    currentYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(currentYear),
    [metric, setMetric] = useState<"tokens" | "cost">("tokens"),
    [focusDate, setFocusDate] = useState("");
  useEffect(() => {
    void refresh(false);
  }, [refresh]);
  const records = useMemo(
    () => scopeRows(unique.records, scope),
    [unique, scope],
  );
  const activity = useMemo(
    () => dailyActivity(records, overrides, year, today, prices),
    [records, overrides, year, today, prices],
  );
  const years = useMemo(
    () =>
      [
        ...new Set([
          currentYear,
          ...unique.records
            .filter((row) => row.date <= today)
            .map((row) => Number(row.date.slice(0, 4)))
            .filter((value) => value >= 1900 && value <= currentYear),
        ]),
      ].sort((a, b) => b - a),
    [unique, currentYear, today],
  );
  const thresholds = useMemo(
    () => activityThresholds(activity.days.map((day) => day[metric])),
    [activity, metric],
  );
  const tabDate = activity.days.some(
    (day) => day.date === focusDate && !day.future,
  )
    ? focusDate
    : activity.days.filter((day) => !day.future).at(-1)?.date;
  const keyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    day: ActivityDay,
  ) => {
    const offset = (
      { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 } as Record<
        string,
        number
      >
    )[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    const date = dayjs.utc(day.date).add(offset, "day").format("YYYY-MM-DD");
    const target = event.currentTarget
      .closest("[data-testid=activity-calendar]")
      ?.querySelector<HTMLButtonElement>(
        `button[data-date="${date}"]:not(:disabled)`,
      );
    target?.focus();
  };
  const dateText = (date: string) =>
    dayjs.utc(date).format(zh ? "M月D日" : "MMM D");
  const valueText = (day: ActivityDay) =>
    `${formatNumber(day.tokens)} Token · ${formatNumber(day.records)} ${text("条记录", "records")}`;
  const summary = [
    {
      id: "total",
      label: text("累计 Token", "Total tokens"),
      value: formatCompactNumber(activity.totalTokens),
      exact: formatNumber(activity.totalTokens),
      detail: `${year} ${text("年 · 当前筛选", "· current filters")}`,
    },
    {
      id: "peak",
      label: text("单日用量峰值", "Peak daily tokens"),
      value: formatCompactNumber(activity.peak?.tokens ?? 0),
      exact: formatNumber(activity.peak?.tokens ?? 0),
      detail: activity.peak
        ? dateText(activity.peak.date)
        : text("暂无已采集用量", "No collected usage"),
    },
    {
      id: "active",
      label: text("活跃天数", "Active days"),
      value: String(activity.activeDays),
      detail: text(
        `${year} 年有 Token 记录的天数`,
        `Days with tokens in ${year}`,
      ),
    },
    {
      id: "longest",
      label: text("最长连续天数", "Longest streak"),
      value: String(activity.longestStreak),
      detail: text(`${year} 年内连续活跃`, `${year} consecutive active days`),
    },
    {
      id: "current",
      label: text("当前连续天数", "Current streak"),
      value: String(activity.currentStreak),
      detail: text(
        "截至今天或昨天 · 可跨年",
        "Through today or yesterday · across years",
      ),
    },
  ];
  return (
    <section
      className="workspace-page space-y-6"
      data-testid="daily-activity-page"
      data-year={year}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <CalendarDays className="size-4 text-muted-foreground" />
            {text("每日用量，一年尽览", "A year of daily usage")}
          </h2>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {text(
              "颜色深浅代表每天的已采集用量，点击日期查看当天明细。",
              "Color shows collected daily usage. Select a date to explore that day.",
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            aria-label={text("上一年", "Previous year")}
            disabled={year <= Math.min(...years)}
            onClick={() => setYear(year - 1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Select
            value={String(year)}
            onValueChange={(value) => setYear(Number(value))}
          >
            <SelectTrigger
              className="w-28"
              aria-label={text("活动年份", "Activity year")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([...years, year])]
                .sort((a, b) => b - a)
                .map((value) => (
                  <SelectItem key={value} value={String(value)}>
                    {value}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="sm"
            aria-label={text("下一年", "Next year")}
            disabled={year >= currentYear}
            onClick={() => setYear(year + 1)}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
      <WorkspaceFilters />
      {error ? (
        <div role="alert" className="workspace-notice">
          {error}
        </div>
      ) : null}
      {loading && !data ? (
        <div className="workspace-panel flex items-center gap-3 p-8 text-sm text-muted-foreground">
          <RefreshCw className="size-4 animate-spin" />
          {text("正在加载用量数据", "Reading usage records…")}
        </div>
      ) : (
        <>
          <div className="analytics-kpi-grid activity-summary">
            {summary.map((item) => (
              <div key={item.id} className="analytics-kpi">
                <p>{item.label}</p>
                <strong
                  data-testid={`activity-${item.id}`}
                  title={item.exact ?? item.value}
                >
                  {item.value}
                </strong>
                <span>{item.detail}</span>
              </div>
            ))}
          </div>
          <section
            className="workspace-panel p-5"
            data-testid="activity-calendar"
            data-columns={activity.columns}
            data-total-tokens={activity.totalTokens}
            data-metric={metric}
          >
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold">
                  {text("Token 活动", "Token activity")}
                </h3>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {year} · {zone} · {text("每天一格", "one cell per day")}
                </p>
              </div>
              <div
                className="workspace-segment"
                aria-label={text("热力图指标", "Heatmap metric")}
              >
                <button
                  aria-pressed={metric === "tokens"}
                  onClick={() => setMetric("tokens")}
                >
                  Token
                </button>
                <button
                  aria-pressed={metric === "cost"}
                  onClick={() => setMetric("cost")}
                >
                  {text("估算费用", "Estimated cost")}
                </button>
              </div>
            </div>
            <TooltipProvider delayDuration={100}>
              <div className="activity-calendar-scroll">
                <div
                  className="activity-calendar-layout"
                  style={
                    { "--activity-columns": activity.columns } as CSSProperties
                  }
                >
                  <div className="activity-months">
                    {activity.months.map((month) => (
                      <span
                        key={month.month}
                        style={{ gridColumn: month.column }}
                      >
                        {zh
                          ? `${month.month}月`
                          : dayjs
                              .utc(
                                `${year}-${String(month.month).padStart(2, "0")}-01`,
                              )
                              .format("MMM")}
                      </span>
                    ))}
                  </div>
                  <div className="activity-weekdays" aria-hidden="true">
                    {(zh
                      ? ["一", "二", "三", "四", "五", "六", "日"]
                      : ["M", "T", "W", "T", "F", "S", "S"]
                    ).map((label, index) => (
                      <span key={index}>{index % 2 === 0 ? label : ""}</span>
                    ))}
                  </div>
                  <div
                    className="activity-grid"
                    aria-label={text(
                      `${year} 年每日用量`,
                      `${year} daily usage`,
                    )}
                  >
                    {activity.cells.map((day, index) =>
                      day ? (
                        <Tooltip key={day.date}>
                          <TooltipTrigger asChild>
                            <button
                              className="activity-cell"
                              data-date={day.date}
                              data-tokens={day.tokens}
                              data-cost={day.cost}
                              data-level={activityLevel(
                                day[metric],
                                thresholds,
                              )}
                              data-future={day.future || undefined}
                              disabled={day.future}
                              tabIndex={day.date === tabDate ? 0 : -1}
                              aria-label={`${day.date}，${day.future ? text("未来日期", "Future date") : valueText(day)}`}
                              onFocus={() => setFocusDate(day.date)}
                              onKeyDown={(event) => keyDown(event, day)}
                              onClick={() => onDay(day.date)}
                            />
                          </TooltipTrigger>
                          <TooltipContent className="rounded-lg border border-border bg-surface p-3 text-foreground shadow-lg">
                            <div className="space-y-1 text-xs">
                              <p className="font-semibold">{day.date}</p>
                              <p>{valueText(day)}</p>
                              <p>
                                {text("估算费用", "Estimated cost")}{" "}
                                {day.tokens > day.unpricedTokens
                                  ? usd(day.cost, 4)
                                  : day.tokens
                                    ? text("未计价", "Unpriced")
                                    : "—"}
                              </p>
                              {day.unpricedTokens > 0 ? (
                                <p className="text-muted-foreground">
                                  {text("另有未计价", "Unpriced")}{" "}
                                  {formatCompactNumber(day.unpricedTokens)}{" "}
                                  Token
                                </p>
                              ) : null}
                              {!day.records ? (
                                <p className="text-muted-foreground">
                                  {text(
                                    "当天未采集到用量记录",
                                    "No collected records for this day",
                                  )}
                                </p>
                              ) : null}
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        <span
                          key={`blank-${index}`}
                          className="activity-cell activity-cell-padding"
                          aria-hidden="true"
                        />
                      ),
                    )}
                  </div>
                </div>
              </div>
            </TooltipProvider>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
              <span>
                {text("选中年度合计", "Year total")}:{" "}
                {metric === "tokens"
                  ? `${formatNumber(activity.totalTokens)} Token`
                  : activity.totalTokens > activity.unpricedTokens
                    ? usd(activity.cost, 4)
                    : "—"}
                {metric === "cost" && activity.unpricedTokens > 0
                  ? text(
                      ` · ${formatCompactNumber(activity.unpricedTokens)} Token 未计价`,
                      ` · ${formatCompactNumber(activity.unpricedTokens)} tokens unpriced`,
                    )
                  : ""}
              </span>
              <div className="activity-legend">
                <span>{text("少", "Less")}</span>
                {[0, 1, 2, 3, 4].map((level) => (
                  <i key={level} className="activity-cell" data-level={level} />
                ))}
                <span>{text("多", "More")}</span>
              </div>
            </div>
            {!activity.activeDays ? (
              <p className="mt-5 text-sm text-muted-foreground">
                {text(
                  "该年度和筛选范围内暂无已采集用量，可以切换年份或检查数据源。",
                  "No collected usage for these filters and year. Try another year or check data sources.",
                )}
              </p>
            ) : null}
          </section>
          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {text(
                "按所选时区的自然日汇总，沿用跨设备去重规则。空白格表示未采集到记录，不保证当天没有使用；费用仅计算已配置单价的部分。热力图按全年展示，不受总览的日期范围限制。",
                "Uses calendar dates in the selected timezone and cross-device deduplication. Empty cells mean no collected records. Costs cover priced tokens only. This view always displays the whole year, independently of the Overview date range.",
              )}
            </span>
          </p>
        </>
      )}
    </section>
  );
}
