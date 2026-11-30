import {config as universal} from "./wdio.universal.conf";
import {mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";

export const config:WebdriverIO.Config={
  ...universal,
  specs:["../remote-auto-sync.spec.ts"],
  onPrepare(){
    const prepare=universal.onPrepare;
    if(typeof prepare!=="function")throw new Error("Expected a single fixture preparation hook");
    prepare.call(this,config,config.capabilities);
    const data=process.env.CODEX_USAGE_TEST_DATA_DIR!;
    mkdirSync(join(data,"remote-usage-v1"),{recursive:true});
    writeFileSync(join(data,"remote-usage-v1/sources.json"),JSON.stringify([{id:"auto-fixture",label:"自动采集测试服务器",host:"fixture.invalid",port:22,user:"fixture",identityFile:"",projectRoots:[],extraRoots:[]}]));
    writeFileSync(join(data,"remote-auto-sync-v1.json"),JSON.stringify({enabled:true,intervalMinutes:5}));
    process.env.CODEX_USAGE_AUTO_SYNC_TEST_SECONDS="4";
    process.env.CODEX_USAGE_REMOTE_SYNC_FIXTURE=join(data,"remote-sync-response.json");
    writeFileSync(process.env.CODEX_USAGE_REMOTE_SYNC_FIXTURE,JSON.stringify({version:1,host:"fixture",roots:[],warnings:[],files:{"/fixture/log":{fingerprint:[0,0,5],records:[{id:"response:auto-one",date:"2026-11-30",timestamp:Date.parse("2026-11-30T04:00:00Z"),client:"codex",model:"gpt-5.4",project:"/automatic-project",usage:[100,0,0,0]}]}}}));
  },
};
