import {config as universal} from "./wdio.universal.conf";
import {mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";

export const config:WebdriverIO.Config={
  ...universal,
  specs:["./e2e/claude-usage.spec.ts"],
  onPrepare(){
    delete process.env.CODEX_USAGE_REAL_HARNESS_QUOTA;
    const prepare=universal.onPrepare;
    if(typeof prepare!=="function")throw new Error("Expected a single fixture preparation hook");
    prepare.call(this,config,config.capabilities);
    delete process.env.CLAUDE_CODE_OAUTH_TOKEN;
    const data=process.env.CODEX_USAGE_TEST_DATA_DIR!,home=process.env.CODEX_USAGE_CLAUDE_TEST_ROOT!,backup=home+"-backup";
    for(const path of [join(home,"projects/project-a/subagents"),join(backup,"projects/project-a"),join(data,"remote-usage-v1")])mkdirSync(path,{recursive:true});
    writeFileSync(join(data,"workspace-sources-v1.json"),JSON.stringify({claudeHomes:[home,backup]}));
    const time="2026-11-30T03:00:00Z";
    const row=(id:string,usage:number[],model="claude-sonnet-4-6",cwd="C:/fixture/project-a")=>({type:"assistant",timestamp:time,cwd,sessionId:"claude-session",message:{id,model,role:"assistant",content:[{type:"text",text:"fixture-private-conversation-do-not-export"}],usage:{input_tokens:usage[0],cache_read_input_tokens:usage[1],cache_creation_input_tokens:usage[2],output_tokens:usage[3],iterations:[{input_tokens:999999}],cache_creation:{ephemeral_5m_input_tokens:usage[2]}}}});
    const entries=[row("msg-stream",[10,100,20,5]),row("msg-stream",[10,100,20,15]),row("msg-qwen",[3,0,0,7],"qwen-fixture"),row("fake",[999,999,999,999],"<synthetic>"),{...row("invalid",[1,0,0,1]),message:{id:"invalid",model:"claude-sonnet-4-6",usage:{input_tokens:"invalid",output_tokens:1}}},{type:"assistant",timestamp:time,message:{id:"unmetered",model:"claude-sonnet-4-6"}}];
    const lines=Buffer.concat([Buffer.from(entries.slice(0,2).map(v=>JSON.stringify(v)).join("\n")+"\n"),Buffer.from([0xff,0xfe,10]),Buffer.from(entries.slice(2).map(v=>JSON.stringify(v)).join("\n")+"\n{damaged\n")]);
    writeFileSync(join(home,"projects/project-a/main.jsonl"),lines);
    writeFileSync(join(home,"projects/project-a/subagents/agent.jsonl"),JSON.stringify({type:"user",cwd:"C:/fixture/project-b"})+"\n"+JSON.stringify({...row("msg-agent",[2,4,0,1]),cwd:undefined})+"\n");
    writeFileSync(join(backup,"projects/project-a/copy.jsonl"),JSON.stringify(row("msg-stream",[10,100,20,15]))+"\n");
    writeFileSync(join(data,"claude-golden-main.jsonl"),lines);
    writeFileSync(join(home,"stats-cache.json"),JSON.stringify({firstSessionDate:"2026-01-01T00:00:00Z",lastComputedDate:"2026-11-30",modelUsage:{"claude-history":{inputTokens:1000,cacheReadInputTokens:2000,cacheCreationInputTokens:0,outputTokens:3000}}}));
    const source={id:"server-claude-fixture",label:"测试服务器",host:"fixture.invalid",port:22,user:"fixture",identityFile:"",projectRoots:[],extraRoots:[]};
    writeFileSync(join(data,"remote-usage-v1/sources.json"),JSON.stringify([source]));
    const records=[{id:"response:msg-stream",date:"2026-11-30",timestamp:Date.parse(time),client:"claude-code",model:"claude-sonnet-4-6",project:"C:/fixture/project-a",usage:[10,100,20,15]},{id:"response:remote-only",date:"2026-11-30",timestamp:Date.parse(time),client:"claude-code",model:"claude-sonnet-4-6",project:"/server-project",usage:[20,0,0,2]}];
    writeFileSync(join(data,"remote-usage-v1/server-claude-fixture.json"),JSON.stringify({version:1,host:"fixture",scannedAt:new Date().toISOString(),roots:[],warnings:[],files:{"/fixture/log":{fingerprint:[0,0,5],records}}}));
    process.env.CODEX_USAGE_CLAUDE_QUOTA_FIXTURE=join(data,"claude-quota-response.json");
    const reset=new Date(Date.now()+3600_000).toISOString();
    writeFileSync(process.env.CODEX_USAGE_CLAUDE_QUOTA_FIXTURE,JSON.stringify({status:200,body:{five_hour:{utilization:40,resets_at:reset},seven_day:{utilization:75,resets_at:reset},seven_day_sonnet:null,seven_day_opus:{utilization:0,resets_at:reset}}}));
  },
};
