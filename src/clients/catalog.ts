import { local } from "./actions";
import { providerPresets as claude } from "@/config/claudeProviderPresets";
import { claudeDesktopProviderPresets as claudeDesktop } from "@/config/claudeDesktopProviderPresets";
import { codexProviderPresets as codex } from "@/config/codexProviderPresets";
import { geminiProviderPresets as gemini } from "@/config/geminiProviderPresets";
import { grokBuildProviderPresets as grokBuild } from "@/config/grokBuildProviderPresets";
import { opencodeProviderPresets as opencode } from "@/config/opencodeProviderPresets";
import { openclawProviderPresets as openclaw } from "@/config/openclawProviderPresets";
import { hermesProviderPresets as hermes } from "@/config/hermesProviderPresets";
import { piProviderPresets as pi } from "@/config/piProviderPresets";
import { mcodeProviderPresets as mcode } from "@/config/mcodeProviderPresets";
import { kimiProviderPresets as kimi } from "@/config/kimiProviderPresets";
import { dshProviderPresets as dsh } from "@/config/dshProviderPresets";
import { ompProviderPresets as omp } from "@/config/ompProviderPresets";
import { copilotProviderPresets as copilot } from "@/config/copilotProviderPresets";
import { workbuddyProviderPresets as workbuddy } from "@/config/workbuddyProviderPresets";
import { codebuddyProviderPresets as codebuddy } from "@/config/codebuddyProviderPresets";
import { zcodeProviderPresets as zcode } from "@/config/zcodeProviderPresets";
import { universalProviderPresets as universal } from "@/config/universalProviderPresets";
import type { AppId } from "@/lib/api";

type Preset = {
  name: string;
  providerKey?: string;
  websiteUrl?: string;
  apiKeyUrl?: string;
  settingsConfig?: unknown;
  auth?: unknown;
  config?: unknown;
  hidden?: boolean;
  icon?: string;
};
const catalog: Record<AppId, readonly Preset[]> = {
  claude,
  "claude-desktop": claudeDesktop,
  codex,
  gemini,
  grokbuild: grokBuild,
  opencode,
  openclaw,
  hermes,
  pi,
  mcode,
  kimi,
  dsh,
  omp,
  copilot,
  workbuddy,
  codebuddy,
  zcode,
  agy: universal,
};
export function presets(app: AppId) {
  return catalog[app].filter((p) => !p.hidden);
}
export function configuration(item: Preset) {
  const config =
    item.settingsConfig ?? (item.auth ? { auth: item.auth, config: item.config } : (item.config ?? item));
  return JSON.stringify(config, null, 2);
}
export function fillSecret(raw: string, value: string) {
  if (!value) return JSON.parse(raw);
  let count = 0;
  const data = JSON.parse(raw, (key, v) => {
    if (
      /^(api_?key|OPENAI_API_KEY|ANTHROPIC_(AUTH_TOKEN|API_KEY)|GEMINI_API_KEY|GOOGLE_API_KEY)$/i.test(key) &&
      typeof v === "string"
    ) {
      count++;
      return value;
    }
    return v;
  });
  if (!count) throw Error(local("此配置没有通用密钥字段，请在编辑器中填写。", "This format has no standard key field. Enter the key in the editor."));
  return data;
}
