import { useTranslation } from "react-i18next";
import {
  LayoutGrid,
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
import { useUsageWorkspace } from "./components/usage-workspace-context";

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
  const clientApps: Record<string, AppId> = {
    codex: "codex",
    "claude-code": "claude",
    antigravity: "agy",
    "deepseek-harness": "dsh",
  };
  const used = new Set(
    unique.records.map((row) => clientApps[row.client]).filter(Boolean),
  );
  const featured = apps.filter((app) =>
    used.size ? used.has(app) : ["codex", "claude", "gemini"].includes(app),
  );
  return (
    <>
      <AppPageHeader
        icon={<LayoutGrid className="size-5" />}
        title={zh ? "客户端管理" : "Client management"}
        actions={
          <Button variant="secondary" onClick={() => onOpenPage("apps")}>
            {zh ? "安装与更新" : "Install & update"}
          </Button>
        }
      />
      <main
        id="main-content"
        className="min-h-0 flex-1 overflow-y-auto scroll-stable"
      >
        <div
          className="tokenvane-workspace mx-auto w-full max-w-[1400px] space-y-7 p-6"
          data-testid="management-workspace"
        >
          <div>
            <h2 className="text-base font-semibold">
              {zh
                ? "选择客户端，管理供应商与连接"
                : "Choose a client to manage providers and connections"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {zh
                ? "这些是可选的管理功能。查看用量和费用无需先完成这里的配置。"
                : "These management tools are optional. You can view usage and costs without configuring them."}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {featured.map((app) => (
              <button
                key={app}
                onClick={() => onSelectApp(app)}
                className="workspace-panel flex items-center gap-3 p-4 text-left hover:bg-muted"
              >
                <AppGlyph app={app} size={24} badgeClassName="bg-surface" />
                <span className="flex-1 text-sm font-medium">
                  {APP_DISPLAY_NAME[app]}
                </span>
                <ArrowRight className="size-4 text-muted-foreground" />
              </button>
            ))}
          </div>
          <details className="workspace-panel p-5">
            <summary className="cursor-pointer text-sm text-muted-foreground">
              {zh
                ? `全部 ${apps.length} 个客户端`
                : `All ${apps.length} clients`}
            </summary>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {apps.map((app) => (
                <Button
                  key={app}
                  variant="secondary"
                  className="h-11 justify-start gap-3 px-3 text-left"
                  onClick={() => onSelectApp(app)}
                >
                  <AppGlyph app={app} size={20} badgeClassName="bg-surface" />
                  <span className="truncate">{APP_DISPLAY_NAME[app]}</span>
                </Button>
              ))}
            </div>
          </details>
          <section>
            <h2 className="mb-4 text-sm font-semibold">
              {zh ? "扩展与诊断" : "Extensions & diagnostics"}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
                  <Icon className="mt-0.5 size-4 text-muted-foreground" />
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
