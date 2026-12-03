import { useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyRound } from "lucide-react";
import { AppPageHeader } from "@/components/shell/AppPageHeader";
import {
  AuthCenterPanel,
  AuthCenterPreferences,
} from "@/components/settings/AuthCenterPanel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AuthCenterTarget } from "@/lib/api/auth";
import { ClaudeQuotaPanel } from "./components/claude-quota-panel";
import { AntigravityPage } from "./components/antigravity-page";
import { DeepSeekBalance } from "./components/deepseek-balance";
import "./workspace.css";
import { ClientLogo } from "./components/client-logo";
import { CodexOAuthSection } from "@/components/providers/forms/CodexOAuthSection";

const SERVICES = [
  ["codex_oauth", "ChatGPT / Codex"],
  ["claude_official", "Claude"],
  ["agy_oauth", "Antigravity"],
  ["dsh_account", "DeepSeek Harness"],
  ["deepseek_api", "DeepSeek API"],
  ["github_copilot", "GitHub Copilot"],
  ["xai_oauth", "xAI / Grok"],
  ["kimi_oauth", "Kimi Code"],
  ["workbuddy_account", "WorkBuddy"],
  ["codebuddy_oauth", "CodeBuddy"],
] as const;
export default function AccountsPage() {
  const { i18n } = useTranslation(),
    zh = i18n.language.startsWith("zh");
  const [service, setService] = useState<string>("codex_oauth"),
    [localQuota, setLocalQuota] = useState(false);
  return (
    <>
      <AppPageHeader
        icon={<KeyRound className="size-5" />}
        title={zh ? "账号与额度" : "Accounts & quotas"}
      />
      <main
        id="main-content"
        className="min-h-0 flex-1 overflow-y-auto scroll-stable"
      >
        <div
          className="tokenvane-workspace mx-auto w-full max-w-[1400px] space-y-6 p-6"
          data-testid="accounts-workspace"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold">
                {zh
                  ? "登录账号，查看剩余额度"
                  : "Sign in and check remaining quotas"}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {zh
                  ? "先选择服务，每个账号的订阅额度和重置时间集中显示在这里。"
                  : "Choose a service to manage its accounts, quotas and reset times."}
              </p>
            </div>
            <Select
              value={service}
              onValueChange={(value) => {
                setService(value);
                setLocalQuota(false);
              }}
            >
              <SelectTrigger
                className="w-56"
                aria-label={zh ? "账号服务" : "Account service"}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SERVICES.map(([id, name]) => (
                  <SelectItem key={id} value={id} textValue={name}>
                    <span className="inline-flex items-center gap-2">
                      <ClientLogo service={id} size={16} />
                      <span>{name}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {service === "deepseek_api" ? (
            <DeepSeekBalance kind="api" />
          ) : service === "codex_oauth" ? (
            <CodexOAuthSection nativeSwitch showAccountQuota />
          ) : (
            <AuthCenterPanel
              key={service}
              onlyTarget={service as AuthCenterTarget}
              showIntro={false}
              showPreferences={false}
            />
          )}
          {service === "dsh_account" ? (
            <DeepSeekBalance kind="harness" />
          ) : null}
          {service === "claude_official" || service === "agy_oauth" ? (
            <details
              className="workspace-panel p-5"
              onToggle={(event) => setLocalQuota(event.currentTarget.open)}
            >
              <summary className="cursor-pointer text-sm text-muted-foreground">
                {zh
                  ? "本机已有登录的额度查询"
                  : "Check an existing local sign-in"}
              </summary>
              <p className="my-4 text-xs text-muted-foreground">
                {zh
                  ? "适用于尚未收录到上方账号列表的本机配置。"
                  : "For local sign-ins not yet collected in the account list above."}
              </p>
              {localQuota ? (
                service === "claude_official" ? (
                  <ClaudeQuotaPanel />
                ) : (
                  <AntigravityPage quotaOnly />
                )
              ) : null}
            </details>
          ) : null}
          <details className="workspace-panel p-5">
            <summary className="cursor-pointer text-sm text-muted-foreground">
              {zh
                ? "登录与额度刷新偏好"
                : "Sign-in and quota refresh preferences"}
            </summary>
            <div className="mt-4 space-y-3">
              <AuthCenterPreferences />
            </div>
          </details>
        </div>
      </main>
    </>
  );
}
