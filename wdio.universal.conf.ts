import {spawnSync} from "node:child_process";
import {config as ui} from "./wdio.ui.conf";
import {mkdirSync,mkdtempSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";

export const config:WebdriverIO.Config={
  ...ui,
  specs:[process.env.CODEX_USAGE_REAL_HARNESS_QUOTA==="1"?"./e2e/deepseek-balance-live.spec.ts":"./e2e/universal-workspace.spec.ts"],
  onPrepare(){
    mkdirSync(resolve(".ui-e2e"),{recursive:true});
    mkdirSync(resolve("docs/design"),{recursive:true});
    process.env.CODEX_USAGE_TIMEZONE="Asia/Shanghai";
    const root=process.env.CODEX_USAGE_UNIVERSAL_ROOT??mkdtempSync(resolve(".ui-e2e/universal-"));
    process.env.CODEX_HOME=join(root,"codex");
    process.env.CODEX_USAGE_TEST_DATA_DIR=join(root,"data");
    process.env.CODEX_USAGE_ANTIGRAVITY_TEST_ROOT=join(root,"antigravity");
    process.env.CODEX_USAGE_DEEPSEEK_TEST_ROOT=join(root,"deepseek");
    process.env.CODEX_USAGE_CLAUDE_TEST_ROOT=join(root,"claude");
    if(process.env.CODEX_USAGE_REAL_HARNESS_QUOTA==="1")delete process.env.CODEX_USAGE_DEEPSEEK_QUOTA_FIXTURE;
    else process.env.CODEX_USAGE_DEEPSEEK_QUOTA_FIXTURE=join(root,"quota.json");
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.CODEX_USAGE_ESTIMATE_REAL_LOCAL;
    delete process.env.CODEX_USAGE_ESTIMATE_LIVE_SNAPSHOTS;
    mkdirSync(join(root,"codex/sessions"),{recursive:true});
    mkdirSync(join(root,"data"),{recursive:true});
    if(process.platform==="win32"){
      const accounts=join(root,"data/codex-accounts");mkdirSync(accounts,{recursive:true});
      const user=`${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
      const result=spawnSync("icacls.exe",[accounts,"/grant:r",`${user}:(OI)(CI)F`,"/inheritance:r"],{encoding:"utf8"});
      if(result.status!==0)throw new Error("Cannot prepare isolated test account directory ACL");
    }
    const timestamp="2026-11-30T03:00:00Z";
    const entries=[{type:"session_meta",payload:{id:"fresh-user",cwd:"C:/Users/another/project"}},{type:"turn_context",payload:{model:"gpt-5.4"}},{type:"event_msg",payload:{type:"token_count",info:{last_token_usage:{input_tokens:1000,cached_input_tokens:600,output_tokens:100,total_tokens:1100}}}}];
    writeFileSync(join(root,"codex/sessions/fresh.jsonl"),entries.map(entry=>JSON.stringify({timestamp,...entry})).join("\n"));
    writeFileSync(join(root,"quota.json"),JSON.stringify({api:{is_available:true,balance_infos:[{currency:"USD",total_balance:"12.50",topped_up_balance:"10.00",granted_balance:"2.50"}]},harness:{code:0,data:{biz_code:0,biz_data:{normal_wallets:[{currency:"CNY",balance:"20.0000"}],bonus_wallets:[{currency:"CNY",balance:"0E-16"}]}}}}));
    writeFileSync(resolve(".ui-e2e/universal-latest.json"),JSON.stringify({root}));
  },
};
