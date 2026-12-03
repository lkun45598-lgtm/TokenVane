import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDownToLine, Database, Layers, RefreshCw, Sparkles } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import dayjs from "dayjs";
import { Button } from "@/tokenvane/components/ui/button";
import { Card } from "@/tokenvane/components/ui/card";
import { RangeSwitcher } from "@/tokenvane/components/range-switcher";
import { formatCompactNumber, formatNumber } from "@/tokenvane/lib/formatters";
import { sumRemoteRows } from "@/tokenvane/lib/remote-usage";
import { antigravityTrend, fetchAntigravityUsage, refreshAntigravityQuota, selectAntigravityRows, type AntigravityQuota, type AntigravityUsage } from "@/tokenvane/lib/antigravity-usage";

export function AntigravityPage({quotaOnly=false}:{quotaOnly?:boolean}={}) {
  const { i18n } = useTranslation();
  const text = (cn: string, en: string) => i18n.language.startsWith("zh") ? cn : en;
  const [data, setData] = useState<AntigravityUsage | null>(null);
  const [quota, setQuota] = useState<AntigravityQuota | null>(null);
  const [error, setError] = useState("");
  const [quotaError, setQuotaError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingQuota, setCheckingQuota] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [range, setRange] = useState("all");
  const [model, setModel] = useState("all");
  const [project, setProject] = useState("all");
  const [page, setPage] = useState(0);
  const scanBusy = useRef(false);
  const quotaBusy = useRef(false);
  const started = useRef(false);

  const scan = useCallback(async () => {
    if (scanBusy.current) return;
    scanBusy.current = true; setLoading(true); setError("");
    try {
      const result = await fetchAntigravityUsage();
      setData(result); setQuota(previous => previous ?? result.quota);
    } catch (error) { setError(String(error)); }
    finally { scanBusy.current = false; setLoading(false); }
  }, []);
  const refreshQuota = useCallback(async () => {
    if (quotaBusy.current) return;
    quotaBusy.current = true; setCheckingQuota(true); setQuotaError("");
    try { setQuota(await refreshAntigravityQuota()); }
    catch (error) { setQuotaError(String(error)); }
    finally { quotaBusy.current = false; setCheckingQuota(false); }
  }, []);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void scan().then(() => refreshQuota());
  }, [scan, refreshQuota]);
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = window.setInterval(() => { void scan(); void refreshQuota(); }, 300_000);
    return () => window.clearInterval(interval);
  }, [autoRefresh, scan, refreshQuota]);
  useEffect(() => { setPage(0); }, [range, model, project]);
  const rows = useMemo(() => selectAntigravityRows(data?.rows ?? [], range, model, project), [data, range, model, project]);
  const totals = useMemo(() => sumRemoteRows(rows), [rows]);
  const trend = useMemo(() => antigravityTrend(rows), [rows]);
  const models = useMemo(() => [...new Set(data?.rows.map(row => row.model) ?? [])].sort(), [data]);
  const projects = useMemo(() => [...new Set(data?.rows.map(row => row.project) ?? [])].sort(), [data]);
  const details = useMemo(() => {
    const grouped = new Map<string, { model: string; project: string; total: number; input: number; cached: number; output: number; requests: number }>();
    for (const row of rows) {
      const key = JSON.stringify([row.model, row.project]);
      const item = grouped.get(key) ?? { model: row.model, project: row.project, total: 0, input: 0, cached: 0, output: 0, requests: 0 };
      item.total += row.totalTokens; item.input += row.inputTokens; item.cached += row.cachedInputTokens; item.output += row.outputTokens; item.requests += row.requests;
      grouped.set(key, item);
    }
    return [...grouped.values()].sort((a, b) => b.total - a.total);
  }, [rows]);
  const fieldClass = "h-9 min-w-0 rounded-md border border-border bg-surface px-3 text-sm text-foreground";

  return <section data-testid="antigravity-page" className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h2 className="flex items-center gap-2 text-base font-semibold"><Sparkles className="size-5 text-primary" />Antigravity{quotaOnly ? text(" · 模型额度"," · Model quota") : ""}</h2><p className="mt-2 text-xs text-muted-foreground">{quotaOnly ? text("模型可用额度与重置时间","Model availability and reset times") : text("本地实际 Token 用量与账户剩余额度。", "Local token usage and remaining account quota.")}</p></div>
      {!quotaOnly ? <Button size="sm" disabled={loading} onClick={() => void scan()}><RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />{text("刷新本地用量", "Refresh usage")}</Button> : null}
    </div>
    {error ? <p role="alert" className="rounded-lg border border-error/30 p-3 text-sm text-error-foreground">{error} {data ? text("当前显示上次成功数据。", "Showing the last successful data.") : ""}</p> : null}
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-semibold">{text("账户剩余额度", "Remaining account quota")}</h2><p className="mt-1 text-xs text-muted-foreground">{quota ? `${quota.plan ? `${quota.plan} · ` : ''}${text("查询于", "Checked")} ${dayjs(quota.checkedAt).format('MM-DD HH:mm')}` : text("需要打开并登录本机 Antigravity", "Open Antigravity and sign in on this computer")}</p></div><Button variant="secondary" size="sm" disabled={checkingQuota} onClick={() => void refreshQuota()}><RefreshCw className={`size-3.5 ${checkingQuota ? "animate-spin" : ""}`} />{text("刷新额度", "Refresh quota")}</Button></div>
      {quotaError ? <p role="alert" className="mt-3 text-xs text-error-foreground">{quotaError} {quota ? text("以下为上次成功查询的额度，可能已变化。", "The last successful quota is shown below and may have changed.") : ""}</p> : null}
      <div className="mt-4 grid max-h-64 gap-3 overflow-y-auto pr-1 content-md:grid-cols-2 content-lg:grid-cols-3" data-testid="antigravity-quotas">{quota ? [...quota.models].sort((a, b) => Number(a.remainingFraction === null) - Number(b.remainingFraction === null) || a.label.localeCompare(b.label)).map(item => {
        const percent = item.remainingFraction === null ? null : item.remainingFraction * 100;
        return <div key={`${item.modelId}:${item.label}`} className="min-w-0 rounded-lg border border-border p-3"><div className="flex items-start justify-between gap-3"><span className="text-xs font-medium leading-5">{item.label}</span><span className={`shrink-0 text-sm font-semibold tabular-nums ${percent !== null && percent <= 20 ? 'text-error-foreground' : 'text-primary'}`}>{percent === null ? text("未知", "Unknown") : `${percent.toFixed(1)}%`}</span></div><div className="my-2 h-1.5 overflow-hidden rounded-full bg-muted">{percent === null ? null : <div className="h-full rounded-full bg-primary" style={{width:`${percent}%`}} />}</div><p className="text-[10px] text-muted-foreground">{item.resetTime ? `${text("重置", "Resets")} ${dayjs(item.resetTime).format('MM-DD HH:mm')}` : text("未返回重置时间", "No reset time returned")}</p></div>;
      }) : null}</div>
      {!quota && !checkingQuota ? <p className="mt-3 text-xs text-muted-foreground">{text("暂未取得额度；这不代表余额为零。", "Quota is unavailable; this does not mean the balance is zero.")}</p> : null}
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">{text("可滚动查看全部模型。额度来自 Antigravity 本机账户状态；多个模型可能共享额度，不能相加或换算成剩余 Token。", "Scroll to see all models. Quota comes from Antigravity's local account status. Models may share quota; percentages cannot be added or converted to remaining tokens.")}</p>
    </Card>
    {!quotaOnly ? <><div className="flex flex-wrap items-center gap-3"><select className={`${fieldClass} max-w-full`} aria-label={text("Antigravity 模型筛选", "Antigravity model filter")} value={model} onChange={event => setModel(event.target.value)}><option value="all">{text("全部模型", "All models")}</option>{models.map(value => <option key={value} value={value}>{value}</option>)}</select><select className={`${fieldClass} max-w-full content-md:max-w-80`} aria-label={text("Antigravity 项目筛选", "Antigravity project filter")} value={project} onChange={event => setProject(event.target.value)}><option value="all">{text("全部项目", "All projects")}</option>{projects.map(value => <option key={value} value={value}>{value}</option>)}</select><RangeSwitcher value={range} onChange={setRange} allowAll /><label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={autoRefresh} onChange={event => setAutoRefresh(event.target.checked)} />{text("每 5 分钟刷新（本页打开时）", "Refresh every 5 minutes while this page is open")}</label></div>
    <div className="grid gap-4 content-md:grid-cols-2 content-lg:grid-cols-4">{[
      [text("总 Token", "Total tokens"), totals.totalTokens, Layers], [text("输出 Token", "Output tokens"), totals.outputTokens, ArrowDownToLine], [text("缓存读取", "Cache reads"), totals.cachedInputTokens, Database], [text("缓存写入", "Cache writes"), totals.cacheWriteInputTokens, Database],
    ].map(([label, value, Icon]) => { const MetricIcon = Icon as typeof Layers; return <Card key={String(label)} className="p-5"><div className="mb-4 flex justify-between text-xs text-muted-foreground"><span>{String(label)}</span><MetricIcon className="size-4 text-primary" /></div><p data-testid={label === text("总 Token", "Total tokens") ? 'antigravity-total' : undefined} className="text-2xl font-semibold tabular-nums" title={formatNumber(Number(value))}>{data ? formatCompactNumber(Number(value)) : '—'}</p></Card>; })}</div>
    <p className="text-xs text-muted-foreground">{data ? `${text("读取", "Read")} ${data.databasesRead} / ${data.databasesFound} ${text("个会话库", "conversation databases")} · ${formatNumber(totals.requests)} ${text("次去重调用", "deduplicated calls")} · ${dayjs(data.scannedAt).format('MM-DD HH:mm')}` : text("正在读取本地会话数据库…", "Reading local conversation databases…")}</p>
    {data?.warnings.length ? <details className="rounded-lg border border-warning/30 p-3 text-xs"><summary className="cursor-pointer text-warning-foreground">{data.warnings.length} {text("项读取警告（总量可能不完整）", "read warnings (totals may be incomplete)")}</summary><ul className="mt-2 space-y-1 break-all">{data.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul></details> : null}
    {data && !rows.length ? <Card className="p-5 text-sm text-muted-foreground">{text("当前范围没有可读取的 Token 记录；这不代表没有使用过 Antigravity。", "No readable token records in this range; this does not mean Antigravity has not been used.")}</Card> : null}
    <Card className="p-5"><h2 className="mb-4 text-sm font-semibold">{text("每日 Token 用量", "Daily token usage")}</h2><div className="h-56 min-w-0"><ResponsiveContainer width="100%" height="100%" minWidth={0}><BarChart data={trend} margin={{left:10,right:12}}><CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 5" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{fontSize:10,fill:'hsl(var(--muted-foreground))'}} minTickGap={35} /><YAxis width={60} tickFormatter={formatCompactNumber} tickLine={false} axisLine={false} tick={{fontSize:10,fill:'hsl(var(--muted-foreground))'}} /><Tooltip contentStyle={{background:'var(--bg-card)',border:'1px solid hsl(var(--border))',borderRadius:8,fontSize:12}} formatter={value=>formatNumber(Number(value))} /><Bar dataKey="input" name={text("未缓存输入", "Uncached input")} stackId="usage" fill="#607cf1" maxBarSize={36} /><Bar dataKey="cache" name={text("缓存读写", "Cache reads / writes")} stackId="usage" fill="#40b99b" maxBarSize={36} /><Bar dataKey="output" name={text("输出", "Output")} stackId="usage" fill="#b692ee" maxBarSize={36} /></BarChart></ResponsiveContainer></div><div className="mt-3 flex justify-center gap-5 text-xs text-muted-foreground">{[[text('未缓存输入','Uncached input'),'#607cf1'],[text('缓存读写','Cache'),'#40b99b'],[text('输出','Output'),'#b692ee']].map(([label,color])=><span key={label} className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full" style={{background:color}} />{label}</span>)}</div></Card>
    <Card className="overflow-hidden"><h2 className="border-b border-border px-5 py-4 text-sm font-semibold">{text("模型与项目明细", "Models and projects")}</h2><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-muted/40 text-muted-foreground"><tr>{[text('模型 / 项目','Model / project'),text('调用','Calls'),text('输入（含缓存）','Input incl. cache'),text('缓存读取','Cache reads'),text('输出','Output'),text('总 Token','Total tokens')].map(label=><th key={label} className="whitespace-nowrap px-4 py-3 font-medium">{label}</th>)}</tr></thead><tbody>{details.slice(page*20,(page+1)*20).map(row=><tr key={JSON.stringify([row.model,row.project])} className="border-t border-border"><td className="max-w-80 px-4 py-3"><span className="font-medium">{row.model}</span><span className="mt-1 block truncate text-muted-foreground" title={row.project}>{row.project}</span></td>{[row.requests,row.input,row.cached,row.output,row.total].map((value,index)=><td key={index} className="whitespace-nowrap px-4 py-3 tabular-nums">{formatNumber(value)}</td>)}</tr>)}</tbody></table></div>{details.length > 20 ? <div className="flex items-center justify-end gap-3 border-t border-border p-3 text-xs"><Button variant="secondary" size="sm" disabled={page===0} onClick={()=>setPage(value=>value-1)}>{text('上一页','Previous')}</Button><span>{page+1} / {Math.ceil(details.length/20)}</span><Button variant="secondary" size="sm" disabled={(page+1)*20>=details.length} onClick={()=>setPage(value=>value+1)}>{text('下一页','Next')}</Button></div> : null}</Card>
    <details className="rounded-lg border border-border bg-surface p-4 text-xs text-muted-foreground"><summary className="cursor-pointer font-medium text-foreground">{text("数据来源与统计口径", "Sources and counting")}</summary><div className="mt-3 space-y-2 leading-relaxed"><p>{text("只读扫描本机 Antigravity / Antigravity IDE 的 SQLite 会话库，读取生成与步骤元数据，按响应 ID 去重。输入含缓存读写；思考 Token 已包含在输出中，不重复相加。仅提取统计字段，不展示或保存对话正文。", "Reads metadata from local Antigravity / Antigravity IDE SQLite databases and deduplicates response IDs. Input includes cache reads and writes; thinking tokens are part of output. Only usage fields are extracted; conversation bodies are not displayed or saved.")}</p><p>{text("统计范围限于已保存的会话。删除的历史、未返回的计数和不支持的旧格式无法还原；不会按文字长度估算。账户额度与本地历史用量分别刷新，额度查询失败时保留上次结果并提示时间。", "Only retained conversations are counted. Deleted history, missing counters and unsupported older formats cannot be reconstructed. Quota and usage refresh separately; a failed quota query retains the previous timestamped result.")}</p>{data?.roots.map(root=><p key={root} className="break-all font-mono text-[10px]">{root}</p>)}</div></details>
    </> : null}
  </section>;
}
