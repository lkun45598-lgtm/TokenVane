import {$,$$,browser,expect} from "@wdio/globals";
import {existsSync,readFileSync,writeFileSync,unlinkSync,mkdirSync} from "node:fs";
import {join,resolve} from "node:path";

const nav=async(view:string)=>{await $(`[data-testid="${view}-nav-tab"]`).click();};
const button=(text:string)=>$(`button=${text}`);
const select=async(label:string,value:string)=>{
  // The embedded WebView driver does not reliably dispatch native select changes.
  await browser.execute((args)=>{const element=document.querySelector<HTMLSelectElement>(`select[aria-label="${args.label}"]`)!;element.value=args.value;element.dispatchEvent(new Event("change",{bubbles:true}));},{label,value});
  await browser.waitUntil(()=>browser.execute(args=>document.querySelector<HTMLSelectElement>(`select[aria-label="${args.label}"]`)!.value===args.value,{label,value}));
};
const total=async()=>Number((await $('[data-testid="estimate-tokens"]').getAttribute("title"))!.replaceAll(",",""));
describe("universal workspace in the native application",()=>{
  let sourceId="";
  const root=()=>JSON.parse(readFileSync(resolve(".ui-e2e/universal-latest.json"),"utf8")).root as string;
  before(async()=>{
    await $("#root").waitForDisplayed();
    await browser.execute(()=>{localStorage.setItem("language","zh");localStorage.setItem("dashboard-view","estimate");localStorage.setItem("workspace-test-now",String(Date.parse("2026-11-30T12:00:00Z")));});await browser.refresh();
    await browser.waitUntil(async()=>await total()===1100,{timeout:90_000});
  });
  it("starts with this user's local data and no personal servers",async()=>{
    expect(await $("h1").getText()).toBe("用量统计");
    expect(await $('[data-testid="explore-nav-tab"]').isExisting()).toBe(false);
    expect(await $('[data-testid="dashboard-nav-tab"]').isExisting()).toBe(false);
    expect((await $$('nav#app-navigation [role="tab"]')).length).toBe(3);
    const sources=await browser.tauri.execute(async({core})=>await core.invoke("fetch_remote_usage"));expect(sources).toEqual([]);
    await nav("servers");await $('[data-testid="workspace-source-setup"]').waitForDisplayed();
    expect(await browser.tauri.execute(async({core})=>core.invoke("fetch_remote_usage"))).toEqual([]);
    expect(await button("自动发现本机客户端").isExisting()).toBe(true);
  });
  it("adds a user's server without connecting until explicitly requested",async()=>{
    await button("连接设置").waitForEnabled();await button("连接设置").click();await button("添加服务器").click();
    await $('input[aria-label="新服务器 名称"]').setValue("测试机器");
    await $('input[aria-label="测试机器 地址"]').setValue("fixture.invalid");
    await $('input[aria-label="测试机器 用户名"]').setValue("fixture");
    await button("保存连接").click();await $('[data-testid="servers-page"]').waitForDisplayed();
    await browser.waitUntil(async()=>!await button("保存连接").isExisting());
    const sources=await browser.tauri.execute(async({core})=>await core.invoke("fetch_remote_usage") as {source:{id:string;host:string};scannedAt:string}[]);
    expect(sources).toHaveLength(1);expect(sources[0].source.host).toBe("fixture.invalid");expect(sources[0].scannedAt).toBe("");sourceId=sources[0].source.id;
    const records=[{id:"response:universal-remote",date:"2026-11-30",timestamp:Date.parse("2026-11-30T04:00:00Z"),client:"claude-code",model:"test-unpriced",project:"/home/alice/project/src",usage:[10,20,0,3]}];
    writeFileSync(join(root(),`data/remote-usage-v1/${sourceId}.json`),JSON.stringify({version:1,host:"fixture",scannedAt:new Date().toISOString(),files:{"/fixture/log":{fingerprint:[0,0,5],records}},roots:["/home/alice"],warnings:[]}));
    await nav("estimate");await button("刷新数据").click();await browser.waitUntil(async()=>await total()===1133);
  });
  it("combines independent machine, client, project and model filters on one page",async()=>{
    await select("模型筛选","test-unpriced");await browser.waitUntil(async()=>await total()===33);
    await select("客户端筛选","codex");await browser.waitUntil(async()=>await total()===0);
    await button("清除筛选").click();await browser.waitUntil(async()=>await total()===1133);
    await select("机器筛选",sourceId);await select("项目筛选","/home/alice/project");await browser.waitUntil(async()=>await total()===33);
    expect(await $("h1").getText()).toBe("用量统计");
    await button("清除筛选").click();await $('[data-testid="estimate-model-table"]').waitForDisplayed();expect(await $('[data-testid="estimate-model-table"]').getText()).toContain("test-unpriced");
  });
  it("puts Codex, Antigravity and both DeepSeek account types in one place",async()=>{
    await nav("accounts");await $('[data-testid="accounts-workspace"]').waitForDisplayed();
    for(const kind of ["codex","antigravity","harness","api"])expect(await $(`[data-testid="quota-tab-${kind}"]`).isDisplayed()).toBe(true);
    await $('[data-testid="quota-tab-harness"]').click();await button("刷新余额").click();
    await browser.waitUntil(async()=>(await $('[data-testid="deepseek-harness-quota"]').getText()).includes("20.0000"));
    expect(await $('[data-testid="deepseek-harness-quota"]').getText()).toContain("0E-16");
    await $('[data-testid="quota-tab-api"]').click();await $('input[aria-label="DeepSeek API Key"]').setValue("fixture-key-do-not-store-plain");await button("刷新余额").click();
    await browser.waitUntil(async()=>(await $('[data-testid="deepseek-api-quota"]').getText()).includes("12.50"));
    if(process.platform==="win32"){const saved=readFileSync(join(root(),"data/deepseek-api-key.dpapi.json"),"utf8");expect(saved).not.toContain("fixture-key");}
    else expect(existsSync(join(root(),"data/deepseek-api-key.dpapi.json"))).toBe(false);
    expect(await browser.tauri.execute(async({core})=>core.invoke("deepseek_api_configured"))).toBe(true);
    await button("移除本机保存的密钥").click();await browser.waitUntil(async()=>!await browser.tauri.execute(async({core})=>core.invoke("deepseek_api_configured")));
  });
  it("removes connections while retaining historical files, and saves custom local paths",async()=>{
    await nav("servers");await button("连接设置").waitForEnabled();await button("连接设置").click();await button("移除连接").click();await button("保存连接").click();
    await browser.waitUntil(async()=>!await button("保存连接").isExisting());
    expect(existsSync(join(root(),`data/remote-usage-v1/${sourceId}.json`))).toBe(true);
    expect(await browser.tauri.execute(async({core})=>core.invoke("fetch_remote_usage"))).toEqual([]);
    await $('summary=自定义日志目录与 API 采集').click();
    await $('textarea[aria-label="DeepSeek Harness 日志目录"]').setValue(join(root(),"my-dsh"));await button("保存目录并重新扫描").click();await $('span=已保存并刷新').waitForDisplayed();
    const saved=JSON.parse(readFileSync(join(root(),"data/workspace-sources-v1.json"),"utf8"));expect(saved.deepseekHome).toBe(join(root(),"my-dsh"));
  });
  it("imports opt-in API logs, deduplicates copies and retains usage after rotation",async()=>{
    const api=join(root(),"proxy-logs");mkdirSync(api,{recursive:true});
    const record={type:"usage_record",timestamp:"2026-11-30T05:00:00Z",response_id:"api-copy",model:"test-api",project:"/api-project",usage:{input_tokens:2,cache_read_input_tokens:3,cache_creation_input_tokens:0,output_tokens:1}};
    const log=join(api,"usage.jsonl");writeFileSync(log,JSON.stringify(record)+"\n"+JSON.stringify(record)+"\n{damaged\n");
    await $('textarea[aria-label="API usage 日志目录 日志目录"]').setValue(api);await button("保存目录并重新扫描").click();await $('span=已保存并刷新').waitForDisplayed();
    await nav("estimate");await button("清除筛选").click();await browser.waitUntil(async()=>await total()===1106);
    unlinkSync(log);
    const result=await browser.tauri.execute(async({core})=>{
      const snapshot=await core.invoke("fetch_unified_usage") as {records:{sourceId:string;usage:number[]}[]};
      return snapshot.records.filter(row=>row.sourceId==="api-local").reduce((sum,row)=>sum+row.usage.reduce((a,b)=>a+b,0),0);
    });expect(result).toBe(6);
  });
  it("shows shared pricing in settings and renders both themes at supported widths",async()=>{
    await $('button[aria-label="设置"]').click();await $('[data-testid="settings-pricing"]').waitForDisplayed();
    await nav("estimate");await button("清除筛选").click();
    for(const [theme,width] of [["light",1440],["dark",1100]] as const){
      await browser.tauri.execute(({core},value)=>core.invoke("plugin:window|set_theme",{label:"main",value}),theme);
      await browser.waitUntil(()=>browser.execute(value=>matchMedia("(prefers-color-scheme: dark)").matches===(value==="dark"),theme));
      await browser.setWindowSize(width,960);
      await browser.waitUntil(()=>browser.execute(()=>document.documentElement.scrollWidth<=window.innerWidth));
      await browser.saveScreenshot(resolve(`docs/design/universal-${theme}-${width}.png`));
    }
  });
});
