import {$,browser,expect} from "@wdio/globals";
import {writeFileSync} from "node:fs";
import {resolve} from "node:path";

describe("read-only DeepSeek Harness account balance",()=>{
  it("queries the signed-in account through native IPC without exporting credentials",async()=>{
    await $("#root").waitForDisplayed();
    const balance=await browser.tauri.execute(async({core})=>core.invoke("fetch_deepseek_balance",{kind:"harness"})) as {kind:string;checkedAt:string;items:{currency:string;amount:string}[]};
    expect(balance.kind).toBe("harness");expect(Number.isNaN(Date.parse(balance.checkedAt))).toBe(false);
    for(const item of balance.items){expect(["CNY","USD"]).toContain(item.currency);expect(Number.isFinite(Number(item.amount))).toBe(true);}
    writeFileSync(resolve("../.tools/universal-harness-live-verification.json"),JSON.stringify(balance,null,2));
  });
});
