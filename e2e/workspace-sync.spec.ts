import {$,browser,expect} from "@wdio/globals";
import {readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";

type SyncResult={port:number;clients:Record<string,number>;roots:string[];warnings:string[];reused:number;scannedAt:string;error?:string};
async function sync(port:number):Promise<SyncResult>{
  await browser.tauri.execute(({core},port)=>{
    const target=window as unknown as {nativeUsageSync:{done:boolean;result?:unknown;error?:string}};
    target.nativeUsageSync={done:false};
    void core.invoke("sync_remote_usage",{sourceId:`server-${port}`}).then(raw=>{
      const status=raw as {roots:string[];rows:{client:string;totalTokens:number}[];warnings:string[];filesReused:number;scannedAt:string};
      const clients:Record<string,number>={};for(const row of status.rows)clients[row.client]=(clients[row.client]??0)+row.totalTokens;
      target.nativeUsageSync={done:true,result:{port,clients,roots:status.roots,warnings:status.warnings,reused:status.filesReused,scannedAt:status.scannedAt}};
    }).catch(error=>{target.nativeUsageSync={done:true,error:String(error)};});
    return true;
  },port);
  await browser.waitUntil(()=>browser.execute(()=>Boolean((window as unknown as {nativeUsageSync?:{done:boolean}}).nativeUsageSync?.done)),{timeout:270_000,interval:500});
  const state=await browser.execute(()=>(window as unknown as {nativeUsageSync:{result?:SyncResult;error?:string}}).nativeUsageSync);
  if(state.error)throw new Error(state.error);
  return state.result!;
}

describe("real SSH recovery through the native collector",function(){
  this.timeout(600_000);
  before(async()=>{await $("#root").waitForDisplayed();await browser.setTimeout({script:300_000});});
  it("syncs all three hosts with compressed transport and recovers retained profiles",async()=>{
    for(const port of [2201,2202,2203]){
      const result=await sync(port);
      expect(result.clients["claude-code"]).toBeGreaterThan(0);
      if(port===2202){expect(result.clients["claude-code"]).toBeGreaterThan(3_500_000_000);expect(result.roots.some(path=>path.includes(".claude.backup-"))).toBe(true);expect(result.roots.some(path=>path.includes(".claude_temp"))).toBe(true);}
      writeFileSync(resolve(`.ui-e2e/estimate-live/native-sync-${port}.json`),JSON.stringify(result));
      console.log(`Native SSH ${port}: ${result.clients["claude-code"]} Claude Code tokens; ${result.roots.length} roots; ${result.warnings.length} notices`);
    }
  });
  it("reuses unchanged files and retains partial-read notices and recovered requests",async()=>{
    const result=await sync(2202);
    expect(result.reused).toBeGreaterThan(5000);
    expect(result.warnings.some(warning=>warning.includes("异常")||warning.includes("malformed"))).toBe(true);
    const snapshot=JSON.parse(readFileSync(resolve(".ui-e2e/estimate-live/data/remote-usage-v1/server-2202.json"),"utf8")) as {files:Record<string,{partial:boolean;malformedRecords:number;records:unknown[]}>};
    const partial=Object.entries(snapshot.files).find(([path])=>path.endsWith("29765f1e-4e2f-4cc0-beba-94ba4a7ef3eb.jsonl"))![1];
    expect(partial.partial).toBe(true);expect(partial.malformedRecords).toBe(4);expect(partial.records.length).toBeGreaterThanOrEqual(91);
    const third=JSON.parse(readFileSync(resolve(".ui-e2e/estimate-live/data/remote-usage-v1/server-2203.json"),"utf8")) as {files:Record<string,{records:{project:string;observedCwd?:string}[]}>};
    const mapped=Object.values(third.files).flatMap(file=>file.records).filter(record=>record.observedCwd?.startsWith("/benchmark/"));
    expect(mapped.length).toBeGreaterThan(0);
    expect(mapped.every(record=>record.project!==record.observedCwd && record.project.startsWith("/mnt/disk_e/lz/"))).toBe(true);
  });
});
