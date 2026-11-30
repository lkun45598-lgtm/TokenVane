import { config as ui } from "./wdio.ui.conf";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

export const config: WebdriverIO.Config = {
  ...ui,
  specs: ["./e2e/estimate-usage.spec.ts"],
  onPrepare() {
    const realLocal = process.env.CODEX_USAGE_ESTIMATE_REAL_LOCAL === "1";
    const root = resolve(realLocal ? ".ui-e2e/estimate-live" : process.env.CODEX_USAGE_DEEPSEEK_FIXTURE==="1" ? ".ui-e2e/deepseek" : ".ui-e2e/estimate");
    process.env.CODEX_HOME = realLocal ? join(process.env.USERPROFILE!,".codex") : join(root,"codex");
    process.env.CODEX_USAGE_TEST_DATA_DIR = join(root,"data");
    process.env.CODEX_USAGE_ANTIGRAVITY_TEST_ROOT = join(root,"antigravity");
    process.env.CODEX_USAGE_DEEPSEEK_TEST_ROOT = join(root,"deepseek");
    process.env.CODEX_USAGE_CLAUDE_TEST_ROOT=join(root,"claude");
    mkdirSync(join(root,"deepseek/sessions"),{recursive:true});
    const sessions = join(root,"codex/sessions"), remote = join(root,"data/remote-usage-v1");
    mkdirSync(sessions,{recursive:true}); mkdirSync(remote,{recursive:true}); mkdirSync(resolve("docs/design"),{recursive:true});
    const time = new Date().toISOString(), date = time.slice(0,10);
    const entries = [
      {type:"session_meta",payload:{id:"estimate-session",cwd:"/estimate-fixture"}},
      {type:"turn_context",payload:{model:"gpt-5.4"}},
      ...[1,1,2].map(n => ({type:"event_msg",payload:{type:"token_count",info:{total_token_usage:{input_tokens:n*1000,cached_input_tokens:n*600,output_tokens:n*100,total_tokens:n*1100},last_token_usage:{input_tokens:1000,cached_input_tokens:600,output_tokens:100,total_tokens:1100}}}})),
    ];
    if (!realLocal) writeFileSync(join(sessions,"estimate-session.jsonl"),entries.map(entry=>JSON.stringify({timestamp:time,...entry})).join("\n")+"\n");
    writeFileSync(join(remote,"sources.json"),JSON.stringify([2201,2202,2203].map(port=>({id:`server-${port}`,label:`服务器 ${port}`,host:"fixture.invalid",port,user:"fixture",identityFile:"",projectRoots:[],extraRoots:[]}))));
    const live = process.env.CODEX_USAGE_ESTIMATE_LIVE_SNAPSHOTS;
    for (const port of [2201,2202,2203]) {
      if (live && existsSync(join(live,`server-${port}.json`))) { writeFileSync(join(remote,`server-${port}.json`),readFileSync(join(live,`server-${port}.json`))); continue; }
      const records = port === 2203 ? [{id:"response:unknown",date,client:"api",model:"Qwen3.5-9B",project:"/fixture",usage:[100,0,0,10]}] : [
        {id:"response:shared",date,client:"claude-code",model:"claude-sonnet-5-5",project:"/fixture",usage:[1_000_000,2_000_000,300_000,500_000]},
        {id:"codex:estimate-session:0:1000,600,0,100",date,client:"codex",model:"gpt-5.4",project:"/copy",usage:[400,600,0,100]},
      ];
      writeFileSync(join(remote,`server-${port}.json`),JSON.stringify({version:1,host:`fixture-${port}`,scannedAt:time,roots:["/fixture"],warnings:[],historicalSummaries:port===2201?[{path:"/fixture/stats-cache.json",model:"claude-historical",periodStart:"2025-11-01",periodEnd:"2026-01-01",usage:[7,8,0,9]}]:[],files:{"/fixture/log":{fingerprint:[0,0,2],records}}}));
    }
    const result=spawnSync("python",[resolve("e2e/fixtures/antigravity.py"),process.env.CODEX_USAGE_ANTIGRAVITY_TEST_ROOT],{encoding:"utf8"});
    if(result.status!==0)throw new Error(result.stderr || "Failed SQLite fixture");
    if (realLocal) { delete process.env.CODEX_USAGE_ANTIGRAVITY_TEST_ROOT; delete process.env.CODEX_USAGE_DEEPSEEK_TEST_ROOT; delete process.env.CODEX_USAGE_CLAUDE_TEST_ROOT; }
    writeFileSync(join(root,"data/estimate-rates-v1.json"),"{}");
  },
};
