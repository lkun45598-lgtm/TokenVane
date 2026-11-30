import {config as universal} from "./wdio.universal.conf";
import {copyFileSync,mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";

export const config:WebdriverIO.Config={
  ...universal,
  specs:["../remote-auto-sync-live.spec.ts"],
  mochaOpts:{...universal.mochaOpts,timeout:600_000},
  onPrepare(){
    const prepare=universal.onPrepare;
    if(typeof prepare!=="function")throw new Error("Expected a single fixture preparation hook");
    prepare.call(this,config,config.capabilities);
    delete process.env.CODEX_USAGE_REMOTE_SYNC_FIXTURE;
    delete process.env.CODEX_USAGE_AUTO_SYNC_TEST_SECONDS;
    delete process.env.CODEX_USAGE_SSH_PROGRAM;
    delete process.env.SSH_AUTH_SOCK;
    const data=process.env.CODEX_USAGE_TEST_DATA_DIR!,remote=join(data,"remote-usage-v1");
    const original=join(process.env.APPDATA!,"com.ccusage.codex.desktop/remote-usage-v1");
    mkdirSync(remote,{recursive:true});
    for(const name of ["sources.json","transport.json","server-2201.json","server-2202.json","server-2203.json"])copyFileSync(join(original,name),join(remote,name));
    writeFileSync(join(data,"remote-auto-sync-v1.json"),JSON.stringify({enabled:true,intervalMinutes:5}));
  },
};
