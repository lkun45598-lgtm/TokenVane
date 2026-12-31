import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import type { AppId } from "@/lib/api";
import { APP_DISPLAY_NAME, AppGlyph } from "@/components/shell/AppGlyph";
import { local, useWrite, useData } from "./actions";

type Session = { id: string; title: string; modified: number; size: number };
export function Sessions({ app }: { app: AppId }) {
  const [text, search] = useState(""),
    [query, submit] = useState(""),
    [id, show] = useState("");
  const q = useData<Session[]>("studio_list_sessions", { app, query });
  return (
    <section className="studio-box">
      <form
        className="studio-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
          show("");
        }}
      >
        <input
          type="search"
          placeholder={local("搜索会话或消息", "Search sessions or messages")}
          className="flex-1"
          value={text}
          onChange={(e) => search(e.target.value)}
        />
        <button type="submit">{local("搜索", "Search")}</button>
        <button type="button" onClick={() => void q.refetch()}>
          {local("重新扫描", "Scan again")}
        </button>
      </form>
      {q.isFetching && <p>{local("正在搜索本机记录…", "Searching local sessions…")}</p>}
      {q.error && <p role="alert">{String(q.error)}</p>}
      {q.data?.length === 0 && <p>{local("未找到匹配的会话。", "No matching sessions.")}</p>}
      {id ? (
        <Detail app={app} id={id} back={() => show("")} />
      ) : (
        q.data?.map((item) => (
          <section key={item.id} className="studio-toolbar">
            <button className="max-w-xl" onClick={() => show(item.id)}>
              <span className="truncate">{item.title}</span>
            </button>
            <small className="ml-auto">
              {new Date(item.modified * 1000).toLocaleString()} · {Math.ceil(item.size / 1024)} KB
            </small>
          </section>
        ))
      )}
    </section>
  );
}
function Detail({ app, id, back }: { app: AppId; id: string; back: () => void }) {
  const q = useData<string>("studio_get_session_messages", { app, id });
  const { run } = useWrite();
  return (
    <>
      <div className="studio-toolbar">
        <button onClick={back}>{local("返回列表", "Back to sessions")}</button>
        <button onClick={() => void run("studio_reveal_session_path", { app, id }, "")}>{local("打开目录", "Open folder")}</button>
        <button
          onClick={() =>
            void invoke<string>("studio_export_session_markdown", { app, id })
              .then((path) => toast.success(local("已导出到 ", "Exported to ") + path))
              .catch((e) => toast.error(String(e)))
          }
        >
          {local("导出 Markdown", "Export Markdown")}
        </button>
      </div>
      {q.error ? <p role="alert">{String(q.error)}</p> : <pre>{q.data ?? local("读取中…", "Loading…")}</pre>}
    </>
  );
}
export function Tools() {
  const q = useData<{ app: AppId; path?: string; site: string }[]>("studio_get_tool_versions");
  return (
    <section className="studio-box">
      <div className="studio-toolbar">
        <h2 className="mr-auto">{local("客户端安装位置", "Client locations")}</h2>
        <button onClick={() => void q.refetch()}>{local("重新检测", "Check again")}</button>
      </div>
      {q.error && <p role="alert">{String(q.error)}</p>}
      {q.data?.map((row) => (
        <section className="studio-toolbar" key={row.app}>
          <AppGlyph app={row.app} size={19} />
          <strong>{APP_DISPLAY_NAME[row.app]}</strong>
          <small className="mr-auto">{row.path ?? local("未在搜索路径中发现", "Not found in the search path")}</small>
          <button
            onClick={() =>
              void invoke("open_external", { url: row.site }).catch((e) => toast.error(String(e)))
            }
          >
            {local("官方下载与更新", "Official downloads and updates")}
          </button>
        </section>
      ))}
    </section>
  );
}
export function Plugins() {
  const q = useData<Record<string, boolean>>("studio_list_installed_plugins");
  const { run } = useWrite();
  const [id, set] = useState("");
  return (
    <section className="studio-box">
      <h2>{local("Claude Code 插件", "Claude Code plugins")}</h2>
      <div className="studio-toolbar">
        <input className="flex-1" placeholder={local("名称@市场", "name@marketplace")} value={id} onChange={(e) => set(e.target.value)} />
        <button disabled={!id.trim()} onClick={() => void run("studio_install_plugin", { id }, local("安装完成", "Installed"))}>
          {local("安装插件", "Install plugin")}
        </button>
      </div>
      {q.error && <p role="alert">{String(q.error)}</p>}
      {Object.entries(q.data ?? {}).map(([id, enabled]) => (
        <section key={id} className="studio-toolbar">
          <strong className="mr-auto">{id}</strong>
          <button
            aria-pressed={enabled}
            onClick={() => void run("studio_set_plugin_enabled", { id, enabled: !enabled })}
          >
            {enabled ? local("已启用", "Enabled") : local("已停用", "Disabled")}
          </button>
          <button onClick={() => void run("studio_update_plugin", { id })}>{local("更新", "Update")}</button>
          <button onClick={() => confirm(local("卸载 ", "Uninstall ") + id + local("？", "?")) && void run("studio_uninstall_plugin", { id })}>
            {local("卸载", "Uninstall")}
          </button>
        </section>
      ))}
    </section>
  );
}
export function Workspace({ app }: { app: AppId }) {
  const options =
    app === "hermes"
      ? ["SOUL.md", "MEMORY.md", "USER.md", "config.yaml"]
      : [
          "AGENTS.md",
          "SOUL.md",
          "MEMORY.md",
          "USER.md",
          "TOOLS.md",
          "IDENTITY.md",
          "HEARTBEAT.md",
          "openclaw.json",
        ];
  const [name, select] = useState(options[0]);
  const q = useData<string>("studio_read_workspace_file", { app, name });
  const [draft, edit] = useState<{ base: string; content: string }>();
  const { run, busy } = useWrite();
  return (
    <section className="studio-box">
      <div className="studio-toolbar">
        {options.map((key) => (
          <button
            key={key}
            aria-pressed={name === key}
            onClick={() => {
              if (draft !== undefined && !confirm(local("放弃编辑并切换？", "Discard edits and switch?"))) return;
              edit(undefined);
              select(key);
            }}
          >
            {key}
          </button>
        ))}
      </div>
      {app === "openclaw" && (
        <DailyFiles
          name={name}
          open={(file) => {
            if (draft && !confirm(local("放弃编辑并切换？", "Discard edits and switch?"))) return;
            edit(undefined);
            select(file);
          }}
        />
      )}
      {q.error && <p role="alert">{String(q.error)}</p>}
      <textarea
        rows={18}
        spellCheck={false}
        disabled={busy || q.data === undefined}
        value={draft?.content ?? q.data ?? ""}
        onChange={(e) => edit({ base: draft?.base ?? q.data ?? "", content: e.target.value })}
      />
      <div className="studio-toolbar">
        <button
          disabled={busy || draft === undefined || q.data === undefined}
          className="accent"
          onClick={() =>
            void run("studio_write_workspace_file", {
              app,
              name,
              expected: draft?.base,
              content: draft?.content,
            }).then((ok) => {
              if (ok) edit(undefined);
            })
          }
        >
          {local("保存", "Save")}
        </button>
        <button
          onClick={() => {
            if (!draft || confirm(local("放弃草稿？", "Discard draft?"))) {
              edit(undefined);
              void q.refetch();
            }
          }}
        >
          {local("重新加载", "Reload")}
        </button>
        {/^\d{4}-\d\d-\d\d\.md$/.test(name) && (
          <button
            disabled={busy || !!draft || q.data === undefined}
            onClick={() =>
              confirm(local("将该记忆移入配置目录下的 removed-notes？", "Move this memory to removed-notes in the configuration folder?")) &&
              void run("studio_delete_daily_memory_file", { name, expected: q.data }).then((ok) => {
                if (ok) select(options[0]);
              })
            }
          >
            {local("移入备份", "Move to backups")}
          </button>
        )}
      </div>
    </section>
  );
}

function DailyFiles({ name, open }: { name: string; open: (v: string) => void }) {
  const [query, search] = useState("");
  const [text, set] = useState("");
  const q = useData<string[]>("studio_list_daily_memory_files", { query });
  const { run } = useWrite();
  return (
    <>
      <form
        className="studio-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          search(text);
        }}
      >
        <strong>{local("每日记忆", "Daily memory")}</strong>
        <input
          type="date"
          aria-label={local("打开或创建当天记忆", "Open or create today's memory")}
          value={name.match(/^\d{4}-\d\d-\d\d/)?.[0] ?? ""}
          onChange={(e) => {
            if (e.target.value) open(e.target.value + ".md");
          }}
        />
        <input type="search" value={text} onChange={(e) => set(e.target.value)} placeholder={local("日期或内容", "Date or contents")} />
        <button type="submit">{local("搜索", "Search")}</button>
        <button type="button" onClick={() => void run("studio_open_workspace_directory", {}, "")}>
          {local("打开目录", "Open folder")}
        </button>
      </form>
      {q.error && <p role="alert">{String(q.error)}</p>}
      {!!q.data?.length && (
        <div className="studio-toolbar max-h-36 overflow-y-auto">
          {q.data.map((day) => (
            <button key={day} aria-pressed={name === day} onClick={() => open(day)}>
              {day}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
