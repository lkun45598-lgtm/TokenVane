import {config as estimate} from "./wdio.estimate.conf";
import {resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {existsSync,unlinkSync} from "node:fs";

export const config:WebdriverIO.Config={
  ...estimate,
  specs:["../deepseek-usage.spec.ts"],
  onPrepare(){
    delete process.env.CODEX_USAGE_ESTIMATE_REAL_LOCAL;
    delete process.env.CODEX_USAGE_ESTIMATE_LIVE_SNAPSHOTS;
    process.env.CODEX_USAGE_DEEPSEEK_FIXTURE="1";
    const prepare=estimate.onPrepare;
    if(typeof prepare!=="function")throw new Error("Expected a single fixture preparation hook");
    prepare.call(this,config,config.capabilities);
    const cache=resolve(process.env.CODEX_USAGE_TEST_DATA_DIR!,"estimate-deepseek-v1.json");
    if(existsSync(cache))unlinkSync(cache);
    const result=spawnSync(process.execPath,[resolve("e2e/fixtures/deepseek.cjs"),process.env.CODEX_USAGE_DEEPSEEK_TEST_ROOT!],{encoding:"utf8"});
    if(result.status!==0)throw new Error(result.stderr);
  },
};
