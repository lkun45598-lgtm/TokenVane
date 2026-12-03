import {RemoteAutoSync,useRemoteAutoSync} from "./remote-auto-sync";
import {listen} from "@tauri-apps/api/event";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownToLine, Database, Layers, RefreshCw, Server, Settings2 } from "lucide-react";
import { Card } from "@/tokenvane/components/ui/card";
import { Button } from "@/tokenvane/components/ui/button";
import { RangeSwitcher } from "@/tokenvane/components/range-switcher";
import { formatCompactNumber, formatNumber } from "@/tokenvane/lib/formatters";
import { clientLabel, fetchRemoteUsage, remoteDailyTrend, saveRemoteSources, selectRemoteRows, sumRemoteRows, syncRemoteUsage, type RemoteSource, type RemoteStatus } from "@/tokenvane/lib/remote-usage";
import dayjs from "dayjs";

const fieldClass = "h-9 min-w-0 rounded-md border border-border bg-surface px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30";

export function ServersPage({managementOnly=false,onSynced}:{managementOnly?:boolean;onSynced?:()=>void}={}) {
  const { i18n } = useTranslation();
  const zh = i18n.language.startsWith("zh");
  const text = (cn: string, en: string) => zh ? cn : en;
  const [statuses, setStatuses] = useState<RemoteStatus[]>([]);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const busyRef = useRef(new Set<string>());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState("");
  const [connectionsLoading,setConnectionsLoading]=useState(true);
  const [range, setRange] = useState("all");
  const [sourceId, setSourceId] = useState("all");
  const [client, setClient] = useState("all");
  const [model, setModel] = useState("all");
  const auto=useRemoteAutoSync();
  const [editing, setEditing] = useState<RemoteSource[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(0);

  const sync = useCallback(async (id: string) => {
    if (busyRef.current.has(id)) return;
    busyRef.current.add(id); setBusy(new Set(busyRef.current));
    setErrors(previous => ({ ...previous, [id]: "" }));
    try {
      const fresh = await syncRemoteUsage(id);
      setStatuses(previous => previous.map(item => item.source.id === id ? fresh : item));
      onSynced?.();
    } catch (error) { setErrors(previous => ({ ...previous, [id]: String(error) })); }
    finally { busyRef.current.delete(id); setBusy(new Set(busyRef.current)); }
  }, [onSynced]);

  useEffect(() => {
    let active = true;
    void fetchRemoteUsage().then(data => {
      if (!active) return;
      setStatuses(data);

    }).catch(error => { if (active) setLoadError(String(error)); }).finally(()=>{if(active)setConnectionsLoading(false);});
    return () => { active = false; };
  }, [sync]);
  useEffect(()=>{
    let active=true;
    const stop=listen<{running:boolean}>("remote-usage-sync-updated",event=>{if(active&&!event.payload.running)void fetchRemoteUsage().then(data=>{if(active)setStatuses(data);}).catch(e=>{if(active)setLoadError(String(e));});}).catch(()=>()=>{});
    return()=>{active=false;void stop.then(unlisten=>unlisten());};
  },[]);
  useEffect(() => { setPage(0); }, [range, sourceId, client, model]);

  const rows = useMemo(() => selectRemoteRows(statuses, range, sourceId, client, model), [statuses, range, sourceId, client, model]);
  const totals = useMemo(() => sumRemoteRows(rows), [rows]);
  const trend = useMemo(() => remoteDailyTrend(rows), [rows]);
  const models = useMemo(() => [...new Set(statuses.flatMap(item => item.rows.map(row => row.model)))].sort(), [statuses]);
  const tableRows = useMemo(() => {
    const grouped = new Map<string, { source: string; client: string; model: string; project: string; usage: ReturnType<typeof sumRemoteRows> }>();
    for (const row of rows) {
      const key = JSON.stringify([row.sourceId, row.client, row.model, row.project]);
      const item = grouped.get(key) ?? { source: row.sourceLabel, client: row.client, model: row.model, project: row.project, usage: sumRemoteRows([]) };
      item.usage = sumRemoteRows([item.usage as typeof row, row]);
      grouped.set(key, item);
    }
    return [...grouped.values()].sort((a, b) => b.usage.totalTokens - a.usage.totalTokens);
  }, [rows]);

  const save = async () => {
    if (!editing || busyRef.current.size) return;
    setSaving(true); setLoadError("");
    try { await saveRemoteSources(editing.map(source => ({ ...source, projectRoots: source.projectRoots.map(path => path.trim()).filter(Boolean), extraRoots: source.extraRoots.map(path => path.trim()).filter(Boolean) }))); setStatuses(await fetchRemoteUsage()); setEditing(null); onSynced?.(); }
    catch (error) { setLoadError(String(error)); }
    finally { setSaving(false); }
  };

  return <section data-testid="servers-page" className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>{managementOnly ? <h2 className="text-lg font-semibold">{text("服务器连接","Server connections")}</h2> : <h1 className="text-2xl font-semibold tracking-tight">{text("服务器 Token 用量", "Server token usage")}</h1>}<p className="mt-2 text-xs text-muted-foreground">{text("通过 SSH 增量同步客户端日志", "Incremental client log synchronization over SSH")}</p></div>
      <div className="flex items-center gap-2"><Button variant="secondary" size="sm" disabled={connectionsLoading || !!loadError || busy.size > 0 || Object.values(auto.state?.attempts??{}).some(item=>item.running) || saving} onClick={() => setEditing(statuses.map(item => ({ ...item.source })))}><Settings2 className="size-3.5" />{text("连接设置", "Connections")}</Button><Button size="sm" disabled={!statuses.length || busy.size > 0 || !!editing} onClick={() => { for (const item of statuses) void sync(item.source.id); }}><RefreshCw className={`size-3.5 ${busy.size ? "animate-spin" : ""}`} />{text("同步全部服务器", "Sync servers")}</Button></div>
    </div>
    <RemoteAutoSync state={auto.state} error={auto.error} onToggle={auto.toggle}/>
    {loadError ? <p role="alert" className="rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error-foreground">{loadError}</p> : null}
    {editing ? <Card className="space-y-4 p-5">
      <div className="flex items-center justify-between"><h2 className="text-sm font-semibold">{text("SSH 连接与日志目录", "SSH and log directories")}</h2><span className="text-xs text-muted-foreground">{text("口令不写入配置，使用本机 SSH 密钥代理", "Uses the local SSH agent; no passphrases are stored")}</span></div>
      <Button variant="secondary" size="sm" disabled={saving||editing.length>=16} onClick={()=>setEditing(previous=>[...(previous??[]),{id:`server-${crypto.randomUUID().slice(0,12)}`,label:zh?"新服务器":"New server",host:"",user:"",port:22,identityFile:"",projectRoots:[],extraRoots:[]}])}>{text("添加服务器","Add server")}</Button>
      {!editing.length?<p className="text-sm text-muted-foreground">{text("尚未配置服务器。添加你自己的连接；本机统计无需服务器。","No servers configured. Add your own connection; local usage works independently.")}</p>:null}
      {editing.map((source, index) => <fieldset key={source.id} className="grid gap-3 rounded-lg border border-border p-4 content-md:grid-cols-3"><legend className="px-1 text-xs font-medium">{source.label}</legend>
        {([['label',text('名称','Name')],['host',text('地址','Host')],['user',text('用户名','User')],['port',text('端口','Port')],['identityFile',text('本机私钥路径','Local key path')]] as const).map(([key,label]) => <label key={key} className="flex min-w-0 flex-col gap-1.5 text-xs text-muted-foreground">{label}<input className={fieldClass} aria-label={`${source.label} ${label}`} type={key === 'port' ? 'number' : 'text'} value={source[key]} onChange={event => setEditing(previous => previous?.map((item,i) => i === index ? { ...item, [key]: key === 'port' ? Number(event.target.value) : event.target.value } : item) ?? null)} /></label>)}
        {([['projectRoots',text('实验项目根目录，每行一个','Experiment roots, one per line')],['extraRoots',text('附加日志目录，每行一个','Extra log roots, one per line')]] as const).map(([key,label]) => <label key={key} className="flex min-w-0 flex-col gap-1.5 text-xs text-muted-foreground">{label}<textarea className={`${fieldClass} h-24 py-2 font-mono text-xs`} aria-label={`${source.label} ${label}`} value={source[key].join('\n')} onChange={event => setEditing(previous => previous?.map((item,i) => i === index ? { ...item, [key]: event.target.value.split('\n') } : item) ?? null)} /></label>)}
        <div className="col-span-full flex items-center justify-between gap-3"><p className="text-[11px] leading-relaxed text-muted-foreground">{text("私钥路径留空时复用本机 SSH 配置和代理；首次连接需确认主机指纹。远端需 Python 3.8+。","Leave the key path blank to reuse SSH config and agent. Confirm the host fingerprint before the first sync. Remote Python 3.8+ is required.")}</p><Button variant="ghost" size="sm" disabled={saving} onClick={()=>setEditing(previous=>previous?.filter(item=>item.id!==source.id)??null)}>{text("移除连接","Remove connection")}</Button></div>
      </fieldset>)}
      <div className="flex justify-end gap-2"><Button variant="secondary" size="sm" disabled={saving} onClick={() => setEditing(null)}>{text("取消", "Cancel")}</Button><Button size="sm" disabled={saving || busy.size > 0} onClick={() => void save()}>{text("保存连接", "Save")}</Button></div>
    </Card> : null}
    {!statuses.length&&!editing?<p className="workspace-notice text-sm">{text("没有服务器连接。点击连接设置添加；本机客户端已独立接入。","No servers connected. Add one in Connections; local clients work independently.")}</p>:null}
    <div className="grid gap-4 content-md:grid-cols-3">
      {statuses.map(item => {
        const selected = sumRemoteRows(rows.filter(row => row.sourceId === item.source.id));
        const attempt=auto.state?.attempts[item.source.id];
        const syncing=busy.has(item.source.id)||attempt?.running;
        const error = errors[item.source.id]||attempt?.error;
        const lastRecord = item.rows.reduce((date,row) => date > row.date ? date : row.date, "");
        return <Card key={item.source.id} data-testid={`source-${item.source.port}`} className="min-w-0 p-4">
          <div className="flex items-center justify-between"><span className="inline-flex items-center gap-2 text-sm font-medium"><Server className="size-4 text-primary" />{item.source.label}</span><button type="button" aria-label={`${text("同步", "Sync")} ${item.source.port}`} disabled={syncing || !!editing} className="rounded p-1 text-muted-foreground hover:bg-muted disabled:opacity-40" onClick={() => void sync(item.source.id)}><RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} /></button></div>
          <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">{item.source.user}@{item.source.host}:{item.source.port}{item.hostName ? ` · ${item.hostName}` : ""}</p>
          <p hidden={managementOnly} className="mt-4 text-2xl font-semibold tabular-nums" title={formatNumber(selected.totalTokens)}>{formatCompactNumber(selected.totalTokens)} <span className="text-xs font-normal text-muted-foreground">tokens</span></p>
          <p className="mt-2 text-[11px] text-muted-foreground">{syncing ? text("正在读取远端日志…", "Reading remote logs…") : item.scannedAt ? `${text("同步", "Synced")} ${dayjs(item.scannedAt).format('MM-DD HH:mm')} · ${item.filesReused} ${text("文件复用", "files reused")}` : text("尚未同步", "Not synced")}</p>
          {attempt?.attemptedAt?<p className="mt-1 text-[11px] text-muted-foreground">{text("最近尝试","Last attempt")} {dayjs(attempt.attemptedAt).format("MM-DD HH:mm:ss")}</p>:null}
          {lastRecord ? <p className="mt-1 text-[11px] text-muted-foreground">{text("最新记录", "Latest record")} {lastRecord}</p> : null}
          {error ? <p role="alert" className="mt-2 break-words text-xs text-error-foreground">{error}{item.scannedAt ? ` ${text("当前显示上次成功数据。", "Showing the last successful data.")}` : ""}</p> : null}
          {item.warnings.length ? <details className="mt-2 text-xs text-warning-foreground"><summary className="cursor-pointer">{item.warnings.length} {text("项日志未完整读取", "log read warnings")}</summary><ul className="mt-2 space-y-1 break-all">{item.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul></details> : null}
        </Card>;
      })}
    </div>
    {!managementOnly ? <><div className="flex flex-wrap items-center gap-3">
      <select className={fieldClass} aria-label={text("服务器筛选", "Server filter")} value={sourceId} onChange={event => setSourceId(event.target.value)}><option value="all">{text("全部服务器", "All servers")}</option>{statuses.map(item => <option key={item.source.id} value={item.source.id}>{item.source.label}</option>)}</select>
      <select className={fieldClass} aria-label={text("客户端筛选", "Client filter")} value={client} onChange={event => setClient(event.target.value)}><option value="all">{text("全部客户端", "All clients")}</option>{['codex','claude-code','api'].map(item => <option key={item} value={item}>{clientLabel(item)}</option>)}</select>
      <select className={`${fieldClass} max-w-64`} aria-label={text("模型筛选", "Model filter")} value={model} onChange={event => setModel(event.target.value)}><option value="all">{text("全部模型", "All models")}</option>{models.map(item => <option key={item} value={item}>{item}</option>)}</select>
      <RangeSwitcher value={range} onChange={setRange} allowAll />
    </div>
    <div className="grid grid-cols-2 gap-4 content-md:grid-cols-4">
      {[
        [text("总 Token", "Total tokens"),totals.totalTokens,Layers],
        [text("输出 Token", "Output tokens"),totals.outputTokens,ArrowDownToLine],
        [text("缓存读取", "Cache reads"),totals.cachedInputTokens,Database],
        [text("缓存写入", "Cache writes"),totals.cacheWriteInputTokens,Database],
      ].map(([label,value,Icon]) => { const MetricIcon = Icon as typeof Layers; return <Card key={String(label)} className="p-5"><div className="mb-4 flex justify-between text-xs text-muted-foreground"><span>{String(label)}</span><MetricIcon className="size-4 text-primary" /></div><p className="text-2xl font-semibold tabular-nums" title={formatNumber(Number(value))}>{formatCompactNumber(Number(value))}</p></Card>; })}
    </div>
    <Card className="p-5"><div className="mb-5 flex items-center justify-between"><h2 className="text-sm font-semibold">{text("每日消耗趋势", "Daily token usage")}</h2><span className="text-xs text-muted-foreground">{range === 'all' ? text('全部已留存历史','All retained history') : range}</span></div>
      <div className="h-64 min-w-0" data-testid="remote-usage-chart"><ResponsiveContainer width="100%" height="100%" minWidth={0}><BarChart data={trend} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}><CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 5" /><XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={45} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} /><YAxis width={64} tickFormatter={formatCompactNumber} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} /><Tooltip contentStyle={{ background: 'var(--bg-card)', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }} formatter={(value) => formatNumber(Number(value))} /><Bar dataKey="codex" name="Codex" stackId="tokens" fill="#607cf1" maxBarSize={24} /><Bar dataKey="claude-code" name="Claude Code" stackId="tokens" fill="#40b99b" maxBarSize={24} /><Bar dataKey="api" name="API" stackId="tokens" fill="#b692ee" maxBarSize={24} /></BarChart></ResponsiveContainer></div>
      <div className="mt-3 flex justify-center gap-5 text-xs text-muted-foreground">{[['Codex','#607cf1'],['Claude Code','#40b99b'],['API','#b692ee']].map(([label,color]) => <span key={label} className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full" style={{background:color}} />{label}</span>)}</div>
    </Card>
    <Card className="overflow-hidden"><div className="flex items-center justify-between border-b border-border px-5 py-4"><h2 className="text-sm font-semibold">{text("模型与项目明细", "Models and projects")}</h2><span className="text-xs text-muted-foreground">{formatNumber(totals.requests)} {text("条去重用量记录", "deduplicated usage records")}</span></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-xs"><thead className="bg-muted/50 text-muted-foreground"><tr>{[text('服务器 / 客户端','Server / client'),text('模型 / 项目','Model / project'),text('输入（含缓存）','Input incl. cache'),text('输出','Output'),text('总 Token','Total tokens')].map(label => <th key={label} className="px-5 py-3 font-medium">{label}</th>)}</tr></thead><tbody>{tableRows.slice(page * 20, (page + 1) * 20).map(item => <tr key={JSON.stringify([item.source,item.client,item.model,item.project])} className="border-t border-border hover:bg-muted/40"><td className="px-5 py-3"><p>{item.source}</p><p className="mt-1 text-muted-foreground">{clientLabel(item.client)}</p></td><td className="max-w-72 px-5 py-3"><p className="font-medium">{item.model}</p><p className="mt-1 truncate font-mono text-[10px] text-muted-foreground" title={item.project}>{item.project}</p></td><td className="px-5 py-3 font-mono">{formatNumber(item.usage.inputTokens)}</td><td className="px-5 py-3 font-mono">{formatNumber(item.usage.outputTokens)}</td><td className="px-5 py-3 font-mono font-medium">{formatNumber(item.usage.totalTokens)}</td></tr>)}</tbody></table></div>{!tableRows.length ? <p className="p-8 text-center text-sm text-muted-foreground">{client === 'api' ? text('尚未发现直接 API 调用的用量日志；这不代表没有发生调用。','No direct API usage logs found; this does not mean no calls occurred.') : text('此范围内没有已记录的用量。','No recorded usage in this range.')}</p> : null}{tableRows.length > 20 ? <div className="flex items-center justify-end gap-3 border-t border-border p-3 text-xs"><Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(value => value-1)}>{text('上一页','Previous')}</Button><span>{page+1} / {Math.ceil(tableRows.length/20)}</span><Button size="sm" variant="secondary" disabled={(page+1)*20 >= tableRows.length} onClick={() => setPage(value => value+1)}>{text('下一页','Next')}</Button></div> : null}</Card>
    <details className="rounded-lg border border-border bg-surface p-4 text-xs text-muted-foreground"><summary className="cursor-pointer font-medium text-foreground">{text('统计范围与 API 接入','Coverage and API collection')}</summary><div className="mt-3 space-y-2 leading-relaxed"><p>{text('按 SSH 登录用户可读取的日志统计；含主目录和连接设置中指定项目的容器留存日志。无权限目录、已删除日志和未记录 usage 的调用无法还原。','Counts readable logs for the SSH user, including retained container logs under configured project roots. Inaccessible, deleted, or unlogged usage cannot be reconstructed.')}</p><p>{text('Claude Code 是客户端名，模型列保留日志返回的实际模型名；接入其他模型的调用不会改名为 Claude。统计单位为处理过的 Token，缓存 Token 会计入总量，不能换算成订阅额度或真实账单。','Claude Code is a client; model names come from the logs. Token totals include cached tokens and do not represent subscription quota or actual invoices.')}</p><p>{text('直接 API 调用可通过附带的 api_usage_proxy.py 留存 usage；需要让调用程序使用该采集入口。仅有请求字节数的旧日志无法换算 Token，未接入的程序不会自动被统计。','For direct API calls, the included api_usage_proxy.py records usage when applications use its endpoint. Byte-only logs cannot be converted to tokens; programs that bypass collection are not counted.')}</p><p>{text('SSH 密钥代理就绪后，打开软件即可自动同步。连接失败时保留上次成功的数据，并显示错误原因。','Keep the SSH agent unlocked using the included server launcher. Offline or expired authentication preserves the last snapshot and shows an error.')}</p></div></details></> : null}
  </section>;
}
