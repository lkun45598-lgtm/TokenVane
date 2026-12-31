import { useState } from "react";
import { toast } from "sonner";
import type { AppId } from "@/lib/api";
import { APP_IDS_WITH } from "@/config/appSpecs";
import { APP_DISPLAY_NAME } from "@/components/shell/AppGlyph";
import { local, parse, useData, useWrite } from "./actions";

type Row = {
  id: string;
  name: string;
  directory?: string;
  apps: Partial<Record<AppId, boolean>>;
  server?: object;
  content?: string;
};
export function Library({ app, view }: { app: AppId; view: "skills" | "mcp" | "prompts" }) {
  const skills = view === "skills",
    mcp = view === "mcp";
  const { data, error } = useData<Row[] | Record<string, Row>>(
    skills ? "studio_get_installed_skills" : mcp ? "studio_get_mcp_servers" : "studio_get_prompts",
    skills || mcp ? undefined : { app },
  );
  const { run, busy } = useWrite();
  const [draft, set] = useState<Row | null>(null);
  const [raw, edit] = useState("");
  const [preview, showPreview] = useState(false);
  function start(row: Row) {
    set(row);
    edit(mcp ? JSON.stringify(row.server, null, 2) : (row.content ?? ""));
  }
  function save() {
    if (!draft) return;
    try {
      const value = { ...draft, id: draft.id || crypto.randomUUID() };
      const job = mcp
        ? run("studio_upsert_mcp_server", { server: { ...value, server: parse(raw) } })
        : run("studio_upsert_prompt", { app, prompt: { ...value, content: raw } });
      void job.then((ok) => {
        if (ok) set(null);
      });
    } catch (e) {
      toast.error(String(e));
    }
  }
  return (
    <>
      <section className="studio-box">
        <div className="studio-toolbar">
          <h2 className="mr-auto">
            {mcp ? local("MCP 服务", "MCP servers") : skills ? local("已安装技能", "Installed skills") : local("提示词", "Prompts")} · {Object.keys(data ?? {}).length}
          </h2>
          {mcp && (
            <button
              disabled={busy}
              onClick={() => void run("studio_import_mcp_from_apps", { app }, local("已导入当前客户端的服务", "Imported servers from the current client"))}
            >
              {local("从当前客户端导入", "Import from client")}
            </button>
          )}
          {!skills && !mcp && (
            <button onClick={() => showPreview(!preview)}>
              {preview ? local("隐藏预览", "Hide preview") : local("预览当前提示词", "Preview current prompt")}
            </button>
          )}
          {!skills && !mcp && (
            <button onClick={() => void run("studio_import_prompt_from_file", { app }, local("当前提示词已导入", "Prompt imported"))}>
              {local("读取当前文件", "Import current file")}
            </button>
          )}
          {skills && <SkillFiles />}
          {!skills && (
            <button
              className="accent"
              onClick={() => start({ id: "", name: "", server: { command: "", args: [] }, apps: {} })}
            >
              {local("新增", "Add")}
            </button>
          )}
        </div>
        {preview && <PromptFile app={app} />}
        {error && <p role="alert">{String(error)}</p>}
        {draft && (
          <>
            <input
              placeholder={local("名称", "Name")}
              value={draft.name}
              onChange={(e) => set({ ...draft, name: e.target.value })}
            />
            <textarea value={raw} aria-label={local("内容", "Content")} rows={8} onChange={(e) => edit(e.target.value)} />
            <div className="studio-toolbar">
              <button onClick={() => set(null)}>{local("取消", "Cancel")}</button>
              <button className="accent" disabled={busy || !draft.name} onClick={save}>
                {local("保存", "Save")}
              </button>
            </div>
          </>
        )}
        {Object.values(data ?? {}).map((row: Row) => (
          <section key={row.id}>
            <div className="studio-toolbar">
              <strong className="mr-auto">{row.name || row.directory}</strong>
              {skills && (
                <>
                  <button onClick={() => void run("studio_open_skill_dir", { id: row.id }, "")}>{local("打开目录", "Open folder")}</button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      confirm(local("从已启用的客户端移除该技能？将在配置库保留备份。", "Remove this skill from all enabled clients? A backup will remain in the library.")) &&
                      void run("studio_uninstall_skill_unified", { id: row.id }, local("已移到备份", "Moved to backups"))
                    }
                  >
                    {local("卸载", "Uninstall")}
                  </button>
                </>
              )}
              {!skills && (
                <>
                  <button onClick={() => start(row)}>{local("编辑", "Edit")}</button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      confirm(local("确认移除该记录？", "Delete this entry?")) &&
                      void run(
                        mcp ? "studio_delete_mcp_server" : "studio_delete_prompt",
                        mcp ? { serverId: row.id } : { app, id: row.id },
                      )
                    }
                  >
                    {local("删除", "Delete")}
                  </button>
                </>
              )}
              {!skills && !mcp && (
                <button
                  disabled={busy}
                  onClick={() => void run("studio_enable_prompt", { app, id: row.id }, local("已写入，原内容保留在列表中", "Applied. The previous version remains in the list."))}
                >
                  {local("启用", "Enable")}
                </button>
              )}
            </div>
            {(skills || mcp) && (
              <div className="studio-toolbar mt-3">
                {APP_IDS_WITH[mcp ? "mcp" : "skills"].map((target) => (
                  <button
                    key={target}
                    disabled={busy}
                    aria-pressed={!!row.apps[target]}
                    onClick={() =>
                      void run(mcp ? "studio_toggle_mcp_app" : "studio_toggle_skill_app", {
                        app: target,
                        enabled: !row.apps[target],
                        ...(mcp ? { serverId: row.id } : { id: row.id }),
                      })
                    }
                  >
                    {APP_DISPLAY_NAME[target]}
                  </button>
                ))}
              </div>
            )}
          </section>
        ))}
      </section>
      {skills && <Discovery />}
    </>
  );
}
function PromptFile({ app }: { app: AppId }) {
  const file = useData<string>("studio_get_prompt_file_location", { app });
  const content = useData<string>("studio_get_current_prompt_file_content", { app });
  return (
    <div className="break-all">
      <strong>{file.data}</strong>
      {file.error || content.error
        ? <p role="alert">{String(file.error || content.error)}</p>
        : <pre>{content.data ?? local("读取中…", "Loading…")}</pre>}
    </div>
  );
}

function SkillFiles() {
  const { run, busy } = useWrite();
  const q = useData<Record<string, Row>>("studio_get_skill_backups");
  async function install(file: File) {
    if (file.size > 16 * 1024 * 1024) return toast.error(local("ZIP 文件不能超过 16 MiB", "ZIP files may not exceed 16 MiB"));
    try {
      await run(
        "studio_install_skills_from_zip",
        {
          name: file.name.replace(/\.zip$/i, ""),
          data: Array.from(new Uint8Array(await file.arrayBuffer())),
        },
        local("已导入，请核查内容后再启用", "Imported. Review before enabling."),
      );
    } catch (e) {
      toast.error(String(e));
    }
  }
  return (
    <>
      <label className="cursor-pointer">
        {local("从 ZIP 安装", "Install from ZIP")}
        <input
          className="sr-only"
          type="file"
          accept=".zip"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void install(file);
            e.target.value = "";
          }}
        />
      </label>
      {q.error && <small role="alert">{String(q.error)}</small>}
      {Object.entries(q.data ?? {}).map(([id, row]) => (
        <button
          key={id}
          disabled={busy}
          onClick={() => void run("studio_restore_skill_backup", { id }, local("已恢复到配置库", "Restored to the studio library"))}
        >
          {local("恢复", "Restore")} {row.name}
        </button>
      ))}
    </>
  );
}
function Discovery() {
  const q = useData<Row[]>("studio_scan_unmanaged_skills"),
    { run, busy } = useWrite();
  return (
    <section className="studio-box">
      <h2>{local("发现本机技能", "Discover local skills")}</h2>
      {q.error && <p role="alert">{String(q.error)}</p>}
      {q.data?.map((row) => (
        <div key={row.directory} className="studio-toolbar">
          <strong className="mr-auto">{row.directory}</strong>
          <button disabled={busy} onClick={() => void run("studio_import_skills_from_apps", { imports: [row] })}>
            {local("导入", "Import")}
          </button>
        </div>
      ))}
      <div className="studio-toolbar">
        <button disabled={q.isFetching} onClick={() => void q.refetch()}>
          {local("重新扫描", "Scan again")}
        </button>
      </div>
    </section>
  );
}
