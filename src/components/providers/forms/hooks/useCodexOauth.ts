import { useManagedAuth } from "./useManagedAuth";
import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getCodexNativeLogin,
  switchCodexNativeLogin,
  importLegacyCodexAccounts,
  type CodexLoginMethod,
} from "@/lib/api/auth";

/**
 * Codex OAuth (ChatGPT Plus/Pro) 认证 hook
 *
 * 复用通用 useManagedAuth，仅指定 provider 为 "codex_oauth"
 */
export function useCodexOauth(
  loginMethod: CodexLoginMethod = "browser",
  nativeSwitch = false,
) {
  const managed = useManagedAuth("codex_oauth", undefined, loginMethod);
  const client = useQueryClient();
  const [nativeMessage, setNativeMessage] = useState("");
  const native = useQuery({
    queryKey: ["codex-native-login"],
    queryFn: getCodexNativeLogin,
    enabled: nativeSwitch,
    retry: false,
    refetchInterval: nativeSwitch ? 60_000 : false,
  });
  const switching = useMutation({
    mutationFn: async (accountId: string) => {
      if (!native.data?.authContext || native.data.error)
        throw new Error("无法确认当前 Codex 登录，请刷新账号状态后重试。");
      return switchCodexNativeLogin(accountId, native.data.authContext);
    },
    onMutate: () => setNativeMessage("正在切换 Codex 登录…"),
    onSuccess: async (result) => {
      if (!result.verified) {
        setNativeMessage("无法核实切换结果，请刷新后检查当前账号。");
        return;
      }
      setNativeMessage(
        result.restartRequired
          ? "Codex 登录已切换。请重新启动已打开的 Codex 客户端以使用新账号。"
          : "Codex 登录已切换。",
      );
      await Promise.all([
        native.refetch(),
        managed.refetchStatus(),
        client.invalidateQueries({ queryKey: ["providers", "codex"] }),
      ]);
    },
    onError: async (error) => {
      setNativeMessage(`切换失败：${String(error)}`);
      await native.refetch();
    },
  });
  const importing = useMutation({
    mutationFn: importLegacyCodexAccounts,
    onSuccess: async (result) => {
      setNativeMessage(
        `已导入 ${result.imported} 个账号，保留 ${result.existing} 个已有账号${result.skipped ? `，${result.skipped} 个账号需在旧版检查或重新登录` : ""}。`,
      );
      await Promise.all([managed.refetchStatus(), native.refetch()]);
    },
    onError: (error) => setNativeMessage(`导入失败：${String(error)}`),
  });
  const saving = useMutation({
    mutationFn: () => invoke<string>("save_current_codex_account"),
    onSuccess: async () => {
      setNativeMessage("已保存当前 Codex 登录。");
      await Promise.all([managed.refetchStatus(), native.refetch()]);
    },
    onError: (error) => setNativeMessage(String(error)),
  });
  return {
    ...managed,
    saveCurrent: () => saving.mutate(),
    isSaving: saving.isPending,
    nativeLogin: native.data
      ? native.data
      : native.isError
        ? {
            currentAccountId: null,
            authContext: null,
            environment: "",
            legacyAvailable: false,
            error: String(native.error),
          }
        : undefined,
    isNativeLoginLoading: native.isPending,
    isSwitchingNativeAccount: switching.isPending,
    switchNativeAccount: switching.mutate,
    refetchNativeLogin: () => native.refetch(),
    importLegacyAccounts: () => importing.mutate(),
    isImportingLegacyAccounts: importing.isPending,
    nativeMessage,
  };
}
