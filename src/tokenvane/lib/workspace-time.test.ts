import {describe,expect,it} from "vitest";
import {workspaceTimeWindow,selectWorkspaceRows,shiftWorkspacePeriod} from "./workspace-time";
import {workspaceTimeline} from "./usage-workspace";
import {deduplicateUsage,type UsageRecord} from "./unified-usage";
const now=Date.parse("2026-11-29T05:30:00Z"),zone="Asia/Shanghai";
const base:UsageRecord={id:"response:time",sourceId:"server-2202",sourceLabel:"Server",date:"2026-11-29",timestamp:Date.parse("2026-11-28T16:00:00Z"),client:"claude-code",model:"claude-sonnet-5-5",project:"/p",usage:[100,200,0,10]};
describe("calendar and rolling usage windows",()=>{
  it("fills all 24 local hours and assigns midnight and late-night records correctly",()=>{
    const window=workspaceTimeWindow("day:2026-11-29",zone,now);
    const rows=[base,{...base,id:"late",timestamp:Date.parse("2026-11-29T15:59:59Z")}];
    const chart=workspaceTimeline(selectWorkspaceRows(rows,window),{},window);
    expect(chart.interval).toBe("hour");expect(chart.points).toHaveLength(24);
    expect(chart.points[0].tokens).toBe(310);expect(chart.points[23].tokens).toBe(310);
    expect(chart.points[1].tokens).toBe(0);expect(chart.points.reduce((n,row)=>n+row.tokens,0)).toBe(620);
    expect(selectWorkspaceRows([{...base,date:"2026-11-28"},{...base,date:"2026-11-30"}],window)).toHaveLength(0);
  });
  it("uses Monday to Sunday, complete months and twelve monthly year buckets",()=>{
    const week=workspaceTimeWindow("week:2026-11-29",zone,now);
    expect([week.startDate,week.endDate]).toEqual(["2026-11-23","2026-11-29"]);
    expect(workspaceTimeline([base],{},week).points).toHaveLength(7);
    const month=workspaceTimeWindow("month:2024-02-15",zone,now);
    expect(workspaceTimeline([],{},month).points).toHaveLength(29);
    const year=workspaceTimeWindow("year:2026-11-29",zone,now),chart=workspaceTimeline([base],{},year);
    expect(chart.interval).toBe("month");expect(chart.points).toHaveLength(12);
    expect(chart.points.reduce((n,row)=>n+row.tokens,0)).toBe(310);
    expect(shiftWorkspacePeriod(month,1)).toBe("month:2024-03-15");
  });
  it("separates rolling 24 hours from a calendar day and excludes unknown hours",()=>{
    const window=workspaceTimeWindow("24h",zone,now);
    const rows=[base,{...base,id:"yesterday",date:"2026-11-28",timestamp:now-23*3_600_000},{...base,id:"expired",timestamp:now-25*3_600_000},{...base,id:"unknown",timestamp:undefined}];
    const selected=selectWorkspaceRows(rows,window);expect(selected.map(row=>row.id)).toEqual([base.id,"yesterday"]);
    const chart=workspaceTimeline(selected,{},window);expect(chart.points).toHaveLength(24);
    expect(chart.points.reduce((n,row)=>n+row.tokens,0)).toBe(620);
  });
  it("preserves date-only totals without fabricating hourly points",()=>{
    const window=workspaceTimeWindow("day:2026-11-29",zone,now);
    const rows=selectWorkspaceRows([base,{...base,id:"legacy",timestamp:undefined}],window);
    const chart=workspaceTimeline(rows,{},window);
    expect(rows).toHaveLength(2);expect(chart.unassignedTokens).toBe(310);
    expect(chart.points.reduce((n,row)=>n+row.tokens,0)+chart.unassignedTokens).toBe(620);
  });
  it("keeps timestamp precision when deduplicating older cache copies",()=>{
    const old={...base,sourceId:"server-2201",timestamp:undefined};
    const later={...base,timestamp:base.timestamp!+20_000};
    expect(deduplicateUsage([old,later,base]).records[0].timestamp).toBe(base.timestamp);
    expect(deduplicateUsage([base,later,old]).records[0].timestamp).toBe(base.timestamp);
  });
  it("respects timezone boundaries and actual DST hour counts",()=>{
    const ny=workspaceTimeWindow("day:2026-11-01","America/New_York",now);
    expect(workspaceTimeline([],{},ny).points).toHaveLength(25);
    const custom=workspaceTimeWindow("custom:2026-11-01_2026-11-03",zone,now);
    expect(workspaceTimeline([],{},custom).points).toHaveLength(3);
    expect(selectWorkspaceRows([base],custom)).toHaveLength(0);
  });
});
