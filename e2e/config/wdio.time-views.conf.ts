import {config as estimate} from "./wdio.estimate.conf";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";

export const config:WebdriverIO.Config={
  ...estimate,
  specs:["../time-views.spec.ts"],
  onPrepare(){
    delete process.env.CODEX_USAGE_ESTIMATE_REAL_LOCAL;delete process.env.CODEX_USAGE_ESTIMATE_LIVE_SNAPSHOTS;
    delete process.env.CODEX_USAGE_DEEPSEEK_FIXTURE;
    process.env.CODEX_USAGE_TIMEZONE="Asia/Shanghai";
    const prepare=estimate.onPrepare;
    if(typeof prepare!=="function")throw new Error("Expected a single fixture preparation hook");
    prepare.call(this,config,config.capabilities);
    const now=Date.parse("2026-11-29T14:30:00Z"),today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(now),start=Date.parse(`${today}T00:00:00+08:00`);
    const record=(id:string,timestamp:number|undefined,input:number,date?:string)=>({id:`response:${id}`,timestamp,date:date??new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(timestamp),client:"claude-code",model:"claude-sonnet-5-5",project:"/time-fixture",usage:[input,0,0,input/10]});
    for(const port of [2201,2202,2203]){
      const path=join(process.env.CODEX_USAGE_TEST_DATA_DIR!,`remote-usage-v1/server-${port}.json`),snapshot=JSON.parse(readFileSync(path,"utf8"));
      snapshot.historicalSummaries=[];
      snapshot.files["/fixture/log"].records=port===2201?[
        record("early",start+3_600_000,100),record("evening",start+20*3_600_000,200),record("yesterday",start-12*3_600_000,300),record("recent",now-3_600_000,400),record("legacy",undefined,50,today),record("previous-year",Date.parse("2025-01-01T04:00:00Z"),10),
      ]:[];
      writeFileSync(path,JSON.stringify(snapshot));
    }
  },
};
