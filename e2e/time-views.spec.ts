import {$,browser,expect} from "@wdio/globals";
import {resolve} from "node:path";

const period=async(kind:string)=>{await $(`[data-testid="period-${kind}"]`).click();};
const attr=(key:string)=>$('[data-testid="workspace-trend"]').getAttribute(key);
const tokens=async()=>Number((await $('[data-testid="estimate-tokens"]').getAttribute("title"))!.replaceAll(",",""));
describe("calendar usage controls and hourly overview in native Tauri",()=>{
  before(async()=>{
    await $("#root").waitForDisplayed();await browser.execute(()=>{localStorage.setItem("language","zh");localStorage.setItem("dashboard-view","estimate");localStorage.setItem("workspace-test-now",String(Date.parse("2026-11-29T14:30:00Z")));});await browser.refresh();
    await $('[data-testid="machine-server-2201"]').waitForDisplayed({timeout:90_000});
    await $('[data-testid="machine-server-2201"]').click();
  });
  it("shows 24 hours for a selected calendar day while retaining unknown-hour totals",async()=>{
    await period("day");expect(await attr("data-interval")).toBe("hour");expect(await attr("data-buckets")).toBe("24");
    expect(await tokens()).toBe(825);expect(await attr("data-chart-tokens")).toBe("770");
    expect(await $('[data-testid="workspace-unassigned-hours"]').getText()).toContain("55 Token");
    expect(await $('[data-testid="workspace-period-label"]').getText()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("uses seven daily buckets, a complete month, and twelve monthly buckets",async()=>{
    await period("week");expect(await attr("data-interval")).toBe("day");expect(await attr("data-buckets")).toBe("7");
    await period("month");expect(await attr("data-interval")).toBe("day");expect(await attr("data-buckets")).toBe("30");
    await period("year");expect(await attr("data-interval")).toBe("month");expect(await attr("data-buckets")).toBe("12");
    expect(await tokens()).toBe(1155);await $('[data-testid="period-previous"]').click();expect(await tokens()).toBe(11);
    expect(await $('[data-testid="workspace-period-label"]').getText()).toContain("2025-01-01");await $('[data-testid="period-next"]').click();expect(await tokens()).toBe(1155);
  });
  it("keeps rolling 24 hours distinct and does not guess hours for date-only records",async()=>{
    await period("24h");expect(await attr("data-buckets")).toBe("24");expect(await tokens()).toBe(770);
    expect(await $('[data-testid="workspace-unknown-times"]').getText()).toContain("1 条");
    await period("all");expect(await tokens()).toBe(1166);
    await period("day");await $('[data-testid="estimate-nav-tab"]').click();await $('button=清除筛选').click();
    expect(await $("h1").getText()).toBe("用量统计");expect(await $('[data-testid="period-day"]').getAttribute("aria-pressed")).toBe("true");expect(await attr("data-buckets")).toBe("24");
  });
  it("renders time controls without overflow in light and dark native windows",async()=>{
    for(const [theme,width]of [["light",1440],["dark",1100]]as const){
      await browser.tauri.execute(({core},value)=>core.invoke("plugin:window|set_theme",{label:"main",value}),theme);
      await browser.waitUntil(()=>browser.execute(value=>matchMedia("(prefers-color-scheme: dark)").matches===(value==="dark"),theme));
      await browser.setWindowSize(width,1100);await period(theme==="light"?"day":"year");
      await browser.execute(()=>{(document.activeElement as HTMLElement)?.blur();for(let el:HTMLElement|null=document.querySelector('[data-testid="estimate-page"]');el;el=el.parentElement)el.scrollTop=0;});
      expect(await browser.execute(()=>{const el=document.querySelector('[data-testid="estimate-page"]')!;return el.scrollWidth<=el.clientWidth+1;})).toBe(true);
      await browser.saveScreenshot(resolve(`docs/design/time-views-${theme}-${width}.png`));
    }
  });
});
