import { namedProvider, providerLinks, partner } from "./providerLinks";
import type { ProviderCategory, OpenCodeProviderConfig } from "../types";
import { apiKeyTemplate, baseUrlField } from "./presetFields";
import type { PresetTheme, TemplateValueConfig } from "./claudeProviderPresets";
import type { PresetFamilyFields } from "./presetFamilies";

export interface OpenCodeProviderPreset extends PresetFamilyFields {
  name: string;
  nameKey?: string; // i18n key for localized display name
  websiteUrl: string;
  apiKeyUrl?: string;
  settingsConfig: OpenCodeProviderConfig;
  isOfficial?: boolean;
  isPartner?: boolean;
  primePartner?: boolean; // 旧版的置顶合作伙伴标记；v7 起界面不再读取，新预设不写
  partnerPromotionKey?: string;
  category?: ProviderCategory;
  templateValues?: Record<string, TemplateValueConfig>;
  theme?: PresetTheme;
  icon?: string;
  iconColor?: string;
  isCustomTemplate?: boolean;
}

export const opencodeNpmPackages = [
  { value: "@ai-sdk/openai", label: "OpenAI Responses" },
  { value: "@ai-sdk/openai-compatible", label: "OpenAI Compatible" },
  { value: "@ai-sdk/anthropic", label: "Anthropic" },
  { value: "@ai-sdk/amazon-bedrock", label: "Amazon Bedrock" },
  { value: "@ai-sdk/google", label: "Google (Gemini)" },
] as const;

export interface PresetModelVariant {
  id: string;
  name?: string;
  contextLimit?: number;
  outputLimit?: number;
  modalities?: { input: string[]; output: string[] };
  options?: Record<string, unknown>;
  variants?: Record<string, Record<string, unknown>>;
}

// MiniMax-M3.1-Flash 的思考不可关：禁用 OpenCode 自带的 none 档，
// 并把 effort 档位（low…max）直接传给接口。
const miniMaxM31Variants = () => ({
  none: { disabled: true },
  low: { reasoningEffort: "low" },
  medium: { reasoningEffort: "medium" },
  high: { reasoningEffort: "high" },
  xhigh: { reasoningEffort: "xhigh" },
  max: { reasoningEffort: "max" },
});

export const OPENCODE_PRESET_MODEL_VARIANTS: Record<
  string,
  PresetModelVariant[]
> = {
  "@ai-sdk/openai-compatible": [
    {
      id: "MiniMax-M3.1-Flash",
      name: "MiniMax M3.1 Flash",
      contextLimit: 1000000,
      outputLimit: 131072,
      modalities: { input: ["text", "image"], output: ["text"] },
      variants: miniMaxM31Variants(),
    },
    {
      id: "MiniMax-M3",
      name: "MiniMax M3",
      contextLimit: 1000000,
      outputLimit: 131072,
      modalities: { input: ["text", "image"], output: ["text"] },
    },
    {
      id: "glm-5.1",
      name: "GLM 5.1",
      contextLimit: 204800,
      outputLimit: 131072,
      modalities: { input: ["text"], output: ["text"] },
    },
    {
      id: "kimi-k2.6",
      name: "Kimi K2.6",
      contextLimit: 262144,
      outputLimit: 262144,
      modalities: { input: ["text", "image", "video"], output: ["text"] },
    },
    {
      id: "kimi-k3",
      name: "Kimi K3",
      contextLimit: 1048576,
      outputLimit: 131072,
      modalities: { input: ["text", "image", "video"], output: ["text"] },
    },
    {
      id: "step-3.5-flash-2603",
      name: "Step 3.5 Flash 2603",
      contextLimit: 262144,
    },
    {
      id: "step-3.5-flash",
      name: "Step 3.5 Flash",
      contextLimit: 262144,
    },
  ],
  "@ai-sdk/google": [
    {
      id: "gemini-2.5-flash-lite",
      name: "Gemini 2.5 Flash Lite",
      contextLimit: 1048576,
      outputLimit: 65536,
      modalities: {
        input: ["text", "image", "pdf", "video", "audio"],
        output: ["text"],
      },
      variants: {
        auto: {
          thinkingConfig: { includeThoughts: true, thinkingBudget: -1 },
        },
        "no-thinking": { thinkingConfig: { thinkingBudget: 0 } },
      },
    },
    {
      id: "gemini-3.8-flash",
      name: "Gemini 3.8 Flash",
      contextLimit: 1048576,
      outputLimit: 65536,
      modalities: { input: ["text", "image"], output: ["text"] },
      variants: {
        low: {
          thinkingConfig: { includeThoughts: true, thinkingLevel: "low" },
        },
        medium: {
          thinkingConfig: { includeThoughts: true, thinkingLevel: "medium" },
        },
        high: {
          thinkingConfig: { includeThoughts: true, thinkingLevel: "high" },
        },
      },
    },
    {
      id: "gemini-3.6-flash",
      name: "Gemini 3.6 Flash",
      contextLimit: 1048576,
      outputLimit: 65536,
      modalities: {
        input: ["text", "image", "pdf", "video", "audio"],
        output: ["text"],
      },
      variants: {
        minimal: {
          thinkingConfig: { includeThoughts: true, thinkingLevel: "minimal" },
        },
        low: {
          thinkingConfig: { includeThoughts: true, thinkingLevel: "low" },
        },
        medium: {
          thinkingConfig: { includeThoughts: true, thinkingLevel: "medium" },
        },
        high: {
          thinkingConfig: { includeThoughts: true, thinkingLevel: "high" },
        },
      },
    },
  ],
  "@ai-sdk/openai": [
    {
      id: "gpt-5.6-sol",
      name: "GPT-5.6 Sol",
      contextLimit: 272000,
      outputLimit: 128000,
      modalities: { input: ["text", "image"], output: ["text"] },
      variants: {
        low: {
          reasoningEffort: "low",
          reasoningSummary: "auto",
          textVerbosity: "medium",
        },
        medium: {
          reasoningEffort: "medium",
          reasoningSummary: "auto",
          textVerbosity: "medium",
        },
        high: {
          reasoningEffort: "high",
          reasoningSummary: "auto",
          textVerbosity: "medium",
        },
        xhigh: {
          reasoningEffort: "xhigh",
          reasoningSummary: "auto",
          textVerbosity: "medium",
        },
      },
    },
  ],
  "@ai-sdk/amazon-bedrock": [
    {
      id: "global.anthropic.claude-opus-5",
      name: "Claude Opus 5",
      contextLimit: 1000000,
      outputLimit: 128000,
      modalities: { input: ["text", "image", "pdf"], output: ["text"] },
    },
    {
      id: "global.anthropic.claude-sonnet-5",
      name: "Claude Sonnet 5",
      contextLimit: 1000000,
      outputLimit: 64000,
      modalities: { input: ["text", "image", "pdf"], output: ["text"] },
    },
    {
      id: "global.anthropic.claude-haiku-4-5-20251001-v1:0",
      name: "Claude Haiku 4.5",
      contextLimit: 200000,
      outputLimit: 64000,
      modalities: { input: ["text", "image", "pdf"], output: ["text"] },
    },
    {
      id: "us.amazon.nova-pro-v1:0",
      name: "Amazon Nova Pro",
      contextLimit: 300000,
      outputLimit: 5000,
      modalities: { input: ["text", "image"], output: ["text"] },
    },
    {
      id: "us.meta.llama4-maverick-17b-instruct-v1:0",
      name: "Meta Llama 4 Maverick",
      contextLimit: 131072,
      outputLimit: 131072,
      modalities: { input: ["text"], output: ["text"] },
    },
    {
      id: "us.deepseek.r1-v1:0",
      name: "DeepSeek R1",
      contextLimit: 131072,
      outputLimit: 131072,
      modalities: { input: ["text"], output: ["text"] },
    },
  ],
  "@ai-sdk/anthropic": [
    {
      id: "claude-sonnet-5-5",
      name: "Claude Sonnet 5.5",
      contextLimit: 1000000,
      outputLimit: 128000,
      modalities: { input: ["text", "image", "pdf"], output: ["text"] },
      variants: {
        low: { effort: "low" },
        medium: { effort: "medium" },
        high: { effort: "high" },
      },
    },
    {
      id: "claude-opus-5-5",
      name: "Claude Opus 5.5",
      contextLimit: 1000000,
      outputLimit: 128000,
      modalities: { input: ["text", "image", "pdf"], output: ["text"] },
      variants: {
        low: { effort: "low" },
        medium: { effort: "medium" },
        high: { effort: "high" },
        max: { effort: "max" },
      },
    },
    {
      id: "claude-haiku-5-5",
      name: "Claude Haiku 5.5",
      contextLimit: 1000000,
      outputLimit: 128000,
      modalities: { input: ["text", "image", "pdf"], output: ["text"] },
    },
    {
      id: "claude-opus-4-5-20251101",
      name: "Claude Opus 4.5",
      contextLimit: 200000,
      outputLimit: 64000,
      modalities: { input: ["text", "image", "pdf"], output: ["text"] },
      variants: {
        low: { thinking: { budgetTokens: 5000, type: "enabled" } },
        medium: { thinking: { budgetTokens: 13000, type: "enabled" } },
        high: { thinking: { budgetTokens: 18000, type: "enabled" } },
      },
    },
    {
      id: "claude-opus-5",
      name: "Claude Opus 5",
      contextLimit: 1000000,
      outputLimit: 128000,
      modalities: { input: ["text", "image", "pdf"], output: ["text"] },
      variants: {
        low: { effort: "low" },
        medium: { effort: "medium" },
        high: { effort: "high" },
        max: { effort: "max" },
      },
    },
    {
      id: "claude-haiku-4-5-20251001",
      name: "Claude Haiku 4.5",
      contextLimit: 200000,
      outputLimit: 64000,
      modalities: { input: ["text", "image", "pdf"], output: ["text"] },
    },
    {
      id: "gemini-claude-opus-4-5-thinking",
      name: "Antigravity - Claude Opus 4.5",
      contextLimit: 200000,
      outputLimit: 64000,
      modalities: { input: ["text", "image", "pdf"], output: ["text"] },
      variants: {
        low: { effort: "low" },
        medium: { effort: "medium" },
        high: { effort: "high" },
      },
    },
    {
      id: "gemini-claude-sonnet-4-5-thinking",
      name: "Antigravity - Claude Sonnet 4.5",
      contextLimit: 200000,
      outputLimit: 64000,
      modalities: { input: ["text", "image", "pdf"], output: ["text"] },
      variants: {
        low: { thinking: { budgetTokens: 5000, type: "enabled" } },
        medium: { thinking: { budgetTokens: 13000, type: "enabled" } },
        high: { thinking: { budgetTokens: 18000, type: "enabled" } },
      },
    },
  ],
};

function reasoningModel(
  name: string,
  context: number,
  output = context,
  input = ["text", "image"],
): OpenCodeProviderConfig["models"][string] {
  return {
    name,
    reasoning: true,
    limit: { context, output },
    modalities: { input, output: ["text"] },
  };
}

// Model lists that several presets share, each named after the first preset
// that uses it. Every call builds fresh objects, so presets never share state.
const kimiModels = (): OpenCodeProviderConfig["models"] => ({
  // 2026-11-03 盘点：K2 系列 2026-10-31 起对新用户停售、2026-12 月底
  // 退役；默认改 K 系旗舰 kimi-k3.1-pro（1M 上下文）
  "kimi-k3.1-pro": { name: "Kimi K3.1 Pro", reasoning: true },
  "kimi-k2.7-code": { name: "Kimi K2.7 Code", reasoning: true },
  "kimi-k3": { name: "Kimi K3", reasoning: true },
  "kimi-k2.7-code-highspeed": reasoningModel("Kimi K2.7 Code HighSpeed", 262144),
  "kimi-k2.6": reasoningModel("Kimi K2.6", 262144),
});

const kimiForCodingModels = (): OpenCodeProviderConfig["models"] => ({
  "kimi-for-coding": { name: "Kimi For Coding", reasoning: true },
});

const apiNebulaModels = (): OpenCodeProviderConfig["models"] => ({
  "gpt-6.1-sol": { name: "GPT-6.1 Sol", reasoning: true },
  "gpt-6-astra": reasoningModel("GPT-6 Astra", 272000, 128000),
});

const aiCodeMirrorModels = (): OpenCodeProviderConfig["models"] => ({
  "claude-sonnet-5-5": { name: "Claude Sonnet 5.5", reasoning: true },
  "claude-opus-5-5": { name: "Claude Opus 5.5", reasoning: true },
});

const stringAiModels = (): OpenCodeProviderConfig["models"] => ({
  "gpt-6-astra": { name: "GPT-6 Astra", reasoning: true },
  "gpt-6.1-sol": { name: "GPT-6.1 Sol", reasoning: true },
});

const fennoAiModels = (): OpenCodeProviderConfig["models"] => ({
  "gpt-6.1-sol": { name: "GPT-6.1 Sol", reasoning: true },
});

const runApiModels = (): OpenCodeProviderConfig["models"] => ({
  "claude-sonnet-5-5": reasoningModel("Claude Sonnet 5.5", 1000000, 128000),
  "claude-haiku-5-5": reasoningModel("Claude Haiku 5.5", 1000000, 128000),
  "claude-opus-5-5": reasoningModel("Claude Opus 5.5", 1000000, 128000),
  "claude-fable-5-1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
});

const openModelModels = (): OpenCodeProviderConfig["models"] => ({
  "claude-fable-5-1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
  "claude-opus-5-5": reasoningModel("Claude Opus 5.5", 1000000, 128000),
  "claude-sonnet-5-5": reasoningModel("Claude Sonnet 5.5", 1000000, 128000),
  "claude-haiku-5-5": reasoningModel("Claude Haiku 5.5", 1000000, 128000),
});

const grooRouteProModels = (): OpenCodeProviderConfig["models"] => ({
  "claude-opus-5-5": reasoningModel("Claude Opus 5.5", 1000000, 128000),
  "claude-sonnet-5-5": reasoningModel("Claude Sonnet 5.5", 1000000, 128000),
});

const claudeDashIdModels = (): OpenCodeProviderConfig["models"] => ({
  "claude-fable-5-1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
  "claude-opus-5-5": reasoningModel("Claude Opus 5.5", 1000000, 128000),
  "claude-sonnet-5-5": reasoningModel("Claude Sonnet 5.5", 1000000, 128000),
});

const api88Models = (): OpenCodeProviderConfig["models"] => ({
  "claude-opus-5-5": reasoningModel("Claude Opus 5.5", 1000000, 128000),
  "claude-sonnet-5-5": reasoningModel("Claude Sonnet 5.5", 1000000, 128000),
  "claude-haiku-5-5": reasoningModel("Claude Haiku 5.5", 1000000, 128000),
  "claude-fable-5-1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
});

const apikeyFunModels = (): OpenCodeProviderConfig["models"] => ({
  "claude-fable-5-1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
  "claude-opus-5-5": { name: "Claude Opus 5.5", reasoning: true },
  "claude-sonnet-5-5": { name: "Claude Sonnet 5.5", reasoning: true },
  "claude-haiku-5-5": { name: "Claude Haiku 5.5", reasoning: true },
});

const volcengineAgentPlanModels = (): OpenCodeProviderConfig["models"] => ({
  "ark-code-latest": {
    name: "Ark Code Latest",
  },
});

const sudoCodeUsModels = (): OpenCodeProviderConfig["models"] => ({
  "gpt-6.1-sol": reasoningModel("GPT-6.1 Sol", 272000, 128000),
  "gpt-6-sol": reasoningModel("GPT-6 Sol", 272000, 128000),
  "gpt-6-astra": reasoningModel("GPT-6 Astra", 272000, 128000),
});

const modelflareModels = (): OpenCodeProviderConfig["models"] => ({
  "gpt-6.1-sol": reasoningModel("GPT-6.1 Sol", 272000, 128000),
  "gpt-6-astra": reasoningModel("GPT-6 Astra", 272000, 128000),
});

const zhipuGlmModels = (): OpenCodeProviderConfig["models"] => ({
  "glm-5.3": { name: "GLM-5.3", reasoning: true },
  "glm-5.3-flash": reasoningModel("GLM-5.3-Flash", 1048576, 131072),
});

const tencentTokenPlanEnterpriseLiteModels =
  (): OpenCodeProviderConfig["models"] => ({
    auto: { name: "Auto" },
  });

const qwenAiPlatformModels = (): OpenCodeProviderConfig["models"] => ({
  "qwen3.8-max": reasoningModel("Qwen3.8 Max", 983616, 131072, ["text", "image", "video"]),
  "qwen3.8-flash": reasoningModel("Qwen3.8 Flash", 983616, 131072, ["text", "image", "video"]),
});

const qwenCloudModels = (): OpenCodeProviderConfig["models"] => ({
  "qwen3.8-max": reasoningModel("Qwen3.8 Max", 983616, 131072, ["text", "image", "video"]),
  "qwen3.8-flash": reasoningModel("Qwen3.8 Flash", 983616, 131072, ["text", "image", "video"]),
  "qwen3.7-max": { name: "Qwen3.7 Max", reasoning: true },
});

const stepFunModels = (): OpenCodeProviderConfig["models"] => ({
  "step-3.5-flash-2603": { name: "Step 3.5 Flash 2603", reasoning: true },
  "step-3.5-flash": { name: "Step 3.5 Flash", reasoning: true },
  "step-3.7-flash": reasoningModel("Step 3.7 Flash", 256000),
  "step-5-preview": reasoningModel("Step 5 Preview", 1000000, 64000),
});

const streamLakeModels = (): OpenCodeProviderConfig["models"] => ({
  "kat-coder-pro-v2.5": {
    name: "KAT-Coder Pro V2.5",
    limit: { context: 256000, output: 80000 },
  },
});

const miniMaxModels = (): OpenCodeProviderConfig["models"] => ({
  "MiniMax-M3.1-Flash": {
    name: "MiniMax M3.1 Flash",
    reasoning: true,
    limit: { context: 1000000, output: 131072 },
    modalities: { input: ["text", "image"], output: ["text"] },
    variants: miniMaxM31Variants(),
  },
  "MiniMax-M3": reasoningModel("MiniMax M3", 1000000, 131072),
});

function openCodeConfig(
  npm: string, name: string, baseURL: string, models: OpenCodeProviderConfig["models"],
): OpenCodeProviderConfig {
  return { npm, name, options: { baseURL, apiKey: "", setCacheKey: true }, models };
}


export const opencodeProviderPresets: OpenCodeProviderPreset[] = [
  {
    ...namedProvider("TokenPlus"),
    category: "aggregator",
    partnerPromotionKey: "tokenplus",
    icon: "tokenplus",
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "TokenPlus",
      options: { baseURL: "https://api.tokenplus.cn/v1", apiKey: "" },
      models: {
        "deepseek/deepseek-v4.1-flash-1017": {
          name: "DeepSeek V4.1 Flash 1017",
          reasoning: true,
        },
        "z-ai/glm-5.3-flash": { name: "GLM 5.3 Flash", reasoning: true },
        "moonshot-ai/kimi-k3.1-pro": { name: "Kimi K3.1 Pro", reasoning: true },
        "minimax/m3.1-flash": { name: "MiniMax M3.1 Flash", reasoning: true },
      },
    },
  },
  // ===== 赞助商预设：文件顺序与 README 赞助商表对齐（仅维护约定；应用内一律按显示名排序，不置顶）=====
  {
    name: "Kimi",
    family: "kimi",
    planKey: "payg",
    regionKey: "cn",
    primePartner: true,
    ...providerLinks["Kimi"],
    settingsConfig: openCodeConfig("@ai-sdk/openai-compatible", "Kimi", "https://api.moonshot.cn/v1", kimiModels()),
    category: "cn_official",
    partnerPromotionKey: "kimi",
    icon: "kimi",
    iconColor: "#6366F1",
    templateValues: {
      baseURL: baseUrlField("https://api.moonshot.cn/v1"),
      ...apiKeyTemplate("sk-..."),
    },
  },
  // API 开放平台海外/Global 变体：platform.kimi.ai + api.moonshot.ai 端点
  {
    name: "Kimi Global",
    family: "kimi",
    planKey: "payg",
    regionKey: "intl",
    ...providerLinks["Kimi Global"],
    settingsConfig: openCodeConfig("@ai-sdk/openai-compatible", "Kimi", "https://api.moonshot.ai/v1", kimiModels()),
    category: "cn_official",
    partnerPromotionKey: "kimi",
    icon: "kimi",
    iconColor: "#6366F1",
    templateValues: {
      baseURL: baseUrlField("https://api.moonshot.ai/v1"),
      ...apiKeyTemplate("sk-..."),
    },
  },
  {
    name: "Kimi For Coding",
    family: "kimi",
    planKey: "coding",
    regionKey: "cn",
    primePartner: true,
    ...providerLinks["Kimi For Coding"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "Kimi For Coding",
      "https://api.kimi.com/coding/v1",
      kimiForCodingModels(),
    ),
    category: "cn_official",
    icon: "kimi",
    iconColor: "#6366F1",
    templateValues: {
      baseURL: baseUrlField("https://api.kimi.com/coding/v1"),
      ...apiKeyTemplate("sk-..."),
    },
  },
  // 海外/Global 变体：kimi.ai/code + api.kimi.ai 端点，其余与国内版一致
  {
    name: "Kimi For Coding Global",
    family: "kimi",
    planKey: "coding",
    regionKey: "intl",
    ...providerLinks["Kimi For Coding Global"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "Kimi For Coding",
      "https://api.kimi.ai/coding/v1",
      kimiForCodingModels(),
    ),
    category: "cn_official",
    icon: "kimi",
    iconColor: "#6366F1",
    templateValues: {
      baseURL: baseUrlField("https://api.kimi.ai/coding/v1"),
      ...apiKeyTemplate("sk-..."),
    },
  },

  {
    ...namedProvider("PackyCode"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "PackyCode",
      "https://www.packyapi.ai/v1",
      {
        "claude-sonnet-5-5": reasoningModel("Claude Sonnet 5.5", 1000000, 128000),
        "claude-opus-5-5": reasoningModel("Claude Opus 5.5", 1000000, 128000),
        "claude-fable-5-1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
      },
    ),
    category: "third_party",
    ...partner("packycode"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("APINebula"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "APINebula",
      "https://apinebula.ai/v1",
      apiNebulaModels(),
    ),
    category: "third_party",
    ...partner("apinebula"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("AICodeMirror"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "AICodeMirror",
      "https://api.aicodemirror.ai/api/claudecode",
      aiCodeMirrorModels(),
    ),
    category: "third_party",
    ...partner("aicodemirror", "aicodemirror", "#000000"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("hao.ai"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "hao.ai",
      "https://api.hao.ai/anthropic/v1",
      {
        "anthropic/claude-opus-5-5": reasoningModel("Claude Opus 5.5", 1000000, 128000),
        "anthropic/claude-sonnet-5-5": reasoningModel("Claude Sonnet 5.5", 1000000, 128000),
      },
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    ...partner("haoai"),
  },
  {
    ...namedProvider("StringAI"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "StringAI",
      "https://www.string.ink/v1",
      stringAiModels(),
    ),
    category: "aggregator",
    ...partner("stringai"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("FennoAI"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "FennoAI",
      "https://api.fenno.ai/v1",
      fennoAiModels(),
    ),
    category: "aggregator",
    ...partner("fenno"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("RunAPI"),
    settingsConfig: openCodeConfig("@ai-sdk/anthropic", "RunAPI", "https://runapi.host", runApiModels()),
    category: "aggregator",
    ...partner("runapi"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("OpenModel"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "OpenModel",
      "https://api.openmodel.ai/v1",
      openModelModels(),
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    ...partner("openmodel"),
  },
  {
    ...namedProvider("GrooRoute Pro"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "GrooRoute Pro",
      "https://grooroute.pro/v1",
      grooRouteProModels(),
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    ...partner("grooroute"),
  },
  {
    ...namedProvider("BuyToken"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "BuyToken",
      "https://api.buytoken.work/v1",
      grooRouteProModels(),
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    ...partner("buytoken"),
  },
  {
    name: "TokenFactory",
    nameKey: "providerForm.presets.tokenfactory",
    ...providerLinks["TokenFactory"],
    // 官方 OpenCode 文档（docs.tokenfactory.cn/tools/opencode，2026-10-15
    // 核对）：openai-compatible + /v1
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "TokenFactory",
      "https://api.tokenfactory.cn/v1",
      {
        "glm-5.3": reasoningModel("GLM-5.3", 1048576, 128000, ["text"]),
        "kimi-k3": reasoningModel("Kimi K3", 1048576, 131072),
        "deepseek-v4.1-flash-1017": reasoningModel("DeepSeek V4.1 Flash 1017", 1000000, 384000),
        "deepseek-v4.1-flash": reasoningModel("DeepSeek V4.1 Flash", 1048576, 384000),
        "glm-5.3-flash": reasoningModel("GLM-5.3-Flash", 1048576, 128000),
        "qwen3.8-flash": reasoningModel("Qwen3.8 Flash", 1000000, 128000),
      },
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    icon: "tokenfactory",
  },
  {
    // FluxA AgentMarket 以合作价转售的百度智能云 TokenPlan：产品页写明
    // "purchase it through AgentMarket, then use Baidu AI Cloud's endpoint and
    // API key directly"，端点取其所链的百度国际站 Token Plan Enterprise 文档
    // （2026-09-16 版）team 专属基址 —— 与国内个人版 qianfan.baidubce.com/
    // .../personal 是两套部署，勿合并。阵容与窗口按 FluxA 产品页模型表
    // （glm-5.2 500k ≠ 国内版千帆平台 1M，国际 team 部署口径，勿按国内预设
    // "修正"）；标注 Coming soon 的 deepseek-v4-pro-0813 / glm-5.3 不收。
    // Kimi K2.6 是定稿赞助文案点名的模型，FluxA 产品页模型表与百度国际站
    // team 文档都没列它：id / 窗口取 FluxA baidu-ai-cloud 模型目录（categories
    // 只有 text）与国内 Token Plan 预设（262144）双重印证，非臆造。
    // 不开 setCacheKey：与仓库内其余 Token Plan 预设（腾讯/百度）保持一致
    ...namedProvider("FluxA Token Plan"),
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "FluxA Token Plan",
      options: {
        baseURL: "https://api.baiduqianfan.ai/v2/tokenplan/team",
        apiKey: "",
      },
      models: {
        "deepseek-v4-flash-0731": {
          name: "DeepSeek V4 Flash 0731",
          reasoning: true,
        },
        "deepseek-v4-flash": { name: "DeepSeek V4 Flash", reasoning: true },
        "deepseek-v3.2": { name: "DeepSeek V3.2" },
        "glm-5.2": { name: "GLM-5.2", reasoning: true },
        "glm-5.1": { name: "GLM-5.1", reasoning: true },
        "glm-5": { name: "GLM-5", reasoning: true },
        "kimi-k2.6": { name: "Kimi K2.6", reasoning: true },
      },
    },
    category: "aggregator",
    ...partner("fluxa"),
    templateValues: apiKeyTemplate(),
  },
  {
    name: "SudoCode.chat",
    family: "sudocode",
    ...providerLinks["SudoCode.chat"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai",
      "SudoCode.chat",
      "https://api.sudocode.chat/v1",
      {
        "gpt-6.1-sol": reasoningModel("GPT-6.1 Sol", 272000, 128000),
        "gpt-6-sol": reasoningModel("GPT-6 Sol", 272000, 128000),
        "gpt-6-luna": reasoningModel("GPT-6 Luna", 272000, 128000),
        "gpt-6-astra": reasoningModel("GPT-6 Astra", 272000, 128000),
      },
    ),
    category: "third_party",
    ...partner("sudocode"),
    templateValues: apiKeyTemplate(),
  },
  {
    name: "SudoCode.us",
    family: "sudocode",
    ...providerLinks["SudoCode.us"],
    settingsConfig: openCodeConfig("@ai-sdk/openai", "SudoCode.us", "https://sudocode.us/v1", sudoCodeUsModels()),
    category: "third_party",
    isPartner: true,
    icon: "sudocode-us",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("AIGoCode"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "AIGoCode",
      "https://api.aigocode.dev",
      {
        "claude-fable-5-1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
        "claude-sonnet-5-5": { name: "Claude Sonnet 5.5", reasoning: true },
        "claude-opus-5-5": { name: "Claude Opus 5.5", reasoning: true },
      },
    ),
    category: "third_party",
    ...partner("aigocode", "aigocode", "#5B7FFF"),
    templateValues: apiKeyTemplate(),
  },
  {
    name: "Qiniu",
    nameKey: "providerForm.presets.qiniu",
    ...providerLinks["Qiniu"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "Qiniu",
      "https://api.qnaigc.com/v1",
      {
        "gpt-6-astra": reasoningModel("GPT-6 Astra", 272000, 128000),
        "moonshotai/kimi-k3": reasoningModel("Kimi K3", 1048576, 131072),
        "z-ai/glm-5.3": reasoningModel("GLM-5.3", 1048576, 131072, ["text"]),
        "z-ai/glm-5.3-flash": reasoningModel("GLM-5.3-Flash", 1048576, 131072),
      },
    ),
    category: "aggregator",
    ...partner("qiniu"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("AICoding"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "AICoding",
      "https://api.aicoding.inc",
      aiCodeMirrorModels(),
    ),
    category: "third_party",
    ...partner("aicoding", "aicoding", "#000000"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("SubRouter"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "SubRouter",
      "https://subrouter.ai/v1",
      apiNebulaModels(),
    ),
    category: "aggregator",
    ...partner("subrouter"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("OspreyAI"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "OspreyAI",
      "https://open.ospreyai.cn/v1",
      claudeDashIdModels(),
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    ...partner("ospreyai"),
  },
  {
    name: "Shengsuanyun",
    nameKey: "providerForm.presets.shengsuanyun",
    ...providerLinks["Shengsuanyun"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "Shengsuanyun",
      "https://router.shengsuanyun.com/api/v1",
      {
        "anthropic/claude-sonnet-5.5": reasoningModel("Claude Sonnet 5.5", 1000000, 128000),
        "anthropic/claude-opus-5.5": reasoningModel("Claude Opus 5.5", 1000000, 128000),
        "anthropic/claude-fable-5.1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
      },
    ),
    category: "aggregator",
    ...partner("shengsuanyun"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("88API"),
    settingsConfig: openCodeConfig("@ai-sdk/anthropic", "88API", "https://api.88api.ai/v1", api88Models()),
    category: "aggregator",
    ...partner("88api"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("APIKEY.FUN"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "APIKEY.FUN",
      "https://api.apikey.fan/v1",
      apikeyFunModels(),
    ),
    category: "third_party",
    ...partner("apikeyfun"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("9527CODE"),
    settingsConfig: openCodeConfig("@ai-sdk/anthropic", "9527CODE", "https://9527.codes/v1", runApiModels()),
    category: "aggregator",
    ...partner("9527code"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("Code0"),
    settingsConfig: openCodeConfig("@ai-sdk/openai-compatible", "Code0", "https://code0.ai/v1", apiNebulaModels()),
    category: "aggregator",
    icon: "code0",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("TeamoRouter"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "TeamoRouter",
      "https://api.teamorouter.com/v1",
      {
        "gpt-6.1-sol": { name: "GPT-6.1 Sol", reasoning: true },
        "gpt-6-astra": reasoningModel("GPT-6 Astra", 272000, 128000),
        "gpt-5.6-sol": { name: "GPT-5.6 Sol", reasoning: true },
      },
    ),
    category: "aggregator",
    ...partner("teamorouter"),
    templateValues: apiKeyTemplate(),
  },
  {
    name: "TeamoRouter Claude",
    ...providerLinks["TeamoRouter"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "TeamoRouter Claude",
      "https://api.teamorouter.com/v1",
      {
        "claude-opus-5-5": reasoningModel("Claude Opus 5.5", 1000000, 128000),
        "claude-sonnet-5-5": reasoningModel("Claude Sonnet 5.5", 1000000, 128000),
        "claude-fable-5-1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
      },
    ),
    category: "aggregator",
    ...partner("teamorouter"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("PPIO"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "PPIO",
      "https://api.ppio.com/openai/v1",
      {
        "deepseek/deepseek-v4.1-flash": {
          name: "DeepSeek V4.1 Flash",
          reasoning: true,
        },
        "moonshotai/kimi-k3.1-pro": reasoningModel("Kimi K3.1 Pro", 1048576, 131072),
        "zai-org/glm-5.3": reasoningModel("GLM-5.3", 1000000, 128000, ["text"]),
      },
    ),
    category: "aggregator",
    ...partner("ppio", "ppio", "#2874FF"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("ClaudeCN"),
    settingsConfig: openCodeConfig("@ai-sdk/anthropic", "ClaudeCN", "https://claudecn.top", runApiModels()),
    category: "third_party",
    ...partner("claudecn"),
    templateValues: apiKeyTemplate(),
  },
  {
    name: "火山 Agent Plan",
    family: "volcengine",
    planKey: "agentPlan",
    ...providerLinks["火山 Agent Plan"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "火山 Agent Plan",
      "https://ark.cn-beijing.volces.com/api/plan/v3",
      volcengineAgentPlanModels(),
    ),
    category: "cn_official",
    ...partner("volcengine_agentplan", "huoshan", "#3370FF"),
    templateValues: apiKeyTemplate(),
  },
  {
    name: "火山 Coding Plan",
    family: "volcengine",
    planKey: "codingPlan",
    ...providerLinks["火山 Coding Plan"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "火山 Coding Plan",
      "https://ark.cn-beijing.volces.com/api/coding/v3",
      volcengineAgentPlanModels(),
    ),
    category: "cn_official",
    ...partner("volcengine_codingplan", "huoshan", "#3370FF"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("BytePlus"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "BytePlus",
      "https://ark.ap-southeast.bytepluses.com/api/coding/v3",
      volcengineAgentPlanModels(),
    ),
    category: "cn_official",
    ...partner("byteplus", "byteplus", "#3370FF"),
    templateValues: apiKeyTemplate(),
  },
  {
    name: "Volcengine Doubao",
    family: "volcengine",
    planKey: "payg",
    nameKey: "providerForm.presets.doubaoseed",
    ...providerLinks["Volcengine Doubao"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "Volcengine Doubao",
      "https://ark.cn-beijing.volces.com/api/v3",
      {
        "doubao-seed-2-1-pro-260915": {
          name: "Doubao Seed 2.1 Pro",
          reasoning: true,
        },
      },
    ),
    category: "cn_official",
    ...partner("doubaoseed", "doubao", "#3370FF"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("A6API"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "A6API",
      "https://api.a6api.vip/v1",
      apiNebulaModels(),
    ),
    category: "aggregator",
    ...partner("a6api"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("CCSub"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "CCSub",
      "https://www.ccsub.net/v1",
      {
        "gpt-6.1-sol": {
          name: "GPT-6.1 Sol",
          reasoning: true,
          limit: { context: 272000, output: 128000 },
        },
        "gpt-6-astra": {
          name: "GPT-6 Astra",
          reasoning: true,
          limit: { context: 272000, output: 128000 },
        },
      },
    ),
    category: "aggregator",
    isPartner: true,
    icon: "ccsub",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("SSSAiCode"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "SSSAiCode",
      "https://node-hk.sssaicodeapi.com/api/v1",
      aiCodeMirrorModels(),
    ),
    category: "third_party",
    ...partner("sssaicode", "sssaicode", "#000000"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("SoleAPI"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "SoleAPI",
      "https://soleapi.com/v1",
      {
        "claude-opus-5-5": { name: "Claude Opus 5.5", reasoning: true },
        "claude-sonnet-5-5": { name: "Claude Sonnet 5.5", reasoning: true },
        "claude-haiku-5-5": { name: "Claude Haiku 5.5", reasoning: true },
      },
    ),
    category: "aggregator",
    ...partner("soleapi"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("Micu"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "Micu",
      "https://www.micuapi.ai/v1",
      {
        "claude-fable-5-1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
        "claude-opus-5-5": { name: "Claude Opus 5.5", reasoning: true },
        "claude-sonnet-5-5": { name: "Claude Sonnet 5.5", reasoning: true },
      },
    ),
    category: "third_party",
    ...partner("micu", "micu", "#000000"),
    templateValues: apiKeyTemplate(),
  },
  {
    // OpenAI 平台 API Key 直连 Responses（按量计费）
    ...namedProvider("OpenAI API"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai",
      "OpenAI API",
      "https://api.openai.com/v1",
      {
        "gpt-6.1-sol": { name: "GPT-6.1 Sol", reasoning: true },
        "gpt-6-luna": { name: "GPT-6 Luna", reasoning: true },
      },
    ),
    category: "cn_official",
    icon: "openai",
    iconColor: "#00A67E",
    templateValues: apiKeyTemplate("sk-..."),
  },
  {
    ...namedProvider("RightCode"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai",
      "RightCode",
      "https://www.rightapi.ai/codex/v1",
      fennoAiModels(),
    ),
    category: "third_party",
    ...partner("rightcode", "rc", "#E96B2C"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("Cubence"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "Cubence",
      "https://api.cubence.com/v1",
      aiCodeMirrorModels(),
    ),
    category: "third_party",
    ...partner("cubence", "cubence", "#000000"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("CrazyRouter"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "CrazyRouter",
      "https://cn.crazyrouter.com",
      {
        "claude-sonnet-5-5": { name: "Claude Sonnet 5.5", reasoning: true },
        "claude-opus-5-5": { name: "Claude Opus 5.5", reasoning: true },
        "claude-fable-5-1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
      },
    ),
    category: "third_party",
    ...partner("crazyrouter", "crazyrouter", "#000000"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("DMXAPI"),
    settingsConfig: openCodeConfig("@ai-sdk/anthropic", "DMXAPI", "https://www.dmxapi.cn/v1", aiCodeMirrorModels()),
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "dmxapi",
    templateValues: apiKeyTemplate(),
    icon: "dmxapi",
  },
  {
    ...namedProvider("XycAi"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "XycAi",
      "https://apicdn.xycai.us/v1",
      apiNebulaModels(),
    ),
    category: "aggregator",
    ...partner("xycai"),
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("Modelflare"),
    // 官方 OpenCode 文档（docs.modelflare.dev/guides/clients/opencode，
    // 2026-10-15 核对）：openai-compatible + /v1、默认 gpt-5.6-sol
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "Modelflare",
      "https://modelflare.dev/v1",
      modelflareModels(),
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    ...partner("modelflare"),
  },
  {
    ...namedProvider("AllTokens"),
    // Sub2API 网关：Key 绑定单个分组，须用 GPT 分组的 Key；GPT 账号池原生走
    // Responses（分组与模型见 alltokens.cc/api/v1/model-plaza，2026-10-17 核对）
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai",
      "AllTokens",
      "https://alltokens.cc/v1",
      {
        "gpt-6.1-sol": reasoningModel("GPT-6.1 Sol", 272000, 128000),
        "gpt-6-astra": reasoningModel("GPT-6 Astra", 272000, 128000),
        "gpt-6-luna": reasoningModel("GPT-6 Luna", 272000, 128000),
      },
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    ...partner("alltokens"),
  },
  {
    name: "AllTokens SI",
    websiteUrl: "https://alltokens.si",
    // 站点关闭了个人注册（/api/status 的 register_enabled=false），只能企业注册
    apiKeyUrl: "https://alltokens.si/enterprise-register",
    // new-api 网关，目录见 alltokens.si/api/pricing（2026-10-19 核对）：GPT 分组
    // 只声明 Chat Completions，窗口按中转口径封顶 272K
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "AllTokens SI",
      "https://alltokens.si/v1",
      modelflareModels(),
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    ...partner("alltokens_si", "alltokens-si"),
  },
  {
    ...namedProvider("APIONE"),
    // 文档 apione.ai/docs/guides/codex.md：base_url=https://api.apione.ai/v1、wire_api=responses；
    // gpt-6.2-sol 见模型广场 apione.ai/zh/models（2026-11-28），/v1/models 要 Key，未用真 Key 验证
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai",
      "APIONE",
      "https://api.apione.ai/v1",
      {
        "gpt-6.2-sol": reasoningModel("GPT-6.2 Sol", 272000, 128000),
      },
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    ...partner("apione"),
  },
  {
    ...namedProvider("FastAIToken"),
    // Sub2API 网关：Key 绑定分组，GPT 要用 OpenAI 分组的 Key（docs.fastaitoken.com/docs/api-manual）；
    // 模型列表要登录才能看，模型 ID 取自官方文档示例 gpt-6.1-sol，未用真 Key 验证
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai",
      "FastAIToken",
      "https://www.fastaitoken.com/v1",
      {
        "gpt-6.1-sol": reasoningModel("GPT-6.1 Sol", 272000, 128000),
      },
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    ...partner("fastaitoken"),
  },
  // ===== 非赞助商预设：应用内展示按显示名排序，此处文件顺序不影响展示 =====
  {
    name: "Tu-zi",
    nameKey: "providerForm.presets.tuzi",
    ...providerLinks["Tu-zi"],
    settingsConfig: openCodeConfig("@ai-sdk/anthropic", "Tu-zi", "https://api.tu-zi.com/v1", apikeyFunModels()),
    category: "aggregator",
    icon: "tuzi",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("Amux"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "Amux",
      "https://api.amux.ai/v1",
      apiNebulaModels(),
    ),
    category: "aggregator",
    icon: "amux",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("AtlasCloud"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "AtlasCloud",
      "https://api.atlascloud.ai/v1",
      {
        "zai-org/glm-5.3": { name: "GLM 5.3", reasoning: true },
        "zai-org/glm-5.3-flash": { name: "GLM 5.3 Flash", reasoning: true },
        "moonshotai/kimi-k3": { name: "Kimi K3", reasoning: true },
      },
    ),
    category: "aggregator",
    icon: "atlascloud",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("Soshow"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "Soshow",
      "https://maas.so-show.com/v1",
      {
        "claude-sonnet-5": { name: "Claude Sonnet 5", reasoning: true },
        "claude-opus-5": { name: "Claude Opus 5", reasoning: true },
      },
    ),
    category: "aggregator",
    icon: "soshow",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("DeepSeek"),
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      options: {
        baseURL: "https://api.deepseek.com/v1",
        apiKey: "",
        setCacheKey: true,
      },
      models: {
        "deepseek-flash": reasoningModel("DeepSeek V4.1 Flash", 1000000, 384000),
      },
    },
    category: "cn_official",
    icon: "deepseek",
    iconColor: "#1E88E5",
    templateValues: apiKeyTemplate("sk-..."),
  },
  {
    name: "Zhipu GLM",
    family: "zhipu",
    regionKey: "cn",
    ...providerLinks["Zhipu GLM"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "Zhipu GLM",
      "https://open.bigmodel.cn/api/coding/paas/v4",
      zhipuGlmModels(),
    ),
    category: "cn_official",
    icon: "zhipu",
    iconColor: "#0F62FE",
    templateValues: {
      baseURL: baseUrlField("https://open.bigmodel.cn/api/coding/paas/v4"),
      ...apiKeyTemplate(),
    },
  },
  {
    name: "Zhipu GLM en",
    family: "zhipu",
    regionKey: "intl",
    ...providerLinks["Zhipu GLM en"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "Zhipu GLM en",
      "https://api.z.ai/api/coding/paas/v4",
      zhipuGlmModels(),
    ),
    category: "cn_official",
    icon: "zhipu",
    iconColor: "#0F62FE",
    templateValues: {
      baseURL: baseUrlField("https://api.z.ai/api/coding/paas/v4"),
      ...apiKeyTemplate(),
    },
  },
  {
    // 腾讯云 Token Plan 个人版（1823/130060，2026-08-21 版）：通用 + Hy 两
    // 系列共用同一端点与 API Key，模型合并两系列；Auto 智能路由的调用 ID
    // 是 tc-code-latest。端点 OpenAI 兼容（官方快速入门 1823/130119 未发
    // OpenCode 专属接入页，按工具无关的 /plan/v3 + 阵容照文档收录）。
    // kimi-k2.5 官方标注 2026-08-31 下线不收；minimax-m2.5 不在套餐文档
    // 表内、但 /plan/v3/models 收录且真 Key 实测可用（2026-08-31），照实收
    name: "Tencent Token Plan",
    family: "tencent",
    planKey: "tokenPlan",
    regionKey: "cn",
    ...providerLinks["Tencent Token Plan"],
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "Tencent Token Plan",
      options: {
        baseURL: "https://api.lkeap.cloud.tencent.com/plan/v3",
        apiKey: "",
      },
      models: {
        "tc-code-latest": { name: "Auto" },
        "deepseek-v4-flash-202605": {
          name: "DeepSeek V4 Flash",
          reasoning: true,
        },
        "minimax-m2.7": { name: "MiniMax M2.7", reasoning: true },
        "glm-5": { name: "GLM-5", reasoning: true },
        "glm-5.1": { name: "GLM-5.1", reasoning: true },
        "glm-5.2": { name: "GLM-5.2", reasoning: true },
        hy3: { name: "Hy3", reasoning: true },
        "hy3-preview": { name: "Hy3 Preview", reasoning: true },
      },
    },
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    templateValues: {
      baseURL: baseUrlField("https://api.lkeap.cloud.tencent.com/plan/v3"),
      ...apiKeyTemplate(),
    },
  },
  {
    // 国际站（新加坡地域）个人版（intl 1300/81315，2026-08-20 版）：Auto
    // 调用 ID 是 auto（≠国内个人版 tc-code-latest），阵容与国内不同（无
    // GLM-5/5.1/Hy3，多 GLM-5.2/MiniMax-M3）。端点用国际站文档钦定的
    // tencentcloudmaas.com 域；Key 按站独立不跨站通用
    name: "Tencent Token Plan (Intl)",
    family: "tencent",
    planKey: "tokenPlan",
    regionKey: "intl",
    ...providerLinks["Tencent Token Plan (Intl)"],
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "Tencent Token Plan (Intl)",
      options: {
        baseURL: "https://tokenhub-intl.tencentcloudmaas.com/plan/v3",
        apiKey: "",
      },
      models: {
        auto: { name: "Auto" },
        "glm-5.2": { name: "GLM-5.2", reasoning: true },
        "kimi-k2.6": { name: "Kimi K2.6", reasoning: true },
        "deepseek-v4-flash-202605": {
          name: "DeepSeek V4 Flash",
          reasoning: true,
        },
        "minimax-m3": { name: "MiniMax M3", reasoning: true },
      },
    },
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    templateValues: {
      baseURL: baseUrlField("https://tokenhub-intl.tencentcloudmaas.com/plan/v3"),
      ...apiKeyTemplate(),
    },
  },
  {
    // Token Plan 企业版专业套餐（1823/130659，2026-08-25 版，广州地域）：
    // kimi-k2.5 官方标注 2026-08-31 下线不收；minimax-m2.5 型号列表已除名
    // 但真 Key 实测仍可用（2026-08-31），照实收录
    name: "Tencent Token Plan Enterprise Pro",
    family: "tencent",
    planKey: "enterprisePro",
    regionKey: "cn",
    ...providerLinks["Tencent Token Plan Enterprise Pro"],
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "Tencent Token Plan Enterprise Pro",
      options: {
        baseURL: "https://tokenhub.tencentmaas.com/plan/v3",
        apiKey: "",
      },
      models: {
        auto: { name: "Auto" },
        "glm-5.3": { name: "GLM-5.3", reasoning: true },
        "glm-5.2": { name: "GLM-5.2", reasoning: true },
        "glm-5": { name: "GLM-5", reasoning: true },
        "glm-5.1": { name: "GLM-5.1", reasoning: true },
        "glm-5-turbo": { name: "GLM-5 Turbo", reasoning: true },
        "kimi-k2.7-code": { name: "Kimi K2.7 Code", reasoning: true },
        "kimi-k2.7-code-highspeed": {
          name: "Kimi K2.7 Code HighSpeed",
          reasoning: true,
        },
        "kimi-k2.6": { name: "Kimi K2.6", reasoning: true },
        "minimax-m3": { name: "MiniMax M3", reasoning: true },
        "deepseek-v4-flash": { name: "DeepSeek V4 Flash", reasoning: true },
        "deepseek-v4-flash-0731": {
          name: "DeepSeek V4 Flash 0731 GA",
          reasoning: true,
        },
        "deepseek-v4-flash-202605": {
          name: "DeepSeek V4 Flash Official",
          reasoning: true,
        },
      },
    },
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    templateValues: {
      baseURL: baseUrlField("https://tokenhub.tencentmaas.com/plan/v3"),
      ...apiKeyTemplate(),
    },
  },
  {
    // 国际站企业版专业套餐（intl 1300/81489，2026-08-26 版，新加坡地域）：
    // 阵容为广州地域子集（无 GLM-5/5.1/5-Turbo、Kimi-K2.6、MiniMax-M2.7）
    name: "Tencent Token Plan Enterprise Pro (Intl)",
    family: "tencent",
    planKey: "enterprisePro",
    regionKey: "intl",
    ...providerLinks["Tencent Token Plan Enterprise Pro (Intl)"],
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "Tencent Token Plan Enterprise Pro (Intl)",
      options: {
        baseURL: "https://tokenhub-intl.tencentcloudmaas.com/plan/v3",
        apiKey: "",
      },
      models: {
        auto: { name: "Auto" },
        "glm-5.3": { name: "GLM-5.3", reasoning: true },
        "glm-5.2": { name: "GLM-5.2", reasoning: true },
        "minimax-m3": { name: "MiniMax M3", reasoning: true },
        "kimi-k2.7-code": { name: "Kimi K2.7 Code", reasoning: true },
        "kimi-k2.7-code-highspeed": {
          name: "Kimi K2.7 Code HighSpeed",
          reasoning: true,
        },
        "deepseek-v4-flash": { name: "DeepSeek V4 Flash", reasoning: true },
        "deepseek-v4-flash-0731": {
          name: "DeepSeek V4 Flash 0731 GA",
          reasoning: true,
        },
        "deepseek-v4-flash-202605": {
          name: "DeepSeek V4 Flash Official",
          reasoning: true,
        },
      },
    },
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    templateValues: {
      baseURL: baseUrlField("https://tokenhub-intl.tencentcloudmaas.com/plan/v3"),
      ...apiKeyTemplate(),
    },
  },
  {
    // Token Plan 企业版轻享套餐（1823/131173，2026-08-28 版）：仅 Auto 模型
    name: "Tencent Token Plan Enterprise Lite",
    family: "tencent",
    planKey: "enterpriseLite",
    regionKey: "cn",
    ...providerLinks["Tencent Token Plan Enterprise Pro"],
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "Tencent Token Plan Enterprise Lite",
      options: {
        baseURL: "https://tokenhub.tencentmaas.com/plan/v3",
        apiKey: "",
      },
      models: tencentTokenPlanEnterpriseLiteModels(),
    },
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    templateValues: {
      baseURL: baseUrlField("https://tokenhub.tencentmaas.com/plan/v3"),
      ...apiKeyTemplate(),
    },
  },
  {
    // 国际站企业版轻享套餐（intl 1300/81490）：新加坡地域（资源调度范围
    // Global），仅 Auto 模型
    name: "Tencent Token Plan Enterprise Lite (Intl)",
    family: "tencent",
    planKey: "enterpriseLite",
    regionKey: "intl",
    ...providerLinks["Tencent Token Plan Enterprise Pro (Intl)"],
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "Tencent Token Plan Enterprise Lite (Intl)",
      options: {
        baseURL: "https://tokenhub-intl.tencentcloudmaas.com/plan/v3",
        apiKey: "",
      },
      models: tencentTokenPlanEnterpriseLiteModels(),
    },
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    templateValues: {
      baseURL: baseUrlField("https://tokenhub-intl.tencentcloudmaas.com/plan/v3"),
      ...apiKeyTemplate(),
    },
  },
  {
    // 千帆 Token Plan 个人版（2026-07-13 起替代 Coding Plan 发售）：官方
    // OpenCode 接入页确认 /v2/tokenplan/personal + @ai-sdk/openai-compatible；
    // 阵容=Token Plan 主文档 2026-08-14 版六模型（ernie-5.1 8/20 下线不收）
    ...namedProvider("Baidu Qianfan Token Plan"),
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "Baidu Qianfan Token Plan",
      options: {
        baseURL: "https://qianfan.baidubce.com/v2/tokenplan/personal",
        apiKey: "",
      },
      models: {
        "deepseek-v4-flash": { name: "DeepSeek V4 Flash", reasoning: true },
        "deepseek-v4-flash-0731": {
          name: "DeepSeek V4 Flash 0731",
          reasoning: true,
        },
        "glm-5.2": { name: "GLM-5.2", reasoning: true },
        "glm-5.1": { name: "GLM-5.1", reasoning: true },
        "kimi-k2.6": { name: "Kimi K2.6", reasoning: true },
      },
    },
    category: "cn_official",
    icon: "baidu",
    iconColor: "#2932E1",
    templateValues: {
      baseURL: baseUrlField("https://qianfan.baidubce.com/v2/tokenplan/personal"),
      ...apiKeyTemplate(),
    },
  },
  {
    name: "千问AI平台",
    family: "qianwen",
    planKey: "payg",
    ...providerLinks["千问AI平台"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "千问AI平台",
      "https://maas.qianwenaiapi.com/compatible-mode/v1",
      qwenAiPlatformModels(),
    ),
    category: "cn_official",
    icon: "qianwenai",
    iconColor: "#624AFF",
    templateValues: {
      baseURL: baseUrlField("https://maas.qianwenaiapi.com/compatible-mode/v1"),
      ...apiKeyTemplate("sk-..."),
    },
  },
  {
    name: "千问AI平台 Token Plan",
    family: "qianwen",
    planKey: "tokenPlan",
    ...providerLinks["千问AI平台 Token Plan"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "千问AI平台 Token Plan",
      "https://token-plan.maas.qianwenaiapi.com/apps/anthropic/v1",
      qwenAiPlatformModels(),
    ),
    category: "cn_official",
    icon: "qianwenai",
    iconColor: "#624AFF",
    templateValues: {
      baseURL: {
        label: "Base URL",
        placeholder:
          "https://token-plan.maas.qianwenaiapi.com/apps/anthropic/v1",
        defaultValue:
          "https://token-plan.maas.qianwenaiapi.com/apps/anthropic/v1",
        editorValue: "",
      },
      apiKey: {
        label: "API Key",
        placeholder: "sk-...",
        editorValue: "",
      },
    },
  },
  // ===== QwenCloud（DashScope 国际站）=====
  // 与上面国内条目是两套独立站点：域名、控制台、密钥互不通用。
  // 按量付费走 OpenAI 兼容层（/compatible-mode/v1）；Token Plan 官方给的是
  // Anthropic 协议地址，且比 Claude Code 的多一段 /v1（AI SDK anthropic 惯例）。
  {
    name: "QwenCloud",
    family: "qwencloud",
    planKey: "payg",
    ...providerLinks["QwenCloud"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "QwenCloud",
      "https://ap-southeast-1.maas.qwencloudapi.com/compatible-mode/v1",
      qwenCloudModels(),
    ),
    category: "cn_official",
    icon: "qwencloud",
    iconColor: "#6336E7",
    templateValues: {
      baseURL: {
        label: "Base URL",
        placeholder:
          "https://ap-southeast-1.maas.qwencloudapi.com/compatible-mode/v1",
        defaultValue:
          "https://ap-southeast-1.maas.qwencloudapi.com/compatible-mode/v1",
        editorValue: "",
      },
      apiKey: {
        label: "API Key",
        placeholder: "sk-...",
        editorValue: "",
      },
    },
  },
  {
    name: "QwenCloud For Coding",
    family: "qwencloud",
    planKey: "coding",
    ...providerLinks["QwenCloud For Coding"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "QwenCloud For Coding",
      "https://coding-intl.dashscope.aliyuncs.com/apps/anthropic/v1",
      {
        "qwen3.7-plus": { name: "Qwen3.7 Plus", reasoning: true },
        "qwen3.6-plus": { name: "Qwen3.6 Plus", reasoning: true },
        "qwen3-coder-plus": { name: "Qwen3 Coder Plus" },
      },
    ),
    category: "cn_official",
    icon: "qwencloud",
    iconColor: "#6336E7",
    templateValues: {
      baseURL: {
        label: "Base URL",
        placeholder:
          "https://coding-intl.dashscope.aliyuncs.com/apps/anthropic/v1",
        defaultValue:
          "https://coding-intl.dashscope.aliyuncs.com/apps/anthropic/v1",
        editorValue: "",
      },
      apiKey: {
        label: "API Key",
        placeholder: "sk-...",
        editorValue: "",
      },
    },
  },
  {
    name: "QwenCloud Token Plan",
    family: "qwencloud",
    planKey: "tokenPlan",
    ...providerLinks["QwenCloud Token Plan"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "QwenCloud Token Plan",
      "https://token-plan.maas.qwencloudapi.com/apps/anthropic/v1",
      qwenCloudModels(),
    ),
    category: "cn_official",
    icon: "qwencloud",
    iconColor: "#6336E7",
    templateValues: {
      baseURL: {
        label: "Base URL",
        placeholder:
          "https://token-plan.maas.qwencloudapi.com/apps/anthropic/v1",
        defaultValue:
          "https://token-plan.maas.qwencloudapi.com/apps/anthropic/v1",
        editorValue: "",
      },
      apiKey: {
        label: "API Key",
        placeholder: "sk-...",
        editorValue: "",
      },
    },
  },
  {
    name: "StepFun",
    family: "stepfun",
    regionKey: "cn",
    ...providerLinks["StepFun"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "StepFun",
      "https://api.stepfun.com/step_plan/v1",
      stepFunModels(),
    ),
    category: "cn_official",
    icon: "stepfun",
    iconColor: "#16D6D2",
    templateValues: {
      baseURL: baseUrlField("https://api.stepfun.com/step_plan/v1"),
      ...apiKeyTemplate("step-..."),
    },
  },
  {
    name: "StepFun en",
    family: "stepfun",
    regionKey: "intl",
    ...providerLinks["StepFun en"],
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "StepFun en",
      options: {
        baseURL: "https://api.stepfun.ai/step_plan/v1",
        apiKey: "",
      },
      models: stepFunModels(),
    },
    category: "cn_official",
    icon: "stepfun",
    iconColor: "#16D6D2",
    templateValues: {
      baseURL: baseUrlField("https://api.stepfun.ai/step_plan/v1"),
      ...apiKeyTemplate("step-..."),
    },
  },
  {
    name: "StepFun Step Plan",
    websiteUrl: "https://platform.stepfun.com/docs/zh/step-plan/overview",
    apiKeyUrl: "https://platform.stepfun.com/interface-key",
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "StepFun Step Plan",
      "https://api.stepfun.com/step_plan/v1",
      {
        "step-3.5-flash": { name: "Step 3.5 Flash", reasoning: true },
        "step-3.7-flash": reasoningModel("Step 3.7 Flash", 256000),
        "step-5-preview": reasoningModel("Step 5 Preview", 1000000, 64000),
      },
    ),
    category: "cn_official",
    icon: "stepfun",
    iconColor: "#005AFF",
    templateValues: apiKeyTemplate("step-..."),
  },
  {
    ...namedProvider("ModelScope"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "ModelScope",
      "https://api-inference.modelscope.cn/v1",
      {
        "ZhipuAI/GLM-5.2": { name: "GLM-5.2", reasoning: true },
      },
    ),
    category: "aggregator",
    icon: "modelscope",
    iconColor: "#624AFF",
    templateValues: {
      baseURL: baseUrlField("https://api-inference.modelscope.cn/v1"),
      ...apiKeyTemplate(),
    },
  },
  {
    name: "StreamLake",
    family: "streamlake",
    regionKey: "cn",
    ...providerLinks["StreamLake"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "StreamLake",
      "https://wanqing.streamlakeapi.com/api/gateway/v1/endpoints",
      streamLakeModels(),
    ),
    category: "cn_official",
    templateValues: apiKeyTemplate(),
    icon: "streamlake",
  },
  {
    name: "StreamLake en",
    family: "streamlake",
    regionKey: "intl",
    ...providerLinks["StreamLake en"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "StreamLake en",
      "https://vanchin.streamlake.ai/api/gateway/v1/endpoints",
      streamLakeModels(),
    ),
    category: "cn_official",
    templateValues: apiKeyTemplate(),
    icon: "streamlake",
  },
  {
    ...namedProvider("Longcat"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "Longcat",
      "https://api.longcat.chat/openai/v1",
      {
        "LongCat-2.0": {
          name: "LongCat 2.0",
          options: { thinking: { type: "disabled" } },
        },
      },
    ),
    category: "cn_official",
    icon: "longcat",
    iconColor: "#29E154",
    templateValues: {
      baseURL: baseUrlField("https://api.longcat.chat/openai/v1"),
      ...apiKeyTemplate(),
    },
  },
  {
    ...namedProvider("TeleAI"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "TeleAI",
      "https://api-maas.teleai.com.cn/v1",
      {
        "Xing4.1-Preview": {
          name: "Xing4.1-Preview",
          limit: { context: 1024000, output: 128000 },
        },
      },
    ),
    category: "cn_official",
    icon: "teleai",
    templateValues: {
      baseURL: baseUrlField("https://api-maas.teleai.com.cn/v1"),
      ...apiKeyTemplate(),
    },
  },
  {
    name: "MiniMax",
    family: "minimax",
    regionKey: "cn",
    ...providerLinks["MiniMax"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "MiniMax",
      "https://api.minimax.cn/v1",
      miniMaxModels(),
    ),
    category: "cn_official",
    theme: {
      backgroundColor: "#f64551",
      textColor: "#FFFFFF",
    },
    icon: "minimax",
    iconColor: "#FF6B6B",
    templateValues: apiKeyTemplate(),
  },
  {
    name: "MiniMax en",
    family: "minimax",
    regionKey: "intl",
    ...providerLinks["MiniMax en"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "MiniMax en",
      "https://api.minimax.io/v1",
      miniMaxModels(),
    ),
    category: "cn_official",
    theme: {
      backgroundColor: "#f64551",
      textColor: "#FFFFFF",
    },
    icon: "minimax",
    iconColor: "#FF6B6B",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("BaiLing"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "BaiLing",
      "https://api.ant-ling.com/v1",
      {
        "Ling-2.6-1T": { name: "Ling 2.6-1T" },
      },
    ),
    category: "cn_official",
    templateValues: apiKeyTemplate(),
    icon: "bailing",
  },
  {
    name: "Xiaomi MiMo",
    family: "xiaomi-mimo",
    planKey: "payg",
    ...providerLinks["Xiaomi MiMo"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "Xiaomi MiMo",
      "https://api.xiaomimimo.com/v1",
      {
        "mimo-v2.6-pro": reasoningModel("MiMo V2.6 Pro", 1048576, 131072),
        "mimo-v2.6-flash": reasoningModel("MiMo V2.6 Flash", 1048576, 131072),
        "mimo-v2.6-pro-ultraspeed": reasoningModel("MiMo V2.6 Pro UltraSpeed", 1048576, 131072),
      },
    ),
    category: "cn_official",
    icon: "xiaomimimo",
    iconColor: "#000000",
    templateValues: apiKeyTemplate(),
  },
  {
    name: "Xiaomi MiMo Token Plan (China)",
    family: "xiaomi-mimo",
    planKey: "tokenPlan",
    ...providerLinks["Xiaomi MiMo Token Plan (China)"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "Xiaomi MiMo Token Plan (China)",
      "https://token-plan-cn.xiaomimimo.com/v1",
      {
        "mimo-v2.6-pro": reasoningModel("MiMo V2.6 Pro", 1048576, 131072),
        "mimo-v2.6-flash": reasoningModel("MiMo V2.6 Flash", 1048576, 131072),
      },
    ),
    category: "cn_official",
    icon: "xiaomimimo",
    iconColor: "#000000",
    templateValues: {
      apiKey: {
        label: "Token Plan API Key",
        placeholder: "tp-...",
        editorValue: "",
      },
    },
  },

  {
    ...namedProvider("OpenCode Go"),
    partnerPromotionKey: "opencode_go",
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "OpenCode Go",
      "https://opencode.ai/zen/go/v1",
      {
        "glm-5.3": { name: "GLM 5.3", reasoning: true },
        "glm-5.3-flash": { name: "GLM 5.3 Flash", reasoning: true },
        "kimi-k3.1-pro": { name: "Kimi K3.1 Pro", reasoning: true },
        // OpenCode Go 的 DeepSeek V4.1 Flash 只收 low / high / max（models.dev
        // opencode-go 的 reasoning_options）；OpenCode 给 openai-compatible 默认生成
        // low / medium / high，故禁用 medium、补上 max
        "deepseek-v4.1-flash": {
          name: "DeepSeek V4.1 Flash",
          reasoning: true,
          variants: {
            low: { reasoningEffort: "low" },
            medium: { disabled: true },
            high: { reasoningEffort: "high" },
            max: { reasoningEffort: "max" },
          },
        },
        "mimo-v2.6-pro": { name: "MiMo V2.6 Pro", reasoning: true },
      },
    ),
    category: "third_party",
    icon: "opencode",
    iconColor: "#211E1E",
    templateValues: apiKeyTemplate(),
  },
  {
    name: "SiliconFlow",
    family: "siliconflow",
    regionKey: "cn",
    ...providerLinks["SiliconFlow"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "SiliconFlow",
      "https://api.siliconflow.cn/v1",
      {
        "deepseek-ai/DeepSeek-V4-Flash": {
          name: "DeepSeek V4 Flash",
          reasoning: true,
          limit: { context: 1048576, output: 384000 },
        },
      },
    ),
    category: "aggregator",
    ...partner("siliconflow", "siliconflow", "#6E29F6"),
    templateValues: apiKeyTemplate("sk-..."),
  },
  {
    name: "SiliconFlow en",
    family: "siliconflow",
    regionKey: "intl",
    ...providerLinks["SiliconFlow en"],
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "SiliconFlow en",
      "https://api.siliconflow.com/v1",
      {
        "moonshotai/Kimi-K3": reasoningModel("Kimi K3", 1048576, 131072),
        "zai-org/GLM-5.3": reasoningModel("GLM-5.3", 1000000, 128000, ["text"]),
        "zai-org/GLM-5.3-Flash": reasoningModel("GLM-5.3 Flash", 1000000, 128000),
        "MiniMaxAI/MiniMax-M3": reasoningModel("MiniMax M3", 1048576, 131072),
        "deepseek-ai/DeepSeek-V4.1-Flash": reasoningModel("DeepSeek V4.1 Flash", 1048576, 384000),
      },
    ),
    category: "aggregator",
    ...partner("siliconflow", "siliconflow", "#000000"),
    templateValues: apiKeyTemplate("sk-..."),
  },
  {
    ...namedProvider("AiHubMix"),
    settingsConfig: openCodeConfig("@ai-sdk/anthropic", "AiHubMix", "https://aihubmix.com/v1", runApiModels()),
    category: "aggregator",
    icon: "aihubmix",
    iconColor: "#006FFB",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("CherryIN"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "CherryIN",
      "https://open.cherryin.net/v1",
      {
        "anthropic/claude-sonnet-5.5": {
          name: "Claude Sonnet 5.5",
          reasoning: true,
        },
        "anthropic/claude-opus-5.5": {
          name: "Claude Opus 5.5",
          reasoning: true,
        },
        "anthropic/claude-fable-5.1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
      },
    ),
    category: "aggregator",
    icon: "cherryin",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("OpenRouter"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "OpenRouter",
      "https://openrouter.ai/api/v1",
      {
        "anthropic/claude-sonnet-5.5": reasoningModel("Claude Sonnet 5.5", 1000000, 128000),
        "anthropic/claude-haiku-5.5": reasoningModel("Claude Haiku 5.5", 1000000, 128000),
        "anthropic/claude-opus-5.5": reasoningModel("Claude Opus 5.5", 1000000, 128000),
        "anthropic/claude-fable-5.1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
      },
    ),
    category: "aggregator",
    icon: "openrouter",
    iconColor: "#6566F1",
    templateValues: apiKeyTemplate("sk-or-..."),
  },
  {
    ...namedProvider("TheRouter"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "TheRouter",
      "https://api.therouter.ai/v1",
      {
        "anthropic/claude-sonnet-5-5": {
          name: "Claude Sonnet 5.5",
          reasoning: true,
        },
        "anthropic/claude-fable-5-1": {
          name: "Claude Fable 5.1",
          reasoning: true,
        },
        "openai/gpt-6.1-sol": { name: "GPT-6.1 Sol", reasoning: true },
        "openai/gpt-6-astra": { name: "GPT-6 Astra", reasoning: true },
        "google/gemini-4-argon": { name: "Gemini 4 Argon", reasoning: true },
        "google/gemini-3.8-flash": {
          name: "Gemini 3.8 Flash",
          reasoning: true,
        },
        "qwen/qwen3.8-max": { name: "Qwen3.8 Max", reasoning: true },
      },
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate("sk-..."),
    icon: "therouter",
  },
  {
    ...namedProvider("Novita AI"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "Novita AI",
      "https://api.novita.ai/openai",
      {
        "zai-org/glm-5.3": reasoningModel("GLM-5.3", 1048576, 131072, ["text"]),
        "zai-org/glm-5.3-flash": reasoningModel("GLM-5.3-Flash", 1048576, 131072),
        "moonshotai/kimi-k3.1-pro": reasoningModel("Kimi K3.1 Pro", 1048576, 131072),
      },
    ),
    category: "aggregator",
    icon: "novita",
    iconColor: "#000000",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("ClinePass"),
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "ClinePass",
      // 官方只有 OpenAI Chat 端点（docs.cline.bot/getting-started/clinepass）。
      // 阵容取 2026-10-26 官方公开列表 api.cline.bot/api/v1/ai/cline/
      // recommended-models 的 clinePass 段，窗口与最大输出按 models.dev
      options: {
        baseURL: "https://api.cline.bot/api/v1",
        apiKey: "",
        setCacheKey: true,
      },
      models: {
        "cline-pass/kimi-k3.1-pro": reasoningModel("Kimi K3.1 Pro", 1048576, 131072),
        "cline-pass/glm-5.3": reasoningModel("GLM-5.3", 1000000, 131072, ["text"]),
        "cline-pass/glm-5.3-flash": reasoningModel("GLM-5.3 Flash", 1000000, 131072),
        "cline-pass/kimi-k3": reasoningModel("Kimi K3", 1048576, 131072),
        "cline-pass/deepseek-v4-pro": reasoningModel("DeepSeek V4 Pro", 1000000, 384000, ["text"]),
        "cline-pass/deepseek-v4.1-flash": reasoningModel("DeepSeek V4.1 Flash", 1000000, 384000),
        "cline-pass/qwen3.8-max": reasoningModel("Qwen3.8 Max", 1000000, 131072),
        "cline-pass/qwen3.7-plus": reasoningModel("Qwen3.7 Plus", 1000000, 64000),
        "cline-pass/minimax-m3": reasoningModel("MiniMax M3", 1048576, 512000),
        "cline-pass/minimax-m3.1-flash": reasoningModel("MiniMax M3.1 Flash", 1000000, 128000),
        "cline-pass/mimo-v2.6-pro": reasoningModel("MiMo V2.6 Pro", 1048576, 131072),
        "cline-pass/mimo-v2.6-flash": reasoningModel("MiMo V2.6 Flash", 1048576, 131072),
      },
    },
    category: "third_party",
    icon: "cline",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("Nvidia"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "Nvidia",
      "https://integrate.api.nvidia.com/v1",
      {
        "moonshotai/kimi-k2.6": reasoningModel("Kimi K2.6", 262144),
        "z-ai/glm-5.3": reasoningModel("GLM-5.3", 1048576, 131072, ["text"]),
        "z-ai/glm-5.3-flash": reasoningModel("GLM-5.3-Flash", 1048576, 131072),
      },
    ),
    category: "aggregator",
    icon: "nvidia",
    iconColor: "#000000",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("PIPELLM"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "PIPELLM",
      "https://cc-api.pipellm.ai",
      {
        "claude-opus-5-5": { name: "claude-opus-5-5", reasoning: true },
        "claude-sonnet-5-5": { name: "claude-sonnet-5-5", reasoning: true },
        "claude-haiku-5-5": { name: "claude-haiku-5-5", reasoning: true },
      },
    ),
    category: "aggregator",
    icon: "pipellm",
    templateValues: apiKeyTemplate("pipe-..."),
  },
  {
    ...namedProvider("E-FlowCode"),
    settingsConfig: {
      npm: "@ai-sdk/openai",
      options: {
        apiKey: "",
        baseURL: "https://e-flowcode.cc/v1",
      },
      models: sudoCodeUsModels(),
    },
    category: "third_party",
    icon: "eflowcode",
    iconColor: "#000000",
    templateValues: apiKeyTemplate("sk-..."),
  },
  {
    name: "AWS Bedrock",
    websiteUrl: "https://aws.amazon.com/bedrock/",
    settingsConfig: {
      npm: "@ai-sdk/amazon-bedrock",
      name: "AWS Bedrock",
      options: {
        region: "${region}",
        accessKeyId: "${accessKeyId}",
        secretAccessKey: "${secretAccessKey}",
        setCacheKey: true,
      },
      models: {
        "global.anthropic.claude-opus-5": {
          name: "Claude Opus 5",
          reasoning: true,
        },
        "global.anthropic.claude-sonnet-5": {
          name: "Claude Sonnet 5",
          reasoning: true,
        },
        "global.anthropic.claude-haiku-4-5-20251001-v1:0": {
          name: "Claude Haiku 4.5",
          reasoning: true,
        },
        "us.amazon.nova-pro-v1:0": { name: "Amazon Nova Pro" },
        "us.meta.llama4-maverick-17b-instruct-v1:0": {
          name: "Meta Llama 4 Maverick",
        },
        "us.deepseek.r1-v1:0": { name: "DeepSeek R1", reasoning: true },
      },
    },
    category: "cloud_provider",
    icon: "aws",
    iconColor: "#FF9900",
    templateValues: {
      region: {
        label: "AWS Region",
        placeholder: "us-west-2",
        defaultValue: "us-west-2",
        editorValue: "us-west-2",
      },
      accessKeyId: {
        label: "Access Key ID",
        placeholder: "AKIA...",
        editorValue: "",
      },
      secretAccessKey: {
        label: "Secret Access Key",
        placeholder: "your-secret-key",
        editorValue: "",
      },
    },
  },
  {
    name: "Ollama",
    websiteUrl: "https://ollama.com",
    // 本机 OpenAI 兼容端点（docs.ollama.com/integrations/opencode、
    // opencode.ai/docs/providers，2026-10-14 核对）；models.dev 只有
    // ollama-cloud 没有本机 ollama，OpenCode 文档也要求手动配置，不算内置。
    // 服务端不校验 Key，填占位值 ollama。OpenCode 要求窗口至少 64k，工具调用
    // 不灵时先调大服务端窗口（OLLAMA_CONTEXT_LENGTH）。模型换成自己已下载的；
    // qwen3.5 的 output 取 Qwen 官方建议值，gpt-oss 沿用 Pi 目录口径
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "Ollama",
      options: {
        baseURL: "http://localhost:11434/v1",
        apiKey: "ollama",
        setCacheKey: true,
      },
      models: {
        "qwen3.5": reasoningModel("Qwen3.5", 262144, 32768),
        "gpt-oss:20b": reasoningModel("GPT-OSS 20B", 131072, 65536, ["text"]),
      },
    },
    category: "local",
    icon: "ollama",
    templateValues: {
      apiKey: {
        label: "API Key",
        placeholder: "ollama",
        editorValue: "ollama",
      },
    },
  },
  {
    name: "llama.cpp",
    websiteUrl: "https://github.com/ggml-org/llama.cpp",
    // 本机 llama-server 的 OpenAI Chat 端点（github.com/ggml-org/llama.cpp/blob/
    // master/tools/server/README.md、opencode.ai/docs/providers，2026-10-14
    // 核对）；models.dev 没有 llama.cpp，OpenCode 文档也要求手动配置，不算内置。
    // 默认端口 b11521（PR #30159）起为 9931，v0.6.0 及更早、Homebrew 与 Docker
    // 仍是 8080；只监听 IPv4 的 127.0.0.1。不带 --api-key 时不校验，填占位值
    // no-key（同 README 示例）。默认模型取 ggml-org 官方 GGUF 的 Qwen3-Coder
    // 30B A3B（原生窗口 262144、建议输出 65536，取 Qwen 模型卡），换成自己已
    // 下载的；本地实际窗口受 -c / --fit / -np 限制，更小时把 context 一起调小
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "llama.cpp",
      options: {
        baseURL: "http://127.0.0.1:9931/v1",
        apiKey: "no-key",
        setCacheKey: true,
      },
      models: {
        "ggml-org/Qwen3-Coder-30B-A3B-Instruct-Q8_0-GGUF": {
          name: "Qwen3-Coder 30B A3B",
          limit: { context: 262144, output: 65536 },
          modalities: { input: ["text"], output: ["text"] },
        },
      },
    },
    category: "local",
    icon: "llamacpp",
    templateValues: {
      apiKey: {
        label: "API Key",
        placeholder: "no-key",
        editorValue: "no-key",
      },
    },
  },
  {
    name: "vLLM",
    websiteUrl: "https://vllm.ai",
    // 本机 vllm serve 的 OpenAI Chat 端点（docs.vllm.ai/en/latest/serving/
    // online_serving/openai_compatible_server、opencode.ai/docs/providers，
    // 2026-10-14 核对）；models.dev 没有 vllm，OpenCode 文档也没有 vLLM 段落，
    // 不算内置。默认端口 8000，不带 --host 时监听全部 IPv4 网卡，建议加
    // --host 127.0.0.1；工具调用要启动时加 --enable-auto-tool-choice
    // --tool-call-parser qwen3_coder，思考另加 --reasoning-parser qwen3。不带
    // --api-key 时不校验，填官方占位值 dummy（带了就填那个值，只认 Bearer）。
    // 默认模型取 vLLM Codex 接入页的示例 Qwen/Qwen3.6-27B（原生窗口 262144、
    // 建议输出 32768，取 Qwen 模型卡），须与 /v1/models 的 id 一致，换成自己
    // 已下载的；本地实际窗口受 --max-model-len 限制，更小时把 context 一起调小
    settingsConfig: {
      npm: "@ai-sdk/openai-compatible",
      name: "vLLM",
      options: {
        baseURL: "http://localhost:8000/v1",
        apiKey: "dummy",
        setCacheKey: true,
      },
      models: {
        "Qwen/Qwen3.6-27B": reasoningModel("Qwen3.6 27B", 262144, 32768),
      },
    },
    category: "local",
    icon: "vllm",
    templateValues: {
      apiKey: {
        label: "API Key",
        placeholder: "dummy",
        editorValue: "dummy",
      },
    },
  },
  {
    name: "Oh My OpenCode",
    websiteUrl: "https://github.com/code-yeongyu/oh-my-openagent",
    settingsConfig: {
      npm: "",
      options: {},
      models: {},
    },
    category: "omo" as ProviderCategory,
    icon: "opencode",
    iconColor: "#8B5CF6",
    isCustomTemplate: true,
  },
  {
    name: "Oh My OpenCode Slim",
    websiteUrl: "https://github.com/alvinunreal/oh-my-opencode-slim",
    settingsConfig: {
      npm: "",
      options: {},
      models: {},
    },
    category: "omo-slim" as ProviderCategory,
    icon: "opencode",
    iconColor: "#6366F1",
    isCustomTemplate: true,
  },
  {
    ...namedProvider("JieKou AI"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "JieKou AI",
      "https://api.jiekou.ai/openai/v1",
      api88Models(),
    ),
    category: "aggregator",
    icon: "jiekou",
    iconColor: "#000000",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("AICodeWith"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "AICodeWith",
      "https://api.aicodewith.ai/v1",
      {
        "claude-sonnet-5-5": { name: "Claude Sonnet 5.5", reasoning: true },
        "claude-opus-5-5": reasoningModel("Claude Opus 5.5", 1000000, 128000),
        "claude-fable-5-1": reasoningModel("Claude Fable 5.1", 1000000, 128000),
      },
    ),
    category: "aggregator",
    icon: "aicodewith",
    iconColor: "#3A3B40",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("模力方舟"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/openai-compatible",
      "模力方舟",
      "https://api.moark.com/v1",
      {
        // OpenCode 以 limit.context 判断自动压缩；缺失会被当成 0 而跳过压缩，
        // 故显式声明容量，取值与本 PR 的 Pi / OpenClaw 预设一致
        "deepseek-v4.1-flash": {
          name: "DeepSeek V4.1 Flash",
          reasoning: true,
          limit: { context: 1000000, output: 384000 },
        },
        "GLM-5.3": {
          name: "GLM-5.3",
          reasoning: true,
          limit: { context: 1048576, output: 131072 },
        },
        "GLM-5.3-Flash": {
          name: "GLM-5.3-Flash",
          reasoning: true,
          limit: { context: 1000000, output: 128000 },
        },
        "kimi-k3.1-pro": {
          name: "Kimi K3.1 Pro",
          reasoning: true,
          limit: { context: 1048576, output: 131072 },
        },
        "qwen3.8-max": {
          name: "Qwen3.8 Max",
          reasoning: true,
          limit: { context: 1000000, output: 65536 },
        },
      },
    ),
    category: "aggregator",
    icon: "moark",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("SoruxGPT"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "SoruxGPT",
      "https://ai.soruxgpt.com/v1",
      openModelModels(),
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    icon: "soruxgpt",
  },
  {
    ...namedProvider("IKunCode"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "IKunCode",
      "https://api.ikuncode.ai/v1",
      openModelModels(),
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    icon: "ikuncode",
  },
  {
    ...namedProvider("RunToken"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "RunToken",
      "https://www.runtoken.ai/v1",
      openModelModels(),
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    icon: "runtoken",
  },
  {
    ...namedProvider("BotCF"),
    settingsConfig: openCodeConfig("@ai-sdk/anthropic", "BotCF", "https://botcf.com/v1", openModelModels()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    icon: "botcf",
  },
  {
    name: "YYLX",
    nameKey: "providerForm.presets.yylx",
    ...providerLinks["YYLX"],
    settingsConfig: openCodeConfig("@ai-sdk/anthropic", "YYLX", "https://app.yylx.io/v1", openModelModels()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    icon: "yylx",
  },
  {
    ...namedProvider("TokenFlux"),
    settingsConfig: openCodeConfig("@ai-sdk/anthropic", "TokenFlux", "https://tokenflux.com/v1", openModelModels()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    icon: "tokenflux",
  },
  {
    ...namedProvider("NekoCode"),
    settingsConfig: {
      npm: "@ai-sdk/anthropic",
      name: "NekoCode",
      options: {
        baseURL: "https://nekoapi.ai/v1",
        apiKey: "",
        setCacheKey: true,
        headers: {
          "User-Agent": "claude-cli/2.1.161 (external, cli)",
        },
      },
      models: {
        "claude-opus-5-5": reasoningModel("Claude Opus 5.5", 1000000, 128000),
        "claude-sonnet-5-5": reasoningModel("Claude Sonnet 5.5", 1000000, 128000),
        "claude-haiku-5-5": reasoningModel("Claude Haiku 5.5", 1000000, 128000),
      },
    },
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    icon: "nekocode",
  },
  {
    ...namedProvider("AIComing"),
    settingsConfig: openCodeConfig(
      "@ai-sdk/anthropic",
      "AIComing",
      "https://api.aicoming.top/v1",
      openModelModels(),
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    icon: "aicoming",
  },
];
