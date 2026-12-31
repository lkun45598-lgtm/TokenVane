import { useState } from "react";
import { ArrowLeft, LayoutGrid } from "lucide-react";
import { AppPageHeader } from "@/components/shell/AppPageHeader";
import { APP_DISPLAY_NAME, AppGlyph } from "@/components/shell/AppGlyph";
import { APP_IDS } from "@/config/appSpecs";
import type { AppId } from "@/lib/api";
import type { View } from "@/lib/navigation";
import { Library } from "./Library";
import { local, useData, useWrite } from "./actions";
import Profiles from "./Profiles";
import { Sessions, Tools, Plugins, Workspace } from "./Utilities";
import Collection from "./Collection";
import "./studio.css";

export default function Clients({ close }: { close: () => void }) {
  const labels: Partial<Record<View, string>> = {
    providers: local("供应商", "Providers"),
    usage: local("请求与性能", "Requests and performance"),
    mcp: "MCP",
    skills: "Skills",
    prompts: local("提示词", "Prompts"),
    plugins: local("插件", "Plugins"),
    sessions: local("会话", "Sessions"),
    apps: local("安装与更新", "Install & update"),
    settings: local("备份与同步", "Backup and sync"),
    workspace: local("工作区", "Workspace"),
    openclawConfig: local("OpenClaw 设置", "OpenClaw settings"),
    hermesMemory: local("Hermes 记忆", "Hermes memory"),
  };
  const [view, go] = useState<View>("providers");
  const [app, choose] = useState<AppId>("claude");
  function page() {
    switch (view) {
      case "settings":
        return <Collection />;
      case "providers":
        return <Profiles app={app} />;
      case "prompts":
      case "mcp":
      case "skills":
        return <Library app={app} view={view} />;
      case "skillsDiscovery":
        return <Library app={app} view="skills" />;
      case "usage":
        return <Routing app={app} />;
      case "sessions":
        return <Sessions app={app} />;
      case "plugins":
        return <Plugins />;
      case "workspace":
      case "openclawConfig":
      case "hermesMemory":
        return <Workspace app={app} />;
      default:
        return <Tools />;
    }
  }
  return (
    <>
      <AppPageHeader
        title={local("独立配置库", "Studio library")}
        leading={
          <button aria-label={local("返回", "Back")} onClick={close}>
            <ArrowLeft size={18} />
          </button>
        }
        actions={
          <button className="flex items-center gap-2 text-sm" onClick={close}>
            <LayoutGrid size={15} />
            {local("返回主库", "Back to main library")}
          </button>
        }
      />
      <main className="studio-main" id="main-content">
        <div className="studio-stack">
          <nav aria-label={local("独立库功能", "Studio features")} className="studio-toolbar">
            {(["providers","mcp","skills","prompts","plugins","sessions","usage","apps","settings"] as const).map(key =>
              <button key={key} aria-pressed={view===key} onClick={()=>go(key)}>{labels[key]}</button>
            )}
          </nav>
          {!["apps", "plugins","settings"].includes(view) && (
            <div className="studio-toolbar">
              <AppGlyph app={app} size={21} />
              <select aria-label={local("选择客户端", "Select a client")} value={app} onChange={(e) => {
                choose(e.target.value as AppId);
                if (["workspace","openclawConfig","hermesMemory"].includes(view)) go("providers");
              }}>
                {APP_IDS.map((id) => (
                  <option value={id} key={id}>
                    {APP_DISPLAY_NAME[id]}
                  </option>
                ))}
              </select>
              {app === "openclaw" && (
                <>
                  <button onClick={() => go("workspace")}>{local("工作区", "Workspace")}</button>
                  <button onClick={() => go("openclawConfig")}>{local("环境与工具", "Environment and tools")}</button>
                </>
              )}
              {app === "hermes" && <button onClick={() => go("hermesMemory")}>{local("记忆", "Memory")}</button>}
            </div>
          )}
          <div key={app + "/" + view} className="studio-stack w-full">
            {page()}
          </div>
        </div>
      </main>
    </>
  );
}

type Report = { time: string; status: number; app: string; model: string; provider: string; ms: number };
function Routing({ app }: { app: AppId }) {
  const { data: status, error } = useData<{ running: boolean; routes: { app: string; route: string }[] }>(
    "studio_get_proxy_status",
  );
  const { data: config } = useData<{ listenPort: number; listenAddress: string }>("studio_get_global_proxy_config");
  const { data: profiles } = useData<Record<string, { id: string; name: string }>>("studio_get_providers", { app });
  const { data: logs } = useData<Report[]>("studio_get_request_logs", {}, status?.running ? 4000 : undefined);
  const queue = useData<string[]>("studio_get_failover_queue", { app });
  const [route, pick] = useState("");
  const [port, change] = useState("");
  const { run, busy } = useWrite();
  const active = status?.routes.find((row) => row.app === app);
  return (
    <>
      <section className="studio-box">
        <h2>{local("本地代理 ·", "Local proxy ·")} {status?.running ? local("运行中", "Running") : local("已停止", "Stopped")}</h2>
        {error && <p role="alert">{String(error)}</p>}
        <div className="studio-toolbar">
          <span>127.0.0.1</span>
          <input
            type="number"
            min={1}
            max={65535}
            aria-label={local("端口", "Port")}
            value={port || config?.listenPort || ""}
            disabled={status?.running}
            onChange={(e) => change(e.target.value)}
          />
          <button
            disabled={busy || status?.running || !port}
            onClick={() =>
              void run("studio_update_global_proxy_config", { config: { ...config, listenPort: Number(port) } })
            }
          >
            {local("保存端口", "Save port")}
          </button>
          {status?.running ? (
            <button onClick={() => void run("studio_stop_proxy_with_restore", {}, local("已恢复客户端配置", "Client settings restored"))}>
              {local("停止并恢复", "Stop and restore")}
            </button>
          ) : (
            <button onClick={() => void run("studio_start_proxy_server", {}, local("已启动代理", "Proxy started"))}>{local("启动服务", "Start service")}</button>
          )}
        </div>
        <div className="studio-toolbar">
          <select
            aria-label={local("主路由", "Primary route")}
            value={route || active?.route || ""}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">{local("选择主路由", "Choose primary route")}</option>
            {Object.values(profiles ?? {}).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <button
            className="accent"
            disabled={busy || (!route && !active)}
            onClick={() =>
              void run("studio_set_proxy_takeover_for_app", { appType: app, enabled: !active, route, stack: true })
            }
          >
            {active ? local("解除接管", "Release client") : local("接管当前客户端", "Route this client")}
          </button>
        </div>
        <p>{local("上游连接失败、限流或服务不可用时，按下方选中顺序重试。代理请求仅作诊断，不重复累计用量。", "Retry the selected routes in order if the provider disconnects, rate limits requests or becomes unavailable. Proxy logs are only used for diagnostics and do not add to usage totals.")}</p>
        <div className="studio-toolbar">
          {Object.values(profiles ?? {}).map((item) => {
            const ids = queue.data ?? [];
            const n = ids.indexOf(item.id);
            return (
              <button
                key={item.id}
                aria-pressed={n >= 0}
                onClick={() =>
                  void run("studio_set_failover_queue", {
                    app,
                    ids: n < 0 ? [...ids, item.id] : ids.filter((id) => id !== item.id),
                  })
                }
              >
                {n >= 0 ? n + 1 + ". " : ""}
                {item.name}
              </button>
            );
          })}
        </div>
      </section>
      <section className="studio-box">
        <h2>{local("最近的代理请求", "Recent requests")}</h2>
        {!logs?.length ? (
          <p>{local("等待本机请求", "Waiting for a local request")}</p>
        ) : (
          <table className="text-left">
            <thead>
              <tr>
                {[local("时间", "Time"), local("客户端", "Client"), local("模型", "Model"), local("状态", "Status"), local("首包耗时", "First byte")].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {logs.map((row, i) => (
                <tr key={i}>
                  <td>{new Date(row.time).toLocaleString()}</td>
                  <td>{row.app}</td>
                  <td>{row.model}</td>
                  <td>{row.status}</td>
                  <td>{row.ms} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
