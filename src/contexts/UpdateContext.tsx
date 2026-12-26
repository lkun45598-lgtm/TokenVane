import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTauriEvent } from "@/hooks/useTauriEvent";
import { settingsApi } from "@/lib/api/settings";
import {
  checkForUpdate,
  type DownloadProgress,
  type ReadyUpdate,
} from "@/lib/updater";
import { extractErrorMessage } from "@/utils/errorUtils";

const AUTO = "tokenvane:check-updates";
const DISMISSED = "tokenvane:dismissed-update";
const SIX_HOURS = 6 * 60 * 60 * 1000;
type Step = "checking" | "downloading" | "installing";

function preference(key: string, value?: string) {
  try {
    if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function useUpdates() {
  const [automatic, setAutomatic] = useState(() => preference(AUTO) !== "off");
  const [dismissed, setDismissed] = useState(() => preference(DISMISSED));
  const [release, setRelease] = useState<ReadyUpdate | null>(null);
  const [verified, setVerified] = useState<string | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [checked, setChecked] = useState(false);
  const [routingInUse, setRoutingInUse] = useState(false);
  const [error, setError] = useState("");
  const [supported, setSupported] = useState(true);
  const busy = useRef(false);

  useTauriEvent<DownloadProgress>("update-download-progress", setProgress);
  useTauriEvent<ReadyUpdate | null>("app-update-ready", (pkg) => {
    if (pkg) setRelease(pkg);
    setVerified(pkg?.version ?? null);
  });

  // A webview reload must retain the package already verified by the native process.
  useEffect(() => {
    let active = true;
    void settingsApi
      .getAutoUpdateStatus()
      .then((status) => {
        if (!active) return;
        setSupported(status.supported);
        if (status.ready && !busy.current) {
          setRelease(status.ready);
          setVerified(status.ready.version);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const ready = !!release && verified === release.version;
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const refresh = () =>
      void settingsApi
        .getAutoUpdateStatus()
        .then((status) => {
          if (active) setRoutingInUse(status.routingInUse);
        })
        .catch(() => {});
    refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [ready]);

  const perform = useCallback(
    async (action: Step, run: () => Promise<void>) => {
      if (busy.current) return;
      busy.current = true;
      setStep(action);
      setError("");
      try {
        await run();
      } catch (e) {
        setError(extractErrorMessage(e) || String(e));
      } finally {
        setStep(null);
        busy.current = false;
      }
    },
    [],
  );

  const check = useCallback(
    () =>
      perform("checking", async () => {
        const found = await checkForUpdate();
        setRelease(found);
        setVerified((version) => (version === found?.version ? version : null));
        setChecked(true);
      }),
    [perform],
  );

  useEffect(() => {
    if (!automatic || !supported) return;
    const initial = checked ? undefined : window.setTimeout(check, 12_000);
    const timer = window.setInterval(check, SIX_HOURS);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [automatic, supported, check, checked]);

  const download = () =>
    release &&
    perform("downloading", async () => {
      setProgress(null);
      const pkg = await settingsApi.downloadAppUpdate(release.version);
      setRelease(pkg);
      setVerified(pkg.version);
    });
  const install = () =>
    ready &&
    perform("installing", async () => {
      const restarting = await settingsApi.installUpdateAndRestart(
        release.version,
      );
      if (!restarting) {
        setVerified(null);
        setRelease(await checkForUpdate());
        setChecked(true);
      }
    });
  const dismiss = () => {
    if (!release) return;
    preference(DISMISSED, release.version);
    setDismissed(release.version);
  };
  const toggleAutomatic = (next: boolean) => {
    preference(AUTO, next ? "on" : "off");
    setAutomatic(next);
  };

  return {
    automatic,
    toggleAutomatic,
    supported,
    step,
    checked,
    check,
    release,
    hasUpdate: !!release,
    showPrompt: automatic && !!release && dismissed !== release.version,
    ready,
    progress,
    error,
    routingInUse,
    dismiss,
    download,
    install,
  };
}

const UpdateContext = createContext<ReturnType<typeof useUpdates> | null>(null);

export function UpdateProvider({ children }: { children: ReactNode }) {
  return (
    <UpdateContext.Provider value={useUpdates()}>
      {children}
    </UpdateContext.Provider>
  );
}

export function useUpdate() {
  const context = useContext(UpdateContext);
  if (!context) throw new Error("useUpdate must be used inside UpdateProvider");
  return context;
}
