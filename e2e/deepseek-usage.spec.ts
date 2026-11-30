import {$,browser,expect} from "@wdio/globals";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {spawnSync} from "node:child_process";
type Snapshot={records:{id:string;sourceId:string;model:string;project:string;usage:number[]}[];sources:{id:string;files:number;warnings:string[]}[]};
const fetch=async()=>await browser.tauri.execute(async({core})=>await core.invoke("fetch_unified_usage") as Snapshot);
const change=(mode:string)=>{const result=spawnSync(process.execPath,[resolve("e2e/fixtures/deepseek.cjs"),process.env.CODEX_USAGE_DEEPSEEK_TEST_ROOT!,mode],{encoding:"utf8"});expect(result.status).toBe(0);};
const rows=(data:Snapshot)=>data.records.filter(row=>row.sourceId==="deepseek-local");
const total=(data:Snapshot)=>rows(data).reduce((sum,row)=>sum+row.usage.reduce((a,b)=>a+b,0),0);

describe("DeepSeek Harness native metadata integration",()=>{
  before(async()=>{
    await $("#root").waitForDisplayed();await browser.execute(()=>{localStorage.setItem("language","zh");localStorage.setItem("dashboard-view","estimate");});await browser.refresh();
    await $('[data-testid="machine-local"]').waitForDisplayed({timeout:90_000});
  });
  it("reads concatenated frames, keeps disjoint caches, and deduplicates streams and copies",async()=>{
    const data=await fetch(),list=rows(data);expect(list).toHaveLength(2);expect(total(data)).toBe(362);
    expect(list.find(row=>row.model==="deepseek-flash")!.usage).toEqual([20,100,0,5]);
    expect(list.find(row=>row.model==="deepseek-v4-pro")!.usage).toEqual([30,200,0,7]);
    const source=data.sources.find(source=>source.id==="deepseek-local")!;expect(source.files).toBe(3);
    expect(source.warnings.some(warning=>warning.includes("无效"))).toBe(true);expect(source.warnings.some(warning=>warning.includes("未记录 usage"))).toBe(true);
    const cache=readFileSync(resolve(process.env.CODEX_USAGE_TEST_DATA_DIR!,"estimate-deepseek-v1.json"),"utf8");
    expect(cache).not.toContain("private conversation body");expect(cache).not.toContain('"stream"');
  });
  it("appears under the local machine with projects, trends and unknown pricing",async()=>{
    await $('[data-testid="machine-local"]').click();await $('[data-testid="client-deepseek-harness"]').click();
    expect(await $('nav[aria-label="用量层级路径"]').getText()).toContain("DeepSeek Harness");
    expect(await $('[data-testid="estimate-tokens"]').getAttribute("title")).toBe("362");
    expect(await $('[data-testid="estimate-cost"]').getText()).toBe("—");expect(await $('[data-testid="estimate-coverage"]').getText()).toBe("0.00%");
    await $('[data-testid="workspace-trend"]').waitForDisplayed();
    await $('[data-testid="workspace-project-row"] td button').click();await $('[data-testid="estimate-model-table"]').waitForDisplayed();
    expect(await $('[data-testid="estimate-model-table"]').getText()).toContain("deepseek-flash");
  });
  it("adds new frames incrementally and retains valid counts after a later unreadable log",async()=>{
    change("append");expect(total(await fetch())).toBe(424);expect(total(await fetch())).toBe(424);
    change("corrupt");const data=await fetch();expect(total(data)).toBe(424);
    expect(data.sources.find(source=>source.id==="deepseek-local")!.warnings.some(warning=>warning.includes("保留上次统计"))).toBe(true);
  });
});
