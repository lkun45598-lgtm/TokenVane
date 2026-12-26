import { useTranslation } from "react-i18next";
import { invoke } from "@tauri-apps/api/core";
import { exit } from "@tauri-apps/plugin-process";
import {
  Database,
  RefreshCw,
  ExternalLink,
  FolderOpen,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { UpdateActions } from "@/components/AutoUpdatePrompt";
import { useUpdate } from "@/contexts/UpdateContext";
import { RELEASES_URL } from "@/lib/updater";

interface DatabaseUpgradeProps {
  payload: {
    path?: string;
    error?: string;
    kind?: string;
    db_version?: number;
    supported_version?: number;
  };
}

// The database is deliberately not opened until the application supports its schema.
export function DatabaseUpgrade({ payload }: DatabaseUpgradeProps) {
  const { t, i18n } = useTranslation();
  const { checked, step, check, release, error, supported } = useUpdate();
  const dbVersion = payload.db_version;
  const supportedVersion = payload.supported_version;
  const isIncompatible = checked && !release && !error && !step;
  const accent = isIncompatible
    ? {
        chip: "bg-danger-soft text-danger-text",
        Icon: AlertTriangle,
      }
    : {
        chip: "bg-warning-soft text-warning-text",
        Icon: Database,
      };
  const AccentIcon = accent.Icon;

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface p-6 text-fg-1">
      <div className="w-full max-w-lg space-y-5 rounded-2xl border border-border/60 bg-surface p-7 shadow-xl">
        <div className="flex items-start gap-4">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${accent.chip}`}
          >
            <AccentIcon className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold">
              {t("dbUpgrade.title", "数据库版本过新")}
            </h1>
            <p className="text-sm text-fg-2">
              {t(
                "dbUpgrade.description",
                "当前数据库由更新版本的 TokenVane 创建，需要升级应用后才能继续使用。升级不会删除你的数据。",
              )}
            </p>
            {dbVersion != null && supportedVersion != null && (
              <p className="pt-0.5 text-xs text-fg-2 tabular-nums">
                {t("dbUpgrade.versionInfo", {
                  db: dbVersion,
                  supported: supportedVersion,
                  defaultValue: "数据库版本 v{{db}} · 应用支持 v{{supported}}",
                })}
              </p>
            )}
          </div>
        </div>

        {/* 错误详情 / 数据库路径 */}
        <div className="space-y-1 rounded-lg border border-border/50 bg-subtle p-3 text-xs text-fg-2">
          {payload.error && (
            <p className="break-words font-mono">{payload.error}</p>
          )}
          {payload.path && (
            <p className="break-all">
              {t("dbUpgrade.dbPath", "数据库文件")}：{payload.path}
            </p>
          )}
        </div>

        {release && <UpdateActions />}
        {!release && error && (
          <p role="alert" className="text-sm text-danger-text">
            {error}
          </p>
        )}

        {isIncompatible && (
          <div className="space-y-2 rounded-lg border border-transparent bg-danger-soft p-3 text-sm text-danger-text">
            <p className="font-medium">
              {t("dbUpgrade.incompatibleTitle", "升级也无法解决")}
            </p>
            <p className="leading-relaxed">
              {t("dbUpgrade.incompatibleDescription", {
                db: dbVersion,
                supported: supportedVersion,
                defaultValue:
                  "你已是最新版本，但数据库版本（v{{db}}）仍高于本应用支持的版本（v{{supported}}）。该数据库可能由第三方客户端或更高版本创建，升级当前官方应用也无法兼容。",
              })}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {supported && !release && (
            <Button onClick={() => void check()} disabled={!!step}>
              {step ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {i18n.language.startsWith("zh")
                ? "检查更新"
                : "Check for updates"}
            </Button>
          )}
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => void invoke("open_external", { url: RELEASES_URL })}
          >
            <ExternalLink className="h-4 w-4" />
            {t("dbUpgrade.openReleases", "打开发布页")}
          </Button>

          <Button
            variant="outline"
            className="gap-2"
            onClick={() => void invoke("open_app_config_folder")}
            disabled={!!step}
          >
            <FolderOpen className="h-4 w-4" />
            {t("dbUpgrade.openConfigDir", "打开配置目录")}
          </Button>

          <Button
            variant="ghost"
            className="ml-auto text-fg-2"
            onClick={() => void exit(0)}
            disabled={!!step}
          >
            {t("dbUpgrade.quit", "退出")}
          </Button>
        </div>
      </div>
    </div>
  );
}
