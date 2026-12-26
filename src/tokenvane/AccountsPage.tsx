import { useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyRound } from "lucide-react";
import { AppPageHeader } from "@/components/shell/AppPageHeader";
import {
  AuthCenterPanel,
  AuthCenterPreferences,
} from "@/components/settings/AuthCenterPanel";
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
          <section className="workspace-panel p-5">
            <div className="panel-heading">
              <h2>{zh ? "账号服务" : "Account services"}</h2>
              <span className="text-xs text-muted-foreground">
                {zh
                  ? "选择服务查看账号、剩余额度和重置时间"
                  : "Choose a service to view accounts, quotas and reset times"}
              </span>
            </div>
            <div
              className="service-list"
              role="group"
              aria-label={zh ? "账号服务" : "Account service"}
            >
              {SERVICES.map(([id, name]) => (
                <button
                  key={id}
                  aria-pressed={service === id}
                  onClick={() => {
                    if (id !== service) {
                      setService(id);
                      setLocalQuota(false);
                    }
                  }}
                >
                  <ClientLogo service={id} size={19} />
                  <span>{name}</span>
                </button>
              ))}
            </div>
          </section>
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
              key={service}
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
