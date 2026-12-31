import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { local, useData, useWrite } from "./actions";
import Sync from "./Sync";

type ImportReport = { added: number; kept: number; skipped: number };
type Entry = { label: string; plan?: string; active: boolean; refresh: boolean };

export default function Collection() {
  const backups = useData<string[]>("studio_list_backups");
  const cache = useQueryClient();
  const { run, busy } = useWrite();
  const [importing, setImporting] = useState(false);
  const [authProvider, service] = useState("github_copilot");
  const old = useData<Entry[]>("studio_list_legacy_accounts", { authProvider });

  async function importLibrary() {
    if (!confirm(local("读取主配置库中的供应商、密钥、提示词、MCP 和技能？先备份独立库，保留已有同 ID 的内容。", "Import providers, keys, prompts, MCP and skills from the main library? The studio library will be backed up. Existing entries with matching IDs will be kept."))) return;
    setImporting(true);
    try {
      const report = await invoke<ImportReport>("studio_import_v8_library");
      await cache.invalidateQueries({ queryKey: ["clients"] });
      toast.success(local(`导入 ${report.added} 项，保留 ${report.kept} 项，跳过 ${report.skipped} 项`, `Imported ${report.added}, kept ${report.kept}, skipped ${report.skipped}`));
    } catch (error) {
      toast.error(String(error));
    } finally {
      setImporting(false);
    }
  }

  return <>
    <section className="studio-box">
      <div className="studio-toolbar">
        <h2 className="mr-auto">{local("独立配置库", "Studio library")}</h2>
        <button disabled={busy || importing} onClick={() => void importLibrary()}>{local("从主库导入", "Import from main library")}</button>
        <button disabled={busy || importing} onClick={() => void run("studio_backup_library", {}, local("已在独立配置目录中创建备份", "Backup created in the studio directory"))}>{local("备份客户端配置库", "Back up studio library")}</button>
      </div>
      <p>{local("独立库与主库分别保存。恢复只更新独立库，写入客户端的文件仍由两处共用。备份包含密钥，请妥善保管。", "A restore only changes the studio library. Both libraries write to the same client files. Protect your backups as they contain keys.")}</p>
      {backups.error && <p role="alert">{String(backups.error)}</p>}
      {!!backups.data?.length && <details>
        <summary>{local("查看备份（", "Backups (")}{backups.data.length}{local("）", ")")}</summary>
        {backups.data.map(name => <div className="studio-toolbar" key={name}>
          <small className="mr-auto">{name}</small>
          <button disabled={busy || importing} onClick={() => confirm(local("先另存当前库，再恢复此备份？", "Back up this library and restore the selected backup?")) && void run("studio_restore_backup", { name })}>{local("恢复", "Restore")}</button>
        </div>)}
      </details>}
    </section>
    <Sync />
    <section className="studio-box">
      <div className="studio-toolbar">
        <h2 className="mr-auto">{local("主库账号预览", "Main library accounts")}</h2>
        <select aria-label={local("账号服务", "Account service")} value={authProvider} onChange={e => service(e.target.value)}>
          {Object.entries({ github_copilot: "GitHub Copilot", kimi_oauth: "Kimi", workbuddy_account: "WorkBuddy", codebuddy_oauth: "CodeBuddy", xai_oauth: "xAI" }).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <button onClick={() => void old.refetch()}>{local("重新读取", "Reload")}</button>
      </div>
      <p>{local("只显示本地摘要。登录、切换和查询额度请使用侧栏的「账号与额度」。", "This is a local preview. Sign in, switch accounts or check quotas under Accounts & quotas.")}</p>
      {old.error && <p role="alert">{String(old.error)}</p>}
      {old.data?.map((row,i) => <span key={i}>{row.label} {row.plan} {row.active && local("默认", "Default")} {row.refresh && local("需重新授权", "Sign in again")}</span>)}
      {old.data?.length === 0 && <p>{local("暂无账号。", "No accounts yet.")}</p>}
    </section>
  </>;
}
