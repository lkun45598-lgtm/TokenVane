import {$,browser,expect} from "@wdio/globals";
import {readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
const live=!!process.env.CODEX_USAGE_ESTIMATE_LIVE_SNAPSHOTS;
const realLocal=process.env.CODEX_USAGE_ESTIMATE_REAL_LOCAL==="1";
const nav=async(view:string)=>{await $(`[data-testid="${view}-nav-tab"]`).click();};
const select=async(label:string,value:string)=>browser.execute((args)=>{const el=document.querySelector<HTMLSelectElement>(`select[aria-label="${args.label}"]`)!;el.value=args.value;el.dispatchEvent(new Event("change",{bubbles:true}));},{label,value});
describe("hierarchical usage workspace in the native desktop",()=>{
  before(async()=>{
    await $("#root").waitForDisplayed();
    await browser.execute(()=>{localStorage.setItem("language","zh");localStorage.setItem("dashboard-view","estimate");localStorage.removeItem("workspace-test-now");});await browser.refresh();
    await $('[data-testid="estimate-nav-tab"]').waitForDisplayed({timeout:90_000});
    await browser.waitUntil(()=>browser.execute(()=>{const el=document.querySelector('[data-testid="estimate-cost"]');return !!el&&el.textContent!=="—";}),{timeout:180_000});
  });
  it("opens a global overview and preserves native metadata accounting",async()=>{
    expect(await $("h1").getText()).toBe("用量统计");
    const result=await browser.tauri.execute(async({core})=>{
      const snapshot=await core.invoke("fetch_unified_usage") as {records:{sourceId:string;usage:number[]}[];sources:unknown[]};
      return {sources:snapshot.sources.length,local:snapshot.records.filter(row=>row.sourceId==="codex-local").reduce((sum,row)=>sum+row.usage.reduce((a,b)=>a+b,0),0),anti:snapshot.records.filter(row=>row.sourceId==="antigravity-local").reduce((sum,row)=>sum+row.usage.reduce((a,b)=>a+b,0),0),serialized:JSON.stringify(snapshot)};
    });
    expect(result.sources).toBe(8);expect(result.serialized).not.toContain("private conversation body");
    if(realLocal){
      expect(result.local).toBeGreaterThan(0);expect(result.anti).toBeGreaterThan(0);
      // Export the rendered provider's real snapshot without another IPC read:
      // this active Codex chat can add tokens between two separate native reads.
      const captured=await browser.execute(()=>{
        type Fiber={stateNode?:{current?:Fiber};child?:Fiber;sibling?:Fiber;memoizedProps?:{value?:{data?:{records:unknown[]}}}};
        const root=document.getElementById("root") as unknown as Record<string,Fiber>;
        const container=root[Object.keys(root).find(key=>key.startsWith("__reactContainer$"))!];
        const queue=[container.stateNode?.current??container];
        let snapshot:unknown;
        while(queue.length){const fiber=queue.pop()!;const data=fiber.memoizedProps?.value?.data;if(data?.records){snapshot=data;break;}if(fiber.child)queue.push(fiber.child);if(fiber.sibling)queue.push(fiber.sibling);}
        if(!snapshot)throw new Error("Rendered usage provider snapshot not found");
        return {serialized:JSON.stringify(snapshot),metrics:{input:document.querySelector('[data-testid="estimate-input"]')!.getAttribute("title"),output:document.querySelector('[data-testid="estimate-output"]')!.getAttribute("title"),cacheRead:document.querySelector('[data-testid="estimate-cache-read"]')!.getAttribute("title"),cacheWrite:document.querySelector('[data-testid="estimate-cache-write"]')!.getAttribute("title"),cacheRate:document.querySelector('[data-testid="estimate-cache-rate"]')!.getAttribute("title"),cost:document.querySelector('[data-testid="estimate-cost"]')!.getAttribute("title"),tokens:document.querySelector('[data-testid="estimate-tokens"]')!.getAttribute("title"),unpriced:document.querySelector('[data-testid="estimate-unpriced"]')!.getAttribute("title"),coverage:document.querySelector('[data-testid="estimate-coverage"]')!.textContent}};
      });
      writeFileSync(resolve(".ui-e2e/estimate-live/native-records.json"),captured.serialized);
      writeFileSync(resolve(".ui-e2e/estimate-live/rendered-metrics.json"),JSON.stringify(captured.metrics));
    }else{expect(result.local).toBe(2200);expect(result.anti).toBe(1947);}
    if(!live){expect(await $('[data-testid="estimate-tokens"]').getAttribute("title")).toBe("3,804,257");expect(await $('[data-testid="estimate-cost"]').getText()).toBe("$7.21");}
  });
  it("filters machine, client and project within one shared page",async()=>{
    await $('[data-testid="machine-server-2201"]').click();expect(await $("h1").getText()).toBe("用量统计");
    await select("客户端筛选","claude-code");
    const project=await $('[data-testid="workspace-project-row"] td button');await project.click();
    await $('[data-testid="estimate-model-table"]').waitForDisplayed();
    expect(await $('select[aria-label="客户端筛选"]').getValue()).toBe("claude-code");
    await $('button=清除筛选').click();await nav("estimate");await $('button=清除筛选').click();
    await $('[data-testid="workspace-project-row"]').waitForDisplayed();
    expect(await $('[data-testid="estimate-model-table"]').isExisting()).toBe(true);
  });
  it("exposes real local DeepSeek Harness usage in the existing hierarchy",async()=>{
    if(!realLocal)return;
    await $('[data-testid="machine-local"]').click();await $('[data-testid="client-deepseek-harness"]').click();
    expect(await $('select[aria-label="客户端筛选"]').getValue()).toBe("deepseek-harness");
    const tokens=await $('[data-testid="estimate-tokens"]').getAttribute("title");expect(Number(tokens?.replaceAll(",",""))).toBeGreaterThan(0);
    expect(await $('[data-testid="estimate-cost"]').getText()).toBe("—");
    await $('[data-testid="workspace-project-row"] td button').click();await $('[data-testid="estimate-model-table"]').waitForDisplayed();
    expect(await $('[data-testid="estimate-model-table"]').getText()).toContain("deepseek-flash");
    await browser.setWindowSize(1440,1000);await browser.saveScreenshot(resolve("docs/design/deepseek-live-explore.png"));
    await nav("estimate");await $('button=清除筛选').click();
  });
  it("keeps wholly unknown model costs visibly unpriced",async()=>{
    if(live)return;
    await $('[data-testid="machine-server-2203"]').click();
    expect(await $('[data-testid="estimate-cost"]').getText()).toBe("—");expect(await $('[data-testid="estimate-coverage"]').getText()).toBe("0.00%");
    await nav("estimate");await $('button=清除筛选').click();
  });
  it("shows historical aggregates in source management without adding them to request totals",async()=>{
    if(live)return;
    await nav("servers");
    expect(await $("h1").getText()).toBe("数据源");
    await $("summary=数据覆盖与诊断").click();
    expect(await browser.execute(()=>document.querySelector('[data-testid="estimate-page"]')!.textContent)).toContain("claude-historical");
    await nav("estimate");await $('button=清除筛选').click();expect(await $('[data-testid="estimate-tokens"]').getAttribute("title")).toBe("3,804,257");
  });
  it("manages rates separately and keeps saved prices after restart",async()=>{
    if(live)return;
    const target=JSON.stringify(["server-2201","claude-sonnet-5-5"]);
    await $('button[aria-label="设置"]').click();await $('summary=价格管理').click();await select("设置价格的模型",target);
    await $('input[aria-label="单价 缓存写入"]').setValue("2.5");await $('input[aria-label="价格依据"]').setValue("fixture 5m reference");await $('button*=保存并重新估价').click();
    await browser.waitUntil(()=>browser.execute(()=>Array.from(document.querySelectorAll('button')).some(el=>el.textContent?.includes('保存并重新估价')&&!el.disabled)));
    await nav("estimate");await $('button=清除筛选').click();await browser.waitUntil(async()=>await $('[data-testid="estimate-cost"]').getText()==="$7.96");
    const saved=JSON.parse(readFileSync(resolve(".ui-e2e/estimate/data/estimate-rates-v1.json"),"utf8"));expect(saved[target].rates).toEqual([2,.1,2.5,10]);
    await browser.refresh();await $('[data-testid="estimate-cost"]').waitForDisplayed();await browser.waitUntil(async()=>await $('[data-testid="estimate-cost"]').getText()==="$7.96");
    await $('button[aria-label="设置"]').click();await $('summary=价格管理').click();await select("设置价格的模型",target);await $('button*=恢复公开参考价').click();
    await browser.waitUntil(()=>browser.execute(()=>Array.from(document.querySelectorAll('button')).some(el=>el.textContent?.includes('保存并重新估价')&&!el.disabled)));
    await nav("estimate");await $('button=清除筛选').click();await browser.waitUntil(async()=>await $('[data-testid="estimate-cost"]').getText()==="$7.21");
  });
  it("rejects invalid rate values and preserves malformed saved configurations",async()=>{
    const rejected=await browser.tauri.execute(async({core})=>{try{await core.invoke("save_estimate_rates",{overrides:{bad:{rates:[-1,0,0,0],note:"bad"}}});return false;}catch{return true;}});expect(rejected).toBe(true);
    if(live)return;
    const path=resolve(".ui-e2e/estimate/data/estimate-rates-v1.json"),previous=readFileSync(path);writeFileSync(path,JSON.stringify({bad:{rates:null,note:"invalid schema"}}));
    try{expect(await browser.tauri.execute(async({core})=>{try{await core.invoke("fetch_unified_usage");return false;}catch{return true;}})).toBe(true);expect(readFileSync(path,"utf8")).toContain("invalid schema");}finally{writeFileSync(path,previous);}
  });
  it("renders grouped navigation and charts in light and dark without overflow",async()=>{
    for(const theme of ["light","dark"]){
      await browser.tauri.execute(({core},value)=>core.invoke("plugin:window|set_theme",{label:"main",value}),theme);
      await browser.waitUntil(()=>browser.execute(value=>matchMedia("(prefers-color-scheme: dark)").matches===(value==="dark"),theme));
      for(const width of [1100,1440]){
        await browser.setWindowSize(width,1000);await nav("estimate");await $('button=清除筛选').click();
        await browser.execute(()=>{(document.activeElement as HTMLElement)?.blur();for(let el:HTMLElement|null=document.querySelector('[data-testid="estimate-page"]');el;el=el.parentElement)el.scrollTop=0;});
        await browser.waitUntil(()=>browser.execute(()=>{const page=document.querySelector('[data-testid="estimate-page"]')!;return page.scrollWidth<=page.clientWidth+1;}));
        expect(await browser.execute(()=>Array.from(document.querySelectorAll('[data-testid="workspace-client-name"]')).every(el=>el.getBoundingClientRect().height<25))).toBe(true);
        await browser.saveScreenshot(resolve(`docs/design/workspace-${live?"live":"fixture"}-${theme}-${width}.png`));
      }
    }
  });
  it("reconciles the real daily overview against retained request timestamps",async()=>{
    if(!realLocal)return;
    await nav("estimate");await $('button=清除筛选').click();await $('[data-testid="period-day"]').click();
    expect(await $('[data-testid="workspace-trend"]').getAttribute("data-buckets")).toBe("24");
    const expected=await browser.execute(()=>{
      type Fiber={stateNode?:{current?:Fiber};child?:Fiber;sibling?:Fiber;memoizedProps?:{value?:{data?:{timezone:string};unique?:{records:{date:string;timestamp?:number;usage:number[]}[]};timeWindow?:{startDate:string}}}};
      const root=document.getElementById("root") as unknown as Record<string,Fiber>,container=root[Object.keys(root).find(key=>key.startsWith("__reactContainer$"))!],queue=[container.stateNode?.current??container];
      while(queue.length){const fiber=queue.pop()!,value=fiber.memoizedProps?.value;
        if(value?.unique&&value.timeWindow){let total=0,assigned=0;const hours=Array(24).fill(0) as number[];
          for(const row of value.unique.records){if(row.date!==value.timeWindow.startDate)continue;const tokens=row.usage.reduce((a,b)=>a+b,0);total+=tokens;
            if(Number.isSafeInteger(row.timestamp)){const hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:value.data?.timezone??"Asia/Shanghai",hour:"2-digit",hourCycle:"h23"}).format(row.timestamp));hours[hour]+=tokens;assigned+=tokens;}}
          return {total,assigned,hours};}
        if(fiber.child)queue.push(fiber.child);if(fiber.sibling)queue.push(fiber.sibling);
      }throw new Error("Rendered workspace not found");
    });
    expect(Number((await $('[data-testid="estimate-tokens"]').getAttribute("title"))!.replaceAll(",",""))).toBe(expected.total);
    expect(Number(await $('[data-testid="workspace-trend"]').getAttribute("data-chart-tokens"))).toBe(expected.assigned);
    writeFileSync(resolve(".ui-e2e/estimate-live/hourly-reconciliation.json"),JSON.stringify(expected));
    await browser.tauri.execute(({core})=>core.invoke("plugin:window|set_theme",{label:"main",value:"light"}));await browser.setWindowSize(1440,1100);
    await browser.execute(()=>{(document.activeElement as HTMLElement)?.blur();for(let el:HTMLElement|null=document.querySelector('[data-testid="estimate-page"]');el;el=el.parentElement)el.scrollTop=0;});
    await browser.waitUntil(()=>browser.execute(()=>!matchMedia("(prefers-color-scheme: dark)").matches&&!document.querySelector('.workspace-machine')!.getAnimations().some(animation=>animation.playState==="running")));
    await browser.saveScreenshot(resolve("docs/design/time-views-real-day.png"));await $('[data-testid="period-all"]').click();
  });
});
