import { $, browser, expect } from "@wdio/globals";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";

describe("server usage in the native application", () => {
  before(async () => {
    await $("#root").waitForDisplayed();
    await browser.execute(() => localStorage.setItem("language", "zh"));
    await browser.refresh();
    await $('[data-testid="servers-nav-tab"]').waitForDisplayed({timeout:90_000});
    await $('[data-testid="servers-nav-tab"]').click();
    await $('[data-testid="source-2203"]').waitForDisplayed({timeout:30_000});
    await browser.waitUntil(()=>browser.execute(()=>{
      const page=document.querySelector('[data-testid="servers-page"]');
      const sync=Array.from(page?.querySelectorAll('button') ?? []).find(button=>button.textContent?.includes('同步三台服务器'));
      return !!sync && !sync.disabled;
    }),{timeout:240_000});
  });

  it("loads three separate sources through native cache commands", async () => {
    const summary = await browser.tauri.execute(async ({ core }) => {
      const sources = await core.invoke("fetch_remote_usage") as {source:{port:number};warnings:string[];rows:{totalTokens:number;client:string}[]}[];
      return sources.map(source => ({port:source.source.port,rows:source.rows.length,total:source.rows.reduce((sum,row)=>sum+row.totalTokens,0),clients:[...new Set(source.rows.map(row=>row.client))],warnings:source.warnings.length}));
    });
    expect(summary.map(source=>source.port)).toEqual([2201,2202,2203]);
    for (const source of summary) { expect(source.rows).toBeGreaterThan(0); expect(source.total).toBeGreaterThan(0); }
    if(process.env.CODEX_USAGE_LIVE_SERVERS === '1') {
      for(const port of [2201,2202,2203]) {
        const result=await browser.tauri.execute(async({core},id)=>{
          const response=await core.invoke('sync_remote_usage',{sourceId:id}) as {source:{port:number};filesScanned:number;filesReused:number;rows:{totalTokens:number}[]};
          return {port:response.source.port,reused:response.filesReused,rows:response.rows.length};
        },`server-${port}`);
        expect(result.port).toBe(port);expect(result.reused).toBeGreaterThan(0);expect(result.rows).toBeGreaterThan(0);
      }
    }
  }).timeout(300_000);

  it("filters clients and retains source status cards", async () => {
    // The embedded driver's option selection returns a null index for this
    // native select. Dispatch the normal change event inside the actual WebView.
    const selectClient=(value:string)=>browser.execute(value=>{const select=document.querySelector<HTMLSelectElement>('select[aria-label="客户端筛选"]')!;select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));},value);
    await selectClient('claude-code');
    await expect($('[data-testid="source-2201"]')).toBeDisplayed();
    const text=await browser.execute(()=>document.querySelector('[data-testid="servers-page"]')!.textContent!);
    expect(text).toContain('Claude Code');
    await selectClient('api');
    await browser.waitUntil(()=>browser.execute(()=>document.querySelector('[data-testid="servers-page"]')!.textContent!.includes('这不代表没有发生调用')));
    await selectClient('all');
  });

  it("deduplicates copies and validates SSH configuration in the real Rust command path", async () => {
    const path=resolve('.ui-e2e/data/remote-usage-v1/server-2201.json');
    const previous=readFileSync(path);
    const record={id:'response:regression-fixture',date:'2026-11-29',client:'api',model:'claude-fixture',project:'/fixture',usage:[5,100,20,1]};
    try {
      writeFileSync(path,JSON.stringify({version:1,scannedAt:new Date().toISOString(),files:{a:{fingerprint:[0,0,1],records:[record]},b:{fingerprint:[0,0,1],records:[{...record,client:'claude-code',usage:[5,100,20,30]}]}}}));
      const usage=await browser.tauri.execute(async({core})=>{
        const sources=await core.invoke('fetch_remote_usage') as {source:{port:number};rows:{totalTokens:number;inputTokens:number;requests:number;client:string}[]}[];
        return sources.find(source=>source.source.port===2201)!.rows;
      });
      expect(usage).toHaveLength(1);expect(usage[0].totalTokens).toBe(155);expect(usage[0].inputTokens).toBe(125);expect(usage[0].requests).toBe(1);expect(usage[0].client).toBe('claude-code');
      const rejected=await browser.tauri.execute(async({core})=>{
        const sources=await core.invoke('fetch_remote_usage') as {source:{host:string}}[];
        sources[0].source.host='-oProxyCommand=invalid';
        try{await core.invoke('save_remote_sources',{sources:sources.map(item=>item.source)});return false;}catch{return true;}
      });
      expect(rejected).toBe(true);
    } finally {writeFileSync(path,previous);}
  });

  it("fits the server dashboard in light and dark native windows", async () => {
    for(const theme of ['light','dark']) {
      await browser.tauri.execute(({core},value)=>core.invoke('plugin:window|set_theme',{label:'main',value}),theme);
      await browser.waitUntil(()=>browser.execute(value=>matchMedia('(prefers-color-scheme: dark)').matches===(value==='dark'),theme));
      for(const width of [1100,1440]) {
        await browser.setWindowSize(width,960);
        await browser.waitUntil(()=>browser.execute(()=>{const page=document.querySelector('[data-testid="servers-page"]')!;return page.scrollWidth<=page.clientWidth+1;}));
        await browser.execute(()=>document.querySelector('[data-testid="servers-page"]')!.scrollIntoView({block:'start',behavior:'instant'}));
        const fits=await browser.execute(()=>{
          const page=document.querySelector('[data-testid="servers-page"]')!;
          return page.scrollWidth <= page.clientWidth+1;
        });
        await browser.saveScreenshot(resolve(`docs/design/servers-${theme}-${width}.png`));
        if(!fits) {
          const overflow=await browser.execute(()=>{
            const page=document.querySelector('[data-testid="servers-page"]')!;
            const box=page.getBoundingClientRect();
            return {page:{width:page.clientWidth,scroll:page.scrollWidth},elements:Array.from(page.querySelectorAll('*')).filter(element=>element.getBoundingClientRect().right>box.right+1).slice(0,15).map(element=>({tag:element.tagName,classes:element.className,width:element.getBoundingClientRect().width}))};
          });
          console.log('Server page overflow',JSON.stringify(overflow));
        }
        expect(fits).toBe(true);
      }
    }
  });
});
