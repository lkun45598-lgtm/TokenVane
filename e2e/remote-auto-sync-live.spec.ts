import {$,browser,expect} from "@wdio/globals";
import {readFileSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";

type State={enabled:boolean;intervalMinutes:number;attempts:Record<string,{running:boolean;attemptedAt:string;finishedAt:string;error:string|null}>};
describe("automatic real SSH collection with Windows agent",()=>{
  it("collects all configured servers on startup without a manual sync command",async()=>{
    await $("#root").waitForDisplayed();
    await browser.execute(()=>{localStorage.setItem("language","zh");localStorage.setItem("dashboard-view","estimate");});await browser.refresh();
    const ports=[2201,2202,2203];
    await browser.waitUntil(async()=>{
      const state=await browser.tauri.execute(async({core})=>await core.invoke("get_remote_auto_sync")) as State;
      for(const port of ports){const item=state.attempts[`server-${port}`];if(item?.error)throw new Error(`Automatic SSH ${port}: ${item.error}`);}
      return ports.every(port=>Boolean(state.attempts[`server-${port}`]?.finishedAt)&&!state.attempts[`server-${port}`].running);
    },{timeout:540_000,interval:1000});
    expect(await $('[data-testid="servers-page"]').isExisting()).toBe(false);
    const root=JSON.parse(readFileSync(resolve(".ui-e2e/universal-latest.json"),"utf8")).root as string;
    const snapshots=ports.map(port=>{
      const data=JSON.parse(readFileSync(join(root,`data/remote-usage-v1/server-${port}.json`),"utf8")) as {scannedAt:string;files:Record<string,{records:{usage:number[]}[]}>;files_reused?:number};
      const tokens=Object.values(data.files).flatMap(file=>file.records).reduce((sum,row)=>sum+row.usage.reduce((a,b)=>a+b,0),0);
      expect(tokens).toBeGreaterThan(0);return {port,scannedAt:data.scannedAt,files:Object.keys(data.files).length,rawTokens:tokens};
    });
    const state=await browser.tauri.execute(async({core})=>await core.invoke("get_remote_auto_sync")) as State;
    expect(state.enabled).toBe(true);expect(state.intervalMinutes).toBe(5);
    writeFileSync(resolve("../.tools/autosync-real-ssh-verification.json"),JSON.stringify({state,snapshots},null,2));
    await $('[data-testid="servers-nav-tab"]').click();await $('[data-testid="remote-auto-sync"]').waitForDisplayed();
    await browser.waitUntil(async()=>(await $('[data-testid="ssh-agent-status"]').getText()).includes("已就绪"));
    await browser.saveScreenshot(resolve("docs/design/automatic-sync-real-servers.png"));
  });
});
