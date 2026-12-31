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
import { createUsageIndex, EMPTY_SCOPE, type WorkspaceScope } from "@/tokenvane/lib/usage-workspace";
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
  const [overrides, applyOverrides] = useState<RateOverrides>({}),
    [range, setRange] = useState("all"),
    [scope, setScope] = useState<WorkspaceScope>(EMPTY_SCOPE);
  const revision = useRef(0);
  const setOverrides = useCallback((next: RateOverrides) => {
    revision.current++;
    applyOverrides(next);
  }, []);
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
  const running = useRef<Promise<boolean> | null>(null);
  const loaded = useRef(false);
  const pending = useRef(false);
  const refresh = useCallback((force = true) => {
    if (running.current) {
      if (force) pending.current = true;
      return running.current;
    }
    if (!force && loaded.current) return Promise.resolve(true);
    // Coalesce overlapping scan requests. Callers saving a source must wait for
    // the final scan before reporting success, including a queued refresh.
    async function scan() {
      do {
        pending.current = false;
        const requestedRevision = revision.current;
        try {
          const snapshot = await fetchUnifiedUsage();
          if (!snapshot || !Array.isArray(snapshot.records)) throw new Error("用量数据格式无效");
          setData(snapshot);
          if (revision.current === requestedRevision) applyOverrides(snapshot.overrides);
          loaded.current = true;
        } catch (error) {
          if (pending.current) continue;
          setError(String(error));
          return false;
        }
      } while (pending.current);
      return true;
    }
    setLoading(true);
    setError("");
    running.current = scan().finally(() => {
      running.current = null;
      setLoading(false);
    });
    return running.current;
  }, []);
  useEffect(() => {
    let active = true;
    const stop = listen<{ running: boolean }>("remote-usage-sync-updated", (event) => {
      if (active && !event.payload.running) void refresh();
    }).catch((error) => {
      if (active) setError(String(error));
      return () => {};
    });
    return () => {
      active = false;
      void stop.then((unlisten) => unlisten());
    };
  }, [refresh]);
  const unique = useMemo(() => deduplicateUsage(data?.records ?? []), [data]);
  const index = useMemo(() => createUsageIndex(unique.records, overrides, prices), [unique, overrides, prices]);
  const allTime = useMemo(() => workspaceTimeWindow("all", timezone, cursor), [timezone, cursor]);
  return {
    index,
    allTime,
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
