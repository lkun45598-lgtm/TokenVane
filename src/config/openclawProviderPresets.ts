/**
 * OpenClaw provider presets configuration
 * OpenClaw uses models.providers structure with custom provider configs
 * 费用为标准 USD / 百万 tokens 估算，优先使用供应商公布的单价。
 * 套餐和中转参考价不包含订阅费用或账户折扣。
 */
import { namedProvider, providerLinks, partner } from "./providerLinks";
import type {
  ProviderCategory,
  OpenClawProviderConfig,
  OpenClawModel,
  OpenClawDefaultModel,
} from "../types";
import { apiKeyTemplate, baseUrlField } from "./presetFields";
import type { PresetTheme, TemplateValueConfig } from "./claudeProviderPresets";
import type { PresetFamilyFields } from "./presetFamilies";

/** Suggested default model configuration for a preset */
export interface OpenClawSuggestedDefaults {
  /** Default model config to apply (agents.defaults.model) */
  model?: OpenClawDefaultModel;
  /** Model catalog entries to add (agents.defaults.models) */
  modelCatalog?: Record<string, { alias?: string }>;
}

export interface OpenClawProviderPreset extends PresetFamilyFields {
  name: string;
  nameKey?: string; // i18n key for localized display name
  websiteUrl: string;
  apiKeyUrl?: string;
  /** OpenClaw settings_config structure */
  settingsConfig: OpenClawProviderConfig;
  isOfficial?: boolean;
  isPartner?: boolean;
  primePartner?: boolean; // 旧版的置顶合作伙伴标记；v7 起界面不再读取，新预设不写
  partnerPromotionKey?: string;
  category?: ProviderCategory;
  /** Template variable definitions */
  templateValues?: Record<string, TemplateValueConfig>;
  /** Visual theme config */
  theme?: PresetTheme;
  /** Icon name */
  icon?: string;
  /** Icon color */
  iconColor?: string;
  /** Mark as custom template (for UI distinction) */
  isCustomTemplate?: boolean;
  /** Suggested default model configuration */
  suggestedDefaults?: OpenClawSuggestedDefaults;
}

function rebaseOpenClawModelRef(modelRef: string, providerKey: string): string {
  const slashIndex = modelRef.indexOf("/");
  return slashIndex === -1
    ? `${providerKey}/${modelRef}`
    : `${providerKey}${modelRef.slice(slashIndex)}`;
}

/** 表单最终保存的模型 id：跳过空行；JSON 里没有模型列表时为空。 */
export function savedOpenClawModelIds(settingsConfig: string): string[] {
  const models = JSON.parse(settingsConfig)?.models;
  return Array.isArray(models)
    ? models
        .map((model) => model?.id)
        .filter((id): id is string => typeof id === "string" && !!id.trim())
    : [];
}

/**
 * OpenClaw default model refs are stored as "<provider-key>/<model-id>".
 * Presets carry stable built-in keys for display/tests, but the real key is
 * chosen in the add-provider form, so rewrite refs right before submission.
 */
export function rebaseOpenClawSuggestedDefaults(
  defaults: OpenClawSuggestedDefaults,
  providerKey: string,
  modelIds?: string[],
): OpenClawSuggestedDefaults {
  const key = providerKey.trim();
  if (!key) return defaults;

  // 表单里删改过模型时，只登记最终保存的模型：预设里有的沿用条目（保留别名），
  // 新加的补空条目；默认模型被删掉时改用第一个保存的模型
  if (modelIds) {
    const rebased = rebaseOpenClawSuggestedDefaults(defaults, key);
    const refs = modelIds.map((id) => `${key}/${id}`);
    const kept = rebased.model && refs.includes(rebased.model.primary);
    const primary = kept ? rebased.model!.primary : refs[0];
    return {
      model:
        rebased.model && primary
          ? {
              ...rebased.model,
              primary,
              fallbacks: rebased.model.fallbacks?.filter(
                (ref) => ref !== primary && refs.includes(ref),
              ),
            }
          : undefined,
      modelCatalog: rebased.modelCatalog
        ? Object.fromEntries(
            refs.map((ref) => [ref, rebased.modelCatalog![ref] ?? {}]),
          )
        : undefined,
    };
  }

  return {
    model: defaults.model
      ? {
          ...defaults.model,
          primary: rebaseOpenClawModelRef(defaults.model.primary, key),
          fallbacks: defaults.model.fallbacks?.map((modelRef) =>
            rebaseOpenClawModelRef(modelRef, key),
          ),
        }
      : undefined,
    modelCatalog: defaults.modelCatalog
      ? Object.fromEntries(
          Object.entries(defaults.modelCatalog).map(([modelRef, entry]) => [
            rebaseOpenClawModelRef(modelRef, key),
            entry,
          ]),
        )
      : undefined,
  };
}

/**
 * OpenClaw API protocol options
 * @see https://github.com/openclaw/openclaw/blob/main/docs/gateway/configuration.md
 */
export const openclawApiProtocols = [
  { value: "openai-completions", label: "OpenAI Completions" },
  { value: "openai-responses", label: "OpenAI Responses" },
  { value: "anthropic-messages", label: "Anthropic Messages" },
  { value: "google-generative-ai", label: "Google Generative AI" },
  { value: "bedrock-converse-stream", label: "AWS Bedrock" },
] as const;

function modelDefaults(
  primary: string,
  aliases: string | Record<string, string>,
  fallbacks?: string[],
): OpenClawSuggestedDefaults {
  const names = typeof aliases === "string" ? { [primary]: aliases } : aliases;
  return {
    model: fallbacks ? { primary, fallbacks } : { primary },
    modelCatalog: Object.fromEntries(
      Object.entries(names).map(([id, alias]) => [id, { alias }]),
    ),
  };
}

function modelLimits(contextWindow: number, maxTokens: number, cost?: OpenClawModel["cost"]) {
  return cost ? { contextWindow, maxTokens, cost } : { contextWindow, maxTokens };
}

function reasoningModel(
  id: string,
  name: string,
  input: string[],
  limits: Pick<OpenClawModel, "contextWindow" | "maxTokens" | "cost">,
): OpenClawModel {
  return { id, name, reasoning: true, input, ...limits };
}

// Model lists that several presets share, each named after the first preset
// that uses it. Every call builds fresh objects, so presets never share state.
const kimiModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  // 2026-11-03 盘点：K2 系列 2026-10-31 起对新用户停售、2026-12 月底
  // 退役；默认改 K 系旗舰 kimi-k3.1-pro（1M 上下文，官方价 $2/$10，
  // 缓存读 $0.2、5m 写 $2）
  {
    id: "kimi-k3.1-pro",
    name: "Kimi K3.1 Pro",
    reasoning: true,
    input: ["text", "image"],
    contextWindow: 1048576,
    cost: { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2 },
  },
  {
    id: "kimi-k2.7-code",
    name: "Kimi K2.7 Code",
    contextWindow: 262144,
    cost: { input: 0.95, output: 4, cacheRead: 0.19 },
  },
  {
    id: "kimi-k3",
    name: "Kimi K3",
    contextWindow: 1048576,
    cost: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 0 },
  },
  reasoningModel("kimi-k2.7-code-highspeed", "Kimi K2.7 Code HighSpeed", ["text", "image"], modelLimits(262144, 262144, { input: 1.9, output: 8, cacheRead: 0.38 })),
  reasoningModel("kimi-k2.6", "Kimi K2.6", ["text", "image"], modelLimits(262144, 262144, { input: 0.95, output: 4, cacheRead: 0.16 })),
];

const kimiForCodingModels = (): NonNullable<
  OpenClawProviderConfig["models"]
> => [
  {
    id: "kimi-for-coding",
    name: "Kimi For Coding",
    contextWindow: 131072,
    cost: { input: 0.95, output: 4, cacheRead: 0.19 },
  },
];

const packyCodeModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  reasoningModel("claude-opus-5-5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 })),
  reasoningModel("claude-sonnet-5-5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
  reasoningModel("claude-fable-5-1", "Claude Fable 5.1", ["text", "image"], modelLimits(1000000, 128000, { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 })),
];

const apiNebulaModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  reasoningModel("gpt-6.1-sol", "GPT-6.1 Sol", ["text", "image"], modelLimits(272000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
  reasoningModel("gpt-6-astra", "GPT-6 Astra", ["text", "image"], modelLimits(272000, 128000, { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 })),
];

const aiCodeMirrorModels = (): NonNullable<
  OpenClawProviderConfig["models"]
> => [
  reasoningModel("claude-opus-5-5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 })),
  reasoningModel("claude-sonnet-5-5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
];

// String AI 接入文档给的 OpenClaw 配置补丁按 128K 上下文、16K 输出写
const stringAiModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  {
    id: "gpt-6-astra",
    name: "GPT-6 Astra",
    contextWindow: 128000,
    maxTokens: 16384,
  },
  {
    id: "gpt-6.1-sol",
    name: "GPT-6.1 Sol",
    contextWindow: 128000,
    maxTokens: 16384,
  },
];

const fennoAiModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  {
    id: "gpt-6.1-sol",
    name: "GPT-6.1 Sol",
    contextWindow: 272000,
  },
];

const runApiModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  reasoningModel("claude-opus-5-5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 })),
  reasoningModel("claude-sonnet-5-5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000)),
  reasoningModel("claude-haiku-5-5", "Claude Haiku 5.5", ["text", "image"], modelLimits(1000000, 128000)),
  reasoningModel("claude-fable-5-1", "Claude Fable 5.1", ["text", "image"], modelLimits(1000000, 128000, { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 })),
];

const openModelModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  reasoningModel("claude-opus-5-5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000)),
  reasoningModel("claude-sonnet-5-5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000)),
  reasoningModel("claude-haiku-5-5", "Claude Haiku 5.5", ["text", "image"], modelLimits(1000000, 128000)),
];

const grooRouteProModels = (): NonNullable<
  OpenClawProviderConfig["models"]
> => [
  reasoningModel("claude-opus-5-5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000)),
  reasoningModel("claude-sonnet-5-5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000)),
];

const api88Models = (): NonNullable<OpenClawProviderConfig["models"]> => [
  reasoningModel("claude-opus-5-5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000)),
  reasoningModel("claude-sonnet-5-5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000)),
  reasoningModel("claude-haiku-5-5", "Claude Haiku 5.5", ["text", "image"], modelLimits(1000000, 128000)),
  reasoningModel("claude-fable-5-1", "Claude Fable 5.1", ["text", "image"], modelLimits(1000000, 128000)),
];

const volcengineAgentPlanModels = (): NonNullable<
  OpenClawProviderConfig["models"]
> => [
  {
    id: "ark-code-latest",
    name: "Ark Code Latest",
    contextWindow: 256000,
  },
];

const compshareModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  reasoningModel("claude-opus-5-5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 })),
];

const sudoCodeUsModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  reasoningModel("gpt-6.1-sol", "GPT-6.1 Sol", ["text", "image"], modelLimits(272000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
  reasoningModel("gpt-6-sol", "GPT-6 Sol", ["text", "image"], modelLimits(272000, 128000, { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 })),
  reasoningModel("gpt-6-astra", "GPT-6 Astra", ["text", "image"], modelLimits(272000, 128000, { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 })),
];

const modelflareModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  reasoningModel("gpt-6.1-sol", "GPT-6.1 Sol", ["text", "image"], modelLimits(272000, 128000)),
  reasoningModel("gpt-6-astra", "GPT-6 Astra", ["text", "image"], modelLimits(272000, 128000)),
  reasoningModel("gpt-6-luna", "GPT-6 Luna", ["text", "image"], modelLimits(272000, 128000)),
];

const zhipuGlmModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  {
    id: "glm-5.3",
    name: "GLM-5.3",
    contextWindow: 1048576,
    cost: { input: 1.4, output: 4.4, cacheRead: 0.26 },
  },
  reasoningModel("glm-5.3-flash", "GLM-5.3-Flash", ["text", "image"], modelLimits(1048576, 131072, { input: 0.15, output: 0.5, cacheRead: 0.03 })),
];

const tencentTokenPlanEnterpriseLiteModels = (): NonNullable<
  OpenClawProviderConfig["models"]
> => [
  {
    id: "auto",
    name: "Auto",
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 196608,
    maxTokens: 32768,
  },
];

const qwenCloudModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  reasoningModel("qwen3.8-max", "Qwen3.8 Max", ["text", "image"], modelLimits(983616, 131072)),
  reasoningModel("qwen3.8-flash", "Qwen3.8 Flash", ["text", "image"], modelLimits(983616, 131072)),
  {
    id: "qwen3.7-max",
    name: "Qwen3.7 Max",
    input: ["text"],
    contextWindow: 1000000,
    maxTokens: 65536,
  },
];

const stepFunModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  {
    id: "step-3.5-flash-2603",
    name: "Step 3.5 Flash 2603",
    contextWindow: 262144,
  },
  {
    id: "step-3.5-flash",
    name: "Step 3.5 Flash",
    contextWindow: 262144,
  },
  reasoningModel("step-3.7-flash", "Step 3.7 Flash", ["text", "image"], modelLimits(256000, 256000, { input: 0.19, output: 1.13, cacheRead: 0.04, cacheWrite: 0 })),
  {
    id: "step-5-preview",
    name: "Step 5 Preview",
    reasoning: true,
    input: ["text", "image"],
    contextWindow: 1000000,
    maxTokens: 64000,
    cost: {
      input: 0.98,
      output: 2.8,
      cacheRead: 0.05,
      cacheWrite: 0,
    },
  },
];

const miniMaxModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  {
    id: "MiniMax-M3.1-Flash",
    name: "MiniMax M3.1 Flash",
    reasoning: true,
    input: ["text", "image"],
    contextWindow: 1000000,
    maxTokens: 131072,
    cost: { input: 0.15, output: 0.6, cacheRead: 0.015, cacheWrite: 0 },
    compat: {
      supportsReasoningEffort: true,
      supportedReasoningEfforts: ["low", "medium", "high", "xhigh", "max"],
    },
  },
  reasoningModel("MiniMax-M3", "MiniMax M3", ["text", "image"], modelLimits(1000000, 131072, { input: 0.3, output: 1.2, cacheRead: 0.06, cacheWrite: 0 })),
];

const streamLakeModels = (): NonNullable<OpenClawProviderConfig["models"]> => [
  {
    id: "kat-coder-pro-v2.5",
    name: "KAT-Coder Pro V2.5",
    contextWindow: 256000,
  },
];

const microsoftFoundryModels = (): NonNullable<
  OpenClawProviderConfig["models"]
> => [
  reasoningModel("claude-opus-5-5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 })),
  reasoningModel("claude-sonnet-5-5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
  reasoningModel("claude-haiku-5-5", "Claude Haiku 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 })),
];

function clawConfig(
  api: OpenClawProviderConfig["api"],
  baseUrl: string,
  models: OpenClawProviderConfig["models"],
): OpenClawProviderConfig {
  return { baseUrl, apiKey: "", api, models };
}

function clawDefault(primary: string, alias: string): OpenClawSuggestedDefaults {
  return { model: { primary }, modelCatalog: { [primary]: { alias } } };
}


/**
 * OpenClaw provider presets list
 */
export const openclawProviderPresets: OpenClawProviderPreset[] = [
  {
    ...namedProvider("TokenPlus"),
    category: "aggregator",
    partnerPromotionKey: "tokenplus",
    icon: "tokenplus",
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.tokenplus.cn/v1",
      [
        {
          id: "deepseek/deepseek-v4.1-flash-1017",
          name: "DeepSeek V4.1 Flash 1017",
        },
        { id: "z-ai/glm-5.3-flash", name: "GLM 5.3 Flash" },
        { id: "moonshot-ai/kimi-k3.1-pro", name: "Kimi K3.1 Pro" },
        { id: "minimax/m3.1-flash", name: "MiniMax M3.1 Flash" },
      ],
    ),
  },
  // ===== 赞助商预设：文件顺序与 README 赞助商表对齐（仅维护约定；应用内一律按显示名排序，不置顶）=====
  {
    name: "Kimi",
    family: "kimi",
    planKey: "payg",
    regionKey: "cn",
    primePartner: true,
    ...providerLinks["Kimi"],
    settingsConfig: clawConfig("openai-completions", "https://api.moonshot.cn/v1", kimiModels()),
    category: "cn_official",
    partnerPromotionKey: "kimi",
    icon: "kimi",
    iconColor: "#6366F1",
    templateValues: {
      baseUrl: baseUrlField("https://api.moonshot.cn/v1"),
      ...apiKeyTemplate("sk-..."),
    },
    suggestedDefaults: clawDefault("kimi/kimi-k3.1-pro", "Kimi"),
  },
  // API 开放平台海外/Global 变体：platform.kimi.ai + api.moonshot.ai 端点
  {
    name: "Kimi Global",
    family: "kimi",
    planKey: "payg",
    regionKey: "intl",
    ...providerLinks["Kimi Global"],
    settingsConfig: clawConfig("openai-completions", "https://api.moonshot.ai/v1", kimiModels()),
    category: "cn_official",
    partnerPromotionKey: "kimi",
    icon: "kimi",
    iconColor: "#6366F1",
    templateValues: {
      baseUrl: baseUrlField("https://api.moonshot.ai/v1"),
      ...apiKeyTemplate("sk-..."),
    },
    suggestedDefaults: clawDefault("kimi/kimi-k3.1-pro", "Kimi"),
  },
  {
    name: "Kimi For Coding",
    family: "kimi",
    planKey: "coding",
    regionKey: "cn",
    primePartner: true,
    ...providerLinks["Kimi For Coding"],
    settingsConfig: clawConfig("openai-completions", "https://api.kimi.com/coding/v1", kimiForCodingModels()),
    category: "cn_official",
    icon: "kimi",
    iconColor: "#6366F1",
    templateValues: {
      baseUrl: baseUrlField("https://api.kimi.com/coding/v1"),
      ...apiKeyTemplate("sk-..."),
    },
    suggestedDefaults: clawDefault("kimi-coding/kimi-for-coding", "Kimi"),
  },
  // 海外/Global 变体：kimi.ai/code + api.kimi.ai 端点，其余与国内版一致
  {
    name: "Kimi For Coding Global",
    family: "kimi",
    planKey: "coding",
    regionKey: "intl",
    ...providerLinks["Kimi For Coding Global"],
    settingsConfig: clawConfig("openai-completions", "https://api.kimi.ai/coding/v1", kimiForCodingModels()),
    category: "cn_official",
    icon: "kimi",
    iconColor: "#6366F1",
    templateValues: {
      baseUrl: baseUrlField("https://api.kimi.ai/coding/v1"),
      ...apiKeyTemplate("sk-..."),
    },
    suggestedDefaults: clawDefault("kimi-coding/kimi-for-coding", "Kimi"),
  },

  {
    ...namedProvider("PackyCode"),
    settingsConfig: clawConfig("anthropic-messages", "https://www.packyapi.ai", packyCodeModels()),
    category: "third_party",
    ...partner("packycode"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "packycode/claude-opus-5-5",
      {
        "packycode/claude-opus-5-5": "Opus",
        "packycode/claude-sonnet-5-5": "Sonnet",
      },
      ["packycode/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("APINebula"),
    settingsConfig: clawConfig("openai-completions", "https://apinebula.ai/v1", apiNebulaModels()),
    category: "third_party",
    ...partner("apinebula"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: {
      model: {
        primary: "apinebula/gpt-6.1-sol",
      },
    },
  },
  {
    ...namedProvider("AICodeMirror"),
    settingsConfig: clawConfig(
      "anthropic-messages",
      "https://api.aicodemirror.ai/api/claudecode",
      aiCodeMirrorModels(),
    ),
    category: "third_party",
    ...partner("aicodemirror", "aicodemirror", "#000000"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "aicodemirror/claude-opus-5-5",
      {
        "aicodemirror/claude-opus-5-5": "Opus",
        "aicodemirror/claude-sonnet-5-5": "Sonnet",
      },
      ["aicodemirror/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("hao.ai"),
    settingsConfig: clawConfig(
      "anthropic-messages",
      "https://api.hao.ai/anthropic",
      [
        reasoningModel("anthropic/claude-opus-5-5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000)),
        reasoningModel("anthropic/claude-sonnet-5-5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000)),
      ],
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "haoai/anthropic/claude-opus-5-5",
      {
        "haoai/anthropic/claude-opus-5-5": "Opus",
        "haoai/anthropic/claude-sonnet-5-5": "Sonnet",
      },
      ["haoai/anthropic/claude-sonnet-5-5"],
    ),
    ...partner("haoai"),
  },
  {
    ...namedProvider("StringAI"),
    settingsConfig: clawConfig("openai-completions", "https://www.string.ink/v1", stringAiModels()),
    category: "aggregator",
    ...partner("stringai"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "stringai/gpt-6-astra",
      {
        "stringai/gpt-6-astra": "GPT-6 Astra",
        "stringai/gpt-6.1-sol": "GPT-6.1 Sol",
      },
    ),
  },
  {
    ...namedProvider("FennoAI"),
    settingsConfig: clawConfig("openai-completions", "https://api.fenno.ai/v1", fennoAiModels()),
    category: "aggregator",
    ...partner("fenno"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("fenno/gpt-6.1-sol", "GPT-6.1 Sol"),
  },
  {
    ...namedProvider("RunAPI"),
    settingsConfig: clawConfig("anthropic-messages", "https://runapi.host", runApiModels()),
    category: "aggregator",
    ...partner("runapi"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "runapi/claude-sonnet-5-5",
      {
        "runapi/claude-opus-5-5": "Opus",
        "runapi/claude-sonnet-5-5": "Sonnet",
        "runapi/claude-haiku-5-5": "Haiku",
      },
    ),
  },
  {
    ...namedProvider("OpenModel"),
    settingsConfig: clawConfig("anthropic-messages", "https://api.openmodel.ai", openModelModels()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "openmodel/claude-opus-5-5",
      {
        "openmodel/claude-opus-5-5": "Opus",
        "openmodel/claude-sonnet-5-5": "Sonnet",
        "openmodel/claude-haiku-5-5": "Haiku",
      },
      ["openmodel/claude-sonnet-5-5"],
    ),
    ...partner("openmodel"),
  },
  {
    ...namedProvider("GrooRoute Pro"),
    settingsConfig: clawConfig("anthropic-messages", "https://grooroute.pro", grooRouteProModels()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "grooroute/claude-opus-5-5",
      {
        "grooroute/claude-opus-5-5": "Opus",
        "grooroute/claude-sonnet-5-5": "Sonnet",
      },
      ["grooroute/claude-sonnet-5-5"],
    ),
    ...partner("grooroute"),
  },
  {
    ...namedProvider("BuyToken"),
    settingsConfig: clawConfig("anthropic-messages", "https://api.buytoken.work", grooRouteProModels()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "buytoken/claude-opus-5-5",
      {
        "buytoken/claude-opus-5-5": "Opus",
        "buytoken/claude-sonnet-5-5": "Sonnet",
      },
      ["buytoken/claude-sonnet-5-5"],
    ),
    ...partner("buytoken"),
  },
  {
    name: "TokenFactory",
    nameKey: "providerForm.presets.tokenfactory",
    ...providerLinks["TokenFactory"],
    // 官方 OpenClaw 文档（docs.tokenfactory.cn/tools/openclaw，2026-10-15
    // 核对）：base 为 /v1、api 用 openai-completions。maxTokens 取平台模型
    // 文档的「当前入口最大输出」，Kimi K3 取原厂默认 131072
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.tokenfactory.cn/v1",
      [
        reasoningModel("glm-5.3", "GLM-5.3", ["text"], modelLimits(1048576, 128000)),
        reasoningModel("kimi-k3", "Kimi K3", ["text", "image"], modelLimits(1048576, 131072)),
        reasoningModel("deepseek-v4.1-flash", "DeepSeek V4.1 Flash", ["text", "image"], modelLimits(1048576, 384000)),
        reasoningModel("glm-5.3-flash", "GLM-5.3-Flash", ["text", "image"], modelLimits(1048576, 128000)),
        reasoningModel("qwen3.8-flash", "Qwen3.8 Flash", ["text", "image"], modelLimits(1000000, 128000)),
        reasoningModel("deepseek-v4.1-flash-1017", "DeepSeek V4.1 Flash 1017", ["text", "image"], modelLimits(1000000, 384000)),
      ],
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "tokenfactory/glm-5.3",
      {
        "tokenfactory/glm-5.3": "GLM-5.3",
        "tokenfactory/kimi-k3": "Kimi K3",
      },
      ["tokenfactory/kimi-k3"],
    ),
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
    // 只有 text）与国内 Token Plan 预设（262144）双重印证，非臆造；
    // maxTokens 取同一张表的 Max output 列。cost 不填：FluxA 按 credits 计费、
    // 未公布每百万 token 单价，不造数
    ...namedProvider("FluxA Token Plan"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.baiduqianfan.ai/v2/tokenplan/team",
      [
        {
          id: "deepseek-v4-flash-0731",
          name: "DeepSeek V4 Flash 0731",
          input: ["text"],
          contextWindow: 1048576,
          maxTokens: 393216,
        },
        {
          id: "deepseek-v4.1-flash",
          name: "DeepSeek V4.1 Flash",
          input: ["text"],
          contextWindow: 1048576,
          maxTokens: 393216,
        },
        {
          id: "deepseek-v3.2",
          name: "DeepSeek V3.2",
          input: ["text"],
          contextWindow: 131072,
          maxTokens: 32768,
        },
        {
          id: "glm-5.3",
          name: "GLM-5.3",
          input: ["text"],
          contextWindow: 1000000,
          maxTokens: 128000,
        },
        {
          id: "glm-5.1",
          name: "GLM-5.1",
          input: ["text"],
          contextWindow: 198000,
          maxTokens: 131072,
        },
        {
          id: "glm-5",
          name: "GLM-5",
          input: ["text"],
          contextWindow: 198000,
          maxTokens: 131072,
        },
        {
          // FluxA 产品页模型表无 Kimi 行 → 窗口与 maxTokens 照仓库内既有 kimi-k3
          // 条目（1048576 / 262144），勿按 GLM 行的 131072 推
          id: "kimi-k3",
          name: "Kimi K3",
          input: ["text"],
          contextWindow: 1048576,
          maxTokens: 262144,
        },
      ],
    ),
    category: "aggregator",
    ...partner("fluxa"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "fluxa-tokenplan/deepseek-v4.1-flash",
      {
        "fluxa-tokenplan/deepseek-v4.1-flash": "DeepSeek V4.1 Flash",
        "fluxa-tokenplan/glm-5.3": "GLM-5.3",
      },
    ),
  },
  {
    name: "SudoCode.chat",
    family: "sudocode",
    ...providerLinks["SudoCode.chat"],
    settingsConfig: clawConfig(
      "openai-responses",
      "https://api.sudocode.chat/v1",
      [
        reasoningModel("gpt-6.1-sol", "GPT-6.1 Sol", ["text", "image"], modelLimits(272000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
        reasoningModel("gpt-6-sol", "GPT-6 Sol", ["text", "image"], modelLimits(272000, 128000, { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 })),
        reasoningModel("gpt-6-luna", "GPT-6 Luna", ["text", "image"], modelLimits(272000, 128000, { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 })),
        reasoningModel("gpt-6-astra", "GPT-6 Astra", ["text", "image"], modelLimits(272000, 128000, { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 })),
      ],
    ),
    category: "third_party",
    ...partner("sudocode"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: {
      model: {
        primary: "sudocode/gpt-6.1-sol",
      },
    },
  },
  {
    name: "SudoCode.us",
    family: "sudocode",
    ...providerLinks["SudoCode.us"],
    settingsConfig: clawConfig("openai-responses", "https://sudocode.us/v1", sudoCodeUsModels()),
    category: "third_party",
    isPartner: true,
    icon: "sudocode-us",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: {
      model: {
        primary: "sudocode-us/gpt-6.1-sol",
      },
    },
  },
  {
    ...namedProvider("AIGoCode"),
    settingsConfig: clawConfig("anthropic-messages", "https://api.aigocode.dev", aiCodeMirrorModels()),
    category: "third_party",
    ...partner("aigocode", "aigocode", "#5B7FFF"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "aigocode/claude-opus-5-5",
      {
        "aigocode/claude-opus-5-5": "Opus",
        "aigocode/claude-sonnet-5-5": "Sonnet",
      },
      ["aigocode/claude-sonnet-5-5"],
    ),
  },
  {
    name: "Qiniu",
    nameKey: "providerForm.presets.qiniu",
    ...providerLinks["Qiniu"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.qnaigc.com/v1",
      [
        reasoningModel("gpt-6-astra", "GPT-6 Astra", ["text", "image"], modelLimits(272000, 128000, { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 })),
        {
          id: "moonshotai/kimi-k3",
          name: "Kimi K3",
          contextWindow: 1048576,
          maxTokens: 131072,
          input: ["text", "image"],
          reasoning: true,
        },
        reasoningModel("z-ai/glm-5.3", "GLM-5.3", ["text"], modelLimits(1048576, 131072)),
        reasoningModel("z-ai/glm-5.3-flash", "GLM-5.3-Flash", ["text", "image"], modelLimits(1048576, 131072)),
        {
          id: "deepseek/deepseek-v4.1-flash",
          name: "DeepSeek V4.1 Flash",
          reasoning: true,
          contextWindow: 1000000,
          maxTokens: 384000,
        },
        {
          id: "qwen/qwen3.8-max",
          name: "Qwen3.8 Max",
          reasoning: true,
          contextWindow: 1000000,
        },
        {
          id: "minimax/minimax-m3.1-flash",
          name: "MiniMax M3.1 Flash",
          reasoning: true,
          input: ["text", "image"],
          contextWindow: 1000000,
        },
        reasoningModel("xiaomi/mimo-v2.6-pro", "MiMo V2.6 Pro", ["text", "image"], modelLimits(1048576, 131072)),
      ],
    ),
    category: "aggregator",
    ...partner("qiniu"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("qiniu/gpt-6-astra", "GPT-6 Astra"),
  },
  {
    ...namedProvider("AICoding"),
    settingsConfig: clawConfig("anthropic-messages", "https://api.aicoding.inc", aiCodeMirrorModels()),
    category: "third_party",
    ...partner("aicoding", "aicoding", "#000000"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "aicoding/claude-opus-5-5",
      {
        "aicoding/claude-opus-5-5": "Opus",
        "aicoding/claude-sonnet-5-5": "Sonnet",
      },
      ["aicoding/claude-sonnet-5-5"],
    ),
  },
  {
    // OpenAI 平台 API Key 直连 Responses（按量计费）。前缀不用 openai：那是 OpenClaw 内置供应商的键
    ...namedProvider("OpenAI API"),
    settingsConfig: clawConfig(
      "openai-responses",
      "https://api.openai.com/v1",
      [
        reasoningModel("gpt-6.1-sol", "GPT-6.1 Sol", ["text", "image"], modelLimits(272000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
        reasoningModel("gpt-6-luna", "GPT-6 Luna", ["text", "image"], modelLimits(272000, 128000, { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 })),
      ],
    ),
    category: "cn_official",
    icon: "openai",
    iconColor: "#00A67E",
    templateValues: apiKeyTemplate("sk-..."),
    suggestedDefaults: modelDefaults(
      "openai-api/gpt-6.1-sol",
      {
        "openai-api/gpt-6.1-sol": "GPT-6.1 Sol",
        "openai-api/gpt-6-luna": "GPT-6 Luna",
      },
    ),
  },
  {
    ...namedProvider("SubRouter"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://subrouter.ai/v1",
      [
        reasoningModel("gpt-6.1-sol", "GPT-6.1 Sol", ["text", "image"], modelLimits(272000, 128000)),
        reasoningModel("gpt-6-astra", "GPT-6 Astra", ["text", "image"], modelLimits(272000, 128000, { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 })),
      ],
    ),
    category: "aggregator",
    ...partner("subrouter"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("subrouter/gpt-6.1-sol", "GPT-6.1 Sol"),
  },
  {
    ...namedProvider("OspreyAI"),
    settingsConfig: clawConfig("anthropic-messages", "https://open.ospreyai.cn", grooRouteProModels()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "ospreyai/claude-opus-5-5",
      {
        "ospreyai/claude-opus-5-5": "Opus",
        "ospreyai/claude-sonnet-5-5": "Sonnet",
      },
      ["ospreyai/claude-sonnet-5-5"],
    ),
    ...partner("ospreyai"),
  },
  {
    name: "Shengsuanyun",
    nameKey: "providerForm.presets.shengsuanyun",
    ...providerLinks["Shengsuanyun"],
    settingsConfig: clawConfig(
      "anthropic-messages",
      "https://router.shengsuanyun.com/api",
      [
        reasoningModel("anthropic/claude-opus-5.5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 })),
        reasoningModel("anthropic/claude-sonnet-5.5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
        reasoningModel("anthropic/claude-fable-5.1", "Claude Fable 5.1", ["text", "image"], modelLimits(1000000, 128000, { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 })),
      ],
    ),
    category: "aggregator",
    ...partner("shengsuanyun"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "shengsuanyun/anthropic/claude-opus-5.5",
      {
        "shengsuanyun/anthropic/claude-opus-5.5": "Opus",
        "shengsuanyun/anthropic/claude-sonnet-5.5": "Sonnet",
      },
      ["shengsuanyun/anthropic/claude-sonnet-5.5"],
    ),
  },
  {
    ...namedProvider("88API"),
    settingsConfig: clawConfig("anthropic-messages", "https://api.88api.ai", api88Models()),
    category: "aggregator",
    ...partner("88api"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "88api/claude-opus-5-5",
      {
        "88api/claude-opus-5-5": "Opus",
        "88api/claude-sonnet-5-5": "Sonnet",
        "88api/claude-haiku-5-5": "Haiku",
      },
      ["88api/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("APIKEY.FUN"),
    settingsConfig: clawConfig("anthropic-messages", "https://api.apikey.fan", openModelModels()),
    category: "third_party",
    ...partner("apikeyfun"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "apikeyfun/claude-opus-5-5",
      {
        "apikeyfun/claude-opus-5-5": "Opus",
        "apikeyfun/claude-sonnet-5-5": "Sonnet",
        "apikeyfun/claude-haiku-5-5": "Haiku",
      },
      ["apikeyfun/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("9527CODE"),
    settingsConfig: clawConfig("anthropic-messages", "https://9527.codes", runApiModels()),
    category: "aggregator",
    ...partner("9527code"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "9527code/claude-opus-5-5",
      {
        "9527code/claude-opus-5-5": "Opus",
        "9527code/claude-sonnet-5-5": "Sonnet",
        "9527code/claude-haiku-5-5": "Haiku",
      },
      ["9527code/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("Code0"),
    settingsConfig: clawConfig("openai-completions", "https://code0.ai/v1", apiNebulaModels()),
    category: "aggregator",
    icon: "code0",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("code0/gpt-6.1-sol", "GPT-6.1 Sol"),
  },
  {
    ...namedProvider("TeamoRouter"),
    settingsConfig: clawConfig("openai-completions", "https://api.teamorouter.com/v1", fennoAiModels()),
    category: "aggregator",
    ...partner("teamorouter"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("teamorouter/gpt-6.1-sol", "GPT-6.1 Sol"),
  },
  {
    name: "TeamoRouter Claude",
    ...providerLinks["TeamoRouter"],
    settingsConfig: clawConfig(
      "anthropic-messages",
      "https://api.teamorouter.com",
      [
        {
          id: "claude-opus-5-5",
          name: "Claude Opus 5.5",
          reasoning: true,
          input: ["text", "image"],
          contextWindow: 1000000,
          maxTokens: 128000,
          cost: {
            input: 1.116,
            output: 5.58,
            cacheRead: 0.0558,
            cacheWrite: 1.395,
          },
        },
        {
          id: "claude-sonnet-5-5",
          name: "Claude Sonnet 5.5",
          reasoning: true,
          input: ["text", "image"],
          contextWindow: 1000000,
          maxTokens: 128000,
          cost: {
            input: 0.544,
            output: 2.72,
            cacheRead: 0.0544,
            cacheWrite: 0.68,
          },
        },
        reasoningModel("claude-fable-5-1", "Claude Fable 5.1", ["text", "image"], modelLimits(1000000, 128000, { input: 3, output: 15, cacheRead: 0.075, cacheWrite: 3.75 })),
      ],
    ),
    category: "aggregator",
    ...partner("teamorouter"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "teamorouter-claude/claude-opus-5-5",
      {
        "teamorouter-claude/claude-opus-5-5": "Opus",
        "teamorouter-claude/claude-sonnet-5-5": "Sonnet",
        "teamorouter-claude/claude-fable-5-1": "Fable",
      },
      ["teamorouter-claude/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("PPIO"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.ppio.com/openai/v1",
      [
        reasoningModel("deepseek/deepseek-v4.1-flash", "DeepSeek V4.1 Flash", ["text"], modelLimits(1048576, 393216, { input: 0.14, output: 0.29, cacheRead: 0.03 })),
        {
          id: "moonshotai/kimi-k3.1-pro",
          name: "Kimi K3.1 Pro",
          reasoning: true,
          input: ["text", "image"],
          contextWindow: 1048576,
        },
        reasoningModel("zai-org/glm-5.3", "GLM-5.3", ["text"], modelLimits(1000000, 128000)),
        reasoningModel("xiaomimimo/mimo-v2.6-pro", "MiMo V2.6 Pro", ["text", "image"], modelLimits(1048576, 131072)),
        {
          id: "qwen/qwen3.8-max",
          name: "Qwen3.8 Max",
          reasoning: true,
          contextWindow: 1000000,
        },
        {
          id: "minimax/minimax-m3.1-flash",
          name: "MiniMax M3.1 Flash",
          reasoning: true,
          input: ["text", "image"],
          contextWindow: 1000000,
        },
        {
          id: "stepfun/step-5-preview",
          name: "Step 5 Preview",
          reasoning: true,
          input: ["text", "image"],
          contextWindow: 1000000,
        },
      ],
    ),
    category: "aggregator",
    ...partner("ppio", "ppio", "#2874FF"),
    templateValues: apiKeyTemplate("sk-..."),
    suggestedDefaults: modelDefaults("ppio/deepseek/deepseek-v4.1-flash", "DeepSeek V4.1 Flash"),
  },
  {
    ...namedProvider("ClaudeCN"),
    settingsConfig: clawConfig("anthropic-messages", "https://claudecn.top", runApiModels()),
    category: "third_party",
    ...partner("claudecn"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "claudecn/claude-sonnet-5-5",
      {
        "claudecn/claude-opus-5-5": "Opus",
        "claudecn/claude-sonnet-5-5": "Sonnet",
        "claudecn/claude-haiku-5-5": "Haiku",
      },
    ),
  },
  {
    name: "火山 Agent Plan",
    family: "volcengine",
    planKey: "agentPlan",
    ...providerLinks["火山 Agent Plan"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://ark.cn-beijing.volces.com/api/plan/v3",
      volcengineAgentPlanModels(),
    ),
    category: "cn_official",
    ...partner("volcengine_agentplan", "huoshan", "#3370FF"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("ark_agentplan/ark-code-latest", "Ark Code"),
  },
  {
    name: "火山 Coding Plan",
    family: "volcengine",
    planKey: "codingPlan",
    ...providerLinks["火山 Coding Plan"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://ark.cn-beijing.volces.com/api/coding/v3",
      volcengineAgentPlanModels(),
    ),
    category: "cn_official",
    ...partner("volcengine_codingplan", "huoshan", "#3370FF"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("ark_codingplan/ark-code-latest", "Ark Code"),
  },
  {
    ...namedProvider("BytePlus"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://ark.ap-southeast.bytepluses.com/api/coding/v3",
      volcengineAgentPlanModels(),
    ),
    category: "cn_official",
    ...partner("byteplus", "byteplus", "#3370FF"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("byteplus/ark-code-latest", "Ark Code"),
  },
  {
    name: "Volcengine Doubao",
    family: "volcengine",
    planKey: "payg",
    nameKey: "providerForm.presets.doubaoseed",
    ...providerLinks["Volcengine Doubao"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://ark.cn-beijing.volces.com/api/v3",
      [
        {
          id: "doubao-seed-2-1-pro-260915",
          name: "DouBao Seed 2.1 Pro",
          contextWindow: 262144,
          cost: { input: 0.84, output: 4.2 },
        },
      ],
    ),
    category: "cn_official",
    ...partner("doubaoseed", "doubao", "#3370FF"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("doubaoseed/doubao-seed-2-1-pro-260915", "DouBao"),
  },
  {
    name: "SiliconFlow",
    family: "siliconflow",
    regionKey: "cn",
    ...providerLinks["SiliconFlow"],
    settingsConfig: {
      baseUrl: "https://api.siliconflow.cn/v1",
      apiKey: "",
      api: "openai-completions",
      // 国内站 M2.5 已于 2026-09-11 下线，与 Codex/OpenCode 同换 V4 Flash
      models: [
        reasoningModel("deepseek-ai/DeepSeek-V4-Flash", "DeepSeek V4 Flash", ["text"], modelLimits(1048576, 384000)),
      ],
    },
    category: "aggregator",
    ...partner("siliconflow", "siliconflow", "#6E29F6"),
    templateValues: apiKeyTemplate("sk-..."),
    suggestedDefaults: modelDefaults("siliconflow/deepseek-ai/DeepSeek-V4-Flash", "DeepSeek"),
  },
  {
    name: "SiliconFlow en",
    family: "siliconflow",
    regionKey: "intl",
    ...providerLinks["SiliconFlow en"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.siliconflow.com/v1",
      [
        {
          id: "MiniMaxAI/MiniMax-M3",
          name: "MiniMax M3",
          contextWindow: 1048576,
          cost: { input: 0.3, output: 1.2, cacheRead: 0.06, cacheWrite: 0.375 },
        },
      ],
    ),
    category: "aggregator",
    ...partner("siliconflow", "siliconflow", "#000000"),
    templateValues: apiKeyTemplate("sk-..."),
    suggestedDefaults: modelDefaults("siliconflow-en/MiniMaxAI/MiniMax-M3", "MiniMax"),
  },
  {
    ...namedProvider("A6API"),
    settingsConfig: clawConfig("openai-completions", "https://api.a6api.vip/v1", apiNebulaModels()),
    category: "aggregator",
    ...partner("a6api"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("a6api/gpt-6.1-sol", "GPT-6.1 Sol"),
  },
  {
    name: "Compshare",
    family: "compshare",
    planKey: "payg",
    nameKey: "providerForm.presets.ucloud",
    ...providerLinks["Compshare"],
    settingsConfig: clawConfig("anthropic-messages", "https://api.modelverse.cn/v1", compshareModels()),
    category: "aggregator",
    isPartner: true, // 合作伙伴
    partnerPromotionKey: "ucloud", // 促销信息 i18n key
    icon: "ucloud",
    iconColor: "#000000",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("compshare/claude-opus-5-5", "Opus"),
  },
  {
    name: "Compshare Coding Plan",
    family: "compshare",
    planKey: "codingPlan",
    nameKey: "providerForm.presets.ucloudCoding",
    ...providerLinks["Compshare"],
    settingsConfig: clawConfig("anthropic-messages", "https://cp.compshare.cn/v1", compshareModels()),
    category: "aggregator",
    isPartner: true, // 合作伙伴
    partnerPromotionKey: "ucloud", // 促销信息 i18n key（复用）
    icon: "ucloud",
    iconColor: "#000000",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("compshare-coding/claude-opus-5-5", "Opus"),
  },
  {
    ...namedProvider("CCSub"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://www.ccsub.net/v1",
      [
        {
          id: "gpt-6.1-sol",
          name: "GPT-6.1 Sol",
          contextWindow: 272000,
          cost: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
          maxTokens: 128000,
        },
        {
          id: "gpt-6-astra",
          name: "GPT-6 Astra",
          contextWindow: 272000,
          cost: { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 },
          maxTokens: 128000,
        },
        {
          id: "gpt-6-luna",
          name: "GPT-6 Luna",
          contextWindow: 272000,
          cost: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
          maxTokens: 128000,
        },
      ],
    ),
    category: "aggregator",
    isPartner: true,
    icon: "ccsub",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "ccsub/gpt-6.1-sol",
      {
        "ccsub/gpt-6.1-sol": "GPT-6.1 Sol",
        "ccsub/gpt-6-astra": "GPT-6 Astra",
      },
    ),
  },
  {
    ...namedProvider("SSSAiCode"),
    settingsConfig: clawConfig("anthropic-messages", "https://node-hk.sssaicodeapi.com/api", aiCodeMirrorModels()),
    category: "third_party",
    ...partner("sssaicode", "sssaicode", "#000000"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "sssaicode/claude-opus-5-5",
      {
        "sssaicode/claude-opus-5-5": "Opus",
        "sssaicode/claude-sonnet-5-5": "Sonnet",
      },
      ["sssaicode/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("SoleAPI"),
    settingsConfig: clawConfig("anthropic-messages", "https://soleapi.com", openModelModels()),
    category: "aggregator",
    ...partner("soleapi"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "soleapi/claude-opus-5-5",
      {
        "soleapi/claude-opus-5-5": "Opus",
        "soleapi/claude-sonnet-5-5": "Sonnet",
        "soleapi/claude-haiku-5-5": "Haiku",
      },
      ["soleapi/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("Micu"),
    settingsConfig: clawConfig("anthropic-messages", "https://www.micuapi.ai", compshareModels()),
    category: "third_party",
    ...partner("micu", "micu", "#000000"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("micu/claude-opus-5-5", "Opus"),
  },
  {
    ...namedProvider("RightCode"),
    settingsConfig: clawConfig("anthropic-messages", "https://www.rightapi.ai/claude", aiCodeMirrorModels()),
    category: "third_party",
    ...partner("rightcode", "rc", "#E96B2C"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "rightcode/claude-opus-5-5",
      {
        "rightcode/claude-opus-5-5": "Opus",
        "rightcode/claude-sonnet-5-5": "Sonnet",
      },
      ["rightcode/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("Cubence"),
    settingsConfig: clawConfig("anthropic-messages", "https://api.cubence.com", aiCodeMirrorModels()),
    category: "third_party",
    ...partner("cubence", "cubence", "#000000"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "cubence/claude-opus-5-5",
      {
        "cubence/claude-opus-5-5": "Opus",
        "cubence/claude-sonnet-5-5": "Sonnet",
      },
      ["cubence/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("CrazyRouter"),
    settingsConfig: clawConfig("anthropic-messages", "https://cn.crazyrouter.com/v1", packyCodeModels()),
    category: "third_party",
    ...partner("crazyrouter", "crazyrouter", "#000000"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "crazyrouter/claude-opus-5-5",
      {
        "crazyrouter/claude-opus-5-5": "Opus",
        "crazyrouter/claude-sonnet-5-5": "Sonnet",
      },
      ["crazyrouter/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("DMXAPI"),
    settingsConfig: clawConfig("anthropic-messages", "https://www.dmxapi.cn", aiCodeMirrorModels()),
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "dmxapi",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "dmxapi/claude-opus-5-5",
      {
        "dmxapi/claude-opus-5-5": "Opus",
        "dmxapi/claude-sonnet-5-5": "Sonnet",
      },
      ["dmxapi/claude-sonnet-5-5"],
    ),
    icon: "dmxapi",
  },
  {
    ...namedProvider("XycAi"),
    settingsConfig: clawConfig("openai-completions", "https://apicdn.xycai.us/v1", apiNebulaModels()),
    category: "aggregator",
    ...partner("xycai"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("xycai/gpt-6.1-sol", "GPT-6.1 Sol"),
  },
  {
    ...namedProvider("Modelflare"),
    // Chat Completions + /v1（docs.modelflare.dev/guides/endpoints，
    // 2026-10-15 核对）；阵容同 OpenCode
    settingsConfig: clawConfig("openai-completions", "https://modelflare.dev/v1", modelflareModels()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "modelflare/gpt-6.1-sol",
      "GPT-6.1 Sol",
      ["modelflare/gpt-6-astra"],
    ),
    ...partner("modelflare"),
  },
  {
    ...namedProvider("AllTokens"),
    // Sub2API 网关：Key 绑定单个分组，须用 GPT 分组的 Key；GPT 账号池原生走
    // Responses（分组与模型见 alltokens.cc/api/v1/model-plaza，2026-10-17 核对）
    settingsConfig: clawConfig("openai-responses", "https://alltokens.cc/v1", modelflareModels()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "alltokens/gpt-6.1-sol",
      "GPT-6.1 Sol",
      ["alltokens/gpt-6-astra"],
    ),
    ...partner("alltokens"),
  },
  {
    name: "AllTokens SI",
    websiteUrl: "https://alltokens.si",
    // 站点关闭了个人注册（/api/status 的 register_enabled=false），只能企业注册
    apiKeyUrl: "https://alltokens.si/enterprise-register",
    // new-api 网关，目录见 alltokens.si/api/pricing（2026-10-19 核对）：GPT 分组
    // 只声明 Chat Completions，窗口按中转口径封顶 272K
    settingsConfig: clawConfig(
      "openai-completions",
      "https://alltokens.si/v1",
      [
        reasoningModel("gpt-6.1-sol", "GPT-6.1 Sol", ["text", "image"], modelLimits(272000, 128000)),
        reasoningModel("gpt-6-astra", "GPT-6 Astra", ["text", "image"], modelLimits(272000, 128000)),
      ],
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "alltokens-si/gpt-6.1-sol",
      "GPT-6.1 Sol",
      ["alltokens-si/gpt-6-astra"],
    ),
    ...partner("alltokens_si", "alltokens-si"),
  },
  {
    ...namedProvider("APIONE"),
    // 文档 apione.ai/docs/guides/codex.md：base_url=https://api.apione.ai/v1、wire_api=responses；
    // gpt-6.2-sol 见模型广场 apione.ai/zh/models（2026-11-28），/v1/models 要 Key，未用真 Key 验证
    settingsConfig: clawConfig(
      "openai-responses",
      "https://api.apione.ai/v1",
      [
        reasoningModel("gpt-6.2-sol", "GPT-6.2 Sol", ["text", "image"], modelLimits(272000, 128000)),
      ],
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("apione/gpt-6.2-sol", "GPT-6.2 Sol"),
    ...partner("apione"),
  },
  {
    ...namedProvider("FastAIToken"),
    // Sub2API 网关：Key 绑定分组，GPT 要用 OpenAI 分组的 Key（docs.fastaitoken.com/docs/api-manual）；
    // 模型列表要登录才能看，模型 ID 取自官方文档示例 gpt-6.1-sol，未用真 Key 验证
    settingsConfig: clawConfig(
      "openai-responses",
      "https://www.fastaitoken.com/v1",
      [
        reasoningModel("gpt-6.1-sol", "GPT-6.1 Sol", ["text", "image"], modelLimits(272000, 128000)),
      ],
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("fastaitoken/gpt-6.1-sol", "GPT-6.1 Sol"),
    ...partner("fastaitoken"),
  },
  // ===== 非赞助商预设：应用内展示按显示名排序，此处文件顺序不影响展示 =====
  {
    name: "Tu-zi",
    nameKey: "providerForm.presets.tuzi",
    ...providerLinks["Tu-zi"],
    settingsConfig: clawConfig("anthropic-messages", "https://api.tu-zi.com", api88Models()),
    category: "aggregator",
    icon: "tuzi",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "tuzi/claude-opus-5-5",
      {
        "tuzi/claude-opus-5-5": "Opus",
        "tuzi/claude-sonnet-5-5": "Sonnet",
        "tuzi/claude-haiku-5-5": "Haiku",
      },
      ["tuzi/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("Amux"),
    settingsConfig: clawConfig("openai-completions", "https://api.amux.ai/v1", apiNebulaModels()),
    category: "aggregator",
    icon: "amux",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("amux/gpt-6.1-sol", "GPT-6.1 Sol"),
  },
  {
    ...namedProvider("AtlasCloud"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.atlascloud.ai/v1",
      [
        reasoningModel("zai-org/glm-5.3", "GLM-5.3", ["text"], modelLimits(1000000, 128000)),
        reasoningModel("zai-org/glm-5.3-flash", "GLM-5.3 Flash", ["text", "image"], modelLimits(1000000, 128000)),
        {
          id: "moonshotai/kimi-k3",
          name: "Kimi K3",
          reasoning: true,
          input: ["text", "image"],
          contextWindow: 1048576,
        },
      ],
    ),
    category: "aggregator",
    icon: "atlascloud",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: {
      model: {
        primary: "atlascloud/zai-org/glm-5.3",
      },
    },
  },
  {
    // 平台 OpenClaw 指南：anthropic-messages 协议 baseUrl 不带 /v1（指南里
    // "去掉 /v2 后缀"是笔误，/v2/* 实测全 404）。定价取模型市场标价（USD）。
    ...namedProvider("Soshow"),
    settingsConfig: clawConfig(
      "anthropic-messages",
      "https://maas.so-show.com",
      [
        {
          id: "claude-opus-5",
          name: "Claude Opus 5",
          contextWindow: 1000000,
          cost: { input: 5, output: 25 },
        },
        {
          id: "claude-sonnet-5",
          name: "Claude Sonnet 5",
          contextWindow: 1000000,
          cost: { input: 3, output: 15 },
        },
      ],
    ),
    category: "aggregator",
    icon: "soshow",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "soshow/claude-opus-5",
      {
        "soshow/claude-opus-5": "Opus",
        "soshow/claude-sonnet-5": "Sonnet",
      },
      ["soshow/claude-sonnet-5"],
    ),
  },
  {
    ...namedProvider("DeepSeek"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.deepseek.com/v1",
      [
        {
          id: "deepseek-flash",
          name: "DeepSeek V4.1 Flash",
          contextWindow: 1000000,
          cost: { input: 0.3, output: 1.2, cacheRead: 0.006, cacheWrite: 0 },
          input: ["text", "image"],
          reasoning: true,
          maxTokens: 384000,
        },
      ],
    ),
    category: "cn_official",
    icon: "deepseek",
    iconColor: "#1E88E5",
    templateValues: apiKeyTemplate("sk-..."),
    suggestedDefaults: modelDefaults("deepseek/deepseek-flash", "Flash"),
  },
  {
    name: "Zhipu GLM",
    family: "zhipu",
    regionKey: "cn",
    ...providerLinks["Zhipu GLM"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://open.bigmodel.cn/api/coding/paas/v4",
      zhipuGlmModels(),
    ),
    category: "cn_official",
    icon: "zhipu",
    iconColor: "#0F62FE",
    templateValues: {
      baseUrl: baseUrlField("https://open.bigmodel.cn/api/coding/paas/v4"),
      ...apiKeyTemplate(),
    },
    suggestedDefaults: clawDefault("zhipu/glm-5.3", "GLM"),
  },
  {
    name: "Zhipu GLM en",
    family: "zhipu",
    regionKey: "intl",
    ...providerLinks["Zhipu GLM en"],
    settingsConfig: clawConfig("openai-completions", "https://api.z.ai/api/coding/paas/v4", zhipuGlmModels()),
    category: "cn_official",
    icon: "zhipu",
    iconColor: "#0F62FE",
    templateValues: {
      baseUrl: baseUrlField("https://api.z.ai/api/coding/paas/v4"),
      ...apiKeyTemplate(),
    },
    suggestedDefaults: clawDefault("zhipu-en/glm-5.3", "GLM"),
  },
  {
    // 腾讯云 Token Plan 个人版（1823/130060，2026-08-21 版）：通用 + Hy 两
    // 系列共用同一端点与 API Key；Auto 智能路由调用 ID 是 tc-code-latest。
    // 模型条目照官方 OpenClaw 接入页（1823/130062，2026-08-27 版）原样：
    // cost 全零、ctx/maxTokens 为官方 OpenClaw 口径（≠平台模型列表页，如
    // deepseek 1000000≠1048576，勿按平台口径"修正"）。kimi-k2.5 官方
    // 2026-08-31 下线不收（接入页仍列，随阵容口径弃用）。超出接入页的
    // minimax-m2.7/glm-5.1/glm-5.2/hy3 按平台模型列表页（1300/78934）补
    // maxTokens；hy3 reasoning:true 与 hy3-preview 一致（Preserved Thinking）
    name: "Tencent Token Plan",
    family: "tencent",
    planKey: "tokenPlan",
    regionKey: "cn",
    ...providerLinks["Tencent Token Plan"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.lkeap.cloud.tencent.com/plan/v3",
      [
        {
          id: "tc-code-latest",
          name: "Auto",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 196608,
          maxTokens: 32768,
        },
        {
          id: "deepseek-v4-flash-202605",
          name: "DeepSeek V4 Flash",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1000000,
          maxTokens: 384000,
        },
        // 接入页未列：maxTokens 按平台列表（128k）；reasoning 同族接入页口径
        {
          id: "minimax-m2.7",
          name: "MiniMax M2.7",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 200000,
          maxTokens: 131072,
        },
        {
          id: "glm-5",
          name: "GLM-5",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 202752,
          maxTokens: 16384,
        },
        // 接入页未列：maxTokens 按平台列表（128k）；reasoning 同族接入页口径
        {
          id: "glm-5.1",
          name: "GLM-5.1",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 200000,
          maxTokens: 131072,
        },
        // 接入页未列：maxTokens 按平台列表（128k，与企业版接入页 131072 一致）
        {
          id: "glm-5.2",
          name: "GLM-5.2",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 131072,
        },
        // 接入页未列：hy3 与 hy3-preview 同模型（preview 调用自动路由至
        // hy3），reasoning/口径随接入页 hy3-preview；maxTokens 按平台列表
        reasoningModel("hy3", "Hy3", ["text"], {
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 256000, maxTokens: 131072,
        }),
        reasoningModel("hy3-preview", "Hy3 Preview", ["text"], {
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 262144, maxTokens: 131072,
        }),
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    templateValues: {
      baseUrl: baseUrlField("https://api.lkeap.cloud.tencent.com/plan/v3"),
      ...apiKeyTemplate(),
    },
    suggestedDefaults: modelDefaults("tencent-tokenplan/tc-code-latest", "Auto"),
  },
  {
    // 国际站（新加坡地域）个人版（intl 1300/81315，2026-08-20 版）：Auto
    // 调用 ID 是 auto（≠国内 tc-code-latest），阵容不同（无 GLM-5/5.1/
    // Hy3）。端点用国际站文档钦定的 tencentcloudmaas.com 域；Key 按站独立。
    // 个人版无国际站专属 OpenClaw 接入页：auto/glm-5.2/minimax-m3 取自
    // 企业版接入页（1300/81503）口径、deepseek 取自国内个人版接入页
    //（1823/130062）口径，cost 全零；kimi-k2.6 接入页未列，maxTokens 按
    // 平台模型列表页（1300/78934，256k）
    name: "Tencent Token Plan (Intl)",
    family: "tencent",
    planKey: "tokenPlan",
    regionKey: "intl",
    ...providerLinks["Tencent Token Plan (Intl)"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://tokenhub-intl.tencentcloudmaas.com/plan/v3",
      [
        {
          id: "auto",
          name: "Auto",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 196608,
          maxTokens: 32768,
        },
        {
          id: "glm-5.2",
          name: "GLM-5.2",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 131072,
        },
        // 接入页未列：maxTokens 按平台列表（256k）；reasoning 同族接入页口径
        {
          id: "kimi-k2.6",
          name: "Kimi K2.6",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 262144,
          maxTokens: 262144,
        },
        {
          id: "deepseek-v4-flash-202605",
          name: "DeepSeek V4 Flash",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1000000,
          maxTokens: 384000,
        },
        {
          id: "minimax-m3",
          name: "MiniMax M3",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 32768,
        },
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    templateValues: {
      baseUrl: baseUrlField("https://tokenhub-intl.tencentcloudmaas.com/plan/v3"),
      ...apiKeyTemplate(),
    },
    suggestedDefaults: modelDefaults("tencent-tokenplan-intl/auto", "Auto"),
  },
  {
    // Token Plan 企业版专业套餐（1823/130659，2026-08-25 版，广州地域）：
    // 模型条目照官方企业版 OpenClaw 接入页（1300/81503，Pro 块）原样
    //（cost 全零、ctx/maxTokens 为官方 OpenClaw 口径）；glm-5/deepseek
    // 带日期对取个人版接入页（1823/130062）口径；接入页未列的
    // glm-5.3/glm-5.1/glm-5-turbo/kimi-k2.6/minimax-m2.7/deepseek-*-0731/
    // -0813 按平台模型列表页（1300/78934）补 maxTokens、reasoning 随同族
    // 接入页口径（全 false）。kimi-k2.5 官方 2026-08-31 下线不收；
    // minimax-m2.5 官方已除名且平台计划下线，2026-09-07 从全部 app 移除
    name: "Tencent Token Plan Enterprise Pro",
    family: "tencent",
    planKey: "enterprisePro",
    regionKey: "cn",
    ...providerLinks["Tencent Token Plan Enterprise Pro"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://tokenhub.tencentmaas.com/plan/v3",
      [
        {
          id: "auto",
          name: "Auto",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 196608,
          maxTokens: 32768,
        },
        // 接入页未列：maxTokens 按平台列表（128k）
        {
          id: "glm-5.3",
          name: "GLM-5.3",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 131072,
        },
        {
          id: "glm-5.2",
          name: "GLM-5.2",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 131072,
        },
        {
          id: "glm-5",
          name: "GLM-5",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 202752,
          maxTokens: 16384,
        },
        // 接入页未列：maxTokens 按平台列表（128k）
        {
          id: "glm-5.1",
          name: "GLM-5.1",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 200000,
          maxTokens: 131072,
        },
        // 接入页未列：maxTokens 按平台列表（128k）
        {
          id: "glm-5-turbo",
          name: "GLM-5 Turbo",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 200000,
          maxTokens: 131072,
        },
        {
          id: "kimi-k2.7-code",
          name: "Kimi K2.7 Code",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 262144,
          maxTokens: 262144,
        },
        {
          id: "kimi-k2.7-code-highspeed",
          name: "Kimi K2.7 Code HighSpeed",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 262144,
          maxTokens: 262144,
        },
        // 接入页未列：maxTokens 按平台列表（256k）
        {
          id: "kimi-k2.6",
          name: "Kimi K2.6",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 262144,
          maxTokens: 262144,
        },
        {
          id: "minimax-m3",
          name: "MiniMax M3",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 32768,
        },
        {
          id: "deepseek-v4-flash",
          name: "DeepSeek V4 Flash",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 393216,
        },
        // 接入页未列：maxTokens 按平台列表（384k，与企业版接入页同口径）
        {
          id: "deepseek-v4-flash-0731",
          name: "DeepSeek V4 Flash 0731 GA",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 393216,
        },
        {
          id: "deepseek-v4-flash-202605",
          name: "DeepSeek V4 Flash Official",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 393216,
        },
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    templateValues: {
      baseUrl: baseUrlField("https://tokenhub.tencentmaas.com/plan/v3"),
      ...apiKeyTemplate(),
    },
    suggestedDefaults: modelDefaults("tencent-tokenplan-epro/auto", "Auto"),
  },
  {
    // 国际站企业版专业套餐（intl 1300/81489，2026-08-26 版，新加坡地域）：
    // 阵容为广州地域子集（无 GLM-5/5.1/5-Turbo、Kimi-K2.6、MiniMax-M2.7）。
    // 模型条目照官方企业版 OpenClaw 接入页（1300/81503，Pro 块）原样
    //（cost 全零）；接入页未列的 glm-5.3/deepseek-*-0731/-0813 按平台
    // 模型列表页（1300/78934）补 maxTokens、reasoning 随同族口径
    name: "Tencent Token Plan Enterprise Pro (Intl)",
    family: "tencent",
    planKey: "enterprisePro",
    regionKey: "intl",
    ...providerLinks["Tencent Token Plan Enterprise Pro (Intl)"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://tokenhub-intl.tencentcloudmaas.com/plan/v3",
      [
        {
          id: "auto",
          name: "Auto",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 196608,
          maxTokens: 32768,
        },
        // 接入页未列：maxTokens 按平台列表（128k）
        {
          id: "glm-5.3",
          name: "GLM-5.3",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 131072,
        },
        {
          id: "glm-5.2",
          name: "GLM-5.2",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 131072,
        },
        {
          id: "minimax-m3",
          name: "MiniMax M3",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 32768,
        },
        {
          id: "kimi-k2.7-code",
          name: "Kimi K2.7 Code",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 262144,
          maxTokens: 262144,
        },
        {
          id: "kimi-k2.7-code-highspeed",
          name: "Kimi K2.7 Code HighSpeed",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 262144,
          maxTokens: 262144,
        },
        {
          id: "deepseek-v4-flash",
          name: "DeepSeek V4 Flash",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 393216,
        },
        // 接入页未列：maxTokens 按平台列表（384k，与企业版接入页同口径）
        {
          id: "deepseek-v4-flash-0731",
          name: "DeepSeek V4 Flash 0731 GA",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 393216,
        },
        {
          id: "deepseek-v4-flash-202605",
          name: "DeepSeek V4 Flash Official",
          reasoning: false,
          input: ["text"],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 1048576,
          maxTokens: 393216,
        },
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    templateValues: {
      baseUrl: baseUrlField("https://tokenhub-intl.tencentcloudmaas.com/plan/v3"),
      ...apiKeyTemplate(),
    },
    suggestedDefaults: modelDefaults("tencent-tokenplan-epro-intl/auto", "Auto"),
  },
  {
    // Token Plan 企业版轻享套餐（1823/131173，2026-08-28 版）：仅 Auto 模型。
    // 条目照官方企业版 OpenClaw 接入页（1300/81503，Lite 块）原样
    name: "Tencent Token Plan Enterprise Lite",
    family: "tencent",
    planKey: "enterpriseLite",
    regionKey: "cn",
    ...providerLinks["Tencent Token Plan Enterprise Pro"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://tokenhub.tencentmaas.com/plan/v3",
      tencentTokenPlanEnterpriseLiteModels(),
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    templateValues: {
      baseUrl: baseUrlField("https://tokenhub.tencentmaas.com/plan/v3"),
      ...apiKeyTemplate(),
    },
    suggestedDefaults: modelDefaults("tencent-tokenplan-elite/auto", "Auto"),
  },
  {
    // 国际站企业版轻享套餐（intl 1300/81490）：新加坡地域（资源调度范围
    // Global），仅 Auto 模型。条目照官方企业版 OpenClaw 接入页
    //（1300/81503，Lite 块）原样
    name: "Tencent Token Plan Enterprise Lite (Intl)",
    family: "tencent",
    planKey: "enterpriseLite",
    regionKey: "intl",
    ...providerLinks["Tencent Token Plan Enterprise Pro (Intl)"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://tokenhub-intl.tencentcloudmaas.com/plan/v3",
      tencentTokenPlanEnterpriseLiteModels(),
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    templateValues: {
      baseUrl: baseUrlField("https://tokenhub-intl.tencentcloudmaas.com/plan/v3"),
      ...apiKeyTemplate(),
    },
    suggestedDefaults: modelDefaults("tencent-tokenplan-elite-intl/auto", "Auto"),
  },
  {
    // 千帆 Token Plan 个人版（2026-07-13 起替代 Coding Plan 发售）。模型
    // 条目照官方 OpenClaw 接入页（2026-07-22 版）原样：cost/窗口 98304/
    // maxTokens 65536 均为官方钦定的 OpenClaw 口径（≠平台模型列表页 1M，
    // 与智谱预设 128000≠平台 200K 同款惯例，勿按平台口径"修正"）
    ...namedProvider("Baidu Qianfan Token Plan"),
    settingsConfig: {
      baseUrl: "https://qianfan.baidubce.com/v2/tokenplan/personal",
      apiKey: "",
      api: "openai-completions",
      // 2026-10-25 起 DeepSeek 一律用 Flash（Pro 贵且效果不如 Flash）：
      // 模型换成同套餐的 deepseek-v4-flash；官方接入页只给了 Pro 的 cost，
      // Flash 未核对故不写，窗口沿用官方 OpenClaw 口径
      models: [
        {
          id: "deepseek-v4-flash",
          name: "deepseek-v4-flash",
          reasoning: false,
          input: ["text"],
          contextWindow: 98304,
          maxTokens: 65536,
        },
      ],
    },
    category: "cn_official",
    icon: "baidu",
    iconColor: "#2932E1",
    templateValues: {
      baseUrl: baseUrlField("https://qianfan.baidubce.com/v2/tokenplan/personal"),
      ...apiKeyTemplate(),
    },
    suggestedDefaults: modelDefaults("qianfan-tokenplan/deepseek-v4-flash", "DeepSeek"),
  },
  {
    name: "千问AI平台",
    family: "qianwen",
    planKey: "payg",
    ...providerLinks["千问AI平台"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://maas.qianwenaiapi.com/compatible-mode/v1",
      [
        {
          id: "qwen3.8-max",
          name: "Qwen3.8 Max",
          contextWindow: 983616,
        },
      ],
    ),
    category: "cn_official",
    icon: "qianwenai",
    iconColor: "#624AFF",
    templateValues: {
      baseUrl: baseUrlField("https://maas.qianwenaiapi.com/compatible-mode/v1"),
      ...apiKeyTemplate("sk-..."),
    },
    suggestedDefaults: clawDefault("qwen/qwen3.8-max", "Qwen"),
  },
  {
    name: "千问AI平台 Token Plan",
    family: "qianwen",
    planKey: "tokenPlan",
    ...providerLinks["千问AI平台 Token Plan"],
    settingsConfig: clawConfig(
      "anthropic-messages",
      "https://token-plan.maas.qianwenaiapi.com/apps/anthropic",
      [
        reasoningModel("qwen3.8-max", "Qwen3.8 Max", ["text", "image"], modelLimits(983616, 131072)),
        reasoningModel("qwen3.8-flash", "Qwen3.8 Flash", ["text", "image"], modelLimits(983616, 131072)),
      ],
    ),
    category: "cn_official",
    icon: "qianwenai",
    iconColor: "#624AFF",
    templateValues: {
      baseUrl: baseUrlField("https://token-plan.maas.qianwenaiapi.com/apps/anthropic"),
      ...apiKeyTemplate("sk-..."),
    },
    suggestedDefaults: modelDefaults(
      "qianwenai-token-plan/qwen3.8-max",
      {
        "qianwenai-token-plan/qwen3.8-max": "Qwen3.8 Max",
        "qianwenai-token-plan/qwen3.8-flash": "Qwen3.8 Flash",
      },
    ),
  },
  // ===== QwenCloud（DashScope 国际站）=====
  // 与上面国内条目是两套独立站点：域名、控制台、密钥互不通用。
  // QwenCloud 与 Token Plan 都走 anthropic-messages，地址比 Claude Code 的
  // 多一段 /v1；国内 Token Plan 是唯一例外，官方文档给的就是不带 /v1 的
  // /apps/anthropic，勿照搬国际站补齐。
  // modelCatalog 必须逐条覆盖 models：OpenClaw 把 agents.defaults.models
  // 当白名单，漏写的模型会在客户端里被隐藏。
  {
    name: "QwenCloud",
    family: "qwencloud",
    planKey: "payg",
    ...providerLinks["QwenCloud"],
    settingsConfig: clawConfig(
      "anthropic-messages",
      "https://ap-southeast-1.maas.qwencloudapi.com/apps/anthropic/v1",
      qwenCloudModels(),
    ),
    category: "cn_official",
    icon: "qwencloud",
    iconColor: "#6336E7",
    templateValues: {
      baseUrl: {
        label: "Base URL",
        placeholder:
          "https://ap-southeast-1.maas.qwencloudapi.com/apps/anthropic/v1",
        defaultValue:
          "https://ap-southeast-1.maas.qwencloudapi.com/apps/anthropic/v1",
        editorValue: "",
      },
      apiKey: {
        label: "API Key",
        placeholder: "sk-...",
        editorValue: "",
      },
    },
    suggestedDefaults: modelDefaults(
      "qwencloud/qwen3.8-max",
      {
        "qwencloud/qwen3.8-max": "Qwen3.8 Max",
        "qwencloud/qwen3.8-flash": "Qwen3.8 Flash",
        "qwencloud/qwen3.7-max": "Qwen3.7 Max",
      },
    ),
  },
  {
    name: "QwenCloud For Coding",
    family: "qwencloud",
    planKey: "coding",
    ...providerLinks["QwenCloud For Coding"],
    settingsConfig: clawConfig(
      "anthropic-messages",
      "https://coding-intl.dashscope.aliyuncs.com/apps/anthropic/v1",
      [
        {
          id: "qwen3.7-plus",
          name: "Qwen3.7 Plus",
          input: ["text", "image"],
          contextWindow: 1000000,
          maxTokens: 65536,
        },
        {
          id: "qwen3.6-plus",
          name: "Qwen3.6 Plus",
          input: ["text", "image"],
          contextWindow: 1000000,
          maxTokens: 65536,
        },
        {
          id: "qwen3-coder-plus",
          name: "Qwen3 Coder Plus",
          input: ["text"],
          contextWindow: 131072,
          maxTokens: 65536,
        },
      ],
    ),
    category: "cn_official",
    icon: "qwencloud",
    iconColor: "#6336E7",
    templateValues: {
      baseUrl: {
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
    suggestedDefaults: modelDefaults(
      "qwencloud-coding/qwen3.7-plus",
      {
        "qwencloud-coding/qwen3.7-plus": "Qwen3.7 Plus",
        "qwencloud-coding/qwen3.6-plus": "Qwen3.6 Plus",
        "qwencloud-coding/qwen3-coder-plus": "Qwen3 Coder Plus",
      },
    ),
  },
  {
    name: "QwenCloud Token Plan",
    family: "qwencloud",
    planKey: "tokenPlan",
    ...providerLinks["QwenCloud Token Plan"],
    settingsConfig: clawConfig(
      "anthropic-messages",
      "https://token-plan.maas.qwencloudapi.com/apps/anthropic/v1",
      qwenCloudModels(),
    ),
    category: "cn_official",
    icon: "qwencloud",
    iconColor: "#6336E7",
    templateValues: {
      baseUrl: {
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
    suggestedDefaults: modelDefaults(
      "qwencloud-token-plan/qwen3.8-max",
      {
        "qwencloud-token-plan/qwen3.8-max": "Qwen3.8 Max",
        "qwencloud-token-plan/qwen3.8-flash": "Qwen3.8 Flash",
        "qwencloud-token-plan/qwen3.7-max": "Qwen3.7 Max",
      },
    ),
  },
  {
    name: "StepFun",
    family: "stepfun",
    regionKey: "cn",
    ...providerLinks["StepFun"],
    settingsConfig: clawConfig("openai-completions", "https://api.stepfun.com/step_plan/v1", stepFunModels()),
    category: "cn_official",
    icon: "stepfun",
    iconColor: "#16D6D2",
    templateValues: {
      baseUrl: baseUrlField("https://api.stepfun.com/step_plan/v1"),
      ...apiKeyTemplate("step-..."),
    },
    suggestedDefaults: modelDefaults(
      "stepfun/step-3.5-flash-2603",
      {
        "stepfun/step-3.5-flash-2603": "StepFun",
        "stepfun/step-3.5-flash": "StepFun Flash",
      },
    ),
  },
  {
    name: "StepFun en",
    family: "stepfun",
    regionKey: "intl",
    ...providerLinks["StepFun en"],
    settingsConfig: clawConfig("openai-completions", "https://api.stepfun.ai/step_plan/v1", stepFunModels()),
    category: "cn_official",
    icon: "stepfun",
    iconColor: "#16D6D2",
    templateValues: {
      baseUrl: baseUrlField("https://api.stepfun.ai/step_plan/v1"),
      ...apiKeyTemplate("step-..."),
    },
    suggestedDefaults: modelDefaults(
      "stepfun-en/step-3.5-flash-2603",
      {
        "stepfun-en/step-3.5-flash-2603": "StepFun",
        "stepfun-en/step-3.5-flash": "StepFun Flash",
      },
    ),
  },
  {
    name: "MiniMax",
    family: "minimax",
    regionKey: "cn",
    ...providerLinks["MiniMax"],
    settingsConfig: clawConfig("openai-completions", "https://api.minimax.cn/v1", miniMaxModels()),
    category: "cn_official",
    theme: {
      backgroundColor: "#f64551",
      textColor: "#FFFFFF",
    },
    icon: "minimax",
    iconColor: "#FF6B6B",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("minimax/MiniMax-M3.1-Flash", "MiniMax"),
  },
  {
    name: "MiniMax en",
    family: "minimax",
    regionKey: "intl",
    ...providerLinks["MiniMax en"],
    settingsConfig: clawConfig("openai-completions", "https://api.minimax.io/v1", miniMaxModels()),
    category: "cn_official",
    theme: {
      backgroundColor: "#f64551",
      textColor: "#FFFFFF",
    },
    icon: "minimax",
    iconColor: "#FF6B6B",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("minimax-en/MiniMax-M3.1-Flash", "MiniMax"),
  },
  {
    name: "StreamLake",
    family: "streamlake",
    regionKey: "cn",
    ...providerLinks["StreamLake"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://wanqing.streamlakeapi.com/api/gateway/v1/endpoints",
      streamLakeModels(),
    ),
    category: "cn_official",
    icon: "streamlake",
    templateValues: apiKeyTemplate(),
  },
  {
    name: "StreamLake en",
    family: "streamlake",
    regionKey: "intl",
    ...providerLinks["StreamLake en"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://vanchin.streamlake.ai/api/gateway/v1/endpoints",
      streamLakeModels(),
    ),
    category: "cn_official",
    icon: "streamlake",
    templateValues: apiKeyTemplate(),
  },
  {
    ...namedProvider("Longcat"),
    settingsConfig: {
      baseUrl: "https://api.longcat.chat/openai/v1",
      apiKey: "",
      api: "openai-completions",
      authHeader: true,
      models: [
        {
          id: "LongCat-2.0",
          name: "LongCat 2.0",
          reasoning: false,
          input: ["text"],
          contextWindow: 1048576,
          maxTokens: 131072,
          compat: { maxTokensField: "max_tokens" },
          cost: { input: 0.75, output: 2.95, cacheRead: 0.015 },
        },
      ],
    },
    category: "cn_official",
    icon: "longcat",
    iconColor: "#29E154",
    templateValues: {
      baseUrl: baseUrlField("https://api.longcat.chat/openai/v1"),
      ...apiKeyTemplate(),
    },
    suggestedDefaults: clawDefault("longcat/LongCat-2.0", "LongCat"),
  },
  {
    ...namedProvider("TeleAI"),
    settingsConfig: {
      baseUrl: "https://api-maas.teleai.com.cn/v1",
      apiKey: "",
      api: "openai-completions",
      authHeader: true,
      models: [
        reasoningModel("Xing4.1-Preview", "Xing4.1-Preview", ["text"], modelLimits(1024000, 128000)),
      ],
    },
    category: "cn_official",
    icon: "teleai",
    templateValues: {
      baseUrl: baseUrlField("https://api-maas.teleai.com.cn/v1"),
      ...apiKeyTemplate(),
    },
    suggestedDefaults: clawDefault("teleai/Xing4.1-Preview", "Xing"),
  },
  {
    ...namedProvider("BaiLing"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.ant-ling.com/v1",
      [
        {
          id: "Ling-2.6-1T",
          name: "Ling 2.6 1T",
          contextWindow: 262144,
          cost: { input: 0.63, output: 2.52 },
        },
      ],
    ),
    category: "cn_official",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: clawDefault("bailing/Ling-2.6-1T", "BaiLing"),
    icon: "bailing",
  },
  {
    name: "Xiaomi MiMo",
    family: "xiaomi-mimo",
    planKey: "payg",
    ...providerLinks["Xiaomi MiMo"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.xiaomimimo.com/v1",
      [
        reasoningModel("mimo-v2.6-pro", "MiMo V2.6 Pro", ["text", "image"], modelLimits(1048576, 131072, { input: 0.435, output: 0.87, cacheRead: 0.0036 })),
        reasoningModel("mimo-v2.6-flash", "MiMo V2.6 Flash", ["text", "image"], modelLimits(1048576, 131072, { input: 0.14, output: 0.28, cacheRead: 0.0028 })),
        reasoningModel("mimo-v2.6-pro-ultraspeed", "MiMo V2.6 Pro UltraSpeed", ["text", "image"], modelLimits(1048576, 131072, { input: 4.35, output: 8.7, cacheRead: 0.036 })),
      ],
    ),
    category: "cn_official",
    icon: "xiaomimimo",
    iconColor: "#000000",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: clawDefault("xiaomimimo/mimo-v2.6-pro", "MiMo"),
  },
  {
    name: "Xiaomi MiMo Token Plan (China)",
    family: "xiaomi-mimo",
    planKey: "tokenPlan",
    ...providerLinks["Xiaomi MiMo Token Plan (China)"],
    settingsConfig: clawConfig(
      "openai-completions",
      "https://token-plan-cn.xiaomimimo.com/v1",
      [
        reasoningModel("mimo-v2.6-pro", "MiMo V2.6 Pro", ["text", "image"], modelLimits(1048576, 131072, { input: 0.435, output: 0.87, cacheRead: 0.0036 })),
        reasoningModel("mimo-v2.6-flash", "MiMo V2.6 Flash", ["text", "image"], modelLimits(1048576, 131072, { input: 0.14, output: 0.28, cacheRead: 0.0028 })),
      ],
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
    suggestedDefaults: modelDefaults(
      "xiaomi-mimo-token-plan/mimo-v2.6-pro",
      {
        "xiaomi-mimo-token-plan/mimo-v2.6-pro": "MiMo Token Plan (China)",
        "xiaomi-mimo-token-plan/mimo-v2.6-flash": "MiMo Token Plan (China) Multimodal",
      },
    ),
  },

  {
    ...namedProvider("AiHubMix"),
    settingsConfig: clawConfig(
      "anthropic-messages",
      "https://aihubmix.com",
      [
        reasoningModel("claude-opus-5-5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 })),
        reasoningModel("claude-sonnet-5-5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
        reasoningModel("claude-fable-5-1", "Claude Fable 5.1", ["text", "image"], modelLimits(1000000, 128000, { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 })),
        reasoningModel("claude-haiku-5-5", "Claude Haiku 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 })),
      ],
    ),
    category: "aggregator",
    icon: "aihubmix",
    iconColor: "#006FFB",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "aihubmix/claude-opus-5-5",
      {
        "aihubmix/claude-opus-5-5": "Opus",
        "aihubmix/claude-sonnet-5-5": "Sonnet",
      },
      ["aihubmix/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("CherryIN"),
    settingsConfig: clawConfig(
      "anthropic-messages",
      "https://open.cherryin.net",
      [
        reasoningModel("anthropic/claude-opus-5.5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000)),
        reasoningModel("anthropic/claude-sonnet-5.5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000)),
        reasoningModel("anthropic/claude-fable-5.1", "Claude Fable 5.1", ["text", "image"], modelLimits(1000000, 128000, { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 })),
      ],
    ),
    category: "aggregator",
    icon: "cherryin",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "cherryin/anthropic/claude-opus-5.5",
      {
        "cherryin/anthropic/claude-opus-5.5": "Opus",
        "cherryin/anthropic/claude-sonnet-5.5": "Sonnet",
      },
      ["cherryin/anthropic/claude-sonnet-5.5"],
    ),
  },
  {
    ...namedProvider("OpenRouter"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://openrouter.ai/api/v1",
      [
        {
          id: "anthropic/claude-opus-5.5",
          name: "Claude Opus 5.5",
          reasoning: true,
          input: ["text", "image"],
          contextWindow: 1000000,
          maxTokens: 128000,
          cost: {
            input: 4,
            output: 20,
            cacheRead: 0.2,
            cacheWrite: 5,
          },
        },
        reasoningModel("anthropic/claude-sonnet-5.5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
        reasoningModel("anthropic/claude-fable-5.1", "Claude Fable 5.1", ["text", "image"], modelLimits(1000000, 128000, { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 })),
        reasoningModel("anthropic/claude-haiku-5.5", "Claude Haiku 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 })),
      ],
    ),
    category: "aggregator",
    icon: "openrouter",
    iconColor: "#6566F1",
    templateValues: apiKeyTemplate("sk-or-..."),
    suggestedDefaults: modelDefaults(
      "openrouter/anthropic/claude-opus-5.5",
      {
        "openrouter/anthropic/claude-opus-5.5": "Opus",
        "openrouter/anthropic/claude-sonnet-5.5": "Sonnet",
      },
      ["openrouter/anthropic/claude-sonnet-5.5"],
    ),
  },
  {
    ...namedProvider("TheRouter"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.therouter.ai/v1",
      [
        reasoningModel("anthropic/claude-sonnet-5-5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
        {
          id: "openai/gpt-6.1-sol",
          name: "GPT-6.1 Sol",
          contextWindow: 272000,
          cost: { input: 2, output: 10, cacheRead: 0.1 },
        },
        {
          id: "openai/gpt-6-astra",
          name: "GPT-6 Astra",
          contextWindow: 272000,
          cost: { input: 10, output: 50, cacheRead: 1 },
        },
        {
          id: "google/gemini-3.8-flash",
          name: "Gemini 3.8 Flash",
          contextWindow: 1000000,
          cost: { input: 1.5, output: 9, cacheRead: 0.15 },
        },
        {
          id: "qwen/qwen3.8-max",
          name: "Qwen3.8 Max",
          contextWindow: 1000000,
        },
        {
          id: "anthropic/claude-fable-5-1",
          name: "Claude Fable 5.1",
          contextWindow: 1000000,
          cost: { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 },
        },
        {
          id: "google/gemini-4-argon",
          name: "Gemini 4 Argon",
          reasoning: true,
          contextWindow: 1000000,
        },
      ],
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate("sk-..."),
    suggestedDefaults: modelDefaults(
      "therouter/anthropic/claude-sonnet-5-5",
      {
        "therouter/anthropic/claude-sonnet-5-5": "Sonnet",
        "therouter/openai/gpt-6-astra": "GPT-6 Astra",
        "therouter/google/gemini-3.8-flash": "Gemini Flash",
        "therouter/openai/gpt-6.1-sol": "GPT-6.1 Sol",
        "therouter/qwen/qwen3.8-max": "Qwen",
      },
      [
        "therouter/openai/gpt-6-astra",
        "therouter/google/gemini-3.8-flash",
      ],
    ),
    icon: "therouter",
  },
  {
    ...namedProvider("ModelScope"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api-inference.modelscope.cn/v1",
      [
        {
          id: "ZhipuAI/GLM-5.2",
          name: "GLM-5.2",
          contextWindow: 128000,
          cost: { input: 1.4, output: 4.4, cacheRead: 0.26 },
        },
      ],
    ),
    category: "aggregator",
    icon: "modelscope",
    iconColor: "#624AFF",
    templateValues: {
      baseUrl: baseUrlField("https://api-inference.modelscope.cn/v1"),
      ...apiKeyTemplate(),
    },
    suggestedDefaults: clawDefault("modelscope/ZhipuAI/GLM-5.2", "GLM"),
  },
  {
    ...namedProvider("Baseten"),
    // OpenAI Chat 端点 /v1/chat/completions（docs.baseten.co/development/
    // model-apis/overview，2026-10-14 核对）；窗口、最大输出与输入模态取同页
    // 模型表
    settingsConfig: clawConfig(
      "openai-completions",
      "https://inference.baseten.co/v1",
      [
        reasoningModel("zai-org/GLM-5.3", "GLM-5.3", ["text", "image"], modelLimits(1048576, 262144)),
        reasoningModel("moonshotai/Kimi-K3", "Kimi K3", ["text", "image"], modelLimits(1048576, 262144)),
        reasoningModel("zai-org/GLM-5.3-Flash", "GLM-5.3 Flash", ["text", "image"], modelLimits(1048576, 262144)),
        reasoningModel("deepseek-ai/DeepSeek-V4.1-Flash-1017", "DeepSeek V4.1 Flash 1017", ["text", "image"], modelLimits(1048576, 262144)),
        reasoningModel("zai-org/GLM-5.3-Fast", "GLM-5.3 Fast", ["text", "image"], modelLimits(1048576, 262144)),
      ],
    ),
    category: "aggregator",
    icon: "baseten",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: clawDefault("baseten/zai-org/GLM-5.3", "GLM"),
  },
  {
    ...namedProvider("Novita AI"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.novita.ai/openai",
      [
        reasoningModel("zai-org/glm-5.3", "GLM-5.3", ["text"], modelLimits(1048576, 131072, { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 })),
        reasoningModel("zai-org/glm-5.3-flash", "GLM-5.3-Flash", ["text", "image"], modelLimits(1048576, 131072, { input: 0.15, output: 0.5, cacheRead: 0.03, cacheWrite: 0 })),
        reasoningModel("moonshotai/kimi-k3.1-pro", "Kimi K3.1 Pro", ["text", "image"], modelLimits(1048576, 131072, { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 0 })),
        {
          id: "deepseek/deepseek-v4.1-flash",
          name: "DeepSeek V4.1 Flash",
          reasoning: true,
          contextWindow: 1000000,
          maxTokens: 384000,
        },
        {
          id: "qwen/qwen3.8-max",
          name: "Qwen3.8 Max",
          reasoning: true,
          contextWindow: 1000000,
        },
        {
          id: "minimax/minimax-m3.1-flash",
          name: "MiniMax M3.1 Flash",
          reasoning: true,
          input: ["text", "image"],
          contextWindow: 1000000,
        },
        reasoningModel("xiaomimimo/mimo-v2.6-pro", "MiMo V2.6 Pro", ["text", "image"], modelLimits(1048576, 131072)),
      ],
    ),
    category: "aggregator",
    icon: "novita",
    iconColor: "#000000",
    templateValues: apiKeyTemplate("sk-..."),
    suggestedDefaults: modelDefaults("novita/zai-org/glm-5.3", "GLM-5.3"),
  },
  {
    ...namedProvider("Nvidia"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://integrate.api.nvidia.com/v1",
      [
        {
          id: "moonshotai/kimi-k2.6",
          name: "Kimi K2.6",
          contextWindow: 262144,
          maxTokens: 262144,
          input: ["text", "image"],
          reasoning: true,
        },
        reasoningModel("z-ai/glm-5.3", "GLM-5.3", ["text"], modelLimits(1048576, 131072)),
        reasoningModel("z-ai/glm-5.3-flash", "GLM-5.3-Flash", ["text", "image"], modelLimits(1048576, 131072)),
      ],
    ),
    category: "aggregator",
    icon: "nvidia",
    iconColor: "#000000",
    templateValues: apiKeyTemplate("nvapi-..."),
    suggestedDefaults: clawDefault("nvidia/moonshotai/kimi-k2.6", "Kimi"),
  },
  {
    ...namedProvider("Ollama Cloud"),
    // 云端 OpenAI 兼容 base 为 https://ollama.com/v1（docs.ollama.com/api/
    // openai-compatibility，2026-10-14 核对）。cost 取 https://ollama.com/pricing
    // 同日标准时段价（非 off-peak 半价）；maxTokens 平台未公布，取 models.dev
    // 的 ollama-cloud 条目，DeepSeek 两款按官方 384K
    settingsConfig: clawConfig(
      "openai-completions",
      "https://ollama.com/v1",
      [
        reasoningModel("glm-5.3", "GLM-5.3", ["text"], modelLimits(1048576, 131072, { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 })),
        reasoningModel("glm-5.3-flash", "GLM-5.3-Flash", ["text", "image"], modelLimits(1048576, 131072, { input: 0.15, output: 0.5, cacheRead: 0.03, cacheWrite: 0 })),
        reasoningModel("kimi-k3", "Kimi K3", ["text", "image"], modelLimits(1048576, 131072, { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 0 })),
        reasoningModel("deepseek-v4.1-flash", "DeepSeek V4.1 Flash", ["text", "image"], modelLimits(1048576, 384000, { input: 0.3, output: 1.2, cacheRead: 0.006, cacheWrite: 0 })),
        reasoningModel("minimax-m3", "MiniMax M3", ["text", "image"], modelLimits(512000, 131072, { input: 0.6, output: 2.4, cacheRead: 0.12, cacheWrite: 0 })),
      ],
    ),
    category: "cloud_provider",
    icon: "ollama",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("ollama-cloud/glm-5.3", "GLM-5.3"),
  },
  {
    name: "LM Studio",
    websiteUrl: "https://lmstudio.ai",
    // 本机 OpenAI Chat base http://localhost:1234/v1（docs.openclaw.ai/providers/
    // lmstudio，2026-10-14 核对）。OpenClaw 自带 lmstudio 供应商，供应商名请
    // 另取（下面示例用 lmstudio-local）。默认不鉴权，未开鉴权时 OpenClaw 也要
    // 存一个非机密占位值，预填官方占位 Key lmstudio；开启鉴权后换成 API Token。
    // 本地推理不计费，cost 记 0；maxTokens 取 models.dev 的 lmstudio 条目。
    // 模型换成自己已下载的；实际窗口受 LM Studio 加载模型时的 context length
    // 限制（UI 设置或 lms load --context-length），官方要求至少约 25K，加载
    // 窗口更小时把 contextWindow 一起调小
    settingsConfig: {
      baseUrl: "http://localhost:1234/v1",
      apiKey: "lmstudio",
      api: "openai-completions",
      models: [
        reasoningModel("openai/gpt-oss-20b", "GPT-OSS 20B", ["text"], modelLimits(131072, 32768, { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })),
      ],
    },
    category: "local",
    icon: "lmstudio",
    templateValues: {
      apiKey: {
        label: "API Key",
        placeholder: "lmstudio",
        editorValue: "lmstudio",
      },
    },
    suggestedDefaults: modelDefaults("lmstudio-local/openai/gpt-oss-20b", "GPT-OSS 20B"),
  },
  {
    name: "llama.cpp",
    websiteUrl: "https://github.com/ggml-org/llama.cpp",
    // 本机 llama-server 的 OpenAI Chat base http://127.0.0.1:9931/v1（github.com/
    // openclaw/openclaw/blob/main/docs/gateway/config-tools/provider-examples.md、
    // docs/plugins/llama-cpp.md，2026-10-14 核对）。OpenClaw 自带 llama-cpp 插件
    // 供应商，供应商名请另取（下面示例用 llamacpp-local）；自定义 ID 指向
    // llama-server 时官方要求每个模型声明 compat.toolSchemaProfile=llamacpp，
    // 清掉 GBNF 编译不了的 pattern / maxLength（影响 cron 工具）。默认端口
    // b11521（PR #30159）起为 9931，v0.6.0 及更早、Homebrew 与 Docker 仍是 8080。
    // 不带 --api-key 时不校验，预填占位值 no-key（官方示例用 llamacpp-no-key，
    // 任意非空值都行）。本地推理不计费，cost 记 0。默认模型取 ggml-org 官方
    // GGUF 的 Qwen3-Coder 30B A3B（窗口 / 输出取 Qwen 模型卡），换成自己已下载
    // 的；本地实际窗口受 -c / --fit / -np 限制，更小时把 contextWindow 一起调小
    settingsConfig: {
      baseUrl: "http://127.0.0.1:9931/v1",
      apiKey: "no-key",
      api: "openai-completions",
      models: [
        {
          id: "ggml-org/Qwen3-Coder-30B-A3B-Instruct-Q8_0-GGUF",
          name: "Qwen3-Coder 30B A3B",
          reasoning: false,
          input: ["text"],
          contextWindow: 262144,
          maxTokens: 65536,
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          compat: { supportsTools: true, toolSchemaProfile: "llamacpp" },
        },
      ],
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
    suggestedDefaults: modelDefaults(
      "llamacpp-local/ggml-org/Qwen3-Coder-30B-A3B-Instruct-Q8_0-GGUF",
      "Qwen3-Coder 30B A3B",
    ),
  },
  {
    name: "vLLM",
    websiteUrl: "https://vllm.ai",
    // 本机 vllm serve 的 OpenAI Chat base http://localhost:8000/v1（docs.openclaw.ai/
    // providers/vllm、docs.vllm.ai/en/latest/serving/online_serving/
    // openai_compatible_server，2026-10-14 核对）。OpenClaw 自带 vllm 供应商
    //（设了 VLLM_API_KEY 时自动发现模型），供应商名请另取（下面示例用
    // vllm-local）。默认端口 8000，不带 --host 时监听全部 IPv4 网卡，建议加
    // --host 127.0.0.1；工具调用要启动时加 --enable-auto-tool-choice
    // --tool-call-parser qwen3_coder，思考另加 --reasoning-parser qwen3。不带
    // --api-key 时不校验，预填官方占位值 dummy（任意非空值都行，带了就填那个值）。
    // 本地推理不计费，cost 记 0。默认模型取 vLLM Codex 接入页的示例
    // Qwen/Qwen3.6-27B（窗口 / 输出取 Qwen 模型卡），须与 /v1/models 的 id 一致，
    // 换成自己已下载的；本地实际窗口受 --max-model-len 限制，更小时把
    // contextWindow 一起调小
    settingsConfig: {
      baseUrl: "http://localhost:8000/v1",
      apiKey: "dummy",
      api: "openai-completions",
      models: [
        reasoningModel("Qwen/Qwen3.6-27B", "Qwen3.6 27B", ["text", "image"], modelLimits(262144, 32768, { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })),
      ],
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
    suggestedDefaults: modelDefaults("vllm-local/Qwen/Qwen3.6-27B", "Qwen3.6 27B"),
  },
  {
    ...namedProvider("Meta Model API"),
    // OpenAI Chat 端点 /v1/chat/completions（dev.meta.ai/docs/coding-agents.md，
    // 2026-10-14 核对），Bearer 鉴权。cost 取 dev.meta.ai/docs/
    // pricing-rate-limits.md 同日 Standard mode 价（每百万 token）；缓存自动
    // 生效、写入不另收故记 0。最大输出取官方 OpenCode 配置的 limit.output
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.meta.ai/v1",
      [
        reasoningModel("muse-wonder-1.0", "Muse Wonder 1.0", ["text", "image"], modelLimits(1048576, 131072, { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 0 })),
        reasoningModel("muse-spark-1.3", "Muse Spark 1.3", ["text", "image"], modelLimits(1048576, 131072, { input: 1.25, output: 4.25, cacheRead: 0.15, cacheWrite: 0 })),
      ],
    ),
    category: "cn_official",
    icon: "meta",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("meta/muse-wonder-1.0", "Muse Wonder"),
  },
  {
    ...namedProvider("DeepInfra"),
    // OpenAI Chat 端点 base 为 /v1/openai（docs.deepinfra.com/chat/overview.md，
    // 2026-10-14 核对），Bearer 鉴权。cost 取 https://api.deepinfra.com/models/<id>
    // 同日原价（每百万 token）：GLM-5.2 / 5.3 网页另有无截止日期的折扣，促销价
    // 会变，故记原价；缓存写入不另收记 0。窗口与最大输出同 OpenCode 预设
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.deepinfra.com/v1/openai",
      [
        reasoningModel("deepseek-ai/DeepSeek-V4.1-Flash-1017", "DeepSeek V4.1 Flash 1017", ["text"], modelLimits(1048576, 262144, { input: 0.06, output: 0.18, cacheRead: 0.015, cacheWrite: 0 })),
        reasoningModel("moonshotai/Kimi-K3", "Kimi K3", ["text", "image"], modelLimits(1048576, 131072, { input: 2.85, output: 14.25, cacheRead: 0.285, cacheWrite: 0 })),
        reasoningModel("zai-org/GLM-5.3", "GLM-5.3", ["text"], modelLimits(1048576, 131072, { input: 0.9, output: 4, cacheRead: 0.2, cacheWrite: 0 })),
        reasoningModel("zai-org/GLM-5.3-Flash", "GLM-5.3 Flash", ["text", "image"], modelLimits(1048576, 131072)),
      ],
    ),
    category: "aggregator",
    icon: "deepinfra",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "deepinfra/deepseek-ai/DeepSeek-V4.1-Flash-1017",
      "DeepSeek V4.1 Flash 1017",
    ),
  },
  {
    ...namedProvider("Vercel AI Gateway"),
    // 官方 OpenClaw 接入文档（vercel.com/docs/ai-gateway/coding-agents/openclaw，
    // 2026-10-14 核对）原文即 /coding-agent/v1 + openai-completions，且只有写进
    // models 的模型才能路由。cost 取 GET https://ai-gateway.vercel.sh/v1/models
    // 同日公开价（每百万 token）的低档价：Haiku 5.5 超 100K、GPT-6 系超 272K
    // 后单价上浮；Gemini 3.8 Flash 未列缓存写入记 0。窗口与最大输出同 OpenCode
    // 预设
    settingsConfig: clawConfig(
      "openai-completions",
      "https://ai-gateway.vercel.sh/coding-agent/v1",
      [
        reasoningModel("anthropic/claude-opus-5.5", "Claude Opus 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 })),
        reasoningModel("anthropic/claude-sonnet-5.5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
        reasoningModel("anthropic/claude-haiku-5.5", "Claude Haiku 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 })),
        reasoningModel("openai/gpt-6-astra", "GPT-6 Astra", ["text", "image"], modelLimits(1050000, 128000, { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 })),
        reasoningModel("openai/gpt-6.1-sol", "GPT-6.1 Sol", ["text", "image"], modelLimits(1050000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
        reasoningModel("google/gemini-3.8-flash", "Gemini 3.8 Flash", ["text", "image"], modelLimits(1000000, 65535, { input: 0.75, output: 3.75, cacheRead: 0.075, cacheWrite: 0 })),
        reasoningModel("anthropic/claude-fable-5.1", "Claude Fable 5.1", ["text", "image"], modelLimits(1000000, 128000, { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 })),
        {
          id: "google/gemini-4-argon",
          name: "Gemini 4 Argon",
          reasoning: true,
          contextWindow: 1000000,
        },
        reasoningModel("openai/gpt-6-luna", "GPT-6 Luna", ["text", "image"], modelLimits(1050000, 128000)),
      ],
    ),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "vercel-ai-gateway/anthropic/claude-opus-5.5",
      {
        "vercel-ai-gateway/anthropic/claude-opus-5.5": "Opus",
        "vercel-ai-gateway/anthropic/claude-sonnet-5.5": "Sonnet",
      },
      ["vercel-ai-gateway/anthropic/claude-sonnet-5.5"],
    ),
    icon: "vercel",
  },
  {
    ...namedProvider("Nebius Token Factory"),
    // OpenAI Chat 端点 base 为 /v1（docs.tokenfactory.nebius.com/switch.md，
    // 2026-10-14 核对），Bearer 鉴权。cost 取官方公开目录
    // tokenfactory.nebius.com/api/public/models_info 同日价（每百万 token）；
    // 目录里所有模型都没有缓存价，故只写 input / output。窗口与最大输出同
    // OpenCode 预设
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.tokenfactory.nebius.com/v1",
      [
        reasoningModel("zai-org/GLM-5.3", "GLM-5.3", ["text"], modelLimits(1024000, 131072, { input: 1.4, output: 4.4 })),
        reasoningModel("zai-org/GLM-5.3-Flash", "GLM-5.3-Flash", ["text", "image"], modelLimits(1024000, 131072, { input: 0.15, output: 0.5 })),
        reasoningModel("moonshotai/Kimi-K3", "Kimi K3", ["text", "image"], modelLimits(1024000, 131072, { input: 3, output: 15 })),
        reasoningModel("moonshotai/Kimi-K2.7-Code", "Kimi K2.7 Code", ["text"], modelLimits(262144, 262144, { input: 0.95, output: 4 })),
        reasoningModel("deepseek-ai/DeepSeek-V4.1-Flash", "DeepSeek V4.1 Flash", ["text", "image"], modelLimits(1048000, 384000)),
        {
          id: "MiniMaxAI/MiniMax-M3.1-Flash",
          name: "MiniMax M3.1 Flash",
          reasoning: true,
          input: ["text"],
          contextWindow: 1049000,
        },
        {
          id: "MiniMaxAI/MiniMax-M3",
          name: "MiniMax M3",
          reasoning: true,
          input: ["text"],
          contextWindow: 1049000,
        },
      ],
    ),
    category: "aggregator",
    icon: "nebius",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("nebius/zai-org/GLM-5.3", "GLM-5.3"),
  },
  {
    ...namedProvider("ClinePass"),
    // 官方只有 OpenAI Chat 端点（docs.cline.bot/getting-started/clinepass），
    // Bearer 鉴权。阵容取 2026-10-26 官方公开列表 api.cline.bot/api/v1/ai/
    // cline/recommended-models 的 clinePass 段，窗口与最大输出按 models.dev。
    // 月费订阅，官方单价只是额度参考价，不写 cost
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.cline.bot/api/v1",
      [
        reasoningModel("cline-pass/kimi-k3.1-pro", "Kimi K3.1 Pro", ["text", "image"], modelLimits(1048576, 131072)),
        reasoningModel("cline-pass/glm-5.3", "GLM-5.3", ["text"], modelLimits(1000000, 131072)),
        reasoningModel("cline-pass/glm-5.3-flash", "GLM-5.3 Flash", ["text", "image"], modelLimits(1000000, 131072)),
        reasoningModel("cline-pass/kimi-k3", "Kimi K3", ["text", "image"], modelLimits(1048576, 131072)),
        reasoningModel("cline-pass/deepseek-v4-pro", "DeepSeek V4 Pro", ["text"], modelLimits(1000000, 384000)),
        reasoningModel("cline-pass/deepseek-v4.1-flash", "DeepSeek V4.1 Flash", ["text", "image"], modelLimits(1000000, 384000)),
        reasoningModel("cline-pass/qwen3.8-max", "Qwen3.8 Max", ["text", "image"], modelLimits(1000000, 131072)),
        reasoningModel("cline-pass/qwen3.7-plus", "Qwen3.7 Plus", ["text", "image"], modelLimits(1000000, 64000)),
        reasoningModel("cline-pass/minimax-m3", "MiniMax M3", ["text", "image"], modelLimits(1048576, 512000)),
        reasoningModel("cline-pass/minimax-m3.1-flash", "MiniMax M3.1 Flash", ["text", "image"], modelLimits(1000000, 128000)),
        reasoningModel("cline-pass/mimo-v2.6-pro", "MiMo V2.6 Pro", ["text", "image"], modelLimits(1048576, 131072)),
        reasoningModel("cline-pass/mimo-v2.6-flash", "MiMo V2.6 Flash", ["text", "image"], modelLimits(1048576, 131072)),
      ],
    ),
    category: "third_party",
    icon: "cline",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("clinepass/cline-pass/kimi-k3.1-pro", "Kimi K3.1 Pro"),
  },
  {
    ...namedProvider("Groq"),
    // OpenAI Chat 端点 base 为 https://api.groq.com/openai/v1（console.groq.com/
    // docs/openai，2026-10-14 核对），Bearer 鉴权。cost 取各模型页同日价
    //（console.groq.com/docs/model/openai/gpt-oss-120b、.../gpt-oss-20b，每百万
    // token）；缓存自动生效、命中部分五折（console.groq.com/docs/prompt-caching），
    // 20b 的缓存价按页面显示值 0.037 填。窗口与最大输出同 OpenCode 预设
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.groq.com/openai/v1",
      [
        reasoningModel("openai/gpt-oss-120b", "GPT-OSS 120B", ["text"], modelLimits(131072, 65536, { input: 0.15, output: 0.6, cacheRead: 0.075, cacheWrite: 0 })),
        reasoningModel("openai/gpt-oss-20b", "GPT-OSS 20B", ["text"], modelLimits(131072, 65536, { input: 0.075, output: 0.3, cacheRead: 0.037, cacheWrite: 0 })),
      ],
    ),
    category: "aggregator",
    icon: "groq",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("groq/openai/gpt-oss-120b", "GPT-OSS 120B"),
  },
  {
    ...namedProvider("SambaNova"),
    // OpenAI 兼容 base 为 https://api.sambanova.ai/v1（docs.sambanova.ai/docs/en/
    // integrations/opencode，2026-10-14 核对），Bearer 鉴权。窗口与 cost 取公开
    // /v1/models 同日值（每百万 token，与 cloud.sambanova.ai/plans/pricing 一致）；
    // 只有 MiniMax-M3 有自动前缀缓存（docs.sambanova.ai/docs/en/features/
    // prompt-caching）。平台要求输入加输出不超窗，maxTokens 按 MiniMax 官方值
    // 131072 写，不照平台声明的 1048576
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.sambanova.ai/v1",
      [
        reasoningModel("MiniMax-M3", "MiniMax M3", ["text"], modelLimits(1048576, 131072, { input: 0.6, output: 2.4, cacheRead: 0.06, cacheWrite: 0 })),
        reasoningModel("gpt-oss-120b", "gpt-oss-120b", ["text"], modelLimits(131072, 131072, { input: 0.22, output: 0.59, cacheRead: 0, cacheWrite: 0 })),
      ],
    ),
    category: "cloud_provider",
    icon: "sambanova",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("sambanova/MiniMax-M3", "MiniMax M3"),
  },
  {
    ...namedProvider("DigitalOcean"),
    // 官方 Coding Agents 文档的 OpenClaw 段（docs.digitalocean.com/products/
    // inference/how-to/use-with-coding-agents，2026-10-14 核对）原文即
    // digitalocean 供应商 + https://inference.do-ai.run/v1 + openai-completions，
    // Bearer 鉴权。窗口与最大输出取平台模型表、cost 取平台价目表（每百万
    // token，docs.digitalocean.com/products/inference/details/pricing 同日）；
    // Kimi K3 平台未公布最大输出，按 models.dev 写 131072；DeepSeek 原为
    // V4 Pro 0813，2026-10-25 起改用平台表所列 V4.1 Flash 1017（Pro 贵且效果
    // 不如 Flash；原生识图），最大输出按 DeepSeek 官方 384000 写，价目未核对
    // 故不写 cost。Sonnet 5.5
    // 须 Tier 3+ 账号，缓存写入取 5 分钟价。默认 GLM-5.3，所有等级可用
    settingsConfig: clawConfig(
      "openai-completions",
      "https://inference.do-ai.run/v1",
      [
        reasoningModel("glm-5.3", "GLM-5.3", ["text"], modelLimits(1048576, 128000, { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 })),
        reasoningModel("kimi-k3", "Kimi K3", ["text", "image"], modelLimits(1048576, 131072, { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 0 })),
        reasoningModel("deepseek-v4.1-flash-1017", "DeepSeek V4.1 Flash 1017", ["text", "image"], modelLimits(1048576, 384000)),
        reasoningModel("anthropic-claude-sonnet-5.5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 })),
      ],
    ),
    category: "cloud_provider",
    icon: "digitalocean",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("digitalocean/glm-5.3", "GLM-5.3"),
  },
  {
    ...namedProvider("Hugging Face"),
    // Inference Providers 的 OpenAI Chat 端点 base 为 https://router.huggingface.co/v1
    //（docs.openclaw.ai/providers/huggingface 与 huggingface.co/docs/
    // inference-providers/index，2026-10-14 核对），Bearer 鉴权；OpenClaw 官方
    // 示例的模型引用带 :cheapest 后缀，冒号可用。上游钉 :baseten（同 Claude Code
    // 预设）；窗口、输入模态与 cost（每百万 token）取公开 /v1/models 对 Baseten
    // 的同日声明，缓存价未公布故不写 cacheRead；最大输出平台未声明，沿用仓库口径
    settingsConfig: clawConfig(
      "openai-completions",
      "https://router.huggingface.co/v1",
      [
        reasoningModel("zai-org/GLM-5.3:baseten", "GLM-5.3 (Baseten)", ["text"], modelLimits(1048576, 131072, { input: 1.4, output: 4.4 })),
        reasoningModel("zai-org/GLM-5.3-Flash:baseten", "GLM-5.3 Flash (Baseten)", ["text", "image"], modelLimits(1048576, 131072, { input: 0.15, output: 0.5 })),
        reasoningModel("moonshotai/Kimi-K3:baseten", "Kimi K3 (Baseten)", ["text", "image"], modelLimits(1048576, 131072, { input: 3, output: 15 })),
        // 2026-10-25 起 DeepSeek 一律用 Flash（Pro 贵且效果不如 Flash）；
        // id 与 Codex / Pi 的 Hugging Face 预设一致，价目未核对故不写 cost
        reasoningModel("deepseek-ai/DeepSeek-V4.1-Flash-1017:baseten", "DeepSeek V4.1 Flash 1017 (Baseten)", ["text"], modelLimits(1048576, 262144)),
      ],
    ),
    category: "aggregator",
    icon: "huggingface",
    templateValues: apiKeyTemplate("hf_..."),
    suggestedDefaults: modelDefaults("huggingface/zai-org/GLM-5.3:baseten", "GLM-5.3"),
  },
  {
    name: "Microsoft Foundry",
    websiteUrl: "https://azure.microsoft.com/en-us/products/ai-foundry",
    apiKeyUrl: "https://ai.azure.com/",
    // OpenClaw 官方 Microsoft Foundry 文档（docs.openclaw.ai/plugins/reference/
    // microsoft-foundry.md，2026-10-14 核对）：Foundry 上的 Claude 要配成自定义
    // anthropic-messages 供应商；内置插件占用 microsoft-foundry 这个 ID，供应商
    // 名请另取（下面引用用 foundry-claude）。base 同 Claude Code 预设，为
    // https://<资源名>.services.ai.azure.com/anthropic、不带 /v1，API Key 发
    // x-api-key（learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/
    // use-foundry-models-claude 同日），资源名用字面占位符。模型 ID 填默认部署名；
    // 部署名与模型 ID 不一致时须在模型上设 params.canonicalModelId，否则思考档位
    // 处理会错。窗口与最大输出取微软模型表（.../concepts/claude-models 同日），
    // cost（每百万 token）取 Anthropic 官方价（Foundry 按同价折 CCU），缓存写入
    // 取 5 分钟价；Haiku 5.5 取提示词 10 万 token 以内的标准档
    settingsConfig: clawConfig(
      "anthropic-messages",
      "https://YOUR_RESOURCE_NAME.services.ai.azure.com/anthropic",
      microsoftFoundryModels(),
    ),
    category: "cloud_provider",
    icon: "azure",
    iconColor: "#0078D4",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "foundry-claude/claude-opus-5-5",
      {
        "foundry-claude/claude-opus-5-5": "Opus",
        "foundry-claude/claude-sonnet-5-5": "Sonnet",
      },
      ["foundry-claude/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("Fireworks AI"),
    // OpenClaw 官方 Fireworks 文档（docs.openclaw.ai/providers/fireworks，
    // 2026-10-14 核对）：base 为 https://api.fireworks.ai/inference/v1、
    // openai-completions，Bearer 鉴权，模型引用写 fireworks/accounts/fireworks/
    // models/<id>。官方 Fireworks 插件（须另装）占用 fireworks / fireworks-ai
    // 两个 ID，装了插件的话供应商名请另取。引用前缀不能省：rebase 在第一个 /
    // 处切开，省了会把 accounts 当成供应商键。窗口、输入模态取各模型页，cost
    //（每百万 token，标准档）取 docs.fireworks.ai/serverless/pricing 同日；
    // 定价页没列缓存写入价，写 0。最大输出平台写"可到整个上下文"，保守按 131072
    // 写，DeepSeek V4.1 Flash 取 384000；MiniMax M3 只开 512K、不收图片
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.fireworks.ai/inference/v1",
      [
        reasoningModel("accounts/fireworks/models/glm-5p3", "GLM 5.3", ["text"], modelLimits(1048576, 131072, { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 })),
        reasoningModel("accounts/fireworks/models/kimi-k3", "Kimi K3", ["text", "image"], modelLimits(1048576, 131072, { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 0 })),
        reasoningModel("accounts/fireworks/models/deepseek-v4p1-flash", "DeepSeek V4.1 Flash", ["text", "image"], modelLimits(1000000, 384000, { input: 0.3, output: 1.2, cacheRead: 0.006, cacheWrite: 0 })),
        reasoningModel("accounts/fireworks/models/glm-5p3-flash", "GLM 5.3 Flash", ["text", "image"], modelLimits(1048576, 131072, { input: 0.15, output: 0.5, cacheRead: 0.03, cacheWrite: 0 })),
        reasoningModel("accounts/fireworks/models/minimax-m3", "MiniMax M3", ["text"], modelLimits(512000, 131072, { input: 0.3, output: 1.2, cacheRead: 0.06, cacheWrite: 0 })),
      ],
    ),
    category: "cloud_provider",
    icon: "fireworks",
    templateValues: apiKeyTemplate("fw_..."),
    suggestedDefaults: modelDefaults("fireworks/accounts/fireworks/models/glm-5p3", "GLM 5.3"),
  },
  {
    name: "Mistral AI",
    websiteUrl: "https://mistral.ai",
    // Vibe（原 Le Chat）订阅额度与 API 共用，Key 在 Code > Vibe CLI 页创建，
    // 免费 / 订阅 / 按量付费通用（docs.mistral.ai/vibe/code/cli/
    // api-keys-profiles，2026-11-06 核对）
    apiKeyUrl: "https://chat.mistral.ai/code/extensions",
    // OpenAI Chat 端点 base 为 https://api.mistral.ai/v1（docs.mistral.ai/
    // openapi.yaml，2026-10-14 核对），Bearer 鉴权。OpenClaw 的 Mistral 支持是
    // 须另装的官方插件（docs.openclaw.ai/providers/mistral 同日），装了插件的话
    // 供应商名请另取。模型用官方模型表（docs.mistral.ai/models.md，2026-11-06
    // 核对）的 GA 型号：Medium 3.5 已于 10-31 弃用，主力改 Large 4（窗口官方写
    // 1M，按 1000000 计），Small 4 为 256k。cost（每百万 token）：Large 4 取其
    // 模型卡（docs.mistral.ai/models/mistral-large-4-0 同日，缓存读 0.07 官方
    // 直接给出），Small 4 取 docs.mistral.ai/inference/pricing.md（10-14），
    // 缓存读按官方「缓存 token 按输入价 10% 计」推算；不收缓存写入费，写 0。
    // 官方没有单独的最大输出，保守按 32768 写
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.mistral.ai/v1",
      [
        reasoningModel("mistral-large-4", "Mistral Large 4", ["text", "image"], modelLimits(1000000, 32768, { input: 0.7, output: 2.1, cacheRead: 0.07, cacheWrite: 0 })),
        reasoningModel("mistral-small-2603", "Mistral Small 4", ["text", "image"], modelLimits(256000, 32768, { input: 0.15, output: 0.6, cacheRead: 0.015, cacheWrite: 0 })),
      ],
    ),
    category: "cn_official",
    icon: "mistral",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("mistral/mistral-large-4", "Mistral Large 4"),
  },
  {
    ...namedProvider("Cloudflare AI Gateway"),
    // 走 REST 统一 API（developers.cloudflare.com/ai-gateway/usage/rest-api，
    // 2026-05-21 上线，2026-10-14 核对）：base 为 https://api.cloudflare.com/
    // client/v4/accounts/<账户 ID>/ai/v1，标准 Bearer 鉴权，默认走 default 网关；
    // 该页要求 token 带 Workers AI Read（只有 AI Gateway 权限会 401）。表单不替换
    // 模板变量，账户 ID 用字面占位符，忘了改会 401。旧的 /compat 端点已废弃不用。
    // OpenClaw 官方插件 @openclaw/cloudflare-ai-gateway-provider 用的 provider ID
    // 是 cloudflare-ai-gateway（docs.openclaw.ai/providers/cloudflare-ai-gateway
    // 同日），供应商名请另取（如 cloudflare）免得撞车。模型 ID 为 author/model、
    // 用点号；Claude 系列在官方目录（developers.cloudflare.com/ai/models 同日）只
    // 写 Anthropic Messages 格式，Chat 端点不放。窗口、最大输出与 cost（每百万
    // token）取该目录与 models.dev 的 cloudflare-ai-gateway 条目同日，GPT 取 272K
    // 内的单价；缓存写入未列，不写。带工具调用加流式的实际行为未经真 Key 实测
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.cloudflare.com/client/v4/accounts/YOUR_ACCOUNT_ID/ai/v1",
      [
        reasoningModel("openai/gpt-6.1-sol", "GPT-6.1 Sol", ["text", "image"], modelLimits(1050000, 128000, { input: 2, output: 10, cacheRead: 0.1 })),
        reasoningModel("openai/gpt-6-luna", "GPT-6 Luna", ["text", "image"], modelLimits(1050000, 128000, { input: 0.1, output: 0.5, cacheRead: 0.01 })),
        reasoningModel("moonshotai/kimi-k3", "Kimi K3", ["text", "image"], modelLimits(1048576, 131072, { input: 3, output: 15, cacheRead: 0.3 })),
      ],
    ),
    category: "cloud_provider",
    icon: "cloudflare",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults("cloudflare/openai/gpt-6.1-sol", "GPT-6.1 Sol"),
  },
  {
    ...namedProvider("PIPELLM"),
    settingsConfig: clawConfig("anthropic-messages", "https://cc-api.pipellm.ai", microsoftFoundryModels()),
    category: "aggregator",
    icon: "pipellm",
    templateValues: apiKeyTemplate("pipe-..."),
    suggestedDefaults: modelDefaults(
      "pipellm/claude-opus-5-5",
      {
        "pipellm/claude-opus-5-5": "Opus",
        "pipellm/claude-sonnet-5-5": "Sonnet",
        "pipellm/claude-haiku-5-5": "Haiku",
      },
      ["pipellm/claude-sonnet-5-5"],
    ),
  },
  {
    ...namedProvider("E-FlowCode"),
    settingsConfig: {
      api: "openai-responses",
      apiKey: "",
      baseUrl: "https://e-flowcode.cc/v1",
      headers: {
        "User-Agent":
          "codex_cli_rs/0.77.0 (Windows 10.0.26100; x86_64) WindowsTerminal",
      },
      models: sudoCodeUsModels(),
    },
    category: "third_party",
    icon: "eflowcode",
    iconColor: "#000000",
    templateValues: apiKeyTemplate("sk-..."),
    suggestedDefaults: modelDefaults(
      "eflowcode/gpt-6.1-sol",
      {
        "eflowcode/gpt-6.1-sol": "GPT-6.1 Sol",
        "eflowcode/gpt-6-astra": "GPT-6 Astra",
      },
      ["eflowcode/gpt-6-astra"],
    ),
  },
  {
    name: "AWS Bedrock",
    websiteUrl: "https://aws.amazon.com/bedrock/",
    settingsConfig: {
      // 请将 us-west-2 替换为你的 AWS Region
      baseUrl: "https://bedrock-runtime.us-west-2.amazonaws.com",
      apiKey: "",
      api: "bedrock-converse-stream",
      models: [
        {
          id: "anthropic.claude-opus-5",
          name: "Claude Opus 5",
          contextWindow: 1000000,
          cost: { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
        },
        {
          id: "anthropic.claude-sonnet-5",
          name: "Claude Sonnet 5",
          contextWindow: 1000000,
          cost: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
        },
        {
          id: "anthropic.claude-haiku-4-5-20251022-v1:0",
          name: "Claude Haiku 4.5",
          contextWindow: 200000,
          cost: { input: 0.8, output: 4, cacheRead: 0.08, cacheWrite: 1 },
        },
      ],
    },
    category: "cloud_provider",
    icon: "aws",
    iconColor: "#FF9900",
  },
  {
    ...namedProvider("JieKou AI"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.jiekou.ai/openai/v1",
      [
        reasoningModel("claude-fable-5-1", "Claude Fable 5.1", ["text", "image"], modelLimits(1000000, 128000, { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 })),
        {
          id: "claude-opus-5-5",
          name: "Claude Opus 5.5",
          reasoning: true,
          input: ["text", "image"],
          contextWindow: 1000000,
          maxTokens: 128000,
          // 供应商未公布缓存写入价，按 Anthropic 标准参考价估算。
          cost: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
        },
        reasoningModel("claude-sonnet-5-5", "Claude Sonnet 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })),
        reasoningModel("claude-haiku-5-5", "Claude Haiku 5.5", ["text", "image"], modelLimits(1000000, 128000, { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 })),
      ],
    ),
    category: "aggregator",
    icon: "jiekou",
    iconColor: "#000000",
    templateValues: apiKeyTemplate("sk-..."),
    suggestedDefaults: modelDefaults("jiekou/claude-fable-5-1", "Claude Fable 5.1"),
  },
  {
    ...namedProvider("AICodeWith"),
    settingsConfig: clawConfig("openai-responses", "https://api.aicodewith.ai/v1", sudoCodeUsModels()),
    category: "aggregator",
    icon: "aicodewith",
    iconColor: "#3A3B40",
    templateValues: apiKeyTemplate("sk-..."),
    suggestedDefaults: modelDefaults("aicodewith/gpt-6.1-sol", "GPT-6.1 Sol"),
  },
  {
    ...namedProvider("模力方舟"),
    settingsConfig: clawConfig(
      "openai-completions",
      "https://api.moark.com/v1",
      [
        {
          id: "deepseek-v4.1-flash",
          name: "DeepSeek V4.1 Flash",
          reasoning: true,
          contextWindow: 1000000,
          maxTokens: 384000,
        },
        {
          id: "GLM-5.3",
          name: "GLM-5.3",
          reasoning: true,
          contextWindow: 1048576,
          maxTokens: 131072,
        },
        reasoningModel("kimi-k3.1-pro", "Kimi K3.1 Pro", ["text", "image"], modelLimits(1048576, 131072)),
        reasoningModel("Kimi-K2.7-Code", "Kimi K2.7 Code", ["text", "image"], modelLimits(262144, 262144)),
        {
          id: "qwen3.8-max",
          name: "Qwen3.8 Max",
          reasoning: true,
          contextWindow: 1000000,
          maxTokens: 65536,
        },
        reasoningModel("GLM-5.3-Flash", "GLM-5.3-Flash", ["text", "image"], modelLimits(1000000, 128000)),
        {
          id: "MiniMax-M3",
          name: "MiniMax-M3",
          reasoning: true,
          input: ["text", "image"],
          contextWindow: 1000000,
        },
        {
          id: "qwen3.8-flash",
          name: "Qwen3.8 Flash",
          reasoning: true,
          contextWindow: 1000000,
        },
        {
          id: "Step-3.7-Flash",
          name: "Step 3.7 Flash",
          reasoning: true,
          input: ["text", "image"],
          contextWindow: 256000,
        },
      ],
    ),
    category: "aggregator",
    icon: "moark",
    templateValues: apiKeyTemplate("sk-..."),
    suggestedDefaults: modelDefaults("moark/deepseek-v4.1-flash", "DeepSeek V4.1 Flash"),
  },
  {
    ...namedProvider("SoruxGPT"),
    settingsConfig: clawConfig("anthropic-messages", "https://ai.soruxgpt.com", api88Models()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "soruxgpt/claude-opus-5-5",
      {
        "soruxgpt/claude-opus-5-5": "Opus",
        "soruxgpt/claude-sonnet-5-5": "Sonnet",
        "soruxgpt/claude-haiku-5-5": "Haiku",
      },
      ["soruxgpt/claude-sonnet-5-5"],
    ),
    icon: "soruxgpt",
  },
  {
    ...namedProvider("IKunCode"),
    settingsConfig: clawConfig("anthropic-messages", "https://api.ikuncode.ai", api88Models()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "ikuncode/claude-opus-5-5",
      {
        "ikuncode/claude-opus-5-5": "Opus",
        "ikuncode/claude-sonnet-5-5": "Sonnet",
        "ikuncode/claude-haiku-5-5": "Haiku",
      },
      ["ikuncode/claude-sonnet-5-5"],
    ),
    icon: "ikuncode",
  },
  {
    ...namedProvider("RunToken"),
    settingsConfig: clawConfig("anthropic-messages", "https://www.runtoken.ai", api88Models()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "runtoken/claude-opus-5-5",
      {
        "runtoken/claude-opus-5-5": "Opus",
        "runtoken/claude-sonnet-5-5": "Sonnet",
        "runtoken/claude-haiku-5-5": "Haiku",
      },
      ["runtoken/claude-sonnet-5-5"],
    ),
    icon: "runtoken",
  },
  {
    ...namedProvider("BotCF"),
    settingsConfig: clawConfig("anthropic-messages", "https://botcf.com", api88Models()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "botcf/claude-opus-5-5",
      {
        "botcf/claude-opus-5-5": "Opus",
        "botcf/claude-sonnet-5-5": "Sonnet",
        "botcf/claude-haiku-5-5": "Haiku",
      },
      ["botcf/claude-sonnet-5-5"],
    ),
    icon: "botcf",
  },
  {
    name: "YYLX",
    nameKey: "providerForm.presets.yylx",
    ...providerLinks["YYLX"],
    settingsConfig: clawConfig("anthropic-messages", "https://app.yylx.io", openModelModels()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "yylx/claude-opus-5-5",
      {
        "yylx/claude-opus-5-5": "Opus",
        "yylx/claude-sonnet-5-5": "Sonnet",
        "yylx/claude-haiku-5-5": "Haiku",
      },
      ["yylx/claude-sonnet-5-5"],
    ),
    icon: "yylx",
  },
  {
    ...namedProvider("TokenFlux"),
    settingsConfig: clawConfig("anthropic-messages", "https://tokenflux.com", openModelModels()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "tokenflux/claude-opus-5-5",
      {
        "tokenflux/claude-opus-5-5": "Opus",
        "tokenflux/claude-sonnet-5-5": "Sonnet",
        "tokenflux/claude-haiku-5-5": "Haiku",
      },
      ["tokenflux/claude-sonnet-5-5"],
    ),
    icon: "tokenflux",
  },
  {
    ...namedProvider("NekoCode"),
    settingsConfig: {
      baseUrl: "https://nekoapi.ai",
      apiKey: "",
      api: "anthropic-messages",
      headers: {
        "User-Agent": "claude-cli/2.1.161 (external, cli)",
      },
      models: openModelModels(),
    },
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "nekocode/claude-opus-5-5",
      {
        "nekocode/claude-opus-5-5": "Opus",
        "nekocode/claude-sonnet-5-5": "Sonnet",
        "nekocode/claude-haiku-5-5": "Haiku",
      },
      ["nekocode/claude-sonnet-5-5"],
    ),
    icon: "nekocode",
  },
  {
    ...namedProvider("AIComing"),
    settingsConfig: clawConfig("anthropic-messages", "https://api.aicoming.top", openModelModels()),
    category: "aggregator",
    templateValues: apiKeyTemplate(),
    suggestedDefaults: modelDefaults(
      "aicoming/claude-opus-5-5",
      {
        "aicoming/claude-opus-5-5": "Opus",
        "aicoming/claude-sonnet-5-5": "Sonnet",
        "aicoming/claude-haiku-5-5": "Haiku",
      },
      ["aicoming/claude-sonnet-5-5"],
    ),
    icon: "aicoming",
  },
];
