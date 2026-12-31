import { lazy, Suspense, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  LayoutGrid,
  Search,
  Route,
  Server,
  BookOpen,
  History,
  Puzzle,
  ArrowRight,
} from "lucide-react";
import { AppPageHeader } from "@/components/shell/AppPageHeader";
import { Button } from "@/components/ui/button";
import type { AppId } from "@/lib/api";
import type { GlobalPage } from "@/lib/navigation";
import { APP_DISPLAY_NAME, AppGlyph } from "@/components/shell/AppGlyph";
import { useSettingsQuery } from "@/lib/query";
import { DEFAULT_VISIBLE_APPS, orderAppIds } from "@/config/appConfig";
import "./workspace.css";
import { CLIENT_APPS } from "./components/client-logo";
import { useUsageWorkspace } from "./components/usage-workspace-context";
const Clients = lazy(() => import("@/clients/Clients"));

export default function ManagementPage({
  onSelectApp,
  onOpenPage,
  onRouting,
}: {
  onSelectApp: (app: AppId) => void;
  onOpenPage: (page: GlobalPage) => void;
  onRouting: () => void;
}) {
  const { i18n } = useTranslation(),
    zh = i18n.language.startsWith("zh");
  const { data: settings } = useSettingsQuery();
  const visible = { ...DEFAULT_VISIBLE_APPS, ...settings?.visibleApps };
  const apps = orderAppIds(settings?.appOrder).filter((app) => visible[app]);
  const { unique } = useUsageWorkspace();
  const used = useMemo(() => {
    const clients = new Set(unique.records.map((row) => row.client));
    return new Set(
      [...clients].map((client) => CLIENT_APPS[client]).filter(Boolean),
    );
  }, [unique]);
  const [query, setQuery] = useState("");
  const [library, setLibrary] = useState(false);
  const key = query.trim().toLowerCase();
  const filtered = apps.filter((app) =>
    (app + " " + APP_DISPLAY_NAME[app]).toLowerCase().includes(key),
  );
  if (library) return <Suspense fallback={<div className="m-auto">{zh ? "加载配置库…" : "Loading library…"}</div>}>
    <Clients close={() => setLibrary(false)} />
  </Suspense>;
  return (
    <>
      <AppPageHeader
        icon={<LayoutGrid className="size-5" />}
        title={zh ? "客户端管理" : "Client management"}
        actions={
          <>
          <Button variant="secondary" onClick={() => setLibrary(true)}>
            {zh ? "独立配置库" : "Studio library"}
          </Button>
          <Button variant="secondary" onClick={() => onOpenPage("apps")}>
            {zh ? "安装与更新" : "Install & update"}
          </Button>
          </>
        }
      />
      <main
        id="main-content"
        className="min-h-0 flex-1 overflow-y-auto scroll-stable"
      >
        <div
          className="tokenvane-workspace mx-auto w-full max-w-[1400px] space-y-5 p-6"
          data-testid="management-workspace"
        >
          <section className="workspace-panel p-5">
            <div className="panel-heading">
              <h2>
                {zh ? "客户端" : "Clients"}{" "}
                <span className="count-label">
                  {filtered.length} / {apps.length}
                </span>
              </h2>
              <label className="model-search">
                <Search size={16} />
                <input
                  type="search"
                  aria-label={zh ? "搜索客户端" : "Search clients"}
                  placeholder={zh ? "搜索客户端" : "Search clients"}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {zh
                ? "选择客户端管理供应商与连接。查看统计无需配置这里的选项。"
                : "Choose a client to manage providers and connections. Usage tracking works independently."}
            </p>
            <div className="client-grid">
              {filtered.map((app) => (
                <button key={app} onClick={() => onSelectApp(app)}>
                  <AppGlyph app={app} size={21} badgeClassName="bg-surface" />
                  <span className="min-w-0 flex-1">
                    {APP_DISPLAY_NAME[app]}
                  </span>
                  {used.has(app) && (
                    <span className="source-status" data-active="true">
                      {zh ? "有用量" : "Used"}
                    </span>
                  )}
                  <ArrowRight size={14} />
                </button>
              ))}
            </div>
            {!filtered.length && (
              <p className="workspace-empty">
                {zh ? "没有匹配的客户端" : "No matching clients"}
              </p>
            )}
          </section>
          <section>
            <h2 className="mb-4 text-section font-semibold">
              {zh ? "扩展与诊断" : "Extensions & diagnostics"}
            </h2>
            <div className="extension-grid">
              {[
                {
                  page: "mcp",
                  name: "MCP",
                  detail: zh ? "统一管理工具服务" : "Manage tool servers",
                  Icon: Server,
                },
                {
                  page: "skills",
                  name: "Skills",
                  detail: zh ? "导入与启用技能" : "Import and enable skills",
                  Icon: BookOpen,
                },
                {
                  page: "prompts",
                  name: zh ? "提示词" : "Prompts",
                  detail: zh ? "维护客户端提示词" : "Maintain client prompts",
                  Icon: BookOpen,
                },
                {
                  page: "plugins",
                  name: zh ? "插件" : "Plugins",
                  detail: zh ? "管理客户端插件" : "Manage client plugins",
                  Icon: Puzzle,
                },
                {
                  page: "sessions",
                  name: zh ? "会话" : "Sessions",
                  detail: zh ? "检索客户端会话" : "Browse client sessions",
                  Icon: History,
                },
                {
                  page: "usage",
                  name: zh ? "请求与性能" : "Requests & performance",
                  detail: zh
                    ? "代理与会话日志诊断"
                    : "Proxy and session diagnostics",
                  Icon: Route,
                },
              ].map(({ page, name, detail, Icon }) => (
                <button
                  key={page}
                  className="workspace-panel flex gap-3 p-4 text-left hover:bg-muted"
                  onClick={() => onOpenPage(page as GlobalPage)}
                >
                  <Icon className="mt-0.5 size-4 text-action-text" />
                  <span>
                    <strong className="block text-sm font-medium">
                      {name}
                    </strong>
                    <small className="mt-1 block text-xs text-muted-foreground">
                      {detail}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          </section>
          <Button variant="secondary" onClick={onRouting}>
            <Route className="size-4" />
            {zh ? "本地代理与路由设置" : "Local proxy & routing settings"}
          </Button>
        </div>
      </main>
    </>
  );
}
