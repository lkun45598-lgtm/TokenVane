import { useTranslation } from "react-i18next";
import {
  ArrowDownToLine,
  CircleCheck,
  Loader2,
  RotateCw,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUpdate } from "@/contexts/UpdateContext";
import { settingsApi } from "@/lib/api/settings";
import { toast } from "@/lib/toast";

export function UpdateActions({ compact = false }: { compact?: boolean }) {
  const zh = useTranslation().i18n.language.startsWith("zh");
  const {
    release,
    ready,
    step,
    progress,
    error,
    routingInUse,
    download,
    install,
    dismiss,
    check,
  } = useUpdate();
  if (!release) return null;
  const percent = progress?.total
    ? Math.min(100, Math.floor((progress.downloaded * 100) / progress.total))
    : 0;
  const label =
    step === "installing"
      ? zh
        ? "正在安装…"
        : "Installing…"
      : step === "downloading"
        ? zh
          ? "下载并校验中…"
          : "Downloading…"
        : ready
          ? zh
            ? "安装并重启"
            : "Install and restart"
          : zh
            ? "下载并校验"
            : "Download and verify";
  const Icon = ready ? CircleCheck : ArrowDownToLine;
  const dismissText = zh ? "此版本不再提醒" : "Dismiss this version";
  return (
    <section className="min-w-0 space-y-3" aria-live="polite">
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-action-text" />
        <div className="min-w-0 flex-1">
          <h3 className="text-body font-semibold text-fg-1">
            {ready
              ? zh
                ? "已校验"
                : "Verified"
              : zh
                ? "发现新版"
                : "Available"}{" "}
            · TokenVane {release.version}
          </h3>
          <p className="mt-1 break-all text-caption text-fg-2">
            {release.name} · {(release.size / 1048576).toFixed(1)} MB
          </p>
        </div>
        {compact && (
          <button
            type="button"
            aria-label={dismissText}
            title={dismissText}
            onClick={dismiss}
            disabled={step === "installing"}
            className="rounded p-1 text-fg-3 hover:bg-subtle hover:text-fg-1"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {release.notes && (
        <details className="text-caption text-fg-2">
          <summary className="cursor-pointer text-action-text">
            {zh ? "查看更新内容" : "Release notes"}
          </summary>
          <div className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words">
            {release.notes}
          </div>
        </details>
      )}
      {step === "downloading" && (
        <div className="flex items-center gap-2 text-caption tabular-nums">
          <progress
            className="h-1.5 min-w-0 flex-1 accent-current text-action-text"
            max={100}
            value={percent}
          />
          {percent}%
        </div>
      )}
      {ready && (
        <p
          className={
            routingInUse
              ? "text-caption text-warning-text"
              : "text-caption text-fg-2"
          }
        >
          {routingInUse
            ? zh
              ? "本机路由正在使用。重启会中断进行中的请求，请先等它们完成。"
              : "Local routing is active. Restarting interrupts requests in progress."
            : zh
              ? "SHA-256 校验通过。请保存未完成的修改，安装后应用将自动重启。"
              : "SHA-256 verified. Save your edits before the app restarts."}
        </p>
      )}
      {error && (
        <p role="alert" className="break-words text-caption text-danger-text">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {ready && (
          <Button
            type="button"
            variant="neutral"
            size="compact"
            disabled={!!step}
            onClick={() =>
              void settingsApi
                .showUpdatePackage()
                .catch((e) => toast.error(String(e)))
            }
          >
            {zh ? "打开文件夹" : "Show package"}
          </Button>
        )}
        {compact && error && (
          <Button
            variant="neutral"
            size="compact"
            type="button"
            disabled={!!step}
            onClick={() => void check()}
          >
            {zh ? "重新检查" : "Check again"}
          </Button>
        )}
        <Button
          type="button"
          variant="solid"
          size="compact"
          disabled={!!step}
          onClick={() => void (ready ? install() : download())}
        >
          {step ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : ready ? (
            <RotateCw className="h-3.5 w-3.5" />
          ) : (
            <ArrowDownToLine className="h-3.5 w-3.5" />
          )}
          {label}
        </Button>
      </div>
    </section>
  );
}

export function AutoUpdatePrompt() {
  const { showPrompt } = useUpdate();
  if (!showPrompt) return null;
  return (
    <div className="absolute bottom-4 end-4 z-30 max-h-[85%] w-[360px] max-w-[calc(100%-2rem)] overflow-auto rounded-panel border border-border bg-surface p-4 shadow-v7-lg">
      <UpdateActions compact />
    </div>
  );
}
