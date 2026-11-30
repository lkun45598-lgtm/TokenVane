import { config as ui } from "./wdio.ui.conf";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const config: WebdriverIO.Config = {
  ...ui,
  specs: ["./e2e/servers-usage.spec.ts"],
  async onPrepare() {
    if (typeof ui.onPrepare === "function") await ui.onPrepare.call(this, {}, []);
    const root = resolve(".ui-e2e/data/remote-usage-v1");
    mkdirSync(root, { recursive: true });
    for (const port of [2201,2202,2203]) {
      const filename = `server-${port}.json`;
      const directory = process.env.CODEX_USAGE_SERVER_SNAPSHOT_DIR;
      if (directory && existsSync(join(directory, filename))) {
        writeFileSync(join(root, filename), readFileSync(join(directory, filename)));
      } else {
        writeFileSync(join(root, filename), JSON.stringify({version:1,host:`server-${port}`,roots:["/fixture"],files:{"/fixture/log.jsonl":{fingerprint:[0,0,1],records:[{id:`msg-${port}`,date:new Date().toISOString().slice(0,10),client:port === 2201 ? 'codex' : 'claude-code',model:port === 2201 ? 'gpt-test' : 'claude-test',project:'/fixture',usage:[10,50,20,30]}]}},scannedAt:new Date().toISOString(),warnings:[]}));
      }
    }
  },
};
