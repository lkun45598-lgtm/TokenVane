import tokenvaneLogo from "@/assets/tokenvane.svg?no-inline";
import { shortcutAria, shortcutLabel } from "@/lib/keyboard-shortcuts";
import { LayoutDashboard, PanelLeftClose, PanelLeftOpen, Settings, Users, Server } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { DashboardView } from "@/components/dashboard-header";

type AppSidebarProps = {
  view: DashboardView;
  onViewChange: (view: DashboardView) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  width: number;
  onWidthChange: (width: number) => void;
  showLogsTab: boolean;
  limits: ReactNode;
};

const pages = [
  { view: "estimate", label: "global_overview", icon: LayoutDashboard, group: "main" },
  { view: "accounts", label: "accounts", icon: Users, group: "main" },
  { view: "servers", label: "data_sources", icon: Server, group: "main" },
] as const;

const MIN_WIDTH = 160;
const MAX_WIDTH = 360;
// Keep the macOS traffic lights fully inside the collapsed sidebar.
const COLLAPSED_WIDTH = 80;
export const clampSidebarWidth = (width: number) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width));

export function AppSidebar({ view, onViewChange, collapsed, onToggleCollapsed, width, onWidthChange, limits }: AppSidebarProps) {
  const { t, i18n } = useTranslation();
  const zh = i18n.language.startsWith("zh");
  const toggleLabel = t(collapsed ? "header.expand_sidebar" : "header.collapse_sidebar");
  const [resizingWidth, setResizingWidth] = useState<number | null>(null);
  const drag = useRef<{ startX: number; startWidth: number; width: number } | null>(null);
  const isResizing = resizingWidth !== null;

  useEffect(() => {
    if (!isResizing) return;
    const resize = (event: MouseEvent) => {
      if (!drag.current) return;
      drag.current.width = clampSidebarWidth(drag.current.startWidth + event.clientX - drag.current.startX);
      setResizingWidth(drag.current.width);
    };
    const finishResize = () => {
      if (!drag.current) return;
      onWidthChange(drag.current.width);
      drag.current = null;
      setResizingWidth(null);
    };
    window.addEventListener("mousemove", resize);
    window.addEventListener("mouseup", finishResize);
    window.addEventListener("blur", finishResize);
    return () => {
      window.removeEventListener("mousemove", resize);
      window.removeEventListener("mouseup", finishResize);
      window.removeEventListener("blur", finishResize);
    };
  }, [isResizing, onWidthChange]);

  return (
    <aside data-app-sidebar data-collapsed={collapsed} style={{ width: collapsed ? COLLAPSED_WIDTH : resizingWidth ?? width }} className="relative flex h-full shrink-0 flex-col border-r border-border/80 bg-[rgb(var(--sidebar))]">
      <div aria-hidden="true" className="h-[var(--window-drag-height)] shrink-0" />
      <div className={`sidebar-brand-row flex shrink-0 items-center gap-2 px-4 ${collapsed ? "justify-center" : "justify-between"}`}>
        {!collapsed ? <div className="sidebar-brand flex min-w-0 items-center gap-2.5"><img src={tokenvaneLogo} alt="" data-testid="app-logo" width="30" height="30" className="size-[30px] shrink-0"/><span className="min-w-0"><span className="block truncate text-[14px] font-semibold tracking-tight" title={t("header.app_title")}>TokenVane</span><span className="block truncate text-[11px] text-muted-foreground">{zh?"用量与额度":"Usage & quotas"}</span></span></div> : null}
        <button type="button" onClick={onToggleCollapsed} aria-label={toggleLabel} title={`${toggleLabel} (${shortcutLabel("Shift+L")})`} aria-keyshortcuts={shortcutAria("Shift+L")} aria-expanded={!collapsed} aria-controls="app-navigation" className="relative z-20 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          {collapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
      <nav id="app-navigation" aria-label={t("header.navigation")} className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        <div role="tablist" aria-orientation="vertical" aria-label={t("header.navigation")} className="space-y-1" onKeyDown={(event) => {
          const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
          const index = tabs.indexOf(document.activeElement as HTMLButtonElement);
          const nextIndex = event.key === "ArrowDown" ? (index + 1) % tabs.length
            : event.key === "ArrowUp" ? (index - 1 + tabs.length) % tabs.length
              : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
          if (nextIndex === null) return;
          event.preventDefault();
          tabs[nextIndex].focus();
          tabs[nextIndex].click();
        }}>
          {pages.map(({view:page,label,icon:Icon}) => {
            const selected=view===page || page==="estimate"&&view==="explore" || page==="accounts"&&view==="antigravity";
            const name=page==="estimate"?(zh?"用量统计":"Usage"):page==="accounts"?(zh?"账号与额度":"Accounts & quotas"):t(`common.${label}`);
            return <button key={page} id={`${page}-nav-tab`} type="button" role="tab" tabIndex={selected?0:-1} aria-controls={`page-${page}`} aria-selected={selected} aria-label={name} title={name} data-testid={`${page}-nav-tab`} onClick={()=>onViewChange(page)} className={`mb-1 flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors ${collapsed?"justify-center":"text-left"} ${selected?"bg-primary/[.085] font-semibold text-primary":"font-medium text-muted-foreground hover:bg-muted hover:text-foreground"}`}><Icon className="size-4 shrink-0" aria-hidden="true"/>{!collapsed?<span className="truncate">{name}</span>:null}</button>;
          })}
        </div>
      </nav>
      {limits ? <div className={`mx-2 max-h-[55%] shrink-0 overflow-y-auto border-t border-border/80 pb-4 pt-3 ${collapsed ? "" : "px-1"}`}>{limits}</div> : null}
      <div className="shrink-0 border-t border-border/80 p-2">
        <button type="button" onClick={() => onViewChange("settings")} aria-label={t("common.settings")} title={`${t("common.settings")} (${shortcutLabel(",")})`} aria-keyshortcuts={shortcutAria(",")} className={`flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring ${collapsed ? "justify-center" : "text-left"}`}>
          <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!collapsed ? <span>{t("common.settings")}</span> : null}
        </button>
      </div>
      {!collapsed ? (
        <div
          role="separator"
          tabIndex={0}
          aria-label={t("header.resize_sidebar")}
          aria-orientation="vertical"
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={MAX_WIDTH}
          aria-valuenow={resizingWidth ?? width}
          className="absolute inset-y-0 -right-1 z-20 w-2 cursor-col-resize touch-none select-none outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 hover:after:bg-primary/50 focus-visible:after:bg-primary"
          onMouseDown={(event) => {
            if (event.button !== 0 || drag.current) return;
            event.preventDefault();
            event.currentTarget.focus();
            drag.current = { startX: event.clientX, startWidth: width, width };
            setResizingWidth(width);
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            onWidthChange(clampSidebarWidth(width + (event.key === "ArrowRight" ? 8 : -8)));
          }}
        >
          {resizingWidth !== null ? <div className="fixed inset-0 cursor-col-resize" /> : null}
        </div>
      ) : null}
    </aside>
  );
}
