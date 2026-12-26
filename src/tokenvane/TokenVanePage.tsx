import { useTranslation } from "react-i18next";
import { BarChart3, Database, RefreshCw, ArrowLeft, Coins } from "lucide-react";
import { AppPageHeader } from "@/components/shell/AppPageHeader";
import { PageTabs } from "@/components/ui/page-tabs";
import { Button } from "@/components/ui/button";
import { useUsageWorkspace } from "./components/usage-workspace-context";
import { EstimatePage } from "./components/usage-workspace-page";
import { DailyActivityPage } from "./components/daily-activity-page";
import type { GlobalPage } from "@/lib/navigation";
import "./workspace.css";

export default function TokenVanePage({
  onOpenPage,
  page = "analytics",
}: {
  onOpenPage: (page: GlobalPage) => void;
  page?: "analytics" | "sources" | "pricing";
}) {
  const { i18n } = useTranslation(),
    zh = i18n.language.startsWith("zh");
  const { loading, refresh, setRange, analysisTab, setAnalysisTab } =
    useUsageWorkspace();
  const title =
    page === "sources"
      ? zh
        ? "数据来源"
        : "Data sources"
      : page === "pricing"
        ? zh
          ? "模型单价"
          : "Model rates"
        : zh
          ? "用量分析"
          : "Usage analysis";
  const Icon =
    page === "sources" ? Database : page === "pricing" ? Coins : BarChart3;
  return (
    <>
      <AppPageHeader
        icon={<Icon className="h-5 w-5" />}
        title={title}
        actions={
          <>
            {page === "sources" ? (
              <Button variant="secondary" onClick={() => onOpenPage("pricing")}>
                {zh ? "模型单价" : "Model rates"}
              </Button>
            ) : page === "pricing" ? (
              <Button variant="secondary" onClick={() => onOpenPage("sources")}>
                <ArrowLeft className="h-4 w-4" />
                {zh ? "返回数据来源" : "Data sources"}
              </Button>
            ) : null}
            <Button
              variant="secondary"
              onClick={() => void refresh()}
              disabled={loading}
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              {zh ? "刷新数据" : "Refresh"}
            </Button>
          </>
        }
      />
      {page === "analytics" ? (
        <div className="analysis-tabs shrink-0 px-6 pt-2">
          <PageTabs
            aria-label={zh ? "分析视图" : "Analysis views"}
            value={analysisTab}
            onValueChange={setAnalysisTab}
            items={[
              {
                value: "overview",
                label: zh ? "趋势与明细" : "Trends & details",
              },
              { value: "models", label: zh ? "模型用量" : "Models" },
              { value: "activity", label: zh ? "每日活动" : "Daily activity" },
            ]}
          />
        </div>
      ) : null}
      <main
        id="main-content"
        className="min-h-0 flex-1 overflow-y-auto scroll-stable"
        key={page === "analytics" ? analysisTab : page}
        data-testid="tokenvane-workspace"
      >
        <div className="tokenvane-workspace mx-auto w-full max-w-[1600px] p-6">
          {page === "analytics" && analysisTab === "activity" ? (
            <DailyActivityPage
              onDay={(date) => {
                setRange(`day:${date}`);
                setAnalysisTab("overview");
              }}
            />
          ) : (
            <EstimatePage
              mode={
                page === "analytics"
                  ? analysisTab === "models"
                    ? "models"
                    : "overview"
                  : page
              }
              onNavigate={(view) =>
                onOpenPage(
                  view === "accounts"
                    ? "auth"
                    : view === "sessions"
                      ? "sessions"
                      : view === "servers"
                        ? "sources"
                        : view === "pricing"
                          ? "pricing"
                          : "analytics",
                )
              }
            />
          )}
        </div>
      </main>
    </>
  );
}
