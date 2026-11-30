import {config as universal} from "./wdio.universal.conf";
import {mkdirSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";

// Public documentation uses synthetic data in a fresh, isolated native app.
export const config:WebdriverIO.Config={
  ...universal,
  specs:["./e2e/readme-preview.spec.ts"],
  onPrepare(){
    delete process.env.CODEX_USAGE_UNIVERSAL_ROOT;
    delete process.env.CODEX_USAGE_REAL_HARNESS_QUOTA;
    const prepare=universal.onPrepare;
    if(typeof prepare!=="function")throw new Error("Expected a single fixture preparation hook");
    prepare.call(this,config,config.capabilities);
    const data=process.env.CODEX_USAGE_TEST_DATA_DIR!,remote=join(data,"remote-usage-v1");
    mkdirSync(remote,{recursive:true});mkdirSync(resolve("docs/images"),{recursive:true});
    const sources=[{id:"demo-build",label:"Build Server"},{id:"demo-lab",label:"Research Server"},{id:"demo-api",label:"API Gateway"}].map(s=>({...s,host:"demo.invalid",port:22,user:"demo",identityFile:"",projectRoots:[],extraRoots:[]}));
    writeFileSync(join(remote,"sources.json"),JSON.stringify(sources));
    let expected=1100;
    const projects=["atlas-api","web-console","model-evaluation"];
    const clients=["claude-code","antigravity","deepseek-harness"];
    const models=["claude-sonnet-4-6","gemini-3.1-pro-preview","deepseek-v3.2"];
    for(let day=0;day<21;day++){
      const date=`2026-11-${String(day+10).padStart(2,"0")}`,time=`${date}T04:00:00Z`;
      const input=240000+(day*37131)%720000,output=Math.round(input*.14);
      const entries=[{type:"session_meta",payload:{id:`demo-${day}`,cwd:`/workspace/${projects[day%3]}`}},{type:"turn_context",payload:{model:"gpt-5.4"}},{type:"event_msg",payload:{type:"token_count",info:{last_token_usage:{input_tokens:input,cached_input_tokens:Math.round(input*.73),output_tokens:output,total_tokens:input+output}}}}];
      writeFileSync(join(process.env.CODEX_HOME!,`sessions/demo-${day}.jsonl`),entries.map(entry=>JSON.stringify({timestamp:time,...entry})).join("\n"));expected+=input+output;
    }
    for(const [index,source]of sources.entries()){
      const records=[];
      for(let day=0;day<21;day++)for(let project=0;project<3;project++){
        const date=`2026-11-${String(day+10).padStart(2,"0")}`;
        const n=Math.round((140000+((day*71917+project*12071)%460000))/(index+1));
        const usage=[n,Math.round(n*(index===2?.44:2.1)),0,Math.round(n*.27)];
        records.push({id:`response:demo-${index}-${day}-${project}`,date,timestamp:Date.parse(`${date}T06:00:00Z`),client:clients[index],model:models[index],project:`/workspace/${projects[project]}`,usage});
        expected+=usage.reduce((a,b)=>a+b,0);
      }
      writeFileSync(join(remote,`${source.id}.json`),JSON.stringify({version:1,host:"demo",scannedAt:"2026-11-30T10:00:00Z",roots:["/workspace"],warnings:[],files:{"/demo/usage.jsonl":{fingerprint:[0,0,5],records}}}));
    }
    writeFileSync(join(data,"readme-expected.json"),JSON.stringify({expected}));
  },
};
