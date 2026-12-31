import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDownToLine, RefreshCw, Search } from "lucide-react";
import { fetchModelsDev } from "@/lib/modelsDev";
import { openUrl } from "../lib/api";
import { parseRateFields, referencePrice, type Rates } from "../lib/estimate-pricing";
import { updatePriceCatalog } from "../lib/estimate-price-catalog";
import { modelSearchKey, saveEstimateRates, type EstimateGroup } from "../lib/unified-usage";
import { formatNumber } from "../lib/formatters";
import { Button } from "@/components/ui/button";
import { ModelName } from "./model-usage";
import { useUsageWorkspace } from "./usage-workspace-context";

const toFields = (rates: Rates) => rates.map((rate) => (rate === null ? "" : String(rate)));

export function PricingPanel({ groups }: { groups: EstimateGroup[] }) {
  const zh = useTranslation().i18n.language.startsWith("zh");
  const text = (cn: string, en: string) => (zh ? cn : en);
  const {
    overrides,
    setOverrides,
    loading,
    prices,
    priceCatalog,
    savePriceCatalog,
    priceTarget,
    setPriceTarget,
  } = useUsageWorkspace();
  const [busy, setBusy] = useState<"saving" | "updating" | null>(null);
  const [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<{ target: string; fields: string[]; note: string } | null>(null);
  const priceDate = priceCatalog.updatedAt.slice(0, 10);
  const targets = useMemo(
    () =>
      [...groups].sort(
        (a, b) => a.sourceLabel.localeCompare(b.sourceLabel) || a.model.localeCompare(b.model),
      ),
    [groups],
  );
  const selected = targets.find((item) => item.key === priceTarget) ?? targets[0];
  const target = selected?.key;
  const reference = selected && referencePrice(selected.model, prices);
  const custom = target ? overrides[target] : undefined;
  const key = modelSearchKey(query);
  const catalog = Object.keys(prices)
    .sort()
    .filter(
      (name) => modelSearchKey(name).includes(key) || modelSearchKey(prices[name].provider).includes(key),
    );

  const { fields, note } =
    draft && draft.target === target
      ? draft
      : {
          fields: toFields(custom?.rates ?? reference?.rates ?? [null, null, null, null]),
          note: custom?.note ?? "",
        };
  function edit(nextFields: string[], nextNote = note) {
    if (target) setDraft({ target, fields: nextFields, note: nextNote });
    setError("");
    setMessage("");
  }

  async function persist(reset: boolean) {
    if (!target) return;
    setError("");
    setMessage("");
    try {
      const next = { ...overrides };
      if (reset) delete next[target];
      else {
        const rates = parseRateFields(fields);
        if (!note.trim())
          throw new Error(text("请填写单价依据或供应商备注", "Add a price basis or provider note"));
        next[target] = { rates, note: note.trim() };
      }
      setBusy("saving");
      await saveEstimateRates(next);
      setOverrides(next);
      setDraft(null);
      setMessage(
        reset
          ? text("已清除自定义单价", "Custom rates cleared")
          : text("已保存，历史用量已重新估价", "Saved and repriced history"),
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(null);
    }
  }

  async function update() {
    setBusy("updating");
    setError("");
    setMessage("");
    try {
      const next = updatePriceCatalog(await fetchModelsDev(), priceCatalog);
      savePriceCatalog(next);
      setMessage(
        text("参考价格已更新，自定义单价保持不变。", "Reference prices refreshed. Custom rates preserved."),
      );
    } catch (e) {
      setError(text("更新失败，已保留原价格表。", "Update failed. Previous rates retained. ") + String(e));
    } finally {
      setBusy(null);
    }
  }
  const rateLabels = [
    text("未缓存输入", "Uncached input"),
    text("缓存读取", "Cache read"),
    text("缓存写入", "Cache write"),
    text("输出", "Output"),
  ];
  return (
    <section id="estimate-rates" className="space-y-4">
      <div className="panel-heading">
        <div className="text-xs text-muted-foreground" data-testid="reference-price-date">
          {text("参考价日期", "Rate date")} {priceDate} · USD / {text("百万 Token", "1M tokens")}
        </div>
        <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void update()}>
          <RefreshCw size={14} className={busy === "updating" ? "animate-spin" : ""} />
          {busy === "updating"
            ? text("更新中…", "Updating…")
            : text("更新参考价格", "Update reference prices")}
        </Button>
      </div>
      {error && (
        <p role="alert" className="workspace-notice text-error-foreground">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="workspace-notice">
          {message}
        </p>
      )}
      <div className="pricing-grid">
        <section className="workspace-panel price-editor">
          <h2>{text("用量单价", "Usage rates")}</h2>
          {selected ? (
            <fieldset className="space-y-4 min-w-0" disabled={!!busy || loading}>
              <label>
                {text("来源与模型", "Source and model")}
                <select
                  aria-label={text("设置价格的模型", "Model rate target")}
                  value={target}
                  onChange={(e) => {
                    setPriceTarget(e.target.value);
                    setMessage("");
                    setError("");
                    setDraft(null);
                  }}
                >
                  {targets.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.sourceLabel} / {item.model}
                    </option>
                  ))}
                </select>
              </label>
              <div className="text-xs text-muted-foreground">
                {custom ? (
                  text("自定义固定单价", "Custom fixed price")
                ) : reference ? (
                  <button
                    className="workspace-link"
                    onClick={() => void openUrl(reference.source ? "https://models.dev" : reference.url)}
                  >
                    {reference.provider} · {reference.source ?? text("公开参考价", "Reference rates")}
                  </button>
                ) : (
                  <span className="rate-missing">
                    {text("暂无参考价，可手动填写", "No reference price. Enter rates manually.")}
                  </span>
                )}
                {selected.unpricedTokens > 0 &&
                  " · " + formatNumber(selected.unpricedTokens) + text(" Token 未计价", " unpriced tokens")}
              </div>
              <div className="grid grid-cols-2 gap-3">
                {rateLabels.map((label, i) => (
                  <label key={i}>
                    {label}
                    {selected.unpricedUsage[i] > 0 && (
                      <span className="rate-missing ml-1">{text("缺价", "Unpriced")}</span>
                    )}
                    <input
                      aria-label={text("单价 ", "Rate ") + label}
                      inputMode="decimal"
                      placeholder={text("未知", "Unknown")}
                      value={fields[i]}
                      onChange={(e) => {
                        edit(fields.map((value, j) => (j === i ? e.target.value : value)));
                      }}
                    />
                  </label>
                ))}
              </div>
              {reference && [reference.writeShort, reference.writeLong].some((v) => v !== undefined) && (
                <div className="flex flex-wrap gap-3">
                  {[reference.writeShort, reference.writeLong].map((rate, i) => {
                    const ttl = (reference.provider === "Anthropic" ? ["5m", "1h"] : ["30m", "12h"])[i];
                    return rate === undefined ? null : (
                      <button
                        key={ttl}
                        className="workspace-link"
                        onClick={() => {
                          edit(
                            fields.map((value, j) => (j === 2 ? String(rate) : value)),
                            [reference.provider, selected.model, priceDate, ttl + " cache"].join(" / "),
                          );
                        }}
                      >
                        {text("填入写入价", "Use write rate")} · {ttl}
                      </button>
                    );
                  })}
                </div>
              )}
              <label>
                {text("价格依据 / 供应商备注", "Price basis / provider note")}
                <input
                  aria-label={text("价格依据", "Price basis")}
                  value={note}
                  maxLength={250}
                  onChange={(e) => {
                    edit(fields, e.target.value);
                  }}
                />
              </label>
              <p>
                {text(
                  "保存后按固定单价重估该来源与模型的全部日期。留空表示未知，填 0 表示免费。",
                  "Fixed rates apply to all dates for this source and model. Blank means unknown, zero means free.",
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => void persist(false)}>
                  {busy === "saving"
                    ? text("保存中…", "Saving…")
                    : text("保存并重新估价", "Save and reprice")}
                </Button>
                <Button size="sm" variant="outline" disabled={!custom} onClick={() => void persist(true)}>
                  {text("清除自定义价", "Clear custom rates")}
                </Button>
              </div>
            </fieldset>
          ) : (
            <p>
              {text(
                "读取到用量记录后，可按来源与模型设置单价。",
                "Connect usage logs to set per-source rates.",
              )}
            </p>
          )}
        </section>
        <section className="workspace-panel price-catalog">
          <div className="panel-heading">
            <h2>
              {text("参考价目录", "Reference catalog")} <span className="count-label">{catalog.length}</span>
            </h2>
            <label className="model-search">
              <Search size={15} />
              <input
                type="search"
                aria-label={text("搜索参考模型", "Search reference prices")}
                placeholder={text("模型或厂商", "Model or provider")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>
          <div className="price-scroll">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>{text("模型", "Model")}</th>
                  <th>{text("输入", "Input")}</th>
                  <th>{text("缓存读取", "Read")}</th>
                  <th>{text("输出", "Output")}</th>
                  {selected && <th>{text("套用", "Use")}</th>}
                </tr>
              </thead>
              <tbody>
                {catalog.map((name) => {
                  const price = prices[name];
                  return (
                    <tr key={name}>
                      <td>
                        <ModelName name={name} />
                        {price.longThreshold !== undefined && (
                          <small className="block text-muted-foreground">
                            {text("超过 ", "Over ")}
                            {formatNumber(price.longThreshold)} Token
                          </small>
                        )}
                      </td>
                      {[0, 1, 3].map((i) => (
                        <td key={i}>
                          {price.rates[i] ?? "—"}
                          {price.longRates && (
                            <small className="block text-muted-foreground">{price.longRates[i] ?? "—"}</small>
                          )}
                        </td>
                      ))}
                      {selected && (
                        <td>
                          <button
                            className="workspace-link"
                            aria-label={text("套用参考价 ", "Apply rates for ") + name}
                            title={text(
                              "填入短上下文价格，不会自动保存",
                              "Fill in short-context rates without saving",
                            )}
                            disabled={!!busy || loading}
                            onClick={() => {
                              edit(
                                toFields(price.rates),
                                [price.provider, name, priceDate, "Standard short context"].join(" / "),
                              );
                              setMessage(
                                text(
                                  "已填入短上下文单价，请核对后保存。",
                                  "Short-context rates filled. Review before saving.",
                                ),
                              );
                              setError("");
                            }}
                          >
                            <ArrowDownToLine size={16} />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!catalog.length && (
              <p className="workspace-empty">{text("未找到对应参考价", "No matching reference price")}</p>
            )}
          </div>
        </section>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {text(
          "在线更新取自 models.dev 的原厂文本型号。DeepSeek 使用内置峰时价。缓存写入时长未知时，相关 Token 单列。",
          "Online prices use first-party text entries from models.dev. DeepSeek uses bundled peak rates. Writes with unknown retention remain unpriced.",
        )}
      </p>
    </section>
  );
}
