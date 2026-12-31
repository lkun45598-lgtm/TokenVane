/**
 * Hermes Agent provider presets configuration
 * Hermes uses custom_providers array in config.yaml
 */
import { namedProvider, providerLinks, partner } from "./providerLinks";
import type { ProviderCategory } from "../types";
import { apiKeyTemplate } from "./presetFields";
import type { PresetTheme, TemplateValueConfig } from "./claudeProviderPresets";
import type { PresetFamilyFields } from "./presetFamilies";

/**
 * A model entry under a Hermes custom_provider.
 *
 * Serialized to YAML as a dict keyed by `id`:
 *
 * ```yaml
 * models:
 *   anthropic/claude-opus-5:
 *     context_length: 200000
 * ```
 *
 * Hermes' `_VALID_CUSTOM_PROVIDER_FIELDS` (hermes_cli/config.py) does not include
 * `max_tokens` at the per-model level — writing it produces an "unknown field"
 * warning on Hermes startup. Max tokens is a per-request parameter, not a
 * provider-level config.
 */
export interface HermesModel {
  /** Model ID — becomes the YAML key and the value written to top-level model.default. */
  id: string;
  /** Optional display label (UI only, not serialized to YAML). */
  name?: string;
  /** Override the auto-detected context window. */
  context_length?: number;
  /**
   * Declares that the model accepts image input. Hermes reads it per model
   * (`agent/image_routing.py`, `vision` is an alias); when absent it falls
   * back to its own catalog and treats unknown models as text-only.
   */
  supports_vision?: boolean;
}

/**
 * Top-level `model:` defaults suggested by a preset.
 *
 * Written to the YAML `model:` section when the user switches to this provider.
 * Per-model `context_length` lives on the individual `HermesModel` entries and
 * flows through `custom_providers[].models`, not this object.
 */
export interface HermesSuggestedDefaults {
  model: {
    /** Model ID for `model.default`. Typically equals `models[0].id`. */
    default: string;
    /** Value for `model.provider`. Omit to use the custom_provider name. */
    provider?: string;
  };
}

/** Hermes custom_provider protocol mode. Always written explicitly. */
export type HermesApiMode =
  | "chat_completions"
  | "anthropic_messages"
  | "codex_responses"
  | "bedrock_converse";

/** Default mode used when a provider has no stored value yet. */
export const HERMES_DEFAULT_API_MODE: HermesApiMode = "chat_completions";

/** Dropdown options for the API Mode selector. `labelKey` is looked up in i18n. */
export const hermesApiModes: Array<{
  value: HermesApiMode;
  labelKey: string;
}> = [
  { value: "chat_completions", labelKey: "hermes.form.apiModeChatCompletions" },
  {
    value: "anthropic_messages",
    labelKey: "hermes.form.apiModeAnthropicMessages",
  },
  { value: "codex_responses", labelKey: "hermes.form.apiModeCodexResponses" },
  {
    value: "bedrock_converse",
    labelKey: "hermes.form.apiModeBedrockConverse",
  },
];

export interface HermesProviderPreset extends PresetFamilyFields {
  name: string;
  nameKey?: string;
  websiteUrl: string;
  apiKeyUrl?: string;
  settingsConfig: HermesProviderSettingsConfig;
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
  /** Optional top-level `model:` defaults written on switch. */
  suggestedDefaults?: HermesSuggestedDefaults;
  /**
   * Provider key prefilled when the preset is picked. Set it when the obvious
   * name is a Hermes built-in provider id (e.g. `minimax`): Hermes routes
   * `model.provider` to the built-in, ignoring a same-named custom_provider.
   */
  providerKey?: string;
}

export interface HermesProviderSettingsConfig {
  name: string;
  base_url?: string;
  api_key?: string;
  api_mode?: HermesApiMode;
  /** UI-side ordered list; serialized to YAML as a dict keyed by id. */
  models?: HermesModel[];
  /** Delay in seconds between consecutive requests to this provider. */
  rate_limit_delay?: number;
  [key: string]: unknown;
}

function hermesModel(id: string, name: string, context_length: number): HermesModel {
  return { id, name, context_length };
}

// Model lists that several presets share, each named after the first preset
// that uses it. Every call builds fresh objects, so presets never share state.
const kimiModels = (): HermesModel[] => [
  hermesModel("kimi-k3.1-pro", "Kimi K3.1 Pro", 1048576),
  { id: "kimi-k2.7-code", name: "Kimi K2.7 Code" },
  hermesModel("kimi-k3", "Kimi K3", 1048576),
  hermesModel("kimi-k2.7-code-highspeed", "Kimi K2.7 Code HighSpeed", 262144),
  hermesModel("kimi-k2.6", "Kimi K2.6", 262144),
];

const packyCodeModels = (): HermesModel[] => [
  hermesModel("claude-opus-5-5", "Claude Opus 5.5", 1000000),
  hermesModel("claude-sonnet-5-5", "Claude Sonnet 5.5", 1000000),
  hermesModel("claude-haiku-5-5", "Claude Haiku 5.5", 1000000),
  hermesModel("claude-fable-5-1", "Claude Fable 5.1", 1000000),
];

const apiNebulaModels = (): HermesModel[] => [
  { id: "gpt-6.1-sol", name: "GPT-6.1 Sol" },
  hermesModel("gpt-6-astra", "GPT-6 Astra", 272000),
];

const grooRouteProModels = (): HermesModel[] => [
  hermesModel("claude-opus-5-5", "Claude Opus 5.5", 1000000),
  hermesModel("claude-sonnet-5-5", "Claude Sonnet 5.5", 1000000),
];

const claudeDashIdModels = (): HermesModel[] => [
  hermesModel("claude-opus-5-5", "Claude Opus 5.5", 1000000),
  hermesModel("claude-sonnet-5-5", "Claude Sonnet 5.5", 1000000),
  hermesModel("claude-fable-5-1", "Claude Fable 5.1", 1000000),
];

const aiCodingModels = (): HermesModel[] => [
  hermesModel("claude-opus-5-5", "Claude Opus 5.5", 1000000),
  hermesModel("claude-sonnet-5-5", "Claude Sonnet 5.5", 1000000),
  hermesModel("claude-haiku-5-5", "Claude Haiku 5.5", 1000000),
];

const subRouterModels = (): HermesModel[] => [
  hermesModel("gpt-6.1-sol", "GPT-6.1 Sol", 272000),
  hermesModel("gpt-6-astra", "GPT-6 Astra", 272000),
];

const volcengineAgentPlanModels = (): HermesModel[] => [
  {
    id: "ark-code-latest",
    name: "Ark Code Latest",
  },
];

const sudoCodeUsModels = (): HermesModel[] => [
  { id: "gpt-6.1-sol", name: "GPT-6.1 Sol" },
  hermesModel("gpt-6-sol", "GPT-6 Sol", 272000),
  hermesModel("gpt-6-astra", "GPT-6 Astra", 272000),
];

const zhipuGlmModels = (): HermesModel[] => [
  { id: "glm-5.3", name: "GLM-5.3" },
  hermesModel("glm-5.3-flash", "GLM-5.3-Flash", 1048576),
];

const qwenAiPlatformModels = (): HermesModel[] => [
  hermesModel("qwen3.8-max", "Qwen3.8 Max", 983616),
  hermesModel("qwen3.8-flash", "Qwen3.8 Flash", 983616),
];

const miniMaxModels = (): HermesModel[] => [
  {
    id: "MiniMax-M3.1-Flash",
    name: "MiniMax M3.1 Flash",
    supports_vision: true,
  },
  { id: "MiniMax-M3", name: "MiniMax M3" },
];

function hermesConfig(
  name: string, base_url: string, api_mode: HermesApiMode, models: HermesModel[],
): HermesProviderSettingsConfig {
  return { name, base_url, api_key: "", api_mode, models };
}

function hermesDefault(provider: string, model: string): HermesSuggestedDefaults {
  return { model: { default: model, provider } };
}


export const hermesProviderPresets: HermesProviderPreset[] = [
  {
    ...namedProvider("TokenPlus"),
    category: "aggregator",
    partnerPromotionKey: "tokenplus",
    icon: "tokenplus",
    settingsConfig: hermesConfig(
      "tokenplus",
      "https://api.tokenplus.cn/v1",
      "chat_completions",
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
    websiteUrl:
      "https://platform.kimi.com?track_id=track-7cf2b91dcde043eda6ef9a95951a042c&aff=cc-switch",
    settingsConfig: hermesConfig("kimi", "https://api.moonshot.cn/v1", "chat_completions", kimiModels()),
    category: "cn_official",
    partnerPromotionKey: "kimi",
    icon: "kimi",
    iconColor: "#6366F1",
    suggestedDefaults: {
      // 2026-11-03 盘点：K2 系列 2026-10-31 起对新用户停售、2026-12 月底
      // 退役；默认改 K 系旗舰 kimi-k3.1-pro（1M 上下文）
      model: { default: "kimi-k3.1-pro", provider: "kimi" },
    },
  },
  // API 开放平台海外/Global 变体：platform.kimi.ai + api.moonshot.ai 端点
  {
    name: "Kimi Global",
    family: "kimi",
    planKey: "payg",
    regionKey: "intl",
    websiteUrl:
      "https://platform.kimi.ai?track_id=track-674ed6e2af924a5682a87421f7cf753a&aff=cc-switch",
    settingsConfig: hermesConfig("kimi", "https://api.moonshot.ai/v1", "chat_completions", kimiModels()),
    category: "cn_official",
    partnerPromotionKey: "kimi",
    icon: "kimi",
    iconColor: "#6366F1",
    suggestedDefaults: {
      // 2026-11-03 盘点：K2 系列 2026-10-31 起对新用户停售、2026-12 月底
      // 退役；默认改 K 系旗舰 kimi-k3.1-pro（1M 上下文）
      model: { default: "kimi-k3.1-pro", provider: "kimi" },
    },
  },
  {
    name: "Kimi For Coding",
    family: "kimi",
    planKey: "coding",
    regionKey: "cn",
    primePartner: true,
    websiteUrl: "https://www.kimi.com/code/?aff=cc-switch",
    settingsConfig: hermesConfig(
      "kimi_coding",
      "https://api.kimi.com/coding/",
      "anthropic_messages",
      [{ id: "kimi-for-coding", name: "Kimi For Coding" }],
    ),
    category: "cn_official",
    icon: "kimi",
    iconColor: "#6366F1",
    suggestedDefaults: hermesDefault("kimi_coding", "kimi-for-coding"),
  },
  // 海外/Global 变体：kimi.ai/code + api.kimi.ai 端点，其余与国内版一致
  {
    name: "Kimi For Coding Global",
    family: "kimi",
    planKey: "coding",
    regionKey: "intl",
    websiteUrl: "https://www.kimi.ai/code?aff=cc-switch",
    settingsConfig: hermesConfig(
      "kimi_coding",
      "https://api.kimi.ai/coding/",
      "anthropic_messages",
      [{ id: "kimi-for-coding", name: "Kimi For Coding" }],
    ),
    category: "cn_official",
    icon: "kimi",
    iconColor: "#6366F1",
    suggestedDefaults: hermesDefault("kimi_coding", "kimi-for-coding"),
  },
  {
    ...namedProvider("PackyCode"),
    settingsConfig: hermesConfig("packycode", "https://www.packyapi.ai", "anthropic_messages", packyCodeModels()),
    category: "third_party",
    ...partner("packycode"),
    suggestedDefaults: hermesDefault("packycode", "claude-opus-5-5"),
  },
  {
    ...namedProvider("APINebula"),
    settingsConfig: hermesConfig("apinebula", "https://apinebula.ai/v1", "chat_completions", apiNebulaModels()),
    category: "third_party",
    ...partner("apinebula"),
    suggestedDefaults: hermesDefault("apinebula", "gpt-6.1-sol"),
  },
  {
    ...namedProvider("AICodeMirror"),
    settingsConfig: hermesConfig(
      "aicodemirror",
      "https://api.aicodemirror.ai/api/claudecode",
      "anthropic_messages",
      [
        hermesModel("claude-opus-5-5", "Claude Opus 5.5", 1000000),
        hermesModel("claude-sonnet-5-5", "Claude Sonnet 5.5", 1000000),
        { id: "claude-haiku-4-5-20251001", name: "Claude Haiku 4.5" },
      ],
    ),
    category: "third_party",
    ...partner("aicodemirror", "aicodemirror", "#000000"),
    suggestedDefaults: hermesDefault("aicodemirror", "claude-opus-5-5"),
  },
  {
    ...namedProvider("hao.ai"),
    settingsConfig: hermesConfig(
      "hao_ai",
      "https://api.hao.ai/anthropic",
      "anthropic_messages",
      [
        hermesModel("anthropic/claude-opus-5-5", "Claude Opus 5.5", 1000000),
        hermesModel("anthropic/claude-sonnet-5-5", "Claude Sonnet 5.5", 1000000),
      ],
    ),
    category: "aggregator",
    suggestedDefaults: hermesDefault("hao_ai", "anthropic/claude-opus-5-5"),
    ...partner("haoai"),
  },
  {
    ...namedProvider("StringAI"),
    settingsConfig: hermesConfig(
      "stringai",
      "https://www.string.ink/v1",
      "chat_completions",
      [
        { id: "gpt-6-astra", name: "GPT-6 Astra" },
        { id: "gpt-6.1-sol", name: "GPT-6.1 Sol" },
      ],
    ),
    category: "aggregator",
    ...partner("stringai"),
    suggestedDefaults: hermesDefault("stringai", "gpt-6-astra"),
  },
  {
    ...namedProvider("FennoAI"),
    settingsConfig: hermesConfig(
      "fenno",
      "https://api.fenno.ai/v1",
      "chat_completions",
      [{ id: "gpt-6.1-sol", name: "GPT-6.1 Sol" }],
    ),
    category: "aggregator",
    ...partner("fenno"),
    suggestedDefaults: hermesDefault("fenno", "gpt-6.1-sol"),
  },
  {
    ...namedProvider("RunAPI"),
    settingsConfig: hermesConfig("runapi", "https://runapi.host", "anthropic_messages", packyCodeModels()),
    category: "aggregator",
    ...partner("runapi"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: hermesDefault("runapi", "claude-sonnet-5-5"),
  },
  {
    ...namedProvider("OpenModel"),
    settingsConfig: hermesConfig("openmodel", "https://api.openmodel.ai", "anthropic_messages", packyCodeModels()),
    category: "aggregator",
    suggestedDefaults: hermesDefault("openmodel", "claude-opus-5-5"),
    ...partner("openmodel"),
  },
  {
    ...namedProvider("GrooRoute Pro"),
    settingsConfig: hermesConfig(
      "grooroute_pro",
      "https://grooroute.pro",
      "anthropic_messages",
      grooRouteProModels(),
    ),
    category: "aggregator",
    suggestedDefaults: hermesDefault("grooroute_pro", "claude-opus-5-5"),
    ...partner("grooroute"),
  },
  {
    ...namedProvider("BuyToken"),
    settingsConfig: hermesConfig(
      "buytoken",
      "https://api.buytoken.work",
      "anthropic_messages",
      grooRouteProModels(),
    ),
    category: "aggregator",
    suggestedDefaults: hermesDefault("buytoken", "claude-opus-5-5"),
    ...partner("buytoken"),
  },
  {
    name: "TokenFactory",
    nameKey: "providerForm.presets.tokenfactory",
    ...providerLinks["TokenFactory"],
    settingsConfig: {
      name: "tokenfactory",
      // 官方 Hermes 文档（docs.tokenfactory.cn/tools/hermes，2026-10-15 核对）
      base_url: "https://api.tokenfactory.cn/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("glm-5.3", "GLM-5.3", 1048576),
        hermesModel("kimi-k3", "Kimi K3", 1048576),
        hermesModel("deepseek-v4.1-flash", "DeepSeek V4.1 Flash", 1048576),
        hermesModel("deepseek-v4.1-flash-1017", "DeepSeek V4.1 Flash 1017", 1000000),
        hermesModel("glm-5.3-flash", "GLM-5.3-Flash", 1048576),
        hermesModel("qwen3.8-flash", "Qwen3.8 Flash", 1000000),
      ],
    },
    category: "aggregator",
    suggestedDefaults: hermesDefault("tokenfactory", "glm-5.3"),
    icon: "tokenfactory",
  },
  {
    // FluxA AgentMarket 以合作价转售的百度智能云 TokenPlan：产品页写明
    // "purchase it through AgentMarket, then use Baidu AI Cloud's endpoint and
    // API key directly"，端点取其所链的百度国际站 Token Plan Enterprise 文档
    // （2026-09-16 版）team 专属基址 —— 与国内个人版 qianfan.baidubce.com/
    // .../personal 是两套部署，勿合并。OpenAI 兼容基址走
    // chat_completions。阵容与窗口按 FluxA 产品页模型表
    // （glm-5.2 500k ≠ 国内版千帆平台 1M，国际 team 部署口径，勿按国内预设
    // "修正"）；标注 Coming soon 的 deepseek-v4-pro-0813 / glm-5.3 不收。
    // Kimi K2.6 是定稿赞助文案点名的模型，FluxA 产品页模型表与百度国际站
    // team 文档都没列它：id / 窗口取 FluxA baidu-ai-cloud 模型目录（categories
    // 只有 text）与国内 Token Plan 预设（262144）双重印证，非臆造
    ...namedProvider("FluxA Token Plan"),
    settingsConfig: hermesConfig(
      "fluxa_tokenplan",
      "https://api.baiduqianfan.ai/v2/tokenplan/team",
      "chat_completions",
      [
        { id: "deepseek-v4-flash-0731", name: "DeepSeek V4 Flash 0731" },
        { id: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash" },
        { id: "deepseek-v3.2", name: "DeepSeek V3.2" },
        { id: "glm-5.3", name: "GLM-5.3" },
        { id: "glm-5.1", name: "GLM-5.1" },
        { id: "glm-5", name: "GLM-5" },
        { id: "kimi-k2.6", name: "Kimi K2.6" },
      ],
    ),
    category: "aggregator",
    ...partner("fluxa"),
    suggestedDefaults: hermesDefault("fluxa_tokenplan", "deepseek-v4.1-flash"),
  },
  {
    name: "SudoCode.chat",
    family: "sudocode",
    ...providerLinks["SudoCode.chat"],
    settingsConfig: hermesConfig(
      "sudocode",
      "https://api.sudocode.chat/v1",
      "codex_responses",
      [
        { id: "gpt-6.1-sol", name: "GPT-6.1 Sol" },
        hermesModel("gpt-6-sol", "GPT-6 Sol", 272000),
        hermesModel("gpt-6-luna", "GPT-6 Luna", 272000),
        hermesModel("gpt-6-astra", "GPT-6 Astra", 272000),
      ],
    ),
    category: "third_party",
    ...partner("sudocode"),
    suggestedDefaults: hermesDefault("sudocode", "gpt-6.1-sol"),
  },
  {
    name: "SudoCode.us",
    family: "sudocode",
    ...providerLinks["SudoCode.us"],
    settingsConfig: hermesConfig("sudocode_us", "https://sudocode.us/v1", "codex_responses", sudoCodeUsModels()),
    category: "third_party",
    isPartner: true,
    icon: "sudocode-us",
    suggestedDefaults: hermesDefault("sudocode_us", "gpt-6.1-sol"),
  },
  {
    ...namedProvider("AIGoCode"),
    settingsConfig: hermesConfig("aigocode", "https://api.aigocode.dev", "anthropic_messages", packyCodeModels()),
    category: "third_party",
    ...partner("aigocode", "aigocode", "#5B7FFF"),
    suggestedDefaults: hermesDefault("aigocode", "claude-opus-5-5"),
  },
  {
    name: "Qiniu",
    nameKey: "providerForm.presets.qiniu",
    ...providerLinks["Qiniu"],
    settingsConfig: hermesConfig(
      "qiniu",
      "https://api.qnaigc.com/v1",
      "chat_completions",
      [
        hermesModel("gpt-6-astra", "GPT-6 Astra", 272000),
        hermesModel("moonshotai/kimi-k3", "Kimi K3", 1048576),
        hermesModel("z-ai/glm-5.3", "GLM-5.3", 1048576),
        hermesModel("z-ai/glm-5.3-flash", "GLM-5.3-Flash", 1048576),
      ],
    ),
    category: "aggregator",
    ...partner("qiniu"),
    suggestedDefaults: hermesDefault("qiniu", "gpt-6-astra"),
  },
  {
    ...namedProvider("AICoding"),
    settingsConfig: hermesConfig("aicoding", "https://api.aicoding.inc", "anthropic_messages", aiCodingModels()),
    category: "third_party",
    ...partner("aicoding", "aicoding", "#000000"),
    suggestedDefaults: hermesDefault("aicoding", "claude-opus-5-5"),
  },
  {
    ...namedProvider("SubRouter"),
    settingsConfig: hermesConfig("subrouter", "https://subrouter.ai/v1", "chat_completions", subRouterModels()),
    category: "aggregator",
    ...partner("subrouter"),
    suggestedDefaults: hermesDefault("subrouter", "gpt-6.1-sol"),
  },
  {
    ...namedProvider("OspreyAI"),
    settingsConfig: hermesConfig(
      "ospreyai",
      "https://open.ospreyai.cn",
      "anthropic_messages",
      claudeDashIdModels(),
    ),
    category: "aggregator",
    suggestedDefaults: hermesDefault("ospreyai", "claude-opus-5-5"),
    ...partner("ospreyai"),
  },
  {
    name: "Shengsuanyun",
    nameKey: "providerForm.presets.shengsuanyun",
    ...providerLinks["Shengsuanyun"],
    settingsConfig: hermesConfig(
      "shengsuanyun",
      "https://router.shengsuanyun.com/api/v1",
      "chat_completions",
      [
        { id: "openai/gpt-6.1-sol", name: "GPT-6.1 Sol" },
        hermesModel("openai/gpt-6-astra", "GPT-6 Astra", 272000),
        hermesModel("openai/gpt-6-luna", "GPT-6 Luna", 272000),
      ],
    ),
    category: "aggregator",
    ...partner("shengsuanyun"),
    suggestedDefaults: hermesDefault("shengsuanyun", "openai/gpt-6.1-sol"),
  },
  {
    ...namedProvider("88API"),
    settingsConfig: hermesConfig("88api", "https://api.88api.ai", "anthropic_messages", packyCodeModels()),
    category: "aggregator",
    ...partner("88api"),
    suggestedDefaults: hermesDefault("88api", "claude-opus-5-5"),
  },
  {
    ...namedProvider("APIKEY.FUN"),
    settingsConfig: hermesConfig("apikeyfun", "https://api.apikey.fan", "anthropic_messages", packyCodeModels()),
    category: "third_party",
    ...partner("apikeyfun"),
    suggestedDefaults: hermesDefault("apikeyfun", "claude-opus-5-5"),
  },
  {
    ...namedProvider("9527CODE"),
    settingsConfig: hermesConfig("9527code", "https://9527.codes", "anthropic_messages", packyCodeModels()),
    category: "aggregator",
    ...partner("9527code"),
    suggestedDefaults: hermesDefault("9527code", "claude-opus-5-5"),
  },
  {
    ...namedProvider("Code0"),
    settingsConfig: hermesConfig("code0", "https://code0.ai/v1", "chat_completions", apiNebulaModels()),
    category: "aggregator",
    icon: "code0",
    suggestedDefaults: hermesDefault("code0", "gpt-6.1-sol"),
  },
  {
    ...namedProvider("TeamoRouter"),
    settingsConfig: hermesConfig(
      "teamorouter",
      "https://api.teamorouter.com/v1",
      "chat_completions",
      [
        { id: "gpt-6.1-sol", name: "GPT-6.1 Sol" },
        hermesModel("gpt-6-astra", "GPT-6 Astra", 272000),
        { id: "gpt-5.6-sol", name: "GPT-5.6 Sol" },
      ],
    ),
    category: "aggregator",
    ...partner("teamorouter"),
    suggestedDefaults: hermesDefault("teamorouter", "gpt-6.1-sol"),
  },
  {
    name: "TeamoRouter Claude",
    ...providerLinks["TeamoRouter"],
    settingsConfig: hermesConfig(
      "teamorouter_claude",
      "https://api.teamorouter.com",
      "anthropic_messages",
      claudeDashIdModels(),
    ),
    category: "aggregator",
    ...partner("teamorouter"),
    suggestedDefaults: hermesDefault("teamorouter_claude", "claude-opus-5-5"),
  },
  {
    ...namedProvider("PPIO"),
    settingsConfig: hermesConfig(
      "ppio",
      "https://api.ppio.com/openai/v1",
      "chat_completions",
      [
        hermesModel("deepseek/deepseek-v4.1-flash", "DeepSeek V4.1 Flash", 1048576),
        hermesModel("moonshotai/kimi-k3.1-pro", "Kimi K3.1 Pro", 1048576),
        hermesModel("zai-org/glm-5.3", "GLM-5.3", 1000000),
      ],
    ),
    category: "aggregator",
    ...partner("ppio", "ppio", "#2874FF"),
    suggestedDefaults: {
      model: {
        default: "deepseek/deepseek-v4.1-flash",
        provider: "ppio",
      },
    },
  },
  {
    ...namedProvider("ClaudeCN"),
    settingsConfig: hermesConfig("claudecn", "https://claudecn.top", "anthropic_messages", packyCodeModels()),
    category: "third_party",
    ...partner("claudecn"),
    templateValues: apiKeyTemplate(),
    suggestedDefaults: hermesDefault("claudecn", "claude-sonnet-5-5"),
  },
  {
    name: "火山 Agent Plan",
    family: "volcengine",
    planKey: "agentPlan",
    ...providerLinks["火山 Agent Plan"],
    settingsConfig: hermesConfig(
      "ark_agentplan",
      "https://ark.cn-beijing.volces.com/api/plan",
      "anthropic_messages",
      volcengineAgentPlanModels(),
    ),
    category: "cn_official",
    ...partner("volcengine_agentplan", "huoshan", "#3370FF"),
    suggestedDefaults: {
      model: {
        default: "ark-code-latest",
        provider: "ark_agentplan",
      },
    },
  },
  {
    name: "火山 Coding Plan",
    family: "volcengine",
    planKey: "codingPlan",
    ...providerLinks["火山 Coding Plan"],
    settingsConfig: hermesConfig(
      "ark_codingplan",
      "https://ark.cn-beijing.volces.com/api/coding",
      "anthropic_messages",
      volcengineAgentPlanModels(),
    ),
    category: "cn_official",
    ...partner("volcengine_codingplan", "huoshan", "#3370FF"),
    suggestedDefaults: {
      model: {
        default: "ark-code-latest",
        provider: "ark_codingplan",
      },
    },
  },
  {
    ...namedProvider("BytePlus"),
    settingsConfig: hermesConfig(
      "byteplus",
      "https://ark.ap-southeast.bytepluses.com/api/coding",
      "anthropic_messages",
      volcengineAgentPlanModels(),
    ),
    category: "cn_official",
    ...partner("byteplus", "byteplus", "#3370FF"),
    suggestedDefaults: {
      model: {
        default: "ark-code-latest",
        provider: "byteplus",
      },
    },
  },
  {
    name: "Volcengine Doubao",
    family: "volcengine",
    planKey: "payg",
    nameKey: "providerForm.presets.doubaoseed",
    ...providerLinks["Volcengine Doubao"],
    settingsConfig: hermesConfig(
      "doubao_seed",
      "https://ark.cn-beijing.volces.com/api/compatible",
      "anthropic_messages",
      [
        {
          id: "doubao-seed-2-1-pro-260915",
          name: "Doubao Seed 2.1 Pro",
        },
      ],
    ),
    category: "cn_official",
    ...partner("doubaoseed", "doubao", "#3370FF"),
    suggestedDefaults: {
      model: {
        default: "doubao-seed-2-1-pro-260915",
        provider: "doubao_seed",
      },
    },
  },
  {
    name: "SiliconFlow",
    family: "siliconflow",
    regionKey: "cn",
    ...providerLinks["SiliconFlow"],
    settingsConfig: {
      name: "siliconflow",
      base_url: "https://api.siliconflow.cn/v1",
      api_key: "",
      api_mode: "chat_completions",
      // 国内站 M2.5 已于 2026-09-11 下线，与 Codex/OpenCode 同换 V4 Flash
      models: [
        hermesModel("deepseek-ai/DeepSeek-V4-Flash", "DeepSeek V4 Flash", 1048576),
      ],
    },
    category: "aggregator",
    ...partner("siliconflow", "siliconflow", "#6E29F6"),
    suggestedDefaults: {
      model: {
        default: "deepseek-ai/DeepSeek-V4-Flash",
        provider: "siliconflow",
      },
    },
  },
  {
    name: "SiliconFlow en",
    family: "siliconflow",
    regionKey: "intl",
    ...providerLinks["SiliconFlow en"],
    settingsConfig: hermesConfig(
      "siliconflow_en",
      "https://api.siliconflow.com/v1",
      "chat_completions",
      [
        { id: "MiniMaxAI/MiniMax-M3", name: "MiniMax M3" },
        hermesModel("zai-org/GLM-5.3", "GLM-5.3", 1000000),
        hermesModel("zai-org/GLM-5.3-Flash", "GLM-5.3 Flash", 1000000),
        hermesModel("moonshotai/Kimi-K3", "Kimi K3", 1048576),
        // 2026-10-25 起 DeepSeek 一律用 Flash（Pro 贵且效果不如 Flash），
        // 国际站模型页同有 V4 Flash
        hermesModel("deepseek-ai/DeepSeek-V4-Flash", "DeepSeek V4 Flash", 1048576),
      ],
    ),
    category: "aggregator",
    ...partner("siliconflow", "siliconflow", "#000000"),
    suggestedDefaults: {
      model: {
        default: "MiniMaxAI/MiniMax-M3",
        provider: "siliconflow_en",
      },
    },
  },
  {
    ...namedProvider("A6API"),
    settingsConfig: hermesConfig("a6api", "https://api.a6api.vip/v1", "chat_completions", apiNebulaModels()),
    category: "aggregator",
    ...partner("a6api"),
    suggestedDefaults: hermesDefault("a6api", "gpt-6.1-sol"),
  },
  {
    name: "Compshare",
    family: "compshare",
    planKey: "payg",
    nameKey: "providerForm.presets.ucloud",
    ...providerLinks["Compshare"],
    settingsConfig: hermesConfig(
      "compshare",
      "https://api.modelverse.cn/v1",
      "chat_completions",
      [
        hermesModel("gpt-6-astra", "GPT-6 Astra", 272000),
        hermesModel("kimi-k3", "Kimi K3", 1048576),
        hermesModel("glm-5.3", "GLM-5.3", 1000000),
        hermesModel("deepseek-v4.1-flash", "DeepSeek V4.1 Flash", 1000000),
        hermesModel("qwen3.8-max", "Qwen3.8 Max", 1000000),
        hermesModel("mimo-v2.6-pro", "MiMo V2.6 Pro", 1048576),
      ],
    ),
    category: "aggregator",
    ...partner("ucloud", "ucloud", "#000000"),
    suggestedDefaults: hermesDefault("compshare", "gpt-6-astra"),
  },
  {
    name: "Compshare Coding Plan",
    family: "compshare",
    planKey: "codingPlan",
    nameKey: "providerForm.presets.ucloudCoding",
    ...providerLinks["Compshare"],
    settingsConfig: hermesConfig(
      "compshare_coding",
      "https://cp.compshare.cn/v1",
      "chat_completions",
      [{ id: "gpt-5.6-sol", name: "GPT-5.6 Sol" }],
    ),
    category: "aggregator",
    ...partner("ucloud", "ucloud", "#000000"),
    suggestedDefaults: hermesDefault("compshare_coding", "gpt-5.6-sol"),
  },
  {
    ...namedProvider("CCSub"),
    settingsConfig: hermesConfig(
      "ccsub",
      "https://www.ccsub.net/v1",
      "chat_completions",
      [
        hermesModel("gpt-6.1-sol", "GPT-6.1 Sol", 272000),
      ],
    ),
    category: "aggregator",
    isPartner: true,
    icon: "ccsub",
    suggestedDefaults: hermesDefault("ccsub", "gpt-6.1-sol"),
  },
  {
    ...namedProvider("SSSAiCode"),
    settingsConfig: hermesConfig(
      "sssaicode",
      "https://node-hk.sssaicodeapi.com/api",
      "anthropic_messages",
      aiCodingModels(),
    ),
    category: "third_party",
    ...partner("sssaicode", "sssaicode", "#000000"),
    suggestedDefaults: hermesDefault("sssaicode", "claude-opus-5-5"),
  },
  {
    ...namedProvider("SoleAPI"),
    settingsConfig: hermesConfig("soleapi", "https://soleapi.com", "anthropic_messages", aiCodingModels()),
    category: "aggregator",
    ...partner("soleapi"),
    suggestedDefaults: hermesDefault("soleapi", "claude-opus-5-5"),
  },
  {
    ...namedProvider("Micu"),
    settingsConfig: hermesConfig("micu", "https://www.micuapi.ai", "anthropic_messages", packyCodeModels()),
    category: "third_party",
    ...partner("micu", "micu", "#000000"),
    suggestedDefaults: hermesDefault("micu", "claude-opus-5-5"),
  },
  {
    ...namedProvider("RightCode"),
    settingsConfig: hermesConfig(
      "rightcode",
      "https://www.rightapi.ai/claude",
      "anthropic_messages",
      aiCodingModels(),
    ),
    category: "third_party",
    ...partner("rightcode", "rc", "#E96B2C"),
    suggestedDefaults: hermesDefault("rightcode", "claude-opus-5-5"),
  },
  {
    ...namedProvider("Cubence"),
    settingsConfig: hermesConfig("cubence", "https://api.cubence.com", "anthropic_messages", aiCodingModels()),
    category: "third_party",
    ...partner("cubence", "cubence", "#000000"),
    suggestedDefaults: hermesDefault("cubence", "claude-opus-5-5"),
  },
  {
    ...namedProvider("CrazyRouter"),
    settingsConfig: hermesConfig(
      "crazyrouter",
      "https://cn.crazyrouter.com",
      "anthropic_messages",
      packyCodeModels(),
    ),
    category: "third_party",
    ...partner("crazyrouter", "crazyrouter", "#000000"),
    suggestedDefaults: hermesDefault("crazyrouter", "claude-opus-5-5"),
  },
  {
    ...namedProvider("DMXAPI"),
    settingsConfig: hermesConfig(
      "dmxapi",
      "https://www.dmxapi.cn/v1",
      "chat_completions",
      [{ id: "gpt-6.1-sol", name: "GPT-6.1 Sol" }],
    ),
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "dmxapi",
    suggestedDefaults: hermesDefault("dmxapi", "gpt-6.1-sol"),
    icon: "dmxapi",
  },
  {
    ...namedProvider("XycAi"),
    settingsConfig: hermesConfig("xycai", "https://apicdn.xycai.us/v1", "chat_completions", apiNebulaModels()),
    category: "aggregator",
    ...partner("xycai"),
    suggestedDefaults: hermesDefault("xycai", "gpt-6.1-sol"),
  },
  {
    ...namedProvider("Modelflare"),
    settingsConfig: {
      name: "modelflare",
      // Chat Completions + /v1（docs.modelflare.dev/guides/endpoints，
      // 2026-10-15 核对）；阵容同 OpenCode
      base_url: "https://modelflare.dev/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: subRouterModels(),
    },
    category: "aggregator",
    suggestedDefaults: hermesDefault("modelflare", "gpt-6.1-sol"),
    ...partner("modelflare"),
  },
  {
    ...namedProvider("AllTokens"),
    settingsConfig: {
      name: "alltokens",
      // Sub2API 网关：Key 绑定单个分组，须用 GPT 分组的 Key；GPT 账号池原生走
      // Responses（分组与模型见 alltokens.cc/api/v1/model-plaza，2026-10-17 核对）
      base_url: "https://alltokens.cc/v1",
      api_key: "",
      api_mode: "codex_responses",
      models: [
        hermesModel("gpt-6.1-sol", "GPT-6.1 Sol", 272000),
        hermesModel("gpt-6-astra", "GPT-6 Astra", 272000),
        hermesModel("gpt-6-luna", "GPT-6 Luna", 272000),
      ],
    },
    category: "aggregator",
    suggestedDefaults: hermesDefault("alltokens", "gpt-6.1-sol"),
    ...partner("alltokens"),
  },
  {
    name: "AllTokens SI",
    websiteUrl: "https://alltokens.si",
    // 站点关闭了个人注册（/api/status 的 register_enabled=false），只能企业注册
    apiKeyUrl: "https://alltokens.si/enterprise-register",
    settingsConfig: {
      name: "alltokens_si",
      // new-api 网关，目录见 alltokens.si/api/pricing（2026-10-19 核对）：GPT 分组
      // 只声明 Chat Completions，窗口按中转口径封顶 272K
      base_url: "https://alltokens.si/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: subRouterModels(),
    },
    category: "aggregator",
    suggestedDefaults: hermesDefault("alltokens_si", "gpt-6.1-sol"),
    ...partner("alltokens_si", "alltokens-si"),
  },
  {
    ...namedProvider("APIONE"),
    settingsConfig: {
      name: "apione",
      // 文档 apione.ai/docs/guides/codex.md：base_url=https://api.apione.ai/v1、wire_api=responses；
      // gpt-6.2-sol 见模型广场 apione.ai/zh/models（2026-11-28），/v1/models 要 Key，未用真 Key 验证
      base_url: "https://api.apione.ai/v1",
      api_key: "",
      api_mode: "codex_responses",
      models: [{ id: "gpt-6.2-sol", name: "GPT-6.2 Sol" }],
    },
    category: "aggregator",
    suggestedDefaults: hermesDefault("apione", "gpt-6.2-sol"),
    ...partner("apione"),
  },
  {
    ...namedProvider("FastAIToken"),
    settingsConfig: {
      name: "fastaitoken",
      // Sub2API 网关：Key 绑定分组，GPT 要用 OpenAI 分组的 Key（docs.fastaitoken.com/docs/api-manual）；
      // 模型列表要登录才能看，模型 ID 取自官方文档示例 gpt-6.1-sol，未用真 Key 验证
      base_url: "https://www.fastaitoken.com/v1",
      api_key: "",
      api_mode: "codex_responses",
      models: [{ id: "gpt-6.1-sol", name: "GPT-6.1 Sol" }],
    },
    category: "aggregator",
    suggestedDefaults: hermesDefault("fastaitoken", "gpt-6.1-sol"),
    ...partner("fastaitoken"),
  },
  // ===== 非赞助商预设：应用内展示按显示名排序，此处文件顺序不影响展示 =====
  {
    name: "Tu-zi",
    nameKey: "providerForm.presets.tuzi",
    ...providerLinks["Tu-zi"],
    settingsConfig: hermesConfig("tuzi", "https://api.tu-zi.com", "anthropic_messages", packyCodeModels()),
    category: "aggregator",
    icon: "tuzi",
    suggestedDefaults: hermesDefault("tuzi", "claude-opus-5-5"),
  },
  {
    ...namedProvider("Amux"),
    settingsConfig: hermesConfig("amux", "https://api.amux.ai/v1", "chat_completions", apiNebulaModels()),
    category: "aggregator",
    icon: "amux",
    suggestedDefaults: hermesDefault("amux", "gpt-6.1-sol"),
  },
  {
    ...namedProvider("AtlasCloud"),
    settingsConfig: hermesConfig(
      "atlascloud",
      "https://api.atlascloud.ai/v1",
      "chat_completions",
      [
        hermesModel("zai-org/glm-5.3", "GLM-5.3", 1048576),
        hermesModel("zai-org/glm-5.3-flash", "GLM-5.3 Flash", 1000000),
        hermesModel("moonshotai/kimi-k3", "Kimi K3", 1048576),
      ],
    ),
    category: "aggregator",
    icon: "atlascloud",
    suggestedDefaults: hermesDefault("atlascloud", "zai-org/glm-5.3"),
  },
  {
    ...namedProvider("Soshow"),
    settingsConfig: hermesConfig(
      "soshow",
      "https://maas.so-show.com",
      "anthropic_messages",
      [
        { id: "claude-opus-5", name: "Claude Opus 5" },
        { id: "claude-sonnet-5", name: "Claude Sonnet 5" },
      ],
    ),
    category: "aggregator",
    icon: "soshow",
    suggestedDefaults: hermesDefault("soshow", "claude-opus-5"),
  },
  {
    name: "OpenRouter",
    nameKey: "providerForm.presets.openrouter",
    ...providerLinks["OpenRouter"],
    settingsConfig: hermesConfig(
      "openrouter",
      "https://openrouter.ai/api/v1",
      "chat_completions",
      [
        hermesModel("anthropic/claude-opus-5.5", "Claude Opus 5.5", 1000000),
        hermesModel("anthropic/claude-sonnet-5.5", "Claude Sonnet 5.5", 1000000),
        hermesModel("anthropic/claude-haiku-5.5", "Claude Haiku 5.5", 1000000),
        hermesModel("openai/gpt-6.1-sol", "GPT-6.1 Sol", 1050000),
        hermesModel("google/gemini-3.8-flash", "Gemini 3.8 Flash", 1048576),
        hermesModel("anthropic/claude-fable-5.1", "Claude Fable 5.1", 1000000),
        hermesModel("openai/gpt-6-astra", "GPT-6 Astra", 1050000),
        hermesModel("google/gemini-4-argon", "Gemini 4 Argon", 1048576),
      ],
    ),
    category: "aggregator",
    icon: "openrouter",
    iconColor: "#6366F1",
    suggestedDefaults: hermesDefault("openrouter", "anthropic/claude-opus-5.5"),
  },
  {
    name: "DeepSeek",
    nameKey: "providerForm.presets.deepseek",
    ...providerLinks["DeepSeek"],
    settingsConfig: hermesConfig(
      "deepseek",
      "https://api.deepseek.com",
      "chat_completions",
      [
        hermesModel("deepseek-flash", "DeepSeek V4.1 Flash", 1000000),
      ],
    ),
    category: "cn_official",
    icon: "deepseek",
    iconColor: "#4D6BFE",
    suggestedDefaults: hermesDefault("deepseek", "deepseek-flash"),
  },
  {
    name: "Together AI",
    nameKey: "providerForm.presets.together",
    websiteUrl: "https://together.ai",
    apiKeyUrl: "https://api.together.ai/settings/api-keys",
    settingsConfig: hermesConfig(
      "together",
      "https://api.together.xyz/v1",
      "chat_completions",
      [
        hermesModel("Qwen/Qwen3.7-Max", "Qwen3.7 Max", 1000000),
        hermesModel("deepseek-ai/DeepSeek-V4.1-Flash", "DeepSeek V4.1 Flash", 1048576),
        hermesModel("moonshotai/Kimi-K3", "Kimi K3", 1048576),
        hermesModel("zai-org/GLM-5.3", "GLM-5.3", 1048575),
        hermesModel("zai-org/GLM-5.3-Flash", "GLM-5.3 Flash", 1048575),
        hermesModel("MiniMaxAI/MiniMax-M3", "MiniMax M3", 524288),
      ],
    ),
    category: "aggregator",
    icon: "together",
    iconColor: "#0F6FFF",
    suggestedDefaults: {
      model: {
        default: "Qwen/Qwen3.7-Max",
        provider: "together",
      },
    },
  },
  {
    name: "Nous Research",
    websiteUrl: "https://nousresearch.com",
    apiKeyUrl: "https://portal.nousresearch.com/",
    settingsConfig: hermesConfig(
      "nous",
      "https://inference-api.nousresearch.com/v1",
      "chat_completions",
      [
        hermesModel("Hermes-4-405B", "Hermes 4 405B", 131072),
        hermesModel("Hermes-4-70B", "Hermes 4 70B", 131072),
      ],
    ),
    isOfficial: true,
    category: "official",
    icon: "hermes",
    iconColor: "#7C3AED",
    suggestedDefaults: hermesDefault("nous", "Hermes-4-405B"),
  },

  // 字段映射：env.ANTHROPIC_BASE_URL → base_url；env.ANTHROPIC_AUTH_TOKEN → api_key；
  // apiFormat "anthropic"(默认) → api_mode "anthropic_messages"；
  // apiFormat "openai_chat" → api_mode "chat_completions"；
  // ANTHROPIC_MODEL / DEFAULT_HAIKU / SONNET / OPUS_MODEL 去重后塞进 models[]。
  {
    name: "Zhipu GLM",
    family: "zhipu",
    regionKey: "cn",
    ...providerLinks["Zhipu GLM"],
    settingsConfig: hermesConfig(
      "zhipu_glm",
      "https://open.bigmodel.cn/api/coding/paas/v4",
      "chat_completions",
      zhipuGlmModels(),
    ),
    category: "cn_official",
    icon: "zhipu",
    iconColor: "#0F62FE",
    suggestedDefaults: hermesDefault("zhipu_glm", "glm-5.3"),
  },
  {
    name: "Zhipu GLM en",
    family: "zhipu",
    regionKey: "intl",
    ...providerLinks["Zhipu GLM en"],
    settingsConfig: hermesConfig(
      "zhipu_glm_en",
      "https://api.z.ai/api/coding/paas/v4",
      "chat_completions",
      zhipuGlmModels(),
    ),
    category: "cn_official",
    icon: "zhipu",
    iconColor: "#0F62FE",
    suggestedDefaults: hermesDefault("zhipu_glm_en", "glm-5.3"),
  },
  {
    // 腾讯云 Token Plan 个人版（1823/130060，2026-08-21 版）：通用 + Hy 两
    // 系列共用同一端点与 API Key，模型合并两系列；Auto 智能路由调用 ID 是
    // tc-code-latest。官方未发 Hermes 专属接入页，按工具无关的 /plan/v3
    // OpenAI Chat 端点收录（与市场线 1300/80643 的 chat_completions 模式
    // 一致）。kimi-k2.5 官方 2026-08-31 下线不收；minimax-m2.5 真 Key
    // 实测可用（2026-08-31）照实收
    name: "Tencent Token Plan",
    family: "tencent",
    planKey: "tokenPlan",
    regionKey: "cn",
    ...providerLinks["Tencent Token Plan"],
    settingsConfig: hermesConfig(
      "tencent_token_plan",
      "https://api.lkeap.cloud.tencent.com/plan/v3",
      "chat_completions",
      [
        { id: "tc-code-latest", name: "Auto" },
        { id: "deepseek-v4-flash-202605", name: "DeepSeek V4 Flash" },
        { id: "minimax-m2.7", name: "MiniMax M2.7" },
        { id: "glm-5", name: "GLM-5" },
        { id: "glm-5.1", name: "GLM-5.1" },
        { id: "glm-5.2", name: "GLM-5.2" },
        { id: "hy3", name: "Hy3" },
        { id: "hy3-preview", name: "Hy3 Preview" },
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    suggestedDefaults: hermesDefault("tencent_token_plan", "tc-code-latest"),
  },
  {
    // 国际站（新加坡地域）个人版（intl 1300/81315，2026-08-20 版）：Auto
    // 调用 ID 是 auto（≠国内 tc-code-latest），阵容不同（无 GLM-5/5.1/
    // Hy3）。端点用国际站文档钦定的 tencentcloudmaas.com 域；Key 按站独立
    name: "Tencent Token Plan (Intl)",
    family: "tencent",
    planKey: "tokenPlan",
    regionKey: "intl",
    ...providerLinks["Tencent Token Plan (Intl)"],
    settingsConfig: hermesConfig(
      "tencent_token_plan_intl",
      "https://tokenhub-intl.tencentcloudmaas.com/plan/v3",
      "chat_completions",
      [
        { id: "auto", name: "Auto" },
        { id: "glm-5.2", name: "GLM-5.2" },
        { id: "kimi-k2.6", name: "Kimi K2.6" },
        { id: "deepseek-v4-flash-202605", name: "DeepSeek V4 Flash" },
        { id: "minimax-m3", name: "MiniMax M3" },
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    suggestedDefaults: hermesDefault("tencent_token_plan_intl", "auto"),
  },
  {
    // Token Plan 企业版专业套餐（1823/130659，2026-08-25 版，广州地域）：
    // kimi-k2.5 官方 2026-08-31 下线不收；minimax-m2.5 文档已除名但真 Key
    // 实测可用（2026-08-31），照实收录
    name: "Tencent Token Plan Enterprise Pro",
    family: "tencent",
    planKey: "enterprisePro",
    regionKey: "cn",
    ...providerLinks["Tencent Token Plan Enterprise Pro"],
    settingsConfig: hermesConfig(
      "tencent_token_plan_enterprise_pro",
      "https://tokenhub.tencentmaas.com/plan/v3",
      "chat_completions",
      [
        { id: "auto", name: "Auto" },
        { id: "glm-5.3", name: "GLM-5.3" },
        { id: "glm-5.2", name: "GLM-5.2" },
        { id: "glm-5", name: "GLM-5" },
        { id: "glm-5.1", name: "GLM-5.1" },
        { id: "glm-5-turbo", name: "GLM-5 Turbo" },
        { id: "kimi-k2.7-code", name: "Kimi K2.7 Code" },
        { id: "kimi-k2.7-code-highspeed", name: "Kimi K2.7 Code HighSpeed" },
        { id: "kimi-k2.6", name: "Kimi K2.6" },
        { id: "minimax-m3", name: "MiniMax M3" },
        { id: "deepseek-v4-flash", name: "DeepSeek V4 Flash" },
        { id: "deepseek-v4-flash-0731", name: "DeepSeek V4 Flash 0731 GA" },
        { id: "deepseek-v4-flash-202605", name: "DeepSeek V4 Flash Official" },
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    suggestedDefaults: {
      model: {
        default: "auto",
        provider: "tencent_token_plan_enterprise_pro",
      },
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
    settingsConfig: hermesConfig(
      "tencent_token_plan_enterprise_pro_intl",
      "https://tokenhub-intl.tencentcloudmaas.com/plan/v3",
      "chat_completions",
      [
        { id: "auto", name: "Auto" },
        { id: "glm-5.3", name: "GLM-5.3" },
        { id: "glm-5.2", name: "GLM-5.2" },
        { id: "minimax-m3", name: "MiniMax M3" },
        { id: "kimi-k2.7-code", name: "Kimi K2.7 Code" },
        { id: "kimi-k2.7-code-highspeed", name: "Kimi K2.7 Code HighSpeed" },
        { id: "deepseek-v4-flash", name: "DeepSeek V4 Flash" },
        { id: "deepseek-v4-flash-0731", name: "DeepSeek V4 Flash 0731 GA" },
        { id: "deepseek-v4-flash-202605", name: "DeepSeek V4 Flash Official" },
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    suggestedDefaults: {
      model: {
        default: "auto",
        provider: "tencent_token_plan_enterprise_pro_intl",
      },
    },
  },
  {
    // Token Plan 企业版轻享套餐（1823/131173，2026-08-28 版）：仅 Auto 模型
    name: "Tencent Token Plan Enterprise Lite",
    family: "tencent",
    planKey: "enterpriseLite",
    regionKey: "cn",
    ...providerLinks["Tencent Token Plan Enterprise Pro"],
    settingsConfig: hermesConfig(
      "tencent_token_plan_enterprise_lite",
      "https://tokenhub.tencentmaas.com/plan/v3",
      "chat_completions",
      [{ id: "auto", name: "Auto" }],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    suggestedDefaults: {
      model: {
        default: "auto",
        provider: "tencent_token_plan_enterprise_lite",
      },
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
    settingsConfig: hermesConfig(
      "tencent_token_plan_enterprise_lite_intl",
      "https://tokenhub-intl.tencentcloudmaas.com/plan/v3",
      "chat_completions",
      [{ id: "auto", name: "Auto" }],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#0052D9",
    suggestedDefaults: {
      model: {
        default: "auto",
        provider: "tencent_token_plan_enterprise_lite_intl",
      },
    },
  },
  {
    // 千帆 Token Plan 个人版（2026-07-13 起替代 Coding Plan 发售）：官方
    // Hermes 接入页确认 /v2/tokenplan/personal、默认 deepseek-v4-pro（其
    // api_mode 写 "openai_messages"，本仓 OpenAI Chat 端点惯例统一映射为
    // chat_completions）；阵容=Token Plan 主文档 2026-08-14 版六模型。
    // 2026-10-25 起去掉 deepseek-v4-pro（贵且效果不如 Flash），默认改用 V4 Flash
    ...namedProvider("Baidu Qianfan Token Plan"),
    settingsConfig: hermesConfig(
      "qianfan_tokenplan",
      "https://qianfan.baidubce.com/v2/tokenplan/personal",
      "chat_completions",
      [
        { id: "deepseek-v4-flash", name: "DeepSeek V4 Flash" },
        { id: "deepseek-v4-flash-0731", name: "DeepSeek V4 Flash 0731" },
        { id: "glm-5.2", name: "GLM-5.2" },
        { id: "glm-5.1", name: "GLM-5.1" },
        { id: "kimi-k2.6", name: "Kimi K2.6" },
      ],
    ),
    category: "cn_official",
    icon: "baidu",
    iconColor: "#2932E1",
    suggestedDefaults: hermesDefault("qianfan_tokenplan", "deepseek-v4-flash"),
  },
  {
    name: "千问AI平台",
    family: "qianwen",
    planKey: "payg",
    ...providerLinks["千问AI平台"],
    settingsConfig: hermesConfig(
      "qianwenai",
      "https://maas.qianwenaiapi.com/compatible-mode/v1",
      "chat_completions",
      qwenAiPlatformModels(),
    ),
    category: "cn_official",
    icon: "qianwenai",
    iconColor: "#624AFF",
    suggestedDefaults: hermesDefault("qianwenai", "qwen3.8-max"),
  },
  {
    name: "千问AI平台 Coding Plan",
    family: "qianwen",
    planKey: "codingPlan",
    websiteUrl: "https://bailian.console.aliyun.com",
    settingsConfig: hermesConfig(
      "qianwenai_coding_plan",
      "https://coding.dashscope.aliyuncs.com/apps/anthropic",
      "anthropic_messages",
      [
        // 2026-11-03 盘点：qwen3-coder-plus / qwen3-max 已于 2026-10-10 停服
        // （下线公告含 Coding Plan 支持模型，官方推荐替换 qwen3.7-plus）；
        // 默认改 qwen3.7-plus，qwen3-coder-plus 行保留给存量用户
        hermesModel("qwen3.7-plus", "Qwen3.7 Plus", 1000000),
        hermesModel("qwen3.6-plus", "Qwen3.6 Plus", 1000000),
        { id: "qwen3-coder-plus", name: "Qwen3 Coder Plus" },
      ],
    ),
    category: "cn_official",
    icon: "qianwenai",
    iconColor: "#624AFF",
    suggestedDefaults: {
      model: {
        default: "qwen3.7-plus",
        provider: "qianwenai_coding_plan",
      },
    },
  },
  {
    name: "千问AI平台 Token Plan",
    family: "qianwen",
    planKey: "tokenPlan",
    ...providerLinks["千问AI平台 Token Plan"],
    settingsConfig: hermesConfig(
      "qianwenai_token_plan",
      "https://token-plan.maas.qianwenaiapi.com/apps/anthropic",
      "anthropic_messages",
      qwenAiPlatformModels(),
    ),
    category: "cn_official",
    icon: "qianwenai",
    iconColor: "#624AFF",
    suggestedDefaults: hermesDefault("qianwenai_token_plan", "qwen3.8-max"),
  },
  // ===== QwenCloud（DashScope 国际站）=====
  // 与上面国内条目是两套独立站点：域名、控制台、密钥互不通用。
  // QwenCloud 与 Token Plan 都用 anthropic_messages，地址不带 /v1（与官方
  // hermes 文档一致，这点和 OpenCode / OpenClaw 不同，勿互相照搬）。
  {
    name: "QwenCloud",
    family: "qwencloud",
    planKey: "payg",
    ...providerLinks["QwenCloud"],
    settingsConfig: hermesConfig(
      "qwencloud",
      "https://ap-southeast-1.maas.qwencloudapi.com/apps/anthropic",
      "anthropic_messages",
      [
        hermesModel("qwen3.8-max", "Qwen3.8 Max", 983616),
        hermesModel("qwen3.8-flash", "Qwen3.8 Flash", 983616),
        hermesModel("qwen3.7-max", "Qwen3.7 Max", 1000000),
      ],
    ),
    category: "cn_official",
    icon: "qwencloud",
    iconColor: "#6336E7",
    suggestedDefaults: hermesDefault("qwencloud", "qwen3.8-max"),
  },
  {
    name: "QwenCloud For Coding",
    family: "qwencloud",
    planKey: "coding",
    ...providerLinks["QwenCloud For Coding"],
    settingsConfig: hermesConfig(
      "qwencloud_coding",
      "https://coding-intl.dashscope.aliyuncs.com/apps/anthropic",
      "anthropic_messages",
      [
        hermesModel("qwen3.7-plus", "Qwen3.7 Plus", 1000000),
        hermesModel("qwen3.6-plus", "Qwen3.6 Plus", 1000000),
        hermesModel("qwen3-coder-plus", "Qwen3 Coder Plus", 131072),
      ],
    ),
    category: "cn_official",
    icon: "qwencloud",
    iconColor: "#6336E7",
    suggestedDefaults: hermesDefault("qwencloud_coding", "qwen3.7-plus"),
  },
  {
    name: "QwenCloud Token Plan",
    family: "qwencloud",
    planKey: "tokenPlan",
    ...providerLinks["QwenCloud Token Plan"],
    settingsConfig: hermesConfig(
      "qwencloud_token_plan",
      "https://token-plan.maas.qwencloudapi.com/apps/anthropic",
      "anthropic_messages",
      [
        hermesModel("qwen3.8-max", "Qwen3.8 Max", 983616),
        hermesModel("qwen3.8-flash", "Qwen3.8 Flash", 983616),
        hermesModel("qwen3.7-max", "Qwen3.7 Max", 1000000),
        hermesModel("qwen3.7-plus", "Qwen3.7 Plus", 1000000),
        hermesModel("qwen3.6-plus", "Qwen3.6 Plus", 1000000),
        hermesModel("qwen3.6-flash", "Qwen3.6 Flash", 1000000),
      ],
    ),
    category: "cn_official",
    icon: "qwencloud",
    iconColor: "#6336E7",
    suggestedDefaults: hermesDefault("qwencloud_token_plan", "qwen3.8-max"),
  },
  {
    name: "StepFun",
    ...providerLinks["StepFun API en"],
    settingsConfig: hermesConfig(
      "stepfun",
      "https://api.stepfun.ai/v1",
      "chat_completions",
      [
        { id: "step-3.5-flash", name: "Step 3.5 Flash" },
        hermesModel("step-3.7-flash", "Step 3.7 Flash", 256000),
        hermesModel("step-5-preview", "Step 5 Preview", 1000000),
      ],
    ),
    category: "cn_official",
    icon: "stepfun",
    iconColor: "#005AFF",
    suggestedDefaults: hermesDefault("stepfun", "step-3.5-flash"),
  },
  {
    name: "ModelScope",
    websiteUrl: "https://modelscope.cn",
    settingsConfig: hermesConfig(
      "modelscope",
      "https://api-inference.modelscope.cn/v1",
      "chat_completions",
      [
        { id: "ZhipuAI/GLM-5.2", name: "ZhipuAI / GLM-5.2" },
        hermesModel("deepseek-ai/DeepSeek-V4.1-Flash", "DeepSeek V4.1 Flash", 1048576),
        hermesModel("MiniMax/MiniMax-M3", "MiniMax M3", 1000000),
      ],
    ),
    category: "aggregator",
    icon: "modelscope",
    iconColor: "#624AFF",
    suggestedDefaults: hermesDefault("modelscope", "ZhipuAI/GLM-5.2"),
  },
  {
    name: "StreamLake",
    family: "streamlake",
    regionKey: "cn",
    ...providerLinks["StreamLake"],
    settingsConfig: hermesConfig(
      "streamlake",
      "https://wanqing.streamlakeapi.com/api/gateway/v1/endpoints/kat-coder-pro-v2.5/claude-code-proxy",
      "anthropic_messages",
      [{ id: "kat-coder-pro-v2.5", name: "KAT-Coder Pro V2.5" }],
    ),
    category: "cn_official",
    icon: "streamlake",
    suggestedDefaults: hermesDefault("streamlake", "kat-coder-pro-v2.5"),
  },
  {
    name: "StreamLake en",
    family: "streamlake",
    regionKey: "intl",
    ...providerLinks["StreamLake en"],
    settingsConfig: hermesConfig(
      "streamlake_en",
      "https://vanchin.streamlake.ai/api/gateway/v1/endpoints/kat-coder-pro-v2.5/claude-code-proxy",
      "anthropic_messages",
      [{ id: "kat-coder-pro-v2.5", name: "KAT-Coder Pro V2.5" }],
    ),
    category: "cn_official",
    icon: "streamlake",
    suggestedDefaults: hermesDefault("streamlake_en", "kat-coder-pro-v2.5"),
  },
  {
    ...namedProvider("Longcat"),
    settingsConfig: hermesConfig(
      "longcat",
      "https://api.longcat.chat/openai/v1",
      "chat_completions",
      [{ id: "LongCat-2.0", name: "LongCat 2.0" }],
    ),
    category: "cn_official",
    icon: "longcat",
    iconColor: "#29E154",
    suggestedDefaults: hermesDefault("longcat", "LongCat-2.0"),
  },
  {
    ...namedProvider("TeleAI"),
    settingsConfig: hermesConfig(
      "teleai",
      "https://api-maas.teleai.com.cn/v1",
      "chat_completions",
      [
        hermesModel("Xing4.1-Preview", "Xing4.1-Preview", 1024000),
      ],
    ),
    category: "cn_official",
    icon: "teleai",
    suggestedDefaults: hermesDefault("teleai", "Xing4.1-Preview"),
  },
  {
    name: "MiniMax",
    family: "minimax",
    regionKey: "cn",
    ...providerLinks["MiniMax"],
    // `minimax` / `minimax-cn` are Hermes built-ins that shadow custom_providers
    providerKey: "cc-switch-minimax",
    settingsConfig: {
      name: "cc-switch-minimax",
      base_url: "https://api.minimax.cn/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: miniMaxModels(),
      // M3.1 can't disable thinking; Hermes' title request sends reasoning_effort:none
      title_generation_model: "MiniMax-M3",
    },
    category: "cn_official",
    theme: { backgroundColor: "#f64551", textColor: "#FFFFFF" },
    icon: "minimax",
    iconColor: "#FF6B6B",
    suggestedDefaults: hermesDefault("cc-switch-minimax", "MiniMax-M3.1-Flash"),
  },
  {
    name: "MiniMax en",
    family: "minimax",
    regionKey: "intl",
    ...providerLinks["MiniMax en"],
    providerKey: "cc-switch-minimax-en",
    settingsConfig: {
      name: "cc-switch-minimax-en",
      base_url: "https://api.minimax.io/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: miniMaxModels(),
      // M3.1 can't disable thinking; Hermes' title request sends reasoning_effort:none
      title_generation_model: "MiniMax-M3",
    },
    category: "cn_official",
    theme: { backgroundColor: "#f64551", textColor: "#FFFFFF" },
    icon: "minimax",
    iconColor: "#FF6B6B",
    suggestedDefaults: {
      model: {
        default: "MiniMax-M3.1-Flash",
        provider: "cc-switch-minimax-en",
      },
    },
  },
  {
    ...namedProvider("BaiLing"),
    settingsConfig: hermesConfig(
      "bailing",
      "https://api.ant-ling.com/anthropic",
      "anthropic_messages",
      [{ id: "Ling-2.6-1T", name: "Ling 2.6 1T" }],
    ),
    category: "cn_official",
    suggestedDefaults: hermesDefault("bailing", "Ling-2.6-1T"),
    icon: "bailing",
  },
  {
    ...namedProvider("AiHubMix"),
    settingsConfig: hermesConfig("aihubmix", "https://aihubmix.com/v1", "chat_completions", apiNebulaModels()),
    category: "aggregator",
    icon: "aihubmix",
    iconColor: "#006FFB",
    suggestedDefaults: hermesDefault("aihubmix", "gpt-6.1-sol"),
  },
  {
    ...namedProvider("CherryIN"),
    settingsConfig: hermesConfig(
      "cherryin",
      "https://open.cherryin.net",
      "anthropic_messages",
      [
        hermesModel("anthropic/claude-opus-5.5", "Claude Opus 5.5", 1000000),
        hermesModel("anthropic/claude-sonnet-5.5", "Claude Sonnet 5.5", 1000000),
        hermesModel("anthropic/claude-fable-5.1", "Claude Fable 5.1", 1000000),
      ],
    ),
    category: "aggregator",
    icon: "cherryin",
    suggestedDefaults: hermesDefault("cherryin", "anthropic/claude-opus-5.5"),
  },
  {
    ...namedProvider("E-FlowCode"),
    settingsConfig: hermesConfig("eflowcode", "https://e-flowcode.cc", "anthropic_messages", packyCodeModels()),
    category: "third_party",
    icon: "eflowcode",
    iconColor: "#000000",
    suggestedDefaults: hermesDefault("eflowcode", "claude-opus-5-5"),
  },
  {
    ...namedProvider("TheRouter"),
    settingsConfig: hermesConfig(
      "therouter",
      "https://api.therouter.ai/v1",
      "chat_completions",
      [
        { id: "openai/gpt-6.1-sol", name: "GPT-6.1 Sol" },
        { id: "openai/gpt-6-luna", name: "GPT-6 Luna" },
      ],
    ),
    category: "aggregator",
    suggestedDefaults: {
      model: {
        default: "openai/gpt-6.1-sol",
        provider: "therouter",
      },
    },
    icon: "therouter",
  },
  {
    ...namedProvider("Baseten"),
    settingsConfig: {
      name: "baseten",
      // OpenAI Chat 端点 /v1/chat/completions（docs.baseten.co/development/
      // model-apis/overview，2026-10-14 核对）；窗口取同页模型表
      base_url: "https://inference.baseten.co/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("zai-org/GLM-5.3", "GLM-5.3", 1048576),
        hermesModel("moonshotai/Kimi-K3", "Kimi K3", 1048576),
        hermesModel("zai-org/GLM-5.3-Flash", "GLM-5.3 Flash", 1048576),
        hermesModel("zai-org/GLM-5.3-Fast", "GLM-5.3 Fast", 1048576),
        hermesModel("deepseek-ai/DeepSeek-V4.1-Flash-1017", "DeepSeek V4.1 Flash 1017", 1048576),
      ],
    },
    category: "aggregator",
    icon: "baseten",
    suggestedDefaults: hermesDefault("baseten", "zai-org/GLM-5.3"),
  },
  {
    ...namedProvider("Novita AI"),
    settingsConfig: hermesConfig(
      "novita",
      "https://api.novita.ai/v3/openai",
      "chat_completions",
      [
        hermesModel("zai-org/glm-5.3", "GLM-5.3", 1048576),
        hermesModel("zai-org/glm-5.3-flash", "GLM-5.3-Flash", 1048576),
        hermesModel("moonshotai/kimi-k3.1-pro", "Kimi K3.1 Pro", 1048576),
        hermesModel("deepseek/deepseek-v4.1-flash", "DeepSeek V4.1 Flash", 1048576),
        hermesModel("minimax/minimax-m3.1-flash", "MiniMax M3.1 Flash", 1000000),
        hermesModel("qwen/qwen3.8-max", "Qwen3.8 Max", 1000000),
        hermesModel("xiaomimimo/mimo-v2.6-pro", "MiMo V2.6 Pro", 1048576),
      ],
    ),
    category: "aggregator",
    icon: "novita",
    iconColor: "#000000",
    suggestedDefaults: hermesDefault("novita", "zai-org/glm-5.3"),
  },
  {
    ...namedProvider("Nvidia"),
    settingsConfig: hermesConfig(
      "nvidia",
      "https://integrate.api.nvidia.com",
      "chat_completions",
      [
        hermesModel("moonshotai/kimi-k2.6", "Moonshot Kimi K2.6", 262144),
        hermesModel("z-ai/glm-5.3", "GLM-5.3", 1048576),
        hermesModel("z-ai/glm-5.3-flash", "GLM-5.3-Flash", 1048576),
      ],
    ),
    category: "aggregator",
    icon: "nvidia",
    iconColor: "#000000",
    suggestedDefaults: hermesDefault("nvidia", "moonshotai/kimi-k2.6"),
  },
  {
    ...namedProvider("Ollama Cloud"),
    settingsConfig: {
      // Hermes 自带内置 provider ollama-cloud（读 OLLAMA_API_KEY），用下划线
      // 名避免与之同名，确保走这里的 custom_providers 与 api_key
      name: "ollama_cloud",
      // 云端 OpenAI 兼容 base（docs.ollama.com/api/openai-compatibility，
      // 2026-10-14 核对）；窗口取 https://ollama.com/api/show
      base_url: "https://ollama.com/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("glm-5.3", "GLM-5.3", 1048576),
        hermesModel("glm-5.3-flash", "GLM-5.3-Flash", 1048576),
        hermesModel("kimi-k3", "Kimi K3", 1048576),
        hermesModel("deepseek-v4.1-flash", "DeepSeek V4.1 Flash", 1048576),
        hermesModel("minimax-m3", "MiniMax M3", 512000),
      ],
    },
    category: "cloud_provider",
    icon: "ollama",
    suggestedDefaults: hermesDefault("ollama_cloud", "glm-5.3"),
  },
  {
    name: "Ollama",
    websiteUrl: "https://ollama.com",
    settingsConfig: {
      // Hermes 里 ollama / local 都是指向 custom 的别名（hermes_cli/auth.py），
      // 照 ollama_cloud 先例换名避开
      name: "ollama-local",
      // Hermes 官方本机写法：base http://localhost:11434/v1、Key 留空
      //（hermes-agent.nousresearch.com/docs/integrations/providers，2026-10-14
      // 核对）。Hermes 启动时拒绝小于 64000 的窗口：这里填模型原生值，服务端
      // 实际窗口也要至少 64k（OLLAMA_CONTEXT_LENGTH 或 model.ollama_num_ctx）。
      // 模型换成自己已下载的
      base_url: "http://localhost:11434/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("qwen3.5", "Qwen3.5", 262144),
        hermesModel("gpt-oss:20b", "GPT-OSS 20B", 131072),
      ],
    },
    category: "local",
    icon: "ollama",
    suggestedDefaults: hermesDefault("ollama-local", "qwen3.5"),
  },
  {
    name: "LM Studio",
    websiteUrl: "https://lmstudio.ai",
    settingsConfig: {
      // Hermes 内置 provider lmstudio，且 lm-studio / lm_studio 都是它的别名
      //（hermes_cli/auth.py），照 ollama-local 先例换名避开
      name: "lmstudio-local",
      // base http://localhost:1234/v1、默认不鉴权，Key 留空（开启鉴权后填 API
      // Token；hermes-agent.nousresearch.com/docs/integrations/providers，
      // 2026-10-14 核对）。Hermes 启动时拒绝小于 64000 的窗口：这里填模型原生
      // 值，LM Studio 加载模型时的 context length 也要至少 64K（UI 设置或
      // lms load --context-length），加载窗口更小时同步调小。模型换成自己已
      // 下载的，或用「获取模型」从 /v1/models 拉取
      base_url: "http://localhost:1234/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("openai/gpt-oss-20b", "GPT-OSS 20B", 131072),
      ],
    },
    category: "local",
    icon: "lmstudio",
    suggestedDefaults: hermesDefault("lmstudio-local", "openai/gpt-oss-20b"),
  },
  {
    name: "llama.cpp",
    websiteUrl: "https://github.com/ggml-org/llama.cpp",
    settingsConfig: {
      // Hermes 里 llamacpp / llama.cpp / llama-cpp 都是指向 custom 的别名
      //（hermes_cli/auth.py、providers.py），照 lmstudio-local 先例换名避开
      name: "llamacpp-local",
      // 本机 llama-server 的 OpenAI Chat base（github.com/ggml-org/llama.cpp/
      // blob/master/tools/server/README.md、hermes-agent.nousresearch.com/docs/
      // integrations/providers，2026-10-14 核对）。默认端口 b11521（PR #30159）
      // 起为 9931，v0.6.0 及更早、Homebrew 与 Docker 仍是 8080；只监听 IPv4 的
      // 127.0.0.1。不带 --api-key 时不校验，Key 留空（带了就填那个值）。Hermes
      // 启动时拒绝小于 64000 的窗口：这里填模型原生值，llama-server 的 -c 也要
      // 至少 64K（--fit 可能自动调小），实际窗口更小时同步调小。默认模型取
      // ggml-org 官方 GGUF 的 Qwen3-Coder 30B A3B，换成自己已下载的，或用
      // 「获取模型」从 /v1/models 拉取
      base_url: "http://127.0.0.1:9931/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("ggml-org/Qwen3-Coder-30B-A3B-Instruct-Q8_0-GGUF", "Qwen3-Coder 30B A3B", 262144),
      ],
    },
    category: "local",
    icon: "llamacpp",
    suggestedDefaults: {
      model: {
        default: "ggml-org/Qwen3-Coder-30B-A3B-Instruct-Q8_0-GGUF",
        provider: "llamacpp-local",
      },
    },
  },
  {
    name: "vLLM",
    websiteUrl: "https://vllm.ai",
    settingsConfig: {
      // Hermes 里 vllm / local 都是指向 custom 的别名（hermes_cli/providers.py），
      // 照 llamacpp-local 先例换名避开
      name: "vllm-local",
      // 本机 vllm serve 的 OpenAI Chat base（docs.vllm.ai/en/latest/serving/
      // online_serving/openai_compatible_server、hermes-agent.nousresearch.com/
      // docs/integrations/providers，2026-10-14 核对）。默认端口 8000，不带
      // --host 时监听全部 IPv4 网卡，建议加 --host 127.0.0.1；工具调用要启动时加
      // --enable-auto-tool-choice --tool-call-parser qwen3_coder。不带 --api-key
      // 时不校验，Key 留空（Hermes 会发占位值 no-key-required；带了就填那个值）。
      // Hermes 启动时拒绝小于 64000 的窗口：这里填模型原生值，--max-model-len
      // 也要至少 64K，实际窗口更小时同步调小。默认模型取 vLLM Codex 接入页的
      // 示例 Qwen/Qwen3.6-27B，须与 /v1/models 的 id 一致，换成自己已下载的，
      // 或用「获取模型」从 /v1/models 拉取
      base_url: "http://localhost:8000/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("Qwen/Qwen3.6-27B", "Qwen3.6 27B", 262144),
      ],
    },
    category: "local",
    icon: "vllm",
    suggestedDefaults: hermesDefault("vllm-local", "Qwen/Qwen3.6-27B"),
  },
  {
    ...namedProvider("Meta Model API"),
    settingsConfig: {
      name: "meta",
      // OpenAI Chat 端点 /v1/chat/completions（dev.meta.ai/docs/coding-agents.md，
      // 2026-10-14 核对），Bearer 鉴权；窗口取 dev.meta.ai/docs/models.md
      base_url: "https://api.meta.ai/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("muse-wonder-1.0", "Muse Wonder 1.0", 1048576),
        hermesModel("muse-spark-1.3", "Muse Spark 1.3", 1048576),
      ],
    },
    category: "cn_official",
    icon: "meta",
    suggestedDefaults: hermesDefault("meta", "muse-wonder-1.0"),
  },
  {
    ...namedProvider("DeepInfra"),
    settingsConfig: {
      name: "deepinfra",
      // 官方 Hermes 接入文档给旧版 Hermes 的自定义端点即 /v1/openai Chat
      //（docs.deepinfra.com/integrations/hermes-agent.md，2026-10-14 核对）。
      // Hermes 已内置 deepinfra，同名写法照 openrouter / deepseek 先例；窗口取
      // https://api.deepinfra.com/models/<id> 同日元数据
      base_url: "https://api.deepinfra.com/v1/openai",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("deepseek-ai/DeepSeek-V4.1-Flash-1017", "DeepSeek V4.1 Flash 1017", 1048576),
        hermesModel("moonshotai/Kimi-K3", "Kimi K3", 1048576),
        hermesModel("zai-org/GLM-5.3", "GLM-5.3", 1048576),
        hermesModel("zai-org/GLM-5.3-Flash", "GLM-5.3 Flash", 1048576),
      ],
    },
    category: "aggregator",
    icon: "deepinfra",
    suggestedDefaults: {
      model: {
        default: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
        provider: "deepinfra",
      },
    },
  },
  {
    ...namedProvider("Vercel AI Gateway"),
    settingsConfig: {
      // 与 Vercel CLI 写的自定义供应商同名（vercel.com/docs/ai-gateway/
      // coding-agents/hermes，2026-10-14 核对）；Hermes 内置的 ai-gateway 默认
      // 走裸 /v1，文档推荐改成 /coding-agent/v1。窗口取 GET
      // https://ai-gateway.vercel.sh/v1/models 同日公开元数据
      name: "vercel-ai-gateway",
      base_url: "https://ai-gateway.vercel.sh/coding-agent/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("anthropic/claude-opus-5.5", "Claude Opus 5.5", 1000000),
        hermesModel("anthropic/claude-sonnet-5.5", "Claude Sonnet 5.5", 1000000),
        hermesModel("anthropic/claude-haiku-5.5", "Claude Haiku 5.5", 1000000),
        hermesModel("anthropic/claude-fable-5.1", "Claude Fable 5.1", 1000000),
        hermesModel("openai/gpt-6-astra", "GPT-6 Astra", 1050000),
        hermesModel("openai/gpt-6.1-sol", "GPT-6.1 Sol", 1050000),
        hermesModel("openai/gpt-6-luna", "GPT-6 Luna", 1050000),
        hermesModel("google/gemini-3.8-flash", "Gemini 3.8 Flash", 1000000),
        hermesModel("google/gemini-4-argon", "Gemini 4 Argon", 1000000),
      ],
    },
    category: "aggregator",
    icon: "vercel",
    suggestedDefaults: {
      model: {
        default: "anthropic/claude-sonnet-5.5",
        provider: "vercel-ai-gateway",
      },
    },
  },
  {
    ...namedProvider("Nebius Token Factory"),
    settingsConfig: {
      name: "nebius",
      // OpenAI Chat 端点 base 为 /v1（docs.tokenfactory.nebius.com/switch.md，
      // 2026-10-14 核对），Bearer 鉴权。窗口取官方公开目录
      // tokenfactory.nebius.com/api/public/models_info 同日快照
      base_url: "https://api.tokenfactory.nebius.com/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("zai-org/GLM-5.3", "GLM-5.3", 1024000),
        hermesModel("zai-org/GLM-5.3-Flash", "GLM-5.3-Flash", 1024000),
        hermesModel("moonshotai/Kimi-K3", "Kimi K3", 1024000),
        hermesModel("moonshotai/Kimi-K2.7-Code", "Kimi K2.7 Code", 262144),
        hermesModel("deepseek-ai/DeepSeek-V4.1-Flash", "DeepSeek V4.1 Flash", 1048000),
        hermesModel("MiniMaxAI/MiniMax-M3", "MiniMax M3", 1049000),
        hermesModel("MiniMaxAI/MiniMax-M3.1-Flash", "MiniMax M3.1 Flash", 1049000),
      ],
    },
    category: "aggregator",
    icon: "nebius",
    suggestedDefaults: hermesDefault("nebius", "zai-org/GLM-5.3"),
  },
  {
    ...namedProvider("ClinePass"),
    settingsConfig: {
      name: "clinepass",
      // 官方只有 OpenAI Chat 端点（docs.cline.bot/getting-started/clinepass），
      // Bearer 鉴权。阵容取 2026-10-26 官方公开列表 api.cline.bot/api/v1/ai/
      // cline/recommended-models 的 clinePass 段，窗口按 models.dev
      base_url: "https://api.cline.bot/api/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("cline-pass/kimi-k3.1-pro", "Kimi K3.1 Pro", 1048576),
        hermesModel("cline-pass/glm-5.3", "GLM-5.3", 1000000),
        hermesModel("cline-pass/glm-5.3-flash", "GLM-5.3 Flash", 1000000),
        hermesModel("cline-pass/kimi-k3", "Kimi K3", 1048576),
        hermesModel("cline-pass/deepseek-v4-pro", "DeepSeek V4 Pro", 1000000),
        hermesModel("cline-pass/deepseek-v4.1-flash", "DeepSeek V4.1 Flash", 1000000),
        hermesModel("cline-pass/qwen3.8-max", "Qwen3.8 Max", 1000000),
        hermesModel("cline-pass/qwen3.7-plus", "Qwen3.7 Plus", 1000000),
        hermesModel("cline-pass/minimax-m3", "MiniMax M3", 1048576),
        hermesModel("cline-pass/minimax-m3.1-flash", "MiniMax M3.1 Flash", 1000000),
        hermesModel("cline-pass/mimo-v2.6-pro", "MiMo V2.6 Pro", 1048576),
        hermesModel("cline-pass/mimo-v2.6-flash", "MiMo V2.6 Flash", 1048576),
      ],
    },
    category: "third_party",
    icon: "cline",
    suggestedDefaults: hermesDefault("clinepass", "cline-pass/kimi-k3.1-pro"),
  },
  {
    ...namedProvider("Groq"),
    settingsConfig: {
      name: "groq",
      // OpenAI Chat 端点 base 为 /openai/v1（console.groq.com/docs/openai，
      // 2026-10-14 核对），Bearer 鉴权。只收自助可用的 Production 模型 gpt-oss
      // 两款，窗口取 console.groq.com/docs/models 同日值
      base_url: "https://api.groq.com/openai/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("openai/gpt-oss-120b", "GPT-OSS 120B", 131072),
        hermesModel("openai/gpt-oss-20b", "GPT-OSS 20B", 131072),
      ],
    },
    category: "aggregator",
    icon: "groq",
    suggestedDefaults: hermesDefault("groq", "openai/gpt-oss-120b"),
  },
  {
    ...namedProvider("SambaNova"),
    settingsConfig: {
      name: "sambanova",
      // OpenAI Chat 端点 base 为 /v1（docs.sambanova.ai/docs/en/integrations/
      // opencode，2026-10-14 核对），Bearer 鉴权，窗口取公开 /v1/models 同日值。
      // 不选 anthropic_messages（OpenAPI 写明 v1 的 thinking enabled/adaptive
      // 返回 400），也不选 codex_responses（Responses 只收 function 工具）
      base_url: "https://api.sambanova.ai/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("MiniMax-M3", "MiniMax M3", 1048576),
        hermesModel("gpt-oss-120b", "gpt-oss-120b", 131072),
      ],
    },
    category: "cloud_provider",
    icon: "sambanova",
    suggestedDefaults: hermesDefault("sambanova", "MiniMax-M3"),
  },
  {
    ...namedProvider("DigitalOcean"),
    settingsConfig: {
      name: "digitalocean",
      // OpenAI Chat 端点 base 为 /v1（docs.digitalocean.com/products/inference/
      // how-to/use-with-coding-agents，2026-10-14 核对），Bearer 鉴权；窗口取
      // 平台模型表（docs.digitalocean.com/products/inference/details/models
      // 同日）。四款都支持 Chat 与工具调用；Sonnet 5.5 须 Tier 3+ 账号，默认
      // 用所有等级可用的 GLM-5.3
      base_url: "https://inference.do-ai.run/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("glm-5.3", "GLM-5.3", 1048576),
        hermesModel("kimi-k3", "Kimi K3", 1048576),
        // 2026-10-25 起 DeepSeek 一律用 Flash（Pro 贵且效果不如 Flash）；
        // 平台模型表同日列有 V4.1 Flash 1017
        hermesModel("deepseek-v4.1-flash-1017", "DeepSeek V4.1 Flash 1017", 1048576),
        hermesModel("anthropic-claude-sonnet-5.5", "Claude Sonnet 5.5", 1000000),
      ],
    },
    category: "cloud_provider",
    icon: "digitalocean",
    suggestedDefaults: hermesDefault("digitalocean", "glm-5.3"),
  },
  {
    ...namedProvider("Hugging Face"),
    settingsConfig: {
      // Hermes 内置 provider huggingface（别名 hf，hermes-agent.nousresearch.com/
      // docs/integrations/providers，2026-10-14 核对），与 custom_providers 同名
      // 时谁优先文档没写，照 ollama_cloud 先例换个名字避开
      name: "huggingface-router",
      // OpenAI Chat 端点 base 为 https://router.huggingface.co/v1
      //（huggingface.co/docs/inference-providers/integrations/hermes-agent 同日），
      // Bearer 鉴权；Hermes 文档说可用 :provider_name 后缀强制上游，这里钉
      // :baseten（同 Claude Code 预设），窗口取公开 /v1/models 对 Baseten 的
      // 同日声明
      base_url: "https://router.huggingface.co/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("zai-org/GLM-5.3:baseten", "GLM-5.3 (Baseten)", 1048576),
        hermesModel("zai-org/GLM-5.3-Flash:baseten", "GLM-5.3 Flash (Baseten)", 1048576),
        hermesModel("moonshotai/Kimi-K3:baseten", "Kimi K3 (Baseten)", 1048576),
        hermesModel("deepseek-ai/DeepSeek-V4.1-Flash-1017:baseten", "DeepSeek V4.1 Flash 1017 (Baseten)", 1048576),
      ],
    },
    category: "aggregator",
    icon: "huggingface",
    suggestedDefaults: {
      model: {
        default: "zai-org/GLM-5.3:baseten",
        provider: "huggingface-router",
      },
    },
  },
  {
    ...namedProvider("Fireworks AI"),
    settingsConfig: {
      // Hermes 内置 provider fireworks（别名 fireworks-ai / fw，hermes-agent.
      // nousresearch.com/docs/integrations/providers，2026-10-14 核对），与
      // custom_providers 同名时谁优先文档没写，照 huggingface-router 先例换个
      // 名字避开
      name: "fireworks-inference",
      // OpenAI Chat 端点 base 为 https://api.fireworks.ai/inference/v1
      //（docs.fireworks.ai/nexus/harnesses 同日），Bearer 鉴权，模型写全名；
      // 窗口取各模型页与定价页（同日），MiniMax M3 只开 512K
      base_url: "https://api.fireworks.ai/inference/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("accounts/fireworks/models/glm-5p3", "GLM 5.3", 1048576),
        hermesModel("accounts/fireworks/models/kimi-k3", "Kimi K3", 1048576),
        hermesModel("accounts/fireworks/models/deepseek-v4p1-flash", "DeepSeek V4.1 Flash", 1000000),
        hermesModel("accounts/fireworks/models/glm-5p3-flash", "GLM 5.3 Flash", 1048576),
        hermesModel("accounts/fireworks/models/minimax-m3", "MiniMax M3", 512000),
      ],
    },
    category: "cloud_provider",
    icon: "fireworks",
    suggestedDefaults: {
      model: {
        default: "accounts/fireworks/models/glm-5p3",
        provider: "fireworks-inference",
      },
    },
  },
  {
    name: "Mistral AI",
    websiteUrl: "https://mistral.ai",
    // Vibe（原 Le Chat）订阅额度与 API 共用，Key 在 Code > Vibe CLI 页创建，
    // 免费 / 订阅 / 按量付费通用（docs.mistral.ai/vibe/code/cli/
    // api-keys-profiles，2026-11-06 核对）
    apiKeyUrl: "https://chat.mistral.ai/code/extensions",
    settingsConfig: {
      // Hermes 内置的 Mistral 只有语音与转写，没有 LLM provider，名字不冲突
      name: "mistral",
      // OpenAI Chat 端点 base 为 https://api.mistral.ai/v1（docs.mistral.ai/
      // openapi.yaml，2026-10-14 核对），Bearer 鉴权。模型用官方模型表
      //（docs.mistral.ai/models.md，2026-11-06 核对）的 GA 型号：Medium 3.5 已于
      // 10-31 弃用，主力改 Large 4（窗口官方写 1M，按 1000000 计），Small 4 为
      // 256k
      base_url: "https://api.mistral.ai/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("mistral-large-4", "Mistral Large 4", 1000000),
        hermesModel("mistral-small-2603", "Mistral Small 4", 256000),
      ],
    },
    category: "cn_official",
    icon: "mistral",
    suggestedDefaults: hermesDefault("mistral", "mistral-large-4"),
  },
  {
    ...namedProvider("Cloudflare AI Gateway"),
    settingsConfig: {
      // Hermes 没有内置的 Cloudflare provider，名字不冲突
      name: "cloudflare",
      // REST 统一 API 的 OpenAI Chat 端点（developers.cloudflare.com/ai-gateway/
      // usage/rest-api，2026-10-14 核对），标准 Bearer 鉴权，token 须带 Workers
      // AI Read；账户 ID 用字面占位符，忘了改会 401。模型与窗口同 OpenClaw 预设
      //（developers.cloudflare.com/ai/models 同日），Claude 只有 Messages 格式不放
      base_url:
        "https://api.cloudflare.com/client/v4/accounts/YOUR_ACCOUNT_ID/ai/v1",
      api_key: "",
      api_mode: "chat_completions",
      models: [
        hermesModel("openai/gpt-6.1-sol", "GPT-6.1 Sol", 1050000),
        hermesModel("openai/gpt-6-luna", "GPT-6 Luna", 1050000),
        hermesModel("moonshotai/kimi-k3", "Kimi K3", 1048576),
      ],
    },
    category: "cloud_provider",
    icon: "cloudflare",
    suggestedDefaults: hermesDefault("cloudflare", "openai/gpt-6.1-sol"),
  },
  {
    ...namedProvider("PIPELLM"),
    settingsConfig: hermesConfig("pipellm", "https://cc-api.pipellm.ai", "anthropic_messages", aiCodingModels()),
    category: "aggregator",
    icon: "pipellm",
    suggestedDefaults: hermesDefault("pipellm", "claude-opus-5-5"),
  },
  {
    name: "Xiaomi MiMo",
    family: "xiaomi-mimo",
    planKey: "payg",
    ...providerLinks["Xiaomi MiMo"],
    settingsConfig: hermesConfig(
      "xiaomi_mimo",
      "https://api.xiaomimimo.com/v1",
      "chat_completions",
      [
        hermesModel("mimo-v2.6-pro", "MiMo V2.6 Pro", 1048576),
        hermesModel("mimo-v2.6-flash", "MiMo V2.6 Flash", 1048576),
        hermesModel("mimo-v2.6-pro-ultraspeed", "MiMo V2.6 Pro UltraSpeed", 1048576),
      ],
    ),
    category: "cn_official",
    icon: "xiaomimimo",
    iconColor: "#000000",
    suggestedDefaults: hermesDefault("xiaomi_mimo", "mimo-v2.6-pro"),
  },
  {
    name: "Xiaomi MiMo Token Plan (China)",
    family: "xiaomi-mimo",
    planKey: "tokenPlan",
    ...providerLinks["Xiaomi MiMo Token Plan (China)"],
    settingsConfig: hermesConfig(
      "xiaomi_mimo_token_plan",
      "https://token-plan-cn.xiaomimimo.com/v1",
      "chat_completions",
      [
        hermesModel("mimo-v2.6-pro", "MiMo V2.6 Pro", 1048576),
        hermesModel("mimo-v2.6-flash", "MiMo V2.6 Flash", 1048576),
      ],
    ),
    category: "cn_official",
    icon: "xiaomimimo",
    iconColor: "#000000",
    suggestedDefaults: hermesDefault("xiaomi_mimo_token_plan", "mimo-v2.6-pro"),
  },
  {
    ...namedProvider("JieKou AI"),
    settingsConfig: hermesConfig(
      "jiekou",
      "https://api.jiekou.ai/openai/v1",
      "chat_completions",
      [
        hermesModel("claude-fable-5-1", "Claude Fable 5.1", 1000000),
        hermesModel("claude-opus-5-5", "Claude Opus 5.5", 1000000),
        hermesModel("claude-sonnet-5-5", "Claude Sonnet 5.5", 1000000),
        hermesModel("claude-haiku-5-5", "Claude Haiku 5.5", 1000000),
      ],
    ),
    category: "aggregator",
    icon: "jiekou",
    iconColor: "#000000",
    suggestedDefaults: hermesDefault("jiekou", "claude-fable-5-1"),
  },
  {
    ...namedProvider("AICodeWith"),
    settingsConfig: hermesConfig(
      "aicodewith",
      "https://api.aicodewith.ai/v1",
      "codex_responses",
      sudoCodeUsModels(),
    ),
    category: "aggregator",
    icon: "aicodewith",
    iconColor: "#3A3B40",
    suggestedDefaults: hermesDefault("aicodewith", "gpt-6.1-sol"),
  },
  {
    ...namedProvider("SoruxGPT"),
    settingsConfig: hermesConfig("soruxgpt", "https://ai.soruxgpt.com", "anthropic_messages", packyCodeModels()),
    category: "aggregator",
    suggestedDefaults: hermesDefault("soruxgpt", "claude-opus-5-5"),
    icon: "soruxgpt",
  },
  {
    ...namedProvider("IKunCode"),
    settingsConfig: hermesConfig("ikuncode", "https://api.ikuncode.ai", "anthropic_messages", packyCodeModels()),
    category: "aggregator",
    suggestedDefaults: hermesDefault("ikuncode", "claude-opus-5-5"),
    icon: "ikuncode",
  },
  {
    ...namedProvider("RunToken"),
    settingsConfig: hermesConfig("runtoken", "https://www.runtoken.ai", "anthropic_messages", packyCodeModels()),
    category: "aggregator",
    suggestedDefaults: hermesDefault("runtoken", "claude-opus-5-5"),
    icon: "runtoken",
  },
  {
    ...namedProvider("BotCF"),
    settingsConfig: hermesConfig("botcf", "https://botcf.com", "anthropic_messages", packyCodeModels()),
    category: "aggregator",
    suggestedDefaults: hermesDefault("botcf", "claude-opus-5-5"),
    icon: "botcf",
  },
  {
    name: "YYLX",
    nameKey: "providerForm.presets.yylx",
    ...providerLinks["YYLX"],
    settingsConfig: hermesConfig("yylx", "https://app.yylx.io", "anthropic_messages", packyCodeModels()),
    category: "aggregator",
    suggestedDefaults: hermesDefault("yylx", "claude-opus-5-5"),
    icon: "yylx",
  },
  {
    ...namedProvider("TokenFlux"),
    settingsConfig: hermesConfig("tokenflux", "https://tokenflux.com", "anthropic_messages", packyCodeModels()),
    category: "aggregator",
    suggestedDefaults: hermesDefault("tokenflux", "claude-opus-5-5"),
    icon: "tokenflux",
  },
  {
    ...namedProvider("NekoCode"),
    settingsConfig: {
      name: "nekocode",
      base_url: "https://nekoapi.ai",
      api_key: "",
      api_mode: "anthropic_messages",
      extra_headers: {
        "User-Agent": "claude-cli/2.1.161 (external, cli)",
      },
      models: aiCodingModels(),
    },
    category: "aggregator",
    suggestedDefaults: hermesDefault("nekocode", "claude-opus-5-5"),
    icon: "nekocode",
  },
  {
    ...namedProvider("AIComing"),
    settingsConfig: hermesConfig("aicoming", "https://api.aicoming.top", "anthropic_messages", packyCodeModels()),
    category: "aggregator",
    suggestedDefaults: hermesDefault("aicoming", "claude-opus-5-5"),
    icon: "aicoming",
  },
];
