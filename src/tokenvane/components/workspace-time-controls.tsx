import dayjs from "dayjs";
import {ChevronLeft,ChevronRight} from "lucide-react";
import {useTranslation} from "react-i18next";
import {shiftWorkspacePeriod,workspaceTimeWindow,validDate,type CalendarPeriod} from "@/tokenvane/lib/workspace-time";
import {useUsageWorkspace} from "./usage-workspace-context";
import {RangeSwitcher} from "./range-switcher";

export function WorkspaceTimeControls(){
  const {range,setRange,timeWindow:window,now}=useUsageWorkspace();
  const {i18n}=useTranslation(),zh=i18n.language.startsWith("zh");
  const today=dayjs(now).tz(window.timezone).format("YYYY-MM-DD");
  const calendar=["day","week","month","year"].includes(window.kind);
  const setPeriod=(kind:CalendarPeriod)=>setRange(`${kind}:${calendar?window.anchor:today}`);
  const next=calendar?workspaceTimeWindow(shiftWorkspacePeriod(window,1),window.timezone,now):window;
  const label=window.kind==="all"?(zh?"全部历史":"All history"):window.kind==="24h"?(zh?"从现在向前 24 小时":"Rolling last 24 hours"):window.startDate===window.endDate?window.startDate:`${window.startDate} — ${window.endDate}`;
  return <div className="workspace-period-controls" data-testid="workspace-time-controls">
    <div className="flex max-w-full flex-wrap items-center gap-2"><div className="workspace-segment" aria-label={zh?"统计周期":"Usage period"}>
      {([['day',zh?'日':'Day'],['week',zh?'周':'Week'],['month',zh?'月':'Month'],['year',zh?'年':'Year']] as const).map(([kind,label])=><button key={kind} data-testid={`period-${kind}`} aria-pressed={window.kind===kind} onClick={()=>setPeriod(kind)}>{label}</button>)}
      <button data-testid="period-24h" aria-pressed={window.kind==="24h"} onClick={()=>setRange("24h")}>{zh?"近24小时":"24h"}</button><button data-testid="period-all" aria-pressed={window.kind==="all"} onClick={()=>setRange("all")}>{zh?"全部":"All"}</button>
    </div><RangeSwitcher today={today} value={range} onChange={setRange} allowAll triggerLabel={zh?"更多":"More"}/></div>
    <div className="workspace-period-date">
      {calendar?<><button data-testid="period-previous" aria-label={zh?"上一个周期":"Previous period"} onClick={()=>setRange(shiftWorkspacePeriod(window,-1))} className="rounded-md border border-border p-1 hover:bg-muted"><ChevronLeft className="size-3.5"/></button>
      <input aria-label={zh?"选择统计日期":"Select usage date"} type={window.kind==="year"?"number":window.kind==="month"?"month":"date"} min={window.kind==="year"?2000:undefined} max={window.kind==="year"?Number(today.slice(0,4)):window.kind==="month"?today.slice(0,7):today} value={window.kind==="year"?window.anchor.slice(0,4):window.kind==="month"?window.anchor.slice(0,7):window.anchor} onChange={event=>{
        const value=event.target.value,date=window.kind==="year"?`${value}-01-01`:window.kind==="month"?`${value}-01`:value;
        if(validDate(date)&&date<=today&&(window.kind!=="year"||Number(value)>=2000))setRange(`${window.kind}:${date}`);
      }} className="h-7 min-w-0 rounded-md border border-border bg-surface px-2 text-foreground" style={{width:window.kind==="year"?80:window.kind==="month"?130:150}}/>
      <button data-testid="period-next" aria-label={zh?"下一个周期":"Next period"} disabled={next.start>now} onClick={()=>setRange(shiftWorkspacePeriod(window,1))} className="rounded-md border border-border p-1 hover:bg-muted disabled:opacity-30"><ChevronRight className="size-3.5"/></button>
      <button className="rounded-md px-2 py-1 hover:bg-muted" onClick={()=>setRange(`${window.kind}:${today}`)}>{zh?"回到当前":"Current"}</button></>:null}
      <span data-testid="workspace-period-label">{label}</span><span className="text-[10px]">{window.timezone}</span>
    </div>
  </div>;
}
