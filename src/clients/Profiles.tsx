import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { ArrowRight, Check, FileInput, FolderOpen, Plus } from "lucide-react";
import { ProviderIcon } from "@/components/ProviderIcon";
import { APP_DISPLAY_NAME } from "@/components/shell/AppGlyph";
import type { AppId } from "@/lib/api";
import { local, useWrite, useData } from "./actions";
import { presets, configuration, fillSecret } from "./catalog";
import { settingsApi } from "@/lib/api/settings";

type Profile = { id: string; name: string; icon?: string; settingsConfig: object };
const blank = { id: "", name: "", raw: "{}", secret: "", icon: "" };
export default function Profiles({ app }: { app: AppId }) {
  const catalog = presets(app);
  const { data: rows, error } = useData<Record<string, Profile>>("studio_get_providers", { app });
  const selected = useData<string>("studio_get_current_provider", { app });
  const folder = useData<string>("studio_get_config_dir", { app });
  const config = useData<{ exists: boolean; path: string }>("studio_get_config_status", { app });
  const [draft, set] = useState(blank);
  const [filter, search] = useState("");
  const [editing, start] = useState(false);
  const [expand, more] = useState(false);
  const { busy, run } = useWrite();
  const matches = catalog.filter((p) => p.name.toLowerCase().includes(filter.toLowerCase()));
  const schema = (raw: string) => set({ ...draft, raw });
  async function save() {
    try {
      const config = fillSecret(draft.raw, draft.secret);
      const id = draft.id || crypto.randomUUID();
      const provider = { ...rows?.[id], id, name: draft.name, icon: draft.icon, settingsConfig: config };
      if (await run(draft.id ? "studio_update_provider" : "studio_add_provider", { app, provider, addToLive: false })) {
        set(blank);
        start(false);
      }
    } catch (e) {
      toast.error(String(e));
    }
  }
  return (
    <>
      <section className="studio-box">
        <div className="studio-toolbar">
          <h2 className="mr-auto">{APP_DISPLAY_NAME[app]} {local("· 我的供应商", "· My providers")}</h2>
          <button title={folder.data} onClick={() => void run("open_config_folder", { app }, "")}>
            <FolderOpen size={15} />
            {local("配置目录", "Config folder")}
          </button>
          <button
            onClick={() =>
              void invoke("studio_read_live_provider_settings", { app })
                .then((value) => {
                  set({ ...blank, name: local("当前配置", "Current configuration"), raw: JSON.stringify(value, null, 2) });
                  start(true);
                })
                .catch((e) => toast.error(String(e)))
            }
          >
            <FileInput size={15} />
            {local("读入当前配置", "Read current configuration")}
          </button>
          <button onClick={() => void run("studio_import_default_config", { app }, local("已导入配置库", "Added to studio library"))}>
            {local("导入本地供应商", "Import local providers")}
          </button>
          <button
            className="accent"
            onClick={() => {
              set(blank);
              start(true);
            }}
          >
            <Plus size={15} />
            {local("自定义", "Custom")}
          </button>
        </div>
        {config.data && (
          <p className="break-all">
            {local("配置文件 ·", "Configuration file ·")} {config.data.path} {!config.data.exists && local("尚未创建", "Not created yet")}
          </p>
        )}
        {(error || config.error || folder.error) && (
          <div role="alert">{String(error || config.error || folder.error)}</div>
        )}
        {rows && !Object.keys(rows).length && <p>{local("还没有已保存的供应商。可以从预设或当前客户端配置开始。", "No saved providers yet. Choose a preset or load the current client configuration.")}</p>}
        {Object.values(rows ?? {}).map((row) => (
          <section className="studio-toolbar" key={row.id}>
            <ProviderIcon icon={row.icon} name={row.name} size={20} />
            <strong>{row.name}</strong>
            {selected.data === row.id && (
              <span className="hint">
                <Check size={14} />
                {local("已启用", "Enabled")}
              </span>
            )}
            <span className="flex-1" />
            <button
              disabled={busy || row.id === selected.data}
              onClick={() =>
                confirm(local("从客户端列表中移除这条配置？", "Remove this configuration from the client list?")) && void run("studio_delete_provider", { app, id: row.id })
              }
            >
              {local("删除", "Delete")}
            </button>
            <button
              onClick={() => {
                set({
                  ...blank,
                  ...row,
                  icon: row.icon ?? "",
                  raw: JSON.stringify(row.settingsConfig, null, 2),
                });
                start(true);
              }}
            >
              {local("编辑", "Edit")}
            </button>
            <button
              disabled={busy}
              onClick={() =>
                confirm(local("将配置写入本机 ", "Write this configuration to ") + APP_DISPLAY_NAME[app] + local("？", "?")) &&
                void run("studio_switch_provider", { app, id: row.id }, local("已写入客户端", "Client updated"))
              }
            >
              {local("启用", "Enable")}
              <ArrowRight size={14} />
            </button>
          </section>
        ))}
      </section>
      {editing && (
        <section className="studio-box">
          <h2>{draft.id ? local("编辑配置", "Edit configuration") : local("添加配置", "Add configuration")}</h2>
          <div className="studio-toolbar">
            <input
              aria-label={local("供应商名称", "Provider name")}
              className="flex-1"
              placeholder={local("供应商名称", "Provider name")}
              value={draft.name}
              onChange={(e) => set({ ...draft, name: e.target.value })}
            />
            <input
              type="password"
              autoComplete="off"
              placeholder={local("填入 API Key", "Enter API key")}
              value={draft.secret}
              onChange={(e) => set({ ...draft, secret: e.target.value })}
            />
          </div>
          <textarea
            aria-label={local("供应商 JSON 配置", "Provider JSON")}
            spellCheck={false}
            rows={12}
            value={draft.raw}
            onChange={(e) => schema(e.target.value)}
          />
          <div className="studio-toolbar">
            <small className="mr-auto">{local("保存后需点击启用才会写入客户端。配置里可能含有密钥。", "Choose Enable after saving to update the client. The configuration may contain keys.")}</small>
            <button
              onClick={() => {
                set(blank);
                start(false);
              }}
            >
              {local("取消", "Cancel")}
            </button>
            <button className="accent" disabled={!draft.name.trim() || busy} onClick={() => void save()}>
              {local("保存", "Save")}
            </button>
          </div>
        </section>
      )}
      <Bundles />
      <section className="studio-box">
        <div className="studio-toolbar">
          <h2 className="mr-auto">{local("选择预设 ·", "Choose a preset ·")} {matches.length}</h2>
          <input
            type="search"
            placeholder={local("查找供应商", "Find a provider")}
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div className="rail">
          {matches.slice(0, expand ? undefined : 20).map((p, i) => (
            <button
              key={i}
              aria-selected={editing && draft.name === p.name}
              onClick={() => {
                set({ ...blank, name: p.name, raw: configuration(p), icon: p.icon ?? "" });
                start(true);
                document.querySelector(".studio-main")?.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <ProviderIcon name={p.name} icon={p.icon} size={21} />
              <span className="truncate">{p.name}</span>
            </button>
          ))}
        </div>
        <div className="studio-toolbar">
          {matches.length > 20 && (
            <button onClick={() => more(!expand)}>{expand ? local("收起", "Show less") : local("显示全部", "Show all")}</button>
          )}
          {editing && catalog.find((p) => p.name === draft.name)?.apiKeyUrl && (
            <button
              onClick={() =>
                void settingsApi
                  .openExternal(catalog.find((p) => p.name === draft.name)!.apiKeyUrl!)
                  .catch((e) => toast.error(String(e)))
              }
            >
              {local("获取密钥", "Get key")}
            </button>
          )}
        </div>
      </section>
    </>
  );
}

type Choices = Partial<Record<AppId, string>>;
type Bundle = { name: string; id: string; providers: Choices };
function Bundles() {
  const q = useData<{ profiles: Record<string, Bundle> | null; selected: Choices | null }>("studio_list_profiles");
  const { run, busy } = useWrite();
  const [name, setName] = useState("");
  const current = q.data?.selected ?? {};
  const label = (choices: Choices) =>
    (Object.keys(choices) as AppId[]).map((id) => APP_DISPLAY_NAME[id]).join("、");
  return (
    <section className="studio-box">
      <div className="studio-toolbar">
        <h2 className="mr-auto">{local("跨客户端组合", "Client profiles")}</h2>
        <input value={name} placeholder={local("组合名称", "Profile name")} onChange={(e) => setName(e.target.value)} />
        <button
          disabled={busy || !name.trim()}
          onClick={() =>
            void run("studio_create_profile", { name }).then((ok) => {
              if (ok) setName("");
            })
          }
        >
          {local("保存当前选择", "Save current selection")}
        </button>
        <button
          disabled={busy || !label(current)}
          onClick={() =>
            confirm(local("重新写入以下客户端的当前选择？", "Reapply current selections for these clients?") + label(current)) &&
            void run("studio_sync_current_providers_live")
          }
        >
          {local("重新同步", "Sync again")}
        </button>
      </div>
      {q.error && <p role="alert">{String(q.error)}</p>}
      <p>
        {label(current)
          ? local("当前选择包括 ", "Selected clients ") + label(current)
          : local("启用供应商后，可把多个客户端的选择保存为一个组合。", "Enable providers to save selections for multiple clients in one profile.")}
      </p>
      {Object.values(q.data?.profiles ?? {}).map((row) => (
        <section className="studio-toolbar" key={row.id}>
          <strong>{row.name}</strong>
          <small className="mr-auto">{label(row.providers)}</small>
          <button
            disabled={busy}
            onClick={() =>
              confirm(local("将当前选择保存到此组合？", "Save the current selections to this profile?")) &&
              void run("studio_update_profile", { id: row.id, name: row.name, capture: true })
            }
          >
            {local("更新", "Update")}
          </button>
          <button
            disabled={busy}
            onClick={() =>
              confirm(local("移除组合 ", "Remove profile ") + row.name + local("？", "?")) && void run("studio_delete_profile", { id: row.id })
            }
          >
            {local("删除", "Delete")}
          </button>
          <button
            disabled={busy}
            onClick={() =>
              confirm(local("同时切换 ", "Switch together ") + label(row.providers) + local("？", "?")) && void run("studio_apply_profile", { id: row.id })
            }
          >
            {local("应用组合", "Apply profile")}
          </button>
        </section>
      ))}
    </section>
  );
}
