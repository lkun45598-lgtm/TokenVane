import { $, browser, expect } from "@wdio/globals";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const folder = JSON.parse(readFileSync(resolve(".e2e/latest.json"), "utf8")).root;
const current = join(folder, ".tokenvane-studio");
const click = async (selector: string) => {
  const node = await $(selector);
  await node.waitForDisplayed();
  await node.click();
};
const nav = (label: string) => click(`//nav[@aria-label="独立库功能"]/button[normalize-space(.)="${label}"]`);

describe("Independent client manager", () => {
  before(async () => {
    await $("#root").waitForDisplayed();
    await browser.execute(() => {
      localStorage.setItem("language", "zh");
      localStorage.setItem("tokenvane-workbench-view", "management");
    });
    await browser.refresh();
    await click("button=独立配置库");
  });

  it("loads the catalog and can create a saved provider through the editor", async () => {
    await nav("供应商");
    await click("button=自定义");
    const first = await $(".studio-box:has(textarea) input");
    await first.setValue("Studio fixture");
    await click("button=保存");
    await browser.waitUntil(() => browser.execute(() => document.body.innerText.includes("Studio fixture")));
    const library = JSON.parse(readFileSync(join(current, "library-v1.json"), "utf8"));
    expect(JSON.stringify(library.providers)).toContain("Studio fixture");
    await browser.saveScreenshot(resolve("artifacts/studio-providers.png"));
  });

  it("previews the selected client's prompt without importing or rewriting it", async () => {
    const config = await $(".studio-box button[title*='.claude']");
    await config.waitForExist();
    expect(await config.getAttribute("title")).toBe(join(folder, ".claude"));
    const source = join(folder, ".claude/CLAUDE.md");
    const library = join(current, "library-v1.json");
    const before = readFileSync(library, "utf8");
    writeFileSync(source, "studio-preview-fixture", { flag: "wx" });
    await nav("提示词");
    await click("button=预览当前提示词");
    const preview = await $(".studio-box pre");
    await expect(preview).toHaveText("studio-preview-fixture");
    expect(await $(".studio-box strong").getText()).toBe(source);
    await click("button=隐藏预览");
    expect(readFileSync(library, "utf8")).toBe(before);
    expect(readFileSync(source, "utf8")).toBe("studio-preview-fixture");
  });

  it("saves a backup and shows the new entry in settings", async () => {
    await nav("备份与同步");
    await click("button=备份客户端配置库");
    const backups=join(current,"backups");
    await browser.waitUntil(() => existsSync(backups) && readdirSync(backups).length > 0);
    await browser.waitUntil(() => browser.execute(() => document.body.innerText.includes("查看备份")));
    expect(await $("button=WebDAV").isDisplayed()).toBe(true);
    await click("button=S3");
    await $('input[placeholder="存储桶"]').waitForDisplayed();
    await nav("供应商");
  });

  it("safely writes a fixture note in an isolated OpenClaw workspace", async () => {
    await nav("供应商");
    // The embedded WebDriver clicks an option without delivering change to React.
    await browser.execute(() => {
      const select = document.querySelector<HTMLSelectElement>('select[aria-label="选择客户端"]')!;
      select.value = "openclaw";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await browser.waitUntil(() => browser.execute(() =>
      document.body.innerText.includes("OpenClaw · 我的供应商")));
    await click("button=工作区");
    await click("button=USER.md");
    const note=await $("textarea");
    await note.waitForEnabled();
    await note.setValue("studio-local-note");
    await click("button=保存");
    const path=join(folder,".openclaw/workspace/USER.md");
    await browser.waitUntil(() => existsSync(path));
    expect(readFileSync(path,"utf8")).toBe("studio-local-note");
  });
});
