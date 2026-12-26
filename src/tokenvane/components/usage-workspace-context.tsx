import dayjs from "dayjs";
import { listen } from "@tauri-apps/api/event";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { deduplicateUsage, fetchUnifiedUsage, type UnifiedSnapshot } from "@/tokenvane/lib/unified-usage";
import { EMPTY_SCOPE, type WorkspaceScope } from "@/tokenvane/lib/usage-workspace";
import type { RateOverrides } from "@/tokenvane/lib/estimate-pricing";
import {
  PRICE_CATALOG_KEY,
  readPriceCatalog,
  type PriceCatalog,
} from "@/tokenvane/lib/estimate-price-catalog";
import { workspaceTimeWindow } from "@/tokenvane/lib/workspace-time";

function useWorkspaceState() {
  const [data, setData] = useState<UnifiedSnapshot | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  const [overrides, setOverrides] = useState<RateOverrides>({}),
    [range, setRange] = useState("all"),
    [scope, setScope] = useState<WorkspaceScope>(EMPTY_SCOPE);
  const [priceCatalog, setPriceCatalog] = useState(() => {
    try {
      return readPriceCatalog(localStorage.getItem(PRICE_CATALOG_KEY));
    } catch {
      return readPriceCatalog(null);
    }
  });
  const savePriceCatalog = useCallback((next: PriceCatalog) => {
    localStorage.setItem(PRICE_CATALOG_KEY, JSON.stringify(next));
    setPriceCatalog(next);
  }, []);
  const prices = priceCatalog.prices;
  const [analysisTab, setAnalysisTab] = useState<"overview" | "models" | "activity">("overview");
  const [priceTarget, setPriceTarget] = useState("");
  const clock = () =>
    import.meta.env.MODE === "e2e" && localStorage.getItem("workspace-test-now")
      ? Number(localStorage.getItem("workspace-test-now"))
      : Date.now();
  const [now, setNow] = useState(clock);
  useEffect(() => {
    const timer = setInterval(() => setNow(clock()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const timezone = data?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Only a rolling window needs a new set of records every minute.
  const cursor = range === "24h" ? now : dayjs(now).tz(timezone).startOf("day").valueOf();
  const timeWindow = useMemo(() => workspaceTimeWindow(range, timezone, cursor), [range, timezone, cursor]);
  const busy = useRef(false),
    loaded = useRef(false),
    pending = useRef(false);
  const refresh = useCallback(async (force = true): Promise<void> => {
    if (busy.current) {
      if (force) pending.current = true;
      return;
    }
    if (!force && loaded.current) return;
    busy.current = true;
    setLoading(true);
    setError("");
    try {
      const snapshot = await fetchUnifiedUsage();
      if (!snapshot || !Array.isArray(snapshot.records)) throw new Error("用量数据格式无效");
      setData(snapshot);
      setOverrides(snapshot.overrides);
      loaded.current = true;
    } catch (error) {
      setError(String(error));
    } finally {
      busy.current = false;
      setLoading(false);
      if (pending.current) {
        pending.current = false;
        void refresh();
      }
    }
  }, []);
  useEffect(() => {
    let active = true;
    const stop = listen<{ running: boolean }>("remote-usage-sync-updated", (event) => {
      if (active && !event.payload.running) void refresh();
    }).catch(() => () => {});
    return () => {
      active = false;
      void stop.then((unlisten) => unlisten());
    };
  }, [refresh]);
  const unique = useMemo(() => deduplicateUsage(data?.records ?? []), [data]);
  return {
    data,
    loading,
    error,
    overrides,
    setOverrides,
    prices,
    priceCatalog,
    savePriceCatalog,
    range,
    setRange,
    scope,
    setScope,
    unique,
    refresh,
    timeWindow,
    now,
    analysisTab,
    setAnalysisTab,
    priceTarget,
    setPriceTarget,
  };
}
const Context = createContext<ReturnType<typeof useWorkspaceState> | null>(null);
export function UsageWorkspaceProvider({ children }: { children: ReactNode }) {
  const value = useWorkspaceState();
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useUsageWorkspace() {
  const value = useContext(Context);
  if (!value) throw new Error("Usage workspace provider missing");
  return value;
}
