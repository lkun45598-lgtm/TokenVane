import {$,browser,expect} from "@wdio/globals";
import {readFileSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";

const root=()=>JSON.parse(readFileSync(resolve(".ui-e2e/universal-latest.json"),"utf8")).root as string;
const total=async()=>Number((await $('[data-testid="estimate-tokens"]').getAttribute("title"))!.replaceAll(",",""));
const response=(tokens:number)=>writeFileSync(join(root(),"data/remote-sync-response.json"),JSON.stringify({version:1,host:"fixture",roots:[],warnings:[],files:{"/fixture/log":{fingerprint:[0,tokens,5],records:[{id:"response:auto-one",date:"2026-11-30",timestamp:Date.parse("2026-11-30T04:00:00Z"),client:"codex",model:"gpt-5.4",project:"/automatic-project",usage:[tokens,0,0,0]}]}}}));
type State={enabled:boolean;attempts:Record<string,{running:boolean;finishedAt:string;error:string|null}>};
const state=async()=>await browser.tauri.execute(async({core})=>await core.invoke("get_remote_auto_sync")) as State;

describe("native automatic SSH usage collection",()=>{
  before(async()=>{
    await $("#root").waitForDisplayed();await browser.execute(()=>{localStorage.setItem("language","zh");localStorage.setItem("dashboard-view","estimate");localStorage.removeItem("workspace-test-now");});await browser.refresh();
  });
  it("synchronizes on launch without opening Data sources",async()=>{
    await browser.waitUntil(async()=>await total()===1200,{timeout:90_000});
    expect(await $('[data-testid="servers-page"]').isExisting()).toBe(false);
    expect((await state()).enabled).toBe(true);
  });
  it("continues collecting across pages and refreshes the shared statistics",async()=>{
    await $('[data-testid="accounts-nav-tab"]').click();response(200);
    await browser.waitUntil(async()=>{const snapshot=JSON.parse(readFileSync(join(root(),"data/remote-usage-v1/auto-fixture.json"),"utf8"));return snapshot.files["/fixture/log"].records[0].usage[0]===200;},{timeout:20_000});
    await $('[data-testid="estimate-nav-tab"]').click();await browser.waitUntil(async()=>await total()===1300);
  });
  it("retains the previous snapshot after failures and shows the real error",async()=>{
    writeFileSync(join(root(),"data/remote-sync-response.json"),JSON.stringify({error:"SSH fixture: key locked"}));
    await browser.waitUntil(async()=>Boolean((await state()).attempts["auto-fixture"]?.error),{timeout:20_000});
    expect(await total()).toBe(1300);
    await $('[data-testid="servers-nav-tab"]').click();await $('[data-testid="remote-auto-sync"]').waitForDisplayed();
    await browser.waitUntil(async()=>(await $('[data-testid="servers-page"]').getText()).includes("SSH fixture: key locked"));
    expect(await $('[data-testid="servers-page"]').getText()).toContain("上次成功数据");
  });
  it("persists disabling, then resumes immediately when re-enabled",async()=>{
    const toggle=$('input[aria-label="软件运行期间自动同步服务器"]');await toggle.click();await browser.waitUntil(async()=>!(await state()).enabled);
    await browser.waitUntil(async()=>!(await state()).attempts["auto-fixture"]?.running);
    const finished=(await state()).attempts["auto-fixture"].finishedAt;response(300);
    const start=Date.now();await browser.waitUntil(()=>Date.now()-start>6500,{timeout:8000,interval:500});
    expect((await state()).attempts["auto-fixture"].finishedAt).toBe(finished);
    expect(JSON.parse(readFileSync(join(root(),"data/remote-auto-sync-v1.json"),"utf8")).enabled).toBe(false);
    await toggle.click();await browser.waitUntil(async()=>!(await state()).attempts["auto-fixture"]?.error,{timeout:20_000});
    await $('[data-testid="estimate-nav-tab"]').click();await browser.waitUntil(async()=>await total()===1400);
    await browser.saveScreenshot(resolve("docs/design/automatic-sync-overview.png"));
  });
});
