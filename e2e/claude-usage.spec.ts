import {$,browser,expect} from "@wdio/globals";
import {readFileSync,writeFileSync,unlinkSync,existsSync,mkdirSync} from "node:fs";
import {join,resolve} from "node:path";

const button=(name:string)=>$(`button=${name}`);
const root=()=>JSON.parse(readFileSync(resolve(".ui-e2e/universal-latest.json"),"utf8")).root as string;
const home=()=>join(root(),"claude"),data=()=>join(root(),"data");
const total=async()=>Number((await $('[data-testid="estimate-tokens"]').getAttribute("title"))!.replaceAll(",",""));
const select=async(label:string,value:string)=>browser.execute(args=>{const element=document.querySelector<HTMLSelectElement>(`select[aria-label="${args.label}"]`)!;element.value=args.value;element.dispatchEvent(new Event("change",{bubbles:true}));},{label,value});
const credential=(token:string,expires=Date.now()+86_400_000)=>writeFileSync(join(home(),".credentials.json"),JSON.stringify({claudeAiOauth:{accessToken:token,expiresAt:expires,subscriptionType:"max"}}));

describe("local Claude Code usage and subscription quotas in native Tauri",()=>{
  before(async()=>{
    await $("#root").waitForDisplayed();await browser.execute(()=>{localStorage.setItem("language","zh");localStorage.setItem("dashboard-view","estimate");localStorage.removeItem("workspace-test-now");});await browser.refresh();
    await browser.waitUntil(async()=>await total()===1284,{timeout:90_000});
  });
  it("deduplicates fragments, backup copies and server copies, preserving model names",async()=>{
    const result=await browser.tauri.execute(async({core})=>{
      const snapshot=await core.invoke("fetch_unified_usage") as {records:{sourceId:string;id:string;model:string;project:string;usage:number[]}[];sources:{id:string;historicalSummaries:{usage:number[]}[]}[]};
      const local=snapshot.records.filter(row=>row.sourceId==="claude-local");
      return {local,history:snapshot.sources.find(s=>s.id==="claude-local")?.historicalSummaries,serialized:JSON.stringify(snapshot)};
    });
    expect(result.local.reduce((sum,row)=>sum+row.usage.reduce((a,b)=>a+b,0),0)).toBe(162);
    expect(result.local.find(row=>row.id==="response:msg-stream")?.usage).toEqual([10,100,20,15]);
    expect(result.local.some(row=>row.model==="qwen-fixture")).toBe(true);expect(result.local.find(row=>row.id==="response:msg-agent")?.project).toBe("C:/fixture/project-b");
    expect(result.serialized).not.toContain("fixture-private-conversation-do-not-export");expect(result.serialized).not.toContain("<synthetic>");
    expect(result.history?.[0].usage).toEqual([1000,2000,0,3000]);expect(await total()).toBe(1284);
    writeFileSync(join(data(),"claude-native-reconciliation.json"),JSON.stringify(result.local));
    await select("客户端筛选","claude-code");await browser.waitUntil(async()=>await total()===184);
    await select("机器筛选","local");await browser.waitUntil(async()=>await total()===162);
    await select("模型筛选","qwen-fixture");await browser.waitUntil(async()=>await total()===10);await button("清除筛选").click();
  });
  it("discovers the client and reports a missing subscription login without inventing quota",async()=>{
    await $('[data-testid="servers-nav-tab"]').click();await $('[data-testid="workspace-source-setup"]').waitForDisplayed();expect(await $('[data-testid="workspace-source-setup"]').getText()).toContain("Claude Code");
    await $('[data-testid="accounts-nav-tab"]').click();await $('[data-testid="quota-tab-claude-code"]').click();await button("刷新 Claude 额度").waitForEnabled();await button("刷新 Claude 额度").click();
    await browser.waitUntil(async()=>(await $('[data-testid="claude-quota-panel"]').getText()).includes("未找到 Claude 订阅登录"));
    expect(await $('[data-testid="claude-quota-five_hour"]').isExisting()).toBe(false);
  });
  it("reads session, weekly and model quota windows and keeps null windows unknown",async()=>{
    credential("claude-fixture-account-a-private");await button("重新检测登录").click();await button("刷新 Claude 额度").waitForEnabled();await button("刷新 Claude 额度").click();
    await $('[data-testid="claude-quota-five_hour"]').waitForDisplayed();expect(await $('[data-testid="claude-quota-five_hour"]').getText()).toContain("60%");
    expect(await $('[data-testid="claude-quota-seven_day"]').getText()).toContain("25%");
    expect(await $('[data-testid="claude-quota-seven_day_opus"]').getText()).toContain("100%");
    expect(await $('[data-testid="claude-quota-seven_day_sonnet"]').isExisting()).toBe(false);
    const profiles=await browser.tauri.execute(async({core})=>core.invoke("get_claude_profiles")) as {id:string}[];
    const path=join(data(),`claude-quota-v1/${profiles[0].id}.json`);expect(readFileSync(path,"utf8")).not.toContain("claude-fixture-account-a-private");
    await browser.setWindowSize(1100,960);await browser.saveScreenshot(resolve("docs/design/claude-quota-1100.png"));
  });
  it("retains same-account quota on rate limiting and does not carry it to a different login",async()=>{
    const fixture=join(data(),"claude-quota-response.json");writeFileSync(fixture,JSON.stringify({status:429,retryAfter:300,body:{}}));
    await button("刷新 Claude 额度").click();await browser.waitUntil(async()=>(await $('[data-testid="claude-quota-panel"]').getText()).includes("限流"));
    expect(await $('[data-testid="claude-quota-five_hour"]').getText()).toContain("60%");
    credential("claude-fixture-account-b-private");
    const cached=await browser.tauri.execute(async({core})=>{const profiles=await core.invoke("get_claude_profiles") as {id:string}[];return core.invoke("get_cached_claude_quota",{profileId:profiles[0].id});});expect(cached).toBeNull();
    writeFileSync(fixture,JSON.stringify({status:200,body:{five_hour:{utilization:10,resets_at:new Date(Date.now()+3600_000).toISOString()}}}));
    await button("刷新 Claude 额度").click();await browser.waitUntil(async()=>(await $('[data-testid="claude-quota-five_hour"]').getText()).includes("90%"));
    expect(await $('[data-testid="claude-quota-seven_day"]').isExisting()).toBe(false);
  });
  it("rejects expired credentials and API-only authentication while keeping usage available",async()=>{
    credential("expired-fixture",Date.now()-60_000);await button("刷新 Claude 额度").click();await browser.waitUntil(async()=>(await $('[data-testid="claude-quota-panel"]').getText()).includes("过期"));
    expect(await $('[data-testid="claude-quota-five_hour"]').isExisting()).toBe(false);
    writeFileSync(join(home(),".credentials.json"),JSON.stringify({apiKey:"fixture-api-only"}));await button("刷新 Claude 额度").click();await browser.waitUntil(async()=>(await $('[data-testid="claude-quota-panel"]').getText()).includes("不能代替"));
    unlinkSync(join(home(),".credentials.json"));await $('[data-testid="estimate-nav-tab"]').click();await button("清除筛选").click();await browser.waitUntil(async()=>await total()===1284);
  });
  it("retains verified token records after corruption and deletion",async()=>{
    const main=join(home(),"projects/project-a/main.jsonl"),backup=join(home()+"-backup","projects/project-a/copy.jsonl");
    writeFileSync(main,"{all-corrupted\n");unlinkSync(backup);
    const first=await browser.tauri.execute(async({core})=>{const snapshot=await core.invoke("fetch_unified_usage") as {records:{sourceId:string;usage:number[]}[]};return snapshot.records.filter(row=>row.sourceId==="claude-local").reduce((sum,row)=>sum+row.usage.reduce((a,b)=>a+b,0),0);});expect(first).toBe(162);
    unlinkSync(main);expect(existsSync(main)).toBe(false);
    await button("刷新数据").click();await browser.waitUntil(async()=>await total()===1284);
  });
  it("keeps retained history when another Claude profile is added",async()=>{
    const extra=join(root(),"claude-extra");mkdirSync(extra,{recursive:true});unlinkSync(join(home(),"stats-cache.json"));
    await browser.tauri.execute(async({core},directory)=>{
      const setup=await core.invoke("get_workspace_sources") as {config:{claudeHomes:string[]}};setup.config.claudeHomes.push(directory);
      await core.invoke("save_workspace_sources",{config:setup.config});
    },extra);
    const result=await browser.tauri.execute(async({core})=>{const snapshot=await core.invoke("fetch_unified_usage") as {records:{sourceId:string;usage:number[]}[];sources:{id:string;historicalSummaries:{usage:number[]}[]}[]};return {tokens:snapshot.records.filter(row=>row.sourceId==="claude-local").reduce((sum,row)=>sum+row.usage.reduce((a,b)=>a+b,0),0),history:snapshot.sources.find(row=>row.id==="claude-local")?.historicalSummaries};});
    expect(result.tokens).toBe(162);expect(result.history?.[0].usage).toEqual([1000,2000,0,3000]);
  });
});
