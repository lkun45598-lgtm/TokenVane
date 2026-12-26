import { Braces, Shapes } from "lucide-react";
import { AppGlyph } from "@/components/shell/AppGlyph";
import type { AppId } from "@/lib/api";

// Log sources and account services share the same local client artwork.
export const CLIENT_APPS: Record<string, AppId | undefined> = {
  codex: "codex",
  "claude-code": "claude",
  claude: "claude",
  deepseek: "dsh",
  "deepseek-harness": "dsh",
  antigravity: "agy",
  gemini: "gemini",
  codex_oauth: "codex",
  claude_official: "claude",
  agy_oauth: "agy",
  dsh_account: "dsh",
  deepseek_api: "dsh",
  github_copilot: "copilot",
  xai_oauth: "grokbuild",
  kimi_oauth: "kimi",
  workbuddy_account: "workbuddy",
  codebuddy_oauth: "codebuddy",
};

export function ClientLogo({
  app,
  client,
  service,
  size = 18,
  badgeClassName = "bg-surface",
}: {
  app?: AppId;
  client?: string;
  service?: string;
  size?: number;
  badgeClassName?: string;
}) {
  const key = client ?? service ?? app ?? "unknown";
  const resolved = app ?? CLIENT_APPS[key];
  if (resolved)
    return (
      <AppGlyph app={resolved} size={size} badgeClassName={badgeClassName} />
    );
  const Icon = key === "api" ? Braces : Shapes;
  return (
    <span
      aria-hidden="true"
      data-client-logo={key}
      className="inline-flex shrink-0 items-center justify-center text-muted-foreground"
      style={{ width: size + 2, height: size + 2 }}
    >
      <Icon size={size} />
    </span>
  );
}
