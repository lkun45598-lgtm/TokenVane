import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { local, useData, useWrite } from "./actions";

type Config = Record<string, string>;
export default function Sync() {
  const [kind, choose] = useState("webdav");
  return (
    <section className="studio-box">
      <div className="studio-toolbar">
        <h2 className="mr-auto">{local("手动同步配置库", "Sync studio library")}</h2>
        <button aria-pressed={kind === "webdav"} onClick={() => choose("webdav")}>
          WebDAV
        </button>
        <button aria-pressed={kind === "s3"} onClick={() => choose("s3")}>
          S3
        </button>
      </div>
      <Storage key={kind} kind={kind} />
    </section>
  );
}
function Storage({ kind }: { kind: string }) {
  const { run, busy } = useWrite();
  const s3 = kind === "s3";
  const { data, error } = useData<Config>("studio_get_sync_settings", { kind });
  const [changes, set] = useState<Config>({});
  const config = { ...data, ...changes };
  const fields: Config = s3
    ? {
        endpoint: local("端点，AWS 默认留空", "Endpoint, leave blank for AWS"),
        region: local("区域", "Region"),
        bucket: local("存储桶", "Bucket"),
        user: "Access Key ID",
        secret: "Secret Access Key",
      }
    : { endpoint: local("WebDAV 目录地址", "WebDAV directory URL"), user: local("用户名", "Username"), secret: local("密码或应用专用密码", "Password or app password") };
  const disabled = busy || !!Object.keys(changes).length || !data?.user;
  async function save(clear = false) {
    if (clear && !confirm(local("清除此设备的同步连接信息？", "Clear the connection details on this device?"))) return;
    if (await run("studio_save_sync_settings", { kind, config: clear ? null : config })) set({});
  }
  async function transfer(action: string) {
    if (
      action === "upload" &&
      !confirm(local("将所列配置和其中的密钥以明文 JSON 写到已保存的存储地址，覆盖远端同名文件？", "Upload the listed settings and keys as plain JSON to the saved location? This will overwrite the remote file."))
    )
      return;
    if (
      action === "download" &&
      !confirm(
        local("仅从你信任的存储下载。将替换配置库中的供应商、组合、队列、MCP 和提示词，恢复前会另存本机备份。确定继续？", "Only download from trusted storage. This will back up the local library, then replace providers, profiles, queues, MCP and prompts. Continue?"),
      )
    )
      return;
    if (action === "info") {
      try {
        const info = await invoke<{ modified?: string }>("studio_transfer_library", { kind, action });
        toast.success(info.modified ? local("远端修改时间 ", "Remote file modified ") + info.modified : local("远端文件存在，服务未提供时间", "Remote file exists. No modification time is available."));
      } catch (e) {
        toast.error(String(e));
      }
      return;
    }
    await run("studio_transfer_library", { kind, action }, action === "test" ? local("存储服务已响应", "Storage service responded") : local("手动同步完成", "Sync complete"));
  }
  return (
    <>
      <p>
        {local("同步包含供应商密钥、组合、队列、MCP 和提示词。文件未加密，仅使用自己的私有存储。账号登录、用量和 SSH 凭据保留在本机。请先保存连接信息，再执行传输。", "Sync includes provider keys, profiles, queues, MCP and prompts. Files are unencrypted. Only use private storage you control. Logins, usage data and SSH credentials stay on this device. Save the connection before transferring.")}
      </p>
      {error && <p role="alert">{String(error)}</p>}
      {Object.entries(fields).map(([field, label]) => (
        <label key={field} className="studio-toolbar">
          <span className="w-40">{label}</span>
          <input
            type={field === "secret" ? "password" : "text"}
            placeholder={field === "secret" && data?.user ? local("已保存，留空沿用", "Leave blank to keep the saved value") : label}
            value={config[field] ?? ""}
            autoComplete="off"
            className="flex-1"
            onChange={(e) => set({ ...changes, [field]: e.target.value })}
          />
        </label>
      ))}
      <div className="studio-toolbar">
        <button className="accent" disabled={busy} onClick={() => void save()}>
          {local("保存连接", "Save connection")}
        </button>
        <button disabled={busy} onClick={() => void save(true)}>
          {local("清除", "Clear")}
        </button>
        {Object.entries({ test: local("测试连接", "Test connection"), info: local("远端信息", "Remote details"), upload: local("上传", "Upload"), download: local("下载并恢复", "Download and restore") }).map(
          ([action, text]) => (
            <button key={action} disabled={disabled} onClick={() => void transfer(action)}>
              {text}
            </button>
          ),
        )}
      </div>
    </>
  );
}
