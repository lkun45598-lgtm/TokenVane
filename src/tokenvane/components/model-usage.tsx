import { Fragment, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, Boxes, ChevronRight, Search } from "lucide-react";
import { ProviderIcon } from "@/components/ProviderIcon";
import { formatCompactNumber as compact, formatNumber, formatPercent, usd } from "../lib/formatters";
import { modelBreakdown, modelSearchKey, type EstimateGroup } from "../lib/unified-usage";
import { EMPTY_SCOPE } from "../lib/usage-workspace";
import { useUsageWorkspace } from "./usage-workspace-context";

type Model = ReturnType<typeof modelBreakdown>[number];

// Artwork only. Never resolve a model's identity or price from its prefix.
const icons: Record<string, string> = {
  gpt: "openai",
  o1: "openai",
  o3: "openai",
  o4: "openai",
  claude: "claude",
  gemini: "gemini",
  deepseek: "deepseek",
  glm: "chatglm",
  grok: "grok",
  kimi: "kimi",
  minimax: "minimax",
  qwen: "qwen",
};

export function ModelName({ name }: { name: string }) {
  const family = name.toLowerCase().match(/^(o[134]|[a-z]+)/)?.[0] ?? "";
  const icon = Object.hasOwn(icons, family) ? icons[family] : undefined;
  return (
    <span className="model-name" title={name}>
      <span aria-hidden="true">
        {icon ? <ProviderIcon icon={icon} name={family} size={18} /> : <Boxes size={17} />}
      </span>
      <span>{name}</span>
    </span>
  );
}

export function ModelPreview({
  models,
  total,
  onOpen,
}: {
  models: Model[];
  total: number;
  onOpen: (name?: string) => void;
}) {
  const zh = useTranslation().i18n.language.startsWith("zh");
  const top = models.slice(0, 5);
  return (
    <section className="workspace-panel home-models" data-testid="home-models">
      <div className="panel-heading">
        <h2>
          {zh ? "模型分布" : "Model share"}
          {models.length > 5 && (
            <span className="count-label">
              {zh ? "前 5 / " : "Top 5 of "}
              {models.length}
            </span>
          )}
        </h2>
        <button className="workspace-link" onClick={() => onOpen()}>
          {zh ? "全部历史模型" : "All models · all time"}
          <ArrowRight size={14} />
        </button>
      </div>
      {models.length ? (
        <div className="home-model-list">
          <div className="model-composition" aria-hidden="true">
            {top.map((model) => (
              <i key={model.model} style={{ width: total ? model.totalTokens / total * 100 + "%" : 0 }} />
            ))}
          </div>
          {top.map((item) => {
            const share = total ? item.totalTokens / total : 0;
            return (
              <button key={item.model} onClick={() => onOpen(item.model)}>
                <i aria-hidden="true" />
                <ModelName name={item.model} />
                <strong title={formatNumber(item.totalTokens)}>{compact(item.totalTokens)}</strong>
                <span className="text-muted-foreground">{formatPercent(share)}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="workspace-empty">
          {zh ? "所选时段没有用量，可查看历史模型。" : "No usage this period. Try all models."}
        </p>
      )}
    </section>
  );
}

function ModelCost({ item }: { item: Pick<Model, "pricedTokens" | "unpricedTokens" | "cost"> }) {
  const zh = useTranslation().i18n.language.startsWith("zh");
  if (!item.pricedTokens) return <span className="rate-missing">{zh ? "未计价" : "Unpriced"}</span>;
  return (
    <span title={usd(item.cost, 6)}>
      {usd(item.cost, 4)}
      {!!item.unpricedTokens && (
        <small className="rate-missing block">{zh ? "部分未计价" : "Partially priced"}</small>
      )}
    </span>
  );
}

export function ModelUsage({ groups, onPricing }: { groups: EstimateGroup[]; onPricing: () => void }) {
  const zh = useTranslation().i18n.language.startsWith("zh");
  const { data, range, scope, setScope, setRange, setAnalysisTab, setPriceTarget } = useUsageWorkspace();
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState("tokens");
  const [missing, setMissing] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const models = useMemo(() => modelBreakdown(groups), [groups]);
  const allTime = range === "all" && Object.values(scope).every((v) => !v || v === "all");
  const key = modelSearchKey(query);
  const archived = useMemo(() => {
    if (!allTime || missing) return [];
    const detailed = new Set(models.map((m) => m.model));
    const archivedNames = new Set<string>();
    for (const source of data?.sources ?? []) {
      for (const item of source.historicalSummaries ?? []) {
        const name = item.model;
        if (!name || detailed.has(name)) continue;
        if (modelSearchKey(name).includes(key) || modelSearchKey(source.label).includes(key))
          archivedNames.add(name);
      }
    }
    return [...archivedNames].sort();
  }, [allTime, models, data, missing, key]);
  const filtered = models.filter(
    (m) =>
      (!missing || m.unpricedTokens > 0) &&
      (modelSearchKey(m.model).includes(key) ||
        m.sources.some((s) => modelSearchKey(s.sourceLabel).includes(key))),
  );
  if (order === "missing") filtered.sort((a, b) => b.unpricedTokens - a.unpricedTokens);
  if (order === "latest") filtered.sort((a, b) => b.date.localeCompare(a.date));
  if (order === "cost") filtered.sort((a, b) => b.cost - a.cost);
  if (order === "name") filtered.sort((a, b) => a.model.localeCompare(b.model));
  const total = models.reduce((n, m) => n + m.totalTokens, 0);

  return (
    <section className="workspace-panel model-browser" data-testid="model-usage">
      <div className="panel-heading">
        <h2>
          {zh ? "模型明细" : "Models"}{" "}
          <span className="count-label">
            {filtered.length} / {models.length}
          </span>
        </h2>
        {!allTime && (
          <button
            className="workspace-link"
            onClick={() => {
              setRange("all");
              setScope(EMPTY_SCOPE);
              setAnalysisTab("models");
              setMissing(false);
              setQuery("");
            }}
          >
            {zh ? "查看全部历史模型" : "Show all models across history"}
            <ArrowRight size={14} />
          </button>
        )}
      </div>
      <div className="model-toolbar">
        <label className="model-search">
          <Search size={16} />
          <input
            type="search"
            aria-label={zh ? "搜索模型或来源" : "Search models or sources"}
            placeholder={zh ? "搜索模型或来源" : "Search models or sources"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button className="model-toggle" aria-pressed={missing} onClick={() => setMissing(!missing)}>
          {zh ? "含未计价用量" : "With unpriced tokens"} · {models.filter((m) => m.unpricedTokens > 0).length}
        </button>
        <select
          className="model-order"
          aria-label={zh ? "模型排序" : "Sort models"}
          value={order}
          onChange={(e) => setOrder(e.target.value)}
        >
          <option value="tokens">{zh ? "按 Token 量" : "Most tokens"}</option>
          <option value="missing">{zh ? "按未计价量" : "Most unpriced tokens"}</option>
          <option value="latest">{zh ? "按最近使用" : "Most recent"}</option>
          <option value="cost">{zh ? "按估算费用" : "Highest cost"}</option>
          <option value="name">{zh ? "按名称" : "Model name"}</option>
        </select>
      </div>
      <div className="overflow-x-auto">
        <table data-testid="estimate-model-table" className="workspace-table model-table">
          <thead>
            <tr>
              {(zh
                ? ["模型", "Token", "用量占比", "记录", "估算费用 · USD", "最近使用"]
                : ["Model", "Tokens", "Share", "Records", "Est. cost · USD", "Last used"]
              ).map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => {
              const share = total ? item.totalTokens / total : 0;
              const open = expanded === item.model;
              return (
                <Fragment key={item.model}>
                  <tr className={open ? "model-open" : undefined}>
                    <td>
                      <button
                        className="model-expand"
                        aria-expanded={open}
                        onClick={() => setExpanded(open ? null : item.model)}
                      >
                        <ChevronRight size={14} />
                        <ModelName name={item.model} />
                      </button>
                    </td>
                    <td title={formatNumber(item.totalTokens)}>
                      <strong>{compact(item.totalTokens)}</strong>
                    </td>
                    <td>
                      <div className="model-share">
                        <span className="usage-bar">
                          <i style={{ width: share * 100 + "%" }} />
                        </span>
                        {formatPercent(share)}
                      </div>
                    </td>
                    <td>{formatNumber(item.calls)}</td>
                    <td>
                      <ModelCost item={item} />
                    </td>
                    <td>{item.date}</td>
                  </tr>
                  {open && (
                    <tr className="model-detail">
                      <td colSpan={6}>
                        <div className="panel-heading">
                          <strong>{item.model}</strong>
                          <button
                            className="workspace-link"
                            onClick={() => {
                              setScope({ ...scope, model: item.model });
                              setAnalysisTab("overview");
                            }}
                          >
                            {zh ? "查看趋势与项目" : "Trends & projects"}
                            <ArrowRight size={14} />
                          </button>
                        </div>
                        {item.sources.map((source) => (
                          <div className="model-source" key={source.key}>
                            <strong>{source.sourceLabel}</strong>
                            {source.usage.map((v, i) => (
                              <div key={i} title={formatNumber(v)}>
                                <small>
                                  {
                                    (zh
                                      ? ["未缓存输入", "缓存读取", "缓存写入", "输出"]
                                      : ["Uncached", "Cache read", "Cache write", "Output"])[i]
                                  }
                                </small>
                                {compact(v)}
                                {source.unpricedUsage[i] > 0 && (
                                  <small className="rate-missing">
                                    {zh ? "未计价 " : "Unpriced "}
                                    {compact(source.unpricedUsage[i])}
                                  </small>
                                )}
                              </div>
                            ))}
                            <div>
                              <small>{zh ? "缓存命中率" : "Cache hit"}</small>
                              {source.totalTokens > source.usage[3]
                                ? formatPercent(source.usage[1] / (source.totalTokens - source.usage[3]))
                                : "—"}
                            </div>
                            <div>
                              <small>{zh ? "估算费用" : "Est. cost"}</small>
                              <ModelCost item={source} />
                            </div>
                            <button
                              className="workspace-link"
                              onClick={() => {
                                setPriceTarget(source.key);
                                onPricing();
                              }}
                            >
                              {zh ? "设置单价" : "Set rates"}
                            </button>
                          </div>
                        ))}
                        {item.unpricedTokens > 0 && (
                          <p className="rate-missing">
                            {formatNumber(item.unpricedTokens)}{" "}
                            {zh ? "Token 缺少单价，已计入用量。" : "tokens counted without a price."}
                          </p>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {archived.length > 0 && (
        <section className="space-y-3 border-t border-border p-5" data-testid="summary-only-models">
          <h3 className="text-body font-semibold">
            {zh ? "仅在旧汇总中出现" : "Only in retained summaries"} · {archived.length}
          </h3>
          <p className="text-xs text-muted-foreground">
            {zh
              ? "缺少可去重的逐条记录，未加入上方总数。可在“数据来源 → 数据覆盖与诊断”查看原始汇总。"
              : "No request IDs for deduplication. Excluded from totals. See Data sources → Coverage & diagnostics."}
          </p>
          <div className="flex flex-wrap gap-5">
            {archived.map((name) => (
              <ModelName name={name} key={name} />
            ))}
          </div>
        </section>
      )}
      {!filtered.length && !archived.length && (
        <div className="workspace-empty">
          {zh ? "没有匹配的模型" : "No matching models"}
          {(query || missing) && (
            <button
              className="workspace-link"
              onClick={() => {
                setQuery("");
                setMissing(false);
              }}
            >
              {zh ? "清除搜索条件" : "Clear search"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
