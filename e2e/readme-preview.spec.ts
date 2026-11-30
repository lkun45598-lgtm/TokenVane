import {$,browser,expect} from "@wdio/globals";
import {readFileSync} from "node:fs";
import {join,resolve} from "node:path";

describe("public README native preview with synthetic usage",()=>{
  it("renders the actual app with reconciled demo metrics and a loaded logo",async()=>{
    const {expected}=JSON.parse(readFileSync(join(process.env.CODEX_USAGE_TEST_DATA_DIR!,"readme-expected.json"),"utf8"));
    await $("#root").waitForDisplayed();
    await browser.execute(()=>{localStorage.setItem("language","zh");localStorage.setItem("dashboard-view","estimate");localStorage.setItem("workspace-test-now",String(Date.parse("2026-11-30T12:00:00Z")));});
    await browser.refresh();await $('[data-testid="estimate-input"]').waitForDisplayed({timeout:90_000});
    await $('button=清除筛选').click();await $('[data-testid="period-month"]').click();
    await browser.waitUntil(async()=>Number((await $('[data-testid="estimate-tokens"]').getAttribute("title"))!.replaceAll(",",""))===expected);
    expect(await browser.execute(()=>{const img=document.querySelector<HTMLImageElement>(".sidebar-brand img")!;return img.complete&&img.naturalWidth>0;})).toBe(true);
    await browser.setWindowSize(1440,1080);
    for(const theme of ["dark","light"]){
      await browser.tauri.execute(({core},value)=>core.invoke("plugin:window|set_theme",{label:"main",value}),theme);
      await browser.waitUntil(()=>browser.execute(value=>matchMedia("(prefers-color-scheme: dark)").matches===(value==="dark"),theme));
      await browser.execute(()=>{(document.activeElement as HTMLElement)?.blur();for(let el:HTMLElement|null=document.querySelector('[data-testid="estimate-page"]');el;el=el.parentElement)el.scrollTop=0;});
      await browser.saveScreenshot(resolve(`docs/images/usage-${theme}.png`));
    }
  });
});
