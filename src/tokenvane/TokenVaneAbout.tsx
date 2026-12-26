import { getVersion } from "@tauri-apps/api/app";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import { UpdateActions } from "@/components/AutoUpdatePrompt";
import { Button } from "@/components/ui/button";
import { useUpdate } from "@/contexts/UpdateContext";
import { settingsApi } from "@/lib/api/settings";
import { RELEASES_URL } from "@/lib/updater";
import logo from "@/assets/tokenvane.svg";

export function TokenVaneAbout() {
  const zh = useTranslation().i18n.language.startsWith("zh");
  const { data: version } = useQuery({
    queryKey: ["app-version"],
    queryFn: getVersion,
    staleTime: Infinity,
  });
  const {
    automatic,
    toggleAutomatic,
    supported,
    step,
    check,
    checked,
    error,
    release,
  } = useUpdate();
  return (
    <div className="space-y-5 rounded-panel border bg-surface p-6">
      <div className="flex flex-wrap items-center gap-4">
        <img src={logo} alt="" className="h-12 w-12" />
        <div className="flex-1">
          <h2 className="whitespace-nowrap text-title">TokenVane {version}</h2>
          <p className="mt-1 text-body text-fg-2">
            {zh
              ? "客户端管理与跨设备用量统计"
              : "Client management and cross-device usage analytics"}
          </p>
        </div>
        {supported && (
          <Button
            type="button"
            variant="neutral"
            onClick={() => void check()}
            disabled={!!step}
          >
            <RefreshCw
              className={
                step === "checking" ? "h-4 w-4 animate-spin" : "h-4 w-4"
              }
            />
            {step === "checking"
              ? zh
                ? "正在检查…"
                : "Checking…"
              : zh
                ? "检查更新"
                : "Check for updates"}
          </Button>
        )}
      </div>
      <div className="space-y-4 rounded-xl border bg-surface p-4 dark:bg-subtle">
        {supported ? (
          <>
            <label className="flex cursor-pointer items-center gap-2 text-body font-medium">
              <input
                type="checkbox"
                checked={automatic}
                onChange={(e) => toggleAutomatic(e.currentTarget.checked)}
                className="size-4 accent-current text-action-text"
              />
              {zh ? "自动提醒有新版本" : "Notify me about new versions"}
            </label>
            <p className="text-caption text-fg-2">
              {zh
                ? "启动后和每 6 小时检查 GitHub 正式版。点击下载后自动校验，确认安装后重启并保留旧版备份。"
                : "Checks GitHub Releases on startup and every 6 hours. Downloads are verified. Confirm to install, back up the previous version and restart."}
            </p>
            {release ? (
              <div className="border-t pt-4">
                <UpdateActions />
              </div>
            ) : error ? (
              <p
                className="break-words text-caption text-danger-text"
                role="alert"
              >
                {error}
              </p>
            ) : (
              checked &&
              !step && (
                <p className="text-caption text-action-text" role="status">
                  {zh ? "已是最新正式版" : "You’re up to date"}
                </p>
              )
            )}
          </>
        ) : (
          <p className="text-body">
            {zh
              ? "此平台请从发布页手动下载。"
              : "Use the releases page to update this platform."}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="neutral"
          onClick={() => void settingsApi.openExternal(RELEASES_URL)}
        >
          {zh ? "发布记录与手动下载" : "Releases and downloads"}
        </Button>
        <Button
          variant="neutral"
          onClick={() =>
            void settingsApi.openExternal(
              "https://github.com/lkun45598-lgtm/TokenVane",
            )
          }
        >
          {zh ? "TokenVane 项目" : "TokenVane project"}
        </Button>
        <Button
          variant="neutral"
          onClick={() =>
            void settingsApi.openExternal(
              "https://github.com/farion1231/cc-switch",
            )
          }
        >
          {zh ? "CC Switch 源码" : "CC Switch source"}
        </Button>
      </div>
      <p className="border-t pt-4 text-caption text-fg-3">
        {zh
          ? "基于 CC Switch 4.0.46（5637b12ec316），保留 MIT 许可与作者署名。"
          : "Based on CC Switch 4.0.46 (5637b12ec316), with original MIT license and credits."}
      </p>
    </div>
  );
}
