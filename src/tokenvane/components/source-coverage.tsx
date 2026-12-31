import { useMemo } from "react";
import {useTranslation} from "react-i18next";
import {Database,Monitor,Server,ShieldCheck} from "lucide-react";
import dayjs from "dayjs";
import {useUsageWorkspace} from "./usage-workspace-context";
import {clientLabel} from "@/tokenvane/lib/remote-usage";
import {formatNumber} from "@/tokenvane/lib/formatters";
import {deduplicateUsage, type UsageRecord} from "@/tokenvane/lib/unified-usage";

export function SourceCoverage(){
  const {data}=useUsageWorkspace();
  const {i18n}=useTranslation(),zh=i18n.language.startsWith("zh");
  const coverage = useMemo(() => {
    const sources = new Map<string, UsageRecord[]>();
    for (const row of data?.records ?? []) {
      const rows = sources.get(row.sourceId);
      if (rows) rows.push(row);
      else sources.set(row.sourceId, [row]);
    }
    return new Map([...sources].map(([key, raw]) => {
      const { records } = deduplicateUsage(raw);
      const clients = new Map<string, { key: string; calls: number; latest: string; tokens: number }>();
      let earliest = "";
      for (const row of records) {
        const group = clients.get(row.client) ?? { key: row.client, calls: 0, latest: "", tokens: 0 };
        group.calls++;
        if (row.date > group.latest) group.latest = row.date;
        for (const count of row.usage) group.tokens += count;
        clients.set(row.client, group);
        if (row.client === "claude-code" && (!earliest || row.date < earliest)) earliest = row.date;
      }
      return [key, { groups: [...clients.values()].sort((a, b) => b.tokens - a.tokens), earliest }];
    }));
  }, [data]);
  const history=data?.sources.flatMap(source=>(source.historicalSummaries??[]).map(item=>({...item,source:source.label})))??[];
  return <div className="space-y-5"><div className="workspace-notice"><ShieldCheck className="size-4 shrink-0 text-primary"/><span>{zh?"此页显示各来源实际采集的记录，不隐藏跨来源副本；用量统计统一去重。同步成功只表示本次读取完成，单价覆盖率不代表日志完整率。":"A successful sync only confirms this read. Inspect each source's coverage and history gaps separately."}</span></div><div className="grid gap-4 content-md:grid-cols-2">{data?.sources.map(source=>{
    const { groups, earliest } = coverage.get(source.id) ?? { groups: [], earliest: "" };
    const earlierHistory=(source.historicalSummaries??[]).some(item=>!earliest||item.periodEnd<earliest);
    return <section key={source.id} className="workspace-panel p-5"><div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-sm font-semibold">{source.id.endsWith("local")?<Monitor className="size-4 text-primary"/>:<Server className="size-4 text-primary"/>}{source.label}</h2><span className="text-[11px] text-muted-foreground">{source.updatedAt?dayjs(source.updatedAt).format("MM-DD HH:mm"):zh?"未同步":"Not synced"}</span></div><div className="mt-4 space-y-2.5">{groups.map(group=><div key={group.key} className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>{clientLabel(group.key)}</span><span className="text-muted-foreground">{formatNumber(group.calls)} {zh?"条":"records"} · {zh?"最近":"Latest"} {group.latest}</span></div>)}</div>{earlierHistory?<p className="mt-3 rounded-lg bg-warning/5 px-3 py-2 text-xs leading-relaxed text-warning-foreground">{zh?"存在早于当前明细的历史汇总，对应明细不完整。":"Earlier historical aggregates exist without recovered request details; see the table below."}</p>:null}<details className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground"><summary className="cursor-pointer">{zh?"已扫描目录与异常":"Scanned paths and notices"} · {source.roots?.length??0} {zh?"个目录":"roots"}</summary><div className="mt-3 space-y-1.5 break-all">{source.roots?.map(root=><p key={root} className="font-mono text-[11px]">{root}</p>)}{source.warnings?.map((warning,i)=><p key={i} className="text-warning-foreground">{warning}</p>)}</div></details></section>;
  })}</div>{history.length?<section className="workspace-panel overflow-hidden"><div className="border-b border-border p-5"><h2 className="flex items-center gap-2 text-base font-semibold"><Database className="size-4 text-muted-foreground"/>{zh?"历史汇总":"Retained historical summaries"}</h2><p className="mt-2 text-xs leading-relaxed text-muted-foreground">{zh?"来自 Claude 自身的统计缓存。没有逐条标识与准确日期，可能与明细或其他副本重叠；单独列出，不重复加进明细总量。":"Claude's cached aggregates lack request identities and exact dates and can overlap details or copies. Shown separately, not added to detail totals."}</p></div><div className="overflow-x-auto"><table className="workspace-table"><thead><tr>{[zh?"来源":"Source",zh?"模型":"Model",zh?"汇总区间":"Period","Token"].map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>{history.map((item,i)=><tr key={i}><td>{item.source}</td><td>{item.model}</td><td>{item.periodStart} — {item.periodEnd}</td><td className="tabular-nums">{formatNumber(item.usage.reduce((a,b)=>a+b,0))}</td></tr>)}</tbody></table></div></section>:null}</div>;
}
