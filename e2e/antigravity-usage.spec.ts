import { $, browser, expect } from '@wdio/globals';
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const live=process.env.CODEX_USAGE_ANTIGRAVITY_LIVE==='1';
describe('Antigravity usage in the native desktop',()=>{
  before(async()=>{
    await $('#root').waitForDisplayed();
    await browser.execute(()=>localStorage.setItem('language','zh'));
    await browser.refresh();
    await $('[data-testid="antigravity-nav-tab"]').waitForDisplayed({timeout:90_000});
    await $('[data-testid="antigravity-nav-tab"]').click();
    await browser.waitUntil(()=>browser.execute(()=>{const button=Array.from(document.querySelectorAll('button')).find(button=>button.textContent?.includes('刷新额度'));return !!button&&!button.disabled;}));
  });
  it('reads SQLite metadata and deduplicates generated, step and exported copies',async()=>{
    const result=await browser.tauri.execute(async({core})=>{
      const snapshot=await core.invoke('fetch_antigravity_usage') as {databasesRead:number;warnings:string[];rows:{totalTokens:number;requests:number;model:string}[]};
      return {databases:snapshot.databasesRead,warnings:snapshot.warnings,total:snapshot.rows.reduce((sum,row)=>sum+row.totalTokens,0),requests:snapshot.rows.reduce((sum,row)=>sum+row.requests,0),serialized:JSON.stringify(snapshot)};
    });
    expect(result.warnings).toEqual([]);
    if(live){
      const expected=JSON.parse(readFileSync('D:/Token统计软件/.tools/antigravity-live-expected.json','utf8'));
      expect(result.databases).toBe(3);expect(result.requests).toBe(expected.records);expect(result.total).toBe(expected.totalTokens);
    }else{
      expect(result.databases).toBe(2);expect(result.total).toBe(1947);expect(result.requests).toBe(3);
      expect(result.serialized).not.toContain('private conversation body');
    }
  });
  it('queries local quota and saves only sanitized model availability',async()=>{
    const result=await browser.tauri.execute(async({core})=>core.invoke('refresh_antigravity_quota') as Promise<{models:{label:string;remainingFraction:number|null}[]}>);
    expect(result.models.length).toBeGreaterThan(0);
    if(!live){
      expect(result.models[0].remainingFraction).toBe(.465);
      expect(result.models[1].remainingFraction).toBeNull();
      expect(result.models[2].remainingFraction).toBe(0);
      const saved=readFileSync(resolve('.ui-e2e/data/antigravity-quota-v1.json'),'utf8');
      expect(saved).not.toContain('must-not-be-saved');expect(saved).not.toContain('fixture-token');
    }
    await $('[data-testid="antigravity-quotas"]').waitForDisplayed();
    await browser.waitUntil(()=>browser.execute(()=>Array.from(document.querySelectorAll('button')).some(button=>button.textContent?.includes('刷新额度')&&!button.disabled)),{timeout:30_000});
    await $('button*=刷新额度').click();
    await browser.waitUntil(()=>browser.execute(()=>Array.from(document.querySelectorAll('button')).some(button=>button.textContent?.includes('刷新额度')&&!button.disabled)),{timeout:30_000});
  });
  it('reports damaged data without inventing usage',async()=>{
    if(live)return;
    const bad=resolve('.ui-e2e/antigravity/conversations/unsupported.db');
    writeFileSync(bad,'invalid SQLite');
    try{
      const result=await browser.tauri.execute(async({core})=>{
        const snapshot=await core.invoke('fetch_antigravity_usage') as {warnings:string[];rows:{totalTokens:number}[]};
        return {warnings:snapshot.warnings,total:snapshot.rows.reduce((sum,row)=>sum+row.totalTokens,0)};
      });
      expect(result.warnings.length).toBe(1);expect(result.total).toBe(1947);
    }finally{if(existsSync(bad))unlinkSync(bad);}
  });
  it('retains cached quota when the local application is unavailable',async()=>{
    if(live)return;
    const path=resolve('.ui-e2e/antigravity/daemon/hub_fixture.json');
    const previous=readFileSync(path);
    unlinkSync(path);
    try{
      const result=await browser.tauri.execute(async({core})=>{
        let rejected=false;
        try{await core.invoke('refresh_antigravity_quota');}catch{rejected=true;}
        const snapshot=await core.invoke('fetch_antigravity_usage') as {quota:{models:{remainingFraction:number|null}[]}};
        return {rejected,remaining:snapshot.quota.models[0].remainingFraction};
      });
      expect(result.rejected).toBe(true);expect(result.remaining).toBe(.465);
    }finally{writeFileSync(path,previous);}
  });
  it('renders quota and usage in light and dark windows without overflow',async()=>{
    for(const theme of ['light','dark']){
      await browser.tauri.execute(({core},value)=>core.invoke('plugin:window|set_theme',{label:'main',value}),theme);
      await browser.waitUntil(()=>browser.execute(value=>matchMedia('(prefers-color-scheme: dark)').matches===(value==='dark'),theme));
      for(const width of [1100,1440]){
        await browser.setWindowSize(width,1000);
        await browser.execute(()=>document.querySelector('[data-testid="antigravity-page"]')!.scrollIntoView({block:'start',behavior:'instant'}));
        await browser.waitUntil(()=>browser.execute(()=>{const page=document.querySelector('[data-testid="antigravity-page"]')!;return page.scrollWidth<=page.clientWidth+1;}));
        await browser.saveScreenshot(resolve(`docs/design/antigravity-${live?'live':'fixture'}-${theme}-${width}.png`));
      }
    }
  });
});
