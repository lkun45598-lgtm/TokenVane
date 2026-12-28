import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { QuotaBreakdownChevron, QuotaBreakdownRow } from "./QuotaBreakdown";
import { TonedText, TONE_FILL } from "./QuotaLines";
import {
  barPercent,
  formatRelativeTime,
  resetText,
  type QuotaLine,
} from "./quotaRules";
import type { AccountQuotaState } from "@/components/settings/auth/AccountQuota";

export interface AccountQuotaOverviewProps {
  state: Exclude<AccountQuotaState, null>;
  login: string;
  queriedAt?: number | null;
  now: number;
  loading: boolean;
  onRefresh: () => void;
  refreshDisabled?: boolean;
  refreshHint?: string;
}

// A spacious presentation of the same account rows; no tiers or reset credits are dropped.
export function AccountQuotaOverview({
  state,
  login,
  queriedAt,
  now,
  loading,
  onRefresh,
  refreshDisabled,
  refreshHint,
}: AccountQuotaOverviewProps) {
  const { t, i18n } = useTranslation(),
    zh = i18n.language.startsWith("zh");
  const rows = state.kind === "rows" ? state.rows : [];
  const hasBar = (line: QuotaLine) =>
    !line.breakdown &&
    Number.isFinite(line.left) &&
    (line.window !== undefined || line.bar !== undefined);
  const windows = rows.filter((row) => hasBar(row.line)),
    extras = rows.filter((row) => !hasBar(row.line));
  const ago = queriedAt ? formatRelativeTime(queriedAt, now, t) : "";
  return (
    <div className="home-quota-overview" data-testid="home-quota-overview">
      {state.kind === "rows" && state.notice ? (
        <p className="home-quota-message">{state.notice}</p>
      ) : null}
      {windows.length ? (
        <div className="home-quota-windows">
          {windows.map(({ label, line }) => (
            <div
              key={line.key}
              className="home-quota-window"
              title={line.detail}
            >
              <div className="home-quota-window-heading">
                <span>{label}</span>
                <strong>
                  <TonedText text={line.value ?? line.text} line={line} />
                </strong>
              </div>
              <div
                className="home-quota-track"
                role="progressbar"
                aria-label={`${label} ${line.value ?? line.text}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={barPercent(line)}
              >
                <span
                  className={TONE_FILL[line.tone]}
                  style={{ width: `${barPercent(line)}%` }}
                />
              </div>
              <span className="home-quota-reset">
                {resetText(t, line, now) ??
                  (line.resetsAt
                    ? zh
                      ? "重置时间已过，刷新后查看"
                      : "Reset time passed; refresh quota"
                    : zh
                      ? "未提供恢复时间"
                      : "Reset time unavailable")}
              </span>
              {line.caption ? (
                <span className="home-quota-caption">{line.caption}</span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {extras.length ? (
        <div className="home-quota-extras">
          {extras.map(({ label, line }) => {
            const content = (
              <>
                <span className="home-quota-extra-title">{label}</span>
                <span className="home-quota-extra-value">
                  <TonedText text={line.value ?? line.text} line={line} />
                  {line.breakdown ? <QuotaBreakdownChevron /> : null}
                </span>
                {line.caption ? (
                  <span className="home-quota-caption">{line.caption}</span>
                ) : null}
                {line.resetsAt ? (
                  <span className="home-quota-caption">
                    {resetText(t, line, now) ?? line.resetsAt}
                  </span>
                ) : null}
              </>
            );
            return line.breakdown ? (
              <QuotaBreakdownRow
                key={line.key}
                line={line}
                breakdown={line.breakdown}
                className="home-quota-extra-row"
              >
                {content}
              </QuotaBreakdownRow>
            ) : (
              <div
                key={line.key}
                className="home-quota-extra-row"
                title={line.detail}
              >
                {content}
              </div>
            );
          })}
        </div>
      ) : null}
      {state.kind === "note" ? (
        <p className="home-quota-message">{state.text}</p>
      ) : state.kind === "failed" ? (
        <div role="alert" className="home-quota-message text-danger-text">
          <p>{zh ? "额度查询失败" : "Quota query failed"}</p>
          <p className="mt-1 break-words text-muted-foreground">
            {state.reason}
          </p>
        </div>
      ) : state.kind === "loading" ? (
        <p className="home-quota-message">
          {zh ? "正在查询额度…" : "Checking quota…"}
        </p>
      ) : null}
      <div className="home-quota-refresh">
        <span>
          {ago
            ? zh
              ? `${ago}更新`
              : `Updated ${ago}`
            : zh
              ? "尚未查询"
              : "Not checked yet"}
        </span>
        <button
          type="button"
          disabled={loading || refreshDisabled}
          onClick={onRefresh}
          title={refreshHint}
          aria-label={
            zh ? `刷新 ${login} 的额度` : `Refresh quota for ${login}`
          }
          aria-busy={loading}
        >
          <RefreshCw
            className={cn("size-3.5", loading && "motion-safe:animate-spin")}
          />
          <span>
            {loading ? (zh ? "查询中" : "Checking") : zh ? "刷新" : "Refresh"}
          </span>
        </button>
      </div>
    </div>
  );
}
