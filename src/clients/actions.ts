import i18n from "@/i18n";
import { invoke } from "@tauri-apps/api/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
export const local = (zh: string, en: string) => i18n.language.startsWith("zh") ? zh : en;

export function useData<T>(cmd: string, args?: Record<string, unknown>, refresh?: number) {
  return useQuery({
    queryKey: ["clients", cmd, args],
    queryFn: () => invoke<T>(cmd, args),
    refetchInterval: refresh,
  });
}
export function useWrite() {
  const cache = useQueryClient();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = async (command: string, args?: Record<string, unknown>, success = local("已保存", "Saved")) => {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    try {
      await invoke(command, args);
      await cache.invalidateQueries({ queryKey: ["clients"] });
      if (success) toast.success(success);
      return true;
    } catch (e) {
      toast.error(String(e));
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return { busy, run };
}
export const parse = (text: string) => {
  const value = JSON.parse(text);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error(local("需要 JSON 对象", "A JSON object is required"));
  return value;
};
