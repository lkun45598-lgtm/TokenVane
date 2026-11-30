import {$,browser,expect} from "@wdio/globals";
import {resolve} from "node:path";

const metric=async(id:string)=>Number((await $(`[data-testid="${id}"]`).getAttribute("title"))!.replaceAll(",",""));
const nav=async(view:string)=>{await $(`[data-testid="${view}-nav-tab"]`).click();};
describe("TokenVane metrics and native presentation",()=>{
  before(async()=>{
    await $("#root").waitForDisplayed();
    await browser.execute(()=>{localStorage.setItem("language","zh");localStorage.setItem("dashboard-view","estimate");localStorage.setItem("workspace-test-now",String(Date.parse("2026-11-30T12:00:00Z")));});
    await browser.refresh();await $('[data-testid="estimate-input"]').waitForDisplayed({timeout:90_000});
    await $('button=清除筛选').click();await $('[data-testid="period-all"]').click();
    await browser.waitUntil(async()=>await metric("estimate-tokens")===1100);
  });
  it("loads the packaged sidebar logo under the application security policy",async()=>{
    await browser.saveScreenshot(resolve("docs/design/tokenvane-native-review.png"));
    const logo=await browser.execute(()=>{
      const img=document.querySelector<HTMLImageElement>(".sidebar-brand img")!;
      return {loaded:img.complete&&img.naturalWidth>0,src:img.getAttribute("src"),font:getComputedStyle(document.querySelector("h1")!).fontFamily};
    });
    expect(logo.src).not.toMatch(/^data:/);
    expect(logo.loaded).toBe(true);
    expect(logo.font).not.toContain("Times New Roman");
    if(process.platform==="darwin"){
      expect(await browser.execute(()=>getComputedStyle(document.querySelector(".workspace-filter select")!).getPropertyValue("-webkit-appearance"))).toBe("none");
    }
  });
  it("retains the app identity and reports exact input, output and weighted cache values",async()=>{
    expect(await browser.getTitle()).toBe("TokenVane");
    expect(await $(".sidebar-brand").getText()).toContain("TokenVane");
    expect(await metric("estimate-input")).toBe(1000);
    expect(await metric("estimate-output")).toBe(100);
    expect(await metric("estimate-uncached")).toBe(400);
    expect(await metric("estimate-cache-read")).toBe(600);
    expect(await metric("estimate-cache-write")).toBe(0);
    expect(await metric("estimate-cache-rate")).toBe(.6);
    expect(await $('[data-testid="estimate-cache-rate"]').getText()).toBe("60.00%");
    await browser.execute(()=>{const select=document.querySelector<HTMLSelectElement>('select[aria-label="模型筛选"]')!;select.insertAdjacentHTML("beforeend",'<option value="absent-model">absent-model</option>');select.value="absent-model";select.dispatchEvent(new Event("change",{bubbles:true}));});
    await browser.waitUntil(async()=>await metric("estimate-tokens")===0);
    expect(await $('[data-testid="estimate-cache-rate"]').getText()).toBe("—");
    await $('button=清除筛选').click();await browser.waitUntil(async()=>await metric("estimate-input")===1000);
  });
  it("renders every trend metric and account platform",async()=>{
    for(const label of ["输入","输出","缓存","成本","总量"]){
      const button=await $(`[data-testid="workspace-trend"]`).$(`button=${label}`);await button.click();expect(await button.getAttribute("aria-pressed")).toBe("true");
      expect(await $('[data-testid="workspace-trend"] .recharts-area').isExisting()).toBe(true);
    }
    await nav("accounts");
    for(const platform of ["codex","claude-code","antigravity","harness","api"]){await $(`[data-testid="quota-tab-${platform}"]`).click();expect(await $('div[role="tabpanel"]').isDisplayed()).toBe(true);}
  });
  it("uses native light and dark themes without losing metrics at supported window sizes",async()=>{
    for(const [theme,width]of [["light",1440],["dark",1100]]as const){
      await browser.tauri.execute(({core},value)=>core.invoke("plugin:window|set_theme",{label:"main",value}),theme);
      await browser.waitUntil(()=>browser.execute(value=>matchMedia("(prefers-color-scheme: dark)").matches===(value==="dark"),theme));
      await browser.setWindowSize(width,1080);await nav("estimate");
      await browser.execute(()=>{(document.activeElement as HTMLElement)?.blur();for(let el:HTMLElement|null=document.querySelector('[data-testid="estimate-page"]');el;el=el.parentElement)el.scrollTop=0;});
      expect(await browser.execute(()=>{const el=document.querySelector('[data-testid="estimate-page"]')!;return el.scrollWidth<=el.clientWidth+1;})).toBe(true);
      expect(await metric("estimate-input")).toBe(1000);
      await browser.saveScreenshot(resolve(`docs/design/tokenvane-${theme}-${width}.png`));
    }
    await nav("servers");await $('[data-testid="workspace-source-setup"]').waitForDisplayed();
    expect(await $("h1").getText()).toBe("数据源");
    await browser.execute(()=>(document.activeElement as HTMLElement)?.blur());
    await browser.saveScreenshot(resolve("docs/design/tokenvane-sources.png"));
    await nav("accounts");await $('[data-testid="quota-tab-claude-code"]').click();await browser.execute(()=>(document.activeElement as HTMLElement)?.blur());await browser.saveScreenshot(resolve("docs/design/tokenvane-claude.png"));
    await $('button[aria-label="设置"]').click();await $('[data-testid="settings-pricing"]').waitForDisplayed();
    await browser.execute(()=>(document.activeElement as HTMLElement)?.blur());await browser.saveScreenshot(resolve("docs/design/tokenvane-settings.png"));
  });
});
