import { RemoteAutoSync, useRemoteAutoSync } from "./remote-auto-sync";
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw, Server, Settings2 } from "lucide-react";
import { Card } from "@/tokenvane/components/ui/card";
import { Button } from "@/tokenvane/components/ui/button";
import {
  fetchRemoteUsage,
  saveRemoteSources,
  syncRemoteUsage,
  type RemoteSource,
  type RemoteStatus,
} from "@/tokenvane/lib/remote-usage";
import dayjs from "dayjs";

const fieldClass =
  "h-9 min-w-0 rounded-md border border-border bg-surface px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30";

export function ServersPage({ onSynced }: { onSynced: () => void }) {
  const { i18n } = useTranslation();
  const zh = i18n.language.startsWith("zh");
  const text = (cn: string, en: string) => (zh ? cn : en);
  const [statuses, setStatuses] = useState<RemoteStatus[]>([]);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const busyRef = useRef(new Set<string>());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState("");
  const [connectionsLoading, setConnectionsLoading] = useState(true);
  const auto = useRemoteAutoSync();
  const [editing, setEditing] = useState<RemoteSource[] | null>(null);
  const [saving, setSaving] = useState(false);

  const sync = useCallback(
    async (id: string) => {
      if (busyRef.current.has(id)) return;
      busyRef.current.add(id);
      setBusy(new Set(busyRef.current));
      setErrors((previous) => ({ ...previous, [id]: "" }));
      try {
        const fresh = await syncRemoteUsage(id);
        setStatuses((previous) => previous.map((item) => (item.source.id === id ? fresh : item)));
        onSynced();
      } catch (error) {
        setErrors((previous) => ({ ...previous, [id]: String(error) }));
      } finally {
        busyRef.current.delete(id);
        setBusy(new Set(busyRef.current));
      }
    },
    [onSynced],
  );

  useEffect(() => {
    let active = true;
    void fetchRemoteUsage()
      .then((data) => {
        if (!active) return;
        setStatuses(data);
      })
      .catch((error) => {
        if (active) setLoadError(String(error));
      })
      .finally(() => {
        if (active) setConnectionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    const stop = listen<{ running: boolean }>("remote-usage-sync-updated", (event) => {
      if (active && !event.payload.running)
        void fetchRemoteUsage()
          .then((data) => {
            if (active) setStatuses(data);
          })
          .catch((e) => {
            if (active) setLoadError(String(e));
          });
    }).catch(() => () => {});
    return () => {
      active = false;
      void stop.then((unlisten) => unlisten());
    };
  }, []);
  const save = async () => {
    if (!editing || busyRef.current.size) return;
    setSaving(true);
    setLoadError("");
    try {
      await saveRemoteSources(
        editing.map((source) => ({
          ...source,
          projectRoots: source.projectRoots.map((path) => path.trim()).filter(Boolean),
          extraRoots: source.extraRoots.map((path) => path.trim()).filter(Boolean),
        })),
      );
      setStatuses(await fetchRemoteUsage());
      setEditing(null);
      onSynced();
    } catch (error) {
      setLoadError(String(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section data-testid="servers-page" className="workspace-panel space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">{text("服务器连接", "Server connections")}</h2>
          <p className="mt-2 text-xs text-muted-foreground">
            {text("通过 SSH 增量同步客户端日志", "Incremental client log synchronization over SSH")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={
              connectionsLoading ||
              !!loadError ||
              busy.size > 0 ||
              Object.values(auto.state?.attempts ?? {}).some((item) => item.running) ||
              saving
            }
            onClick={() => setEditing(statuses.map((item) => ({ ...item.source })))}
          >
            <Settings2 className="size-3.5" />
            {text("连接设置", "Connections")}
          </Button>
          <Button
            size="sm"
            disabled={!statuses.length || busy.size > 0 || !!editing}
            onClick={() => {
              for (const item of statuses) void sync(item.source.id);
            }}
          >
            <RefreshCw className={`size-3.5 ${busy.size ? "animate-spin" : ""}`} />
            {text("同步全部服务器", "Sync servers")}
          </Button>
        </div>
      </div>
      <RemoteAutoSync state={auto.state} error={auto.error} onToggle={auto.toggle} />
      {loadError ? (
        <p
          role="alert"
          className="rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error-foreground"
        >
          {loadError}
        </p>
      ) : null}
      {editing ? (
        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">{text("SSH 连接与日志目录", "SSH and log directories")}</h2>
            <span className="text-xs text-muted-foreground">
              {text(
                "口令不写入配置，使用本机 SSH 密钥代理",
                "Uses the local SSH agent; no passphrases are stored",
              )}
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={saving || editing.length >= 16}
            onClick={() =>
              setEditing((previous) => [
                ...(previous ?? []),
                {
                  id: `server-${crypto.randomUUID().slice(0, 12)}`,
                  label: zh ? "新服务器" : "New server",
                  host: "",
                  user: "",
                  port: 22,
                  identityFile: "",
                  projectRoots: [],
                  extraRoots: [],
                },
              ])
            }
          >
            {text("添加服务器", "Add server")}
          </Button>
          {!editing.length ? (
            <p className="text-sm text-muted-foreground">
              {text(
                "尚未配置服务器。添加你自己的连接；本机统计无需服务器。",
                "No servers configured. Add your own connection; local usage works independently.",
              )}
            </p>
          ) : null}
          {editing.map((source, index) => (
            <fieldset
              key={source.id}
              className="grid gap-3 rounded-lg border border-border p-4 content-md:grid-cols-3"
            >
              <legend className="px-1 text-xs font-medium">{source.label}</legend>
              {(
                [
                  ["label", text("名称", "Name")],
                  ["host", text("地址", "Host")],
                  ["user", text("用户名", "User")],
                  ["port", text("端口", "Port")],
                  ["identityFile", text("本机私钥路径", "Local key path")],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex min-w-0 flex-col gap-1.5 text-xs text-muted-foreground">
                  {label}
                  <input
                    className={fieldClass}
                    aria-label={`${source.label} ${label}`}
                    type={key === "port" ? "number" : "text"}
                    value={source[key]}
                    onChange={(event) =>
                      setEditing(
                        (previous) =>
                          previous?.map((item, i) =>
                            i === index
                              ? {
                                  ...item,
                                  [key]: key === "port" ? Number(event.target.value) : event.target.value,
                                }
                              : item,
                          ) ?? null,
                      )
                    }
                  />
                </label>
              ))}
              {(
                [
                  ["projectRoots", text("实验项目根目录，每行一个", "Experiment roots, one per line")],
                  ["extraRoots", text("附加日志目录，每行一个", "Extra log roots, one per line")],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex min-w-0 flex-col gap-1.5 text-xs text-muted-foreground">
                  {label}
                  <textarea
                    className={`${fieldClass} h-24 py-2 font-mono text-xs`}
                    aria-label={`${source.label} ${label}`}
                    value={source[key].join("\n")}
                    onChange={(event) =>
                      setEditing(
                        (previous) =>
                          previous?.map((item, i) =>
                            i === index ? { ...item, [key]: event.target.value.split("\n") } : item,
                          ) ?? null,
                      )
                    }
                  />
                </label>
              ))}
              <div className="col-span-full flex items-center justify-between gap-3">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {text(
                    "私钥路径留空时复用本机 SSH 配置和代理；首次连接需确认主机指纹。远端需 Python 3.8+。",
                    "Leave the key path blank to reuse SSH config and agent. Confirm the host fingerprint before the first sync. Remote Python 3.8+ is required.",
                  )}
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={() =>
                    setEditing((previous) => previous?.filter((item) => item.id !== source.id) ?? null)
                  }
                >
                  {text("移除连接", "Remove connection")}
                </Button>
              </div>
            </fieldset>
          ))}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" disabled={saving} onClick={() => setEditing(null)}>
              {text("取消", "Cancel")}
            </Button>
            <Button size="sm" disabled={saving || busy.size > 0} onClick={() => void save()}>
              {text("保存连接", "Save")}
            </Button>
          </div>
        </Card>
      ) : null}
      {!connectionsLoading && !statuses.length && !editing && !loadError ? (
        <p className="workspace-notice text-sm">
          {text(
            "没有服务器连接。点击连接设置添加；本机客户端已独立接入。",
            "No servers connected. Add one in Connections; local clients work independently.",
          )}
        </p>
      ) : null}
      <div className="server-grid">
        {statuses.map((item) => {
          const attempt = auto.state?.attempts[item.source.id];
          const syncing = busy.has(item.source.id) || attempt?.running;
          const error = errors[item.source.id] || attempt?.error;
          const lastRecord = item.rows.reduce((date, row) => (date > row.date ? date : row.date), "");
          return (
            <Card key={item.source.id} data-testid={`source-${item.source.port}`} className="min-w-0 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-medium">
                  <Server className="size-4 text-primary" />
                  {item.source.label}
                </span>
                <button
                  type="button"
                  aria-label={`${text("同步", "Sync")} ${item.source.port}`}
                  disabled={syncing || !!editing}
                  className="rounded p-1 text-muted-foreground hover:bg-muted disabled:opacity-40"
                  onClick={() => void sync(item.source.id)}
                >
                  <RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} />
                </button>
              </div>
              <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                {item.source.user}@{item.source.host}:{item.source.port}
                {item.hostName ? ` · ${item.hostName}` : ""}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {syncing
                  ? text("正在读取远端日志…", "Reading remote logs…")
                  : item.scannedAt
                    ? `${text("同步", "Synced")} ${dayjs(item.scannedAt).format("MM-DD HH:mm")} · ${item.filesReused} ${text("文件复用", "files reused")}`
                    : text("尚未同步", "Not synced")}
              </p>
              {attempt?.attemptedAt ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {text("最近尝试", "Last attempt")} {dayjs(attempt.attemptedAt).format("MM-DD HH:mm:ss")}
                </p>
              ) : null}
              {lastRecord ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {text("最新记录", "Latest record")} {lastRecord}
                </p>
              ) : null}
              {error ? (
                <p role="alert" className="mt-2 break-words text-xs text-error-foreground">
                  {error}
                  {item.scannedAt
                    ? ` ${text("当前显示上次成功数据。", "Showing the last successful data.")}`
                    : ""}
                </p>
              ) : null}
              {item.warnings.length ? (
                <details className="mt-2 text-xs text-warning-foreground">
                  <summary className="cursor-pointer">
                    {item.warnings.length} {text("项日志未完整读取", "log read warnings")}
                  </summary>
                  <ul className="mt-2 space-y-1 break-all">
                    {item.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </Card>
          );
        })}
      </div>
    </section>
  );
}
