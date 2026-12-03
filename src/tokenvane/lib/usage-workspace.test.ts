import {describe,expect,it} from "vitest";
import {EMPTY_SCOPE,groupWorkspaceRows,projectKey,scopeRows,workspaceTimeline} from "./usage-workspace";
import type {UsageRecord} from "./unified-usage";
import {workspaceTimeWindow} from "./workspace-time";
const row:UsageRecord={id:"response:one",date:"2026-11-29",sourceId:"server-2202",sourceLabel:"服务器 2202",client:"claude-code",model:"claude-sonnet-5-5",project:"/data1/user/lz/SST_Diffusion/code",usage:[100,200,0,10]};
describe("usage workspace hierarchy",()=>{
  it("groups working directories under the same remote project",()=>{
    const groups=groupWorkspaceRows([row,{...row,project:"/data1/user/lz/SST_Diffusion/figures"}],"project",{});
    expect(groups).toHaveLength(1);expect(groups[0].label).toBe("SST_Diffusion");expect(groups[0].tokens).toBe(620);
    expect(projectKey("D:\\SST_Diffusion")).toBe("D:/SST_Diffusion");
  });
  it("combines local sources into a machine while preserving client and project filters",()=>{
    const rows=[row,{...row,sourceId:"codex-local",client:"codex"},{...row,sourceId:"antigravity-local",client:"antigravity"},{...row,sourceId:"deepseek-local",client:"deepseek-harness"}];
    expect(groupWorkspaceRows(rows,"machine",{})).toHaveLength(2);
    expect(scopeRows(rows,{...EMPTY_SCOPE,machine:"local"})).toHaveLength(3);
    expect(scopeRows(rows,{...EMPTY_SCOPE,machine:"local",client:"deepseek-harness"})).toHaveLength(1);
    expect(scopeRows(rows,{machine:"server-2202",client:"claude-code",project:"/data1/user/lz/SST_Diffusion"})).toEqual([row]);
  });
  it("groups arbitrary users' supported remote project roots",()=>{
    expect(projectKey("/home/alice/ocean/src")).toBe("/home/alice/ocean");
    expect(projectKey("/data1/user/bob/ocean/results")).toBe("/data1/user/bob/ocean");
    expect(projectKey("/mnt/disk_f/carol/model/runs")).toBe("/mnt/disk_f/carol/model");
  });
  it("combines model with machine and client filters without changing deduplication",()=>{
    const other={...row,id:"response:other",model:"other"};
    expect(scopeRows([row,other],{...EMPTY_SCOPE,model:"other",machine:"server-2202",client:"claude-code"})).toEqual([other]);
    expect(scopeRows([row,other],{...EMPTY_SCOPE,model:"other",client:"codex"})).toEqual([]);
  });
  it("aggregates a year by month without changing total token counts or value",()=>{
    const rows=[row,{...row,date:"2026-01-01"}];
    const chart=workspaceTimeline(rows,{});
    expect(chart.interval).toBe("month");expect(chart.points).toHaveLength(11);
    expect(chart.points.reduce((sum,p)=>sum+p.tokens,0)).toBe(620);
    expect(chart.points.reduce((sum,p)=>sum+p.cost,0)).toBeCloseTo(groupWorkspaceRows(rows,"machine",{})[0].cost);
  });
  it("uses day or week buckets for shorter ranges and retains zero intervals",()=>{
    expect(workspaceTimeline([row],{}).interval).toBe("day");
    const weekly=workspaceTimeline([row,{...row,date:"2026-09-01"}],{});
    expect(weekly.interval).toBe("week");expect(weekly.points.some(p=>p.tokens===0)).toBe(true);
  });
  it("keeps input, output and cache read totals consistent in hourly and daily charts",()=>{
    const records=[{...row,timestamp:Date.parse("2026-11-29T03:00:00Z"),usage:[100,200,50,10] as UsageRecord["usage"]}];
    for(const window of [undefined,workspaceTimeWindow("day:2026-11-29","UTC",Date.parse("2026-11-30T00:00:00Z"))]){
      const chart=workspaceTimeline(records,{},window);
      expect(chart.points.reduce((sum,p)=>sum+p.input,0)).toBe(350);
      expect(chart.points.reduce((sum,p)=>sum+p.output,0)).toBe(10);
      expect(chart.points.reduce((sum,p)=>sum+p.cache,0)).toBe(200);
      expect(chart.points.reduce((sum,p)=>sum+p.tokens,0)).toBe(360);
    }
  });
});
