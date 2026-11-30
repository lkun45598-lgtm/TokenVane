import {config as universal} from "./wdio.universal.conf";
import {spawnSync} from "node:child_process";
import {resolve} from "node:path";

export const config:WebdriverIO.Config={
  ...universal,
  specs:["./e2e/cross-client-platform.spec.ts"],
  onPrepare(){
    const prepare=universal.onPrepare;
    if(typeof prepare!=="function")throw new Error("Expected a single fixture preparation hook");
    prepare.call(this,config,config.capabilities);
    const fixtures=[
      {program:process.platform==="win32"?"python":"python3",args:[resolve("e2e/fixtures/antigravity.py"),process.env.CODEX_USAGE_ANTIGRAVITY_TEST_ROOT!]},
      {program:process.execPath,args:[resolve("e2e/fixtures/deepseek.cjs"),process.env.CODEX_USAGE_DEEPSEEK_TEST_ROOT!]},
    ];
    for(const fixture of fixtures){
      const result=spawnSync(fixture.program,fixture.args,{encoding:"utf8"});
      if(result.status!==0)throw new Error(result.stderr||"Cannot create isolated client fixtures");
    }
  },
};
