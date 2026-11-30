import {$,browser,expect} from "@wdio/globals";

describe("native client adapters on each desktop platform",()=>{
  before(async()=>{await $("#root").waitForDisplayed();});
  it("reads Antigravity SQLite metadata without exporting conversation content",async()=>{
    const snapshot=await browser.tauri.execute(async({core})=>core.invoke("fetch_antigravity_usage")) as {databasesRead:number;rows:{totalTokens:number;requests:number}[];warnings:string[]};
    expect(snapshot.databasesRead).toBe(2);
    expect(snapshot.warnings).toEqual([]);
    expect(snapshot.rows.reduce((sum,row)=>sum+row.totalTokens,0)).toBe(1947);
    expect(snapshot.rows.reduce((sum,row)=>sum+row.requests,0)).toBe(3);
    expect(JSON.stringify(snapshot)).not.toContain("private conversation body");
  });
  it("reads concatenated DeepSeek frames and deduplicates exported copies",async()=>{
    const snapshot=await browser.tauri.execute(async({core})=>core.invoke("fetch_unified_usage")) as {records:{sourceId:string;model:string;usage:number[]}[]};
    const rows=snapshot.records.filter(row=>row.sourceId==="deepseek-local");
    expect(rows).toHaveLength(2);
    expect(rows.find(row=>row.model==="deepseek-flash")?.usage).toEqual([20,100,0,5]);
    expect(rows.find(row=>row.model==="deepseek-v4-pro")?.usage).toEqual([30,200,0,7]);
    expect(rows.reduce((sum,row)=>sum+row.usage.reduce((a,b)=>a+b,0),0)).toBe(362);
    expect(snapshot.records.some(row=>row.sourceId==="antigravity-local")).toBe(true);
    expect(snapshot.records.some(row=>row.sourceId==="codex-local")).toBe(true);
    expect(JSON.stringify(snapshot)).not.toContain("private conversation body");
  });
  it("checks the native SSH agent without exposing keys",async()=>{
    const status=await browser.tauri.execute(async({core})=>core.invoke("get_ssh_agent_status")) as {platform:string;available:boolean;ready:boolean;keys:number};
    expect(status.platform).toBe(process.platform==="win32"?"windows":process.platform==="darwin"?"macos":process.platform);
    expect(status.available).toBe(true);
    expect(typeof status.ready).toBe("boolean");
    expect(status.keys).toBeGreaterThanOrEqual(0);
    expect(Object.keys(status).sort()).toEqual(["available","keys","platform","ready"]);
  });
});
