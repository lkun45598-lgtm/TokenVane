import {useEffect,useMemo,useState} from "react";
import {useTranslation} from "react-i18next";
import {Settings2} from "lucide-react";
import {Button} from "@/tokenvane/components/ui/button";
import {openUrl} from "@/tokenvane/lib/api";
import {PRICE_CHECKED_AT,REFERENCE_PRICES,parseRateFields,rateKey,referencePrice} from "@/tokenvane/lib/estimate-pricing";
import {saveEstimateRates} from "@/tokenvane/lib/unified-usage";
import {useUsageWorkspace} from "./usage-workspace-context";
const control="h-10 min-w-0 rounded-lg border border-border bg-surface px-3 text-sm text-foreground";
export function PricingPanel(){
  const {i18n}=useTranslation();
  const text=(cn:string,en:string)=>i18n.language.startsWith("zh")?cn:en;
  const {unique,overrides,setOverrides,loading}=useUsageWorkspace();
  const [target,setTarget]=useState("");
  const [fields,setFields]=useState<string[]>(["","","",""]),[note,setNote]=useState("");
  const [saving,setSaving]=useState(false),[rateError,setRateError]=useState("");
  const targets = useMemo(() => {
    const map = new Map<string, { key: string; sourceId: string; label: string; model: string }>();
    for (const row of unique.records) { const key = rateKey(row.sourceId, row.model); map.set(key, { key, sourceId: row.sourceId, label: row.sourceLabel, model: row.model }); }
    return [...map.values()].sort((a,b) => a.label.localeCompare(b.label) || a.model.localeCompare(b.model));
  }, [unique]);
  const selected = targets.find(item => item.key === target);
  const reference = selected ? referencePrice(selected.model) : undefined;
  useEffect(() => { if (!target && targets.length) setTarget(targets[0].key); }, [targets, target]);
  useEffect(() => {
    if (!selected) return;
    const custom = overrides[selected.key];
    const rates = custom?.rates ?? reference?.rates ?? [null,null,null,null];
    setFields(rates.map(value => value === null ? "" : String(value)));
    setNote(custom?.note ?? ""); setRateError("");
  }, [target, overrides, reference, selected?.key]);
  const persist = async (reset: boolean) => {
    if (!selected) return;
    setRateError("");
    try {
      const next = { ...overrides };
      if (reset) delete next[selected.key];
      else {
        const rates = parseRateFields(fields);
        if (!note.trim()) throw new Error(text("填写单价依据或供应商备注", "Add a price basis or provider note"));
        next[selected.key] = { rates, note: note.trim() };
      }
      setSaving(true); await saveEstimateRates(next); setOverrides(next);
    } catch (error) { setRateError(String(error)); }
    finally { setSaving(false); }
  };
  return <details open id="estimate-rates" className="rounded-lg border border-border bg-surface p-5"><summary className="cursor-pointer text-sm font-semibold"><Settings2 className="mr-2 inline size-4 text-primary" />{text("价格设置 · USD / 百万 Token", "Price settings · USD / 1M tokens")}</summary><div className="mt-4 space-y-4 text-xs"><p className="leading-relaxed text-muted-foreground">{text("价格按来源与日志模型名保存，可手动填写或套用明确模型的参考价。自定义价对所选来源和模型的全部日期生效，采用固定单价；不会推断代理别名的实际模型或供应商。", "Rates are saved per source and logged model name. Enter rates or explicitly apply a reference model. Custom fixed rates apply to all dates for that source/model; proxy identities are never inferred.")}</p><select aria-label={text("设置价格的模型", "Model rate target")} className={`${control} w-full max-w-xl`} value={target} onChange={event => setTarget(event.target.value)}>{targets.map(item => <option key={item.key} value={item.key}>{item.label} / {item.model}</option>)}</select>
      <div className="flex flex-wrap items-center gap-2"><select aria-label={text("套用参考模型", "Apply reference model")} className={`${control} max-w-xs`} value="" onChange={event => {const price = referencePrice(event.target.value);if(price){setFields(price.rates.map(value => value === null ? "" : String(value)));setNote(`${price.provider} / ${event.target.value} / ${PRICE_CHECKED_AT} / Standard short context`);}}}><option value="">{text("手动选择参考模型…", "Select a reference model…")}</option>{Object.keys(REFERENCE_PRICES).sort().map(name => <option key={name}>{name}</option>)}</select>{reference && reference.writeShort !== undefined ? <><Button variant="secondary" size="sm" onClick={() => {setFields(previous => previous.map((value,i) => i === 2 ? String(reference.writeShort) : value));setNote(`${reference.provider} / ${selected?.model} / ${PRICE_CHECKED_AT} / ${reference.provider === "Anthropic" ? "5m" : "30m"} cache, fixed short-context rates`);}}>{text("套用短时缓存写入价", "Use short cache write rate")}</Button><Button variant="secondary" size="sm" onClick={() => {setFields(previous => previous.map((value,i) => i === 2 ? String(reference.writeLong) : value));setNote(`${reference.provider} / ${selected?.model} / ${PRICE_CHECKED_AT} / ${reference.provider === "Anthropic" ? "1h" : "12h"} cache, fixed short-context rates`);}}>{text("套用长时缓存写入价", "Use long cache write rate")}</Button></> : null}</div>
      <div className="grid gap-3 content-md:grid-cols-4">{[text("未缓存输入", "Uncached input"),text("缓存读取", "Cache reads"),text("缓存写入", "Cache writes"),text("输出", "Output")].map((label,i) => <label key={i} className="space-y-2"><span className="block">{label}</span><input aria-label={`${text("单价", "Rate")} ${label}`} inputMode="decimal" placeholder={text("未知", "Unknown")} className={`${control} w-full`} value={fields[i]} onChange={event => setFields(previous => previous.map((value,index) => index === i ? event.target.value : value))}/></label>)}</div><label className="block space-y-2"><span>{text("价格依据 / 供应商备注", "Price basis / provider note")}</span><input aria-label={text("价格依据", "Price basis")} className={`${control} w-full`} value={note} maxLength={250} onChange={event => setNote(event.target.value)} /></label>{reference ? <p className="text-muted-foreground">{text("该名称的公开价格来源", "Public price source for this name")}：<button className="text-primary underline" onClick={() => void openUrl(reference.url)}>{reference.provider}</button> · {reference.rates.map(value => value === null ? "?" : value).join(" / ")} {text("（输入 / 读取 / 写入 / 输出）", "(input / read / write / output)")}</p> : null}
      {rateError ? <p role="alert" className="text-destructive">{rateError}</p> : null}<div className="flex flex-wrap gap-2"><Button size="sm" disabled={!selected || saving || loading} onClick={() => void persist(false)}>{saving ? text("保存中…", "Saving…") : text("保存并重新估价", "Save and reprice")}</Button><Button size="sm" variant="secondary" disabled={!selected || !overrides[target] || saving || loading} onClick={() => void persist(true)}>{text("恢复公开参考价", "Restore reference pricing")}</Button></div></div></details>;
}
