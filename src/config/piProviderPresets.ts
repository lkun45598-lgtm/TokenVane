import { namedProvider, providerLinks, partner } from "./providerLinks";
import type { ProviderCategory } from "@/types";
import type { PresetTheme } from "./claudeProviderPresets";
import {
  getPiModelCatalogReference,
  piModel,
  type PiCatalogModel,
} from "./piModelCatalog";
import {
  getPiThinkingProfile,
  resolvePiThinkingProfile,
  type PiThinkingLevelMap,
} from "./piThinkingProfiles";
import type { PresetFamilyFields } from "./presetFamilies";

export type PiApiFormat =
  | "openai-completions"
  | "openai-responses"
  | "anthropic-messages"
  | "google-generative-ai"
  | "bedrock-converse-stream"
  | "mistral-conversations";

export type PiPresetModel = PiCatalogModel & {
  thinkingLevelMap?: PiThinkingLevelMap;
  compat?: Record<string, unknown>;
};

export interface PiProviderPreset extends PresetFamilyFields {
  name: string;
  nameKey?: string;
  providerKey: string;
  websiteUrl: string;
  apiKeyUrl?: string;
  settingsConfig: {
    name: string;
    baseUrl: string;
    api: PiApiFormat;
    apiKey: string;
    headers?: Record<string, string>;
    compat?: Record<string, unknown>;
    models: PiPresetModel[];
  };
  category?: ProviderCategory;
  isPartner?: boolean;
  primePartner?: boolean;
  partnerPromotionKey?: string;
  theme?: PresetTheme;
  icon?: string;
  iconColor?: string;
}

function piEndpoint(
  name: string,
  baseUrl: string,
  models: PiPresetModel[],
  api: PiApiFormat = "openai-completions",
): PiProviderPreset["settingsConfig"] {
  return { name, baseUrl, api, apiKey: "", models };
}

const OPENAI_COMPLETIONS_COMPAT = {
  supportsStore: false,
  supportsDeveloperRole: false,
  maxTokensField: "max_tokens",
} as const;

const DEEPSEEK_THINKING_COMPAT = {
  ...OPENAI_COMPLETIONS_COMPAT,
  requiresReasoningContentOnAssistantMessages: true,
  thinkingFormat: "deepseek",
} as const;

// 1823/132248: thinking.type defaults to "enabled"; disabling requires an explicit
// {"type":"disabled"}. The same doc says reasoning_content need not be echoed back
// on multi-turn, so we don't reuse DEEPSEEK_THINKING_COMPAT wholesale.
const TENCENT_DEEPSEEK_THINKING_COMPAT = {
  ...OPENAI_COMPLETIONS_COMPAT,
  thinkingFormat: "deepseek",
} as const;

const XIAOMI_THINKING_COMPAT = {
  requiresReasoningContentOnAssistantMessages: true,
  thinkingFormat: "deepseek",
} as const;

// DashScope's /compatible-mode/v1 returns reasoning in Qwen's own envelope and
// rejects the `developer` role, so neither OpenAI nor DeepSeek thinking applies.
const QWEN_THINKING_COMPAT = {
  thinkingFormat: "qwen",
  supportsDeveloperRole: false,
} as const;

const KIMI_K3_COMPAT = {
  supportsStore: false,
  supportsDeveloperRole: false,
  supportsReasoningEffort: true,
  maxTokensField: "max_tokens",
  supportsStrictMode: false,
  thinkingFormat: "openai",
  requiresReasoningContentOnAssistantMessages: true,
  deferredToolsMode: "kimi",
} as const;

// Model lists that several presets share, each named after the first preset
// that uses it. Every call builds fresh objects, so presets never share state.
const kimiModels = (): PiPresetModel[] => [
  // 2026-11-03 盘点：K2 系列 2026-10-31 起对新用户停售、2026-12 月底
  // 退役；K3.1 Pro 为现役旗舰（1M 上下文），置顶为默认
  // 官方文档：K3.1 Pro 同 K3 用顶层 reasoning_effort（low/high/max），
  // HighSpeed 与之能力相同
  {
    ...piModel("moonshotai/kimi-k3.1-pro", {
      id: "kimi-k3.1-pro",
      thinkingProfile: "kimi3",
    }),
    compat: { ...KIMI_K3_COMPAT },
  },
  {
    ...piModel("moonshotai/kimi-k3.1-pro-highspeed", {
      id: "kimi-k3.1-pro-highspeed",
      thinkingProfile: "kimi3",
    }),
    compat: { ...KIMI_K3_COMPAT },
  },
  {
    ...piModel("moonshotai/kimi-k3", {
      id: "kimi-k3",
      thinkingProfile: "kimi3",
    }),
    compat: { ...KIMI_K3_COMPAT },
  },
  piModel("moonshotai/kimi-k2.7-code", {
    id: "kimi-k2.7-code",
    thinkingProfile: "offUnsupported",
  }),
  piModel("moonshotai/kimi-k2.7-code-highspeed", {
    id: "kimi-k2.7-code-highspeed",
    thinkingProfile: "offUnsupported",
  }),
  piModel("moonshotai/kimi-k2.6", { id: "kimi-k2.6" }),
];

const kimiForCodingModels = (): PiPresetModel[] => [
  piModel("moonshotai/kimi-k2.7-code", {
    id: "kimi-for-coding",
    name: "Kimi For Coding",
    maxTokens: 32768,
  }),
];

const packyCodeModels = (): PiPresetModel[] => [
  piModel("anthropic/claude-opus-5.5", {
    id: "claude-opus-5-5",
  }),
  piModel("anthropic/claude-sonnet-5.5", {
    id: "claude-sonnet-5-5",
  }),
  piModel("anthropic/claude-fable-5.1", { id: "claude-fable-5-1" }),
];

const apiNebulaModels = (): PiPresetModel[] => [
  piModel("openai/gpt-6.1-sol", {
    id: "gpt-6.1-sol",
  }),
  piModel("openai/gpt-6-astra", { id: "gpt-6-astra" }),
];

const aiCodeMirrorModels = (): PiPresetModel[] => [
  piModel("anthropic/claude-opus-5.5", {
    id: "claude-opus-5-5",
  }),
  piModel("anthropic/claude-sonnet-5.5", {
    id: "claude-sonnet-5-5",
  }),
];

const stringAiModels = (): PiPresetModel[] => [
  piModel("openai/gpt-6-astra", {
    id: "gpt-6-astra",
  }),
  piModel("openai/gpt-6.1-sol", {
    id: "gpt-6.1-sol",
  }),
];

const fennoAiModels = (): PiPresetModel[] => [
  piModel("openai/gpt-6.1-sol", {
    id: "gpt-6.1-sol",
  }),
];

const runApiModels = (): PiPresetModel[] => [
  piModel("anthropic/claude-opus-5.5", {
    id: "claude-opus-5-5",
  }),
  piModel("anthropic/claude-sonnet-5.5", {
    id: "claude-sonnet-5-5",
  }),
  piModel("anthropic/claude-haiku-5.5", {
    id: "claude-haiku-5-5",
  }),
  piModel("anthropic/claude-fable-5.1", { id: "claude-fable-5-1" }),
];

const openModelModels = (): PiPresetModel[] => [
  piModel("anthropic/claude-opus-5.5", { id: "claude-opus-5-5" }),
  piModel("anthropic/claude-sonnet-5.5", { id: "claude-sonnet-5-5" }),
  piModel("anthropic/claude-haiku-5.5", {
    id: "claude-haiku-5-5",
  }),
  piModel("anthropic/claude-fable-5.1", { id: "claude-fable-5-1" }),
];

const grooRouteProModels = (): PiPresetModel[] => [
  piModel("anthropic/claude-opus-5.5", { id: "claude-opus-5-5" }),
  piModel("anthropic/claude-sonnet-5.5", { id: "claude-sonnet-5-5" }),
];

const claudeDashIdModels = (): PiPresetModel[] => [
  piModel("anthropic/claude-opus-5.5", { id: "claude-opus-5-5" }),
  piModel("anthropic/claude-sonnet-5.5", { id: "claude-sonnet-5-5" }),
  piModel("anthropic/claude-fable-5.1", { id: "claude-fable-5-1" }),
];

const shengsuanyunModels = (): PiPresetModel[] => [
  piModel("anthropic/claude-opus-5.5", {
    id: "anthropic/claude-opus-5.5",
  }),
  piModel("anthropic/claude-sonnet-5.5", {
    id: "anthropic/claude-sonnet-5.5",
  }),
  piModel("anthropic/claude-fable-5.1", {
    id: "anthropic/claude-fable-5.1",
  }),
];

const volcengineAgentPlanModels = (): PiPresetModel[] => [
  piModel("volcengine/ark-code-latest", {
    id: "ark-code-latest",
  }),
];

const modelflareModels = (): PiPresetModel[] => [
  piModel("openai/gpt-6.1-sol", { id: "gpt-6.1-sol" }),
  piModel("openai/gpt-6-astra", { id: "gpt-6-astra" }),
  piModel("openai/gpt-6-luna", { id: "gpt-6-luna" }),
];

const zhipuGlmModels = (): PiPresetModel[] => [
  piModel("zai/glm-5.3", {
    id: "glm-5.3",
  }),
  piModel("zai/glm-5.3-flash", { id: "glm-5.3-flash" }),
];

const qwenCloudModels = (): PiPresetModel[] => [
  {
    ...piModel("qwen/qwen3.8-max", { id: "qwen3.8-max" }),
    compat: { ...QWEN_THINKING_COMPAT },
  },
  {
    ...piModel("qwen/qwen3.8-flash", { id: "qwen3.8-flash" }),
    compat: { ...QWEN_THINKING_COMPAT },
  },
  {
    ...piModel("qwen/qwen3.7-max", { id: "qwen3.7-max" }),
    compat: { ...QWEN_THINKING_COMPAT },
  },
];

const stepFunModels = (): PiPresetModel[] => [
  piModel("stepfun/step-3.5-flash", {
    id: "step-3.5-flash-2603",
    name: "Step 3.5 Flash 2603",
  }),
  piModel("stepfun/step-3.5-flash", {
    id: "step-3.5-flash",
  }),
  piModel("stepfun/step-3.7-flash", { id: "step-3.7-flash" }),
  piModel("stepfun/step-5-preview", { id: "step-5-preview" }),
];

const streamLakeModels = (): PiPresetModel[] => [
  piModel("streamlake/kat-coder-pro-v2.5", {
    id: "kat-coder-pro-v2.5",
  }),
];

const miniMaxModels = (): PiPresetModel[] => [
  piModel("minimax/minimax-m3.1-flash", {
    id: "MiniMax-M3.1-Flash",
    maxTokens: 131072,
    thinkingProfile: "minimaxM31",
  }),
  piModel("minimax/minimax-m3", {
    id: "MiniMax-M3",
    maxTokens: 131072,
  }),
];

// Named after the lineup, not a provider: presets that sell the same models
// share the list. A provider that diverges gets its own list instead of
// editing these.
const claude55Models = (): PiPresetModel[] => [
  piModel("anthropic/claude-opus-5.5", { id: "claude-opus-5-5" }),
  piModel("anthropic/claude-sonnet-5.5", { id: "claude-sonnet-5-5" }),
  piModel("anthropic/claude-haiku-5.5", { id: "claude-haiku-5-5" }),
];

const gpt6Models = (): PiPresetModel[] => [
  piModel("openai/gpt-6.1-sol", { id: "gpt-6.1-sol" }),
  piModel("openai/gpt-6-sol", { id: "gpt-6-sol" }),
  piModel("openai/gpt-6-astra", { id: "gpt-6-astra" }),
];

/**
 * Pi-native provider catalog.
 *
 * This list is independently maintained because provider protocol, endpoint
 * roots and model capabilities are application-specific. It was initially
 * aligned with the OpenCode catalog, but Pi does not import or derive from
 * another application's presets at runtime.
 */
const piProviderPresetDefinitions: PiProviderPreset[] = [
  {
    ...namedProvider("TokenPlus"),
    category: "aggregator",
    partnerPromotionKey: "tokenplus",
    icon: "tokenplus",
    providerKey: "cc-switch-tokenplus",
    settingsConfig: piEndpoint(
      "TokenPlus",
      "https://api.tokenplus.cn/v1",
      [
        piModel("deepseek/deepseek-v4.1-flash-1017", {
          id: "deepseek/deepseek-v4.1-flash-1017",
          name: "DeepSeek V4.1 Flash 1017",
        }),
        piModel("zai/glm-5.3-flash", {
          id: "z-ai/glm-5.3-flash",
          name: "GLM 5.3 Flash",
        }),
        piModel("moonshotai/kimi-k3.1-pro", {
          id: "moonshot-ai/kimi-k3.1-pro",
          name: "Kimi K3.1 Pro",
        }),
        piModel("minimax/minimax-m3.1-flash", {
          id: "minimax/m3.1-flash",
          name: "MiniMax M3.1 Flash",
        }),
      ],
    ),
  },
  {
    name: "Kimi",
    family: "kimi",
    planKey: "payg",
    regionKey: "cn",
    providerKey: "cc-switch-kimi",
    ...providerLinks["Kimi"],
    settingsConfig: piEndpoint("Kimi", "https://api.moonshot.cn/v1", kimiModels()),
    category: "cn_official",
    primePartner: true,
    partnerPromotionKey: "kimi",
    icon: "kimi",
    iconColor: "#6366F1",
  },
  // API 开放平台海外/Global 变体：platform.kimi.ai + api.moonshot.ai 端点
  {
    name: "Kimi Global",
    family: "kimi",
    planKey: "payg",
    regionKey: "intl",
    providerKey: "cc-switch-kimi-global",
    ...providerLinks["Kimi Global"],
    settingsConfig: piEndpoint("Kimi", "https://api.moonshot.ai/v1", kimiModels()),
    category: "cn_official",
    partnerPromotionKey: "kimi",
    icon: "kimi",
    iconColor: "#6366F1",
  },
  {
    name: "Kimi For Coding",
    family: "kimi",
    planKey: "coding",
    regionKey: "cn",
    providerKey: "cc-switch-kimi-for-coding",
    ...providerLinks["Kimi For Coding"],
    settingsConfig: piEndpoint(
      "Kimi For Coding",
      "https://api.kimi.com/coding",
      kimiForCodingModels(),
      "anthropic-messages",
    ),
    category: "cn_official",
    primePartner: true,
    icon: "kimi",
    iconColor: "#6366F1",
  },
  // 海外/Global 变体：kimi.ai/code + api.kimi.ai 端点，其余与国内版一致
  {
    name: "Kimi For Coding Global",
    family: "kimi",
    planKey: "coding",
    regionKey: "intl",
    providerKey: "cc-switch-kimi-for-coding-global",
    ...providerLinks["Kimi For Coding Global"],
    settingsConfig: piEndpoint(
      "Kimi For Coding",
      "https://api.kimi.ai/coding",
      kimiForCodingModels(),
      "anthropic-messages",
    ),
    category: "cn_official",
    icon: "kimi",
    iconColor: "#6366F1",
  },
  {
    name: "PackyCode",
    providerKey: "cc-switch-packy-code",
    ...providerLinks["PackyCode"],
    settingsConfig: piEndpoint(
      "PackyCode",
      "https://www.packyapi.ai",
      packyCodeModels(),
      "anthropic-messages",
    ),
    category: "third_party",
    ...partner("packycode"),
  },
  {
    name: "APINebula",
    providerKey: "cc-switch-apinebula",
    ...providerLinks["APINebula"],
    settingsConfig: piEndpoint("APINebula", "https://apinebula.ai/v1", apiNebulaModels()),
    category: "third_party",
    ...partner("apinebula"),
  },
  {
    name: "AICodeMirror",
    providerKey: "cc-switch-aicode-mirror",
    ...providerLinks["AICodeMirror"],
    settingsConfig: piEndpoint(
      "AICodeMirror",
      "https://api.aicodemirror.ai/api/claudecode",
      aiCodeMirrorModels(),
      "anthropic-messages",
    ),
    category: "third_party",
    ...partner("aicodemirror", "aicodemirror", "#000000"),
  },
  {
    name: "hao.ai",
    providerKey: "cc-switch-hao-ai",
    ...providerLinks["hao.ai"],
    settingsConfig: piEndpoint(
      "hao.ai",
      "https://api.hao.ai/anthropic",
      [
        piModel("anthropic/claude-opus-5.5", {
          id: "anthropic/claude-opus-5-5",
        }),
        piModel("anthropic/claude-sonnet-5.5", {
          id: "anthropic/claude-sonnet-5-5",
        }),
      ],
      "anthropic-messages",
    ),
    category: "aggregator",
    ...partner("haoai"),
  },
  {
    name: "StringAI",
    providerKey: "cc-switch-string-ai",
    ...providerLinks["StringAI"],
    settingsConfig: piEndpoint("StringAI", "https://www.string.ink/v1", stringAiModels()),
    category: "aggregator",
    ...partner("stringai"),
  },
  {
    name: "FennoAI",
    providerKey: "cc-switch-fenno-ai",
    ...providerLinks["FennoAI"],
    settingsConfig: piEndpoint("FennoAI", "https://api.fenno.ai/v1", fennoAiModels()),
    category: "aggregator",
    ...partner("fenno"),
  },
  {
    name: "RunAPI",
    providerKey: "cc-switch-run-api",
    websiteUrl: "https://runapi.co",
    apiKeyUrl: "https://runapi.co/register?aff=iOKB",
    settingsConfig: piEndpoint(
      "RunAPI",
      "https://runapi.co",
      runApiModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    ...partner("runapi"),
  },
  {
    name: "OpenModel",
    providerKey: "cc-switch-open-model",
    ...providerLinks["OpenModel"],
    settingsConfig: piEndpoint(
      "OpenModel",
      "https://api.openmodel.ai",
      openModelModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    ...partner("openmodel"),
  },
  {
    name: "GrooRoute Pro",
    providerKey: "cc-switch-grooroute-pro",
    ...providerLinks["GrooRoute Pro"],
    settingsConfig: piEndpoint(
      "GrooRoute Pro",
      "https://grooroute.pro",
      grooRouteProModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    ...partner("grooroute"),
  },
  {
    name: "BuyToken",
    providerKey: "cc-switch-buytoken",
    ...providerLinks["BuyToken"],
    settingsConfig: piEndpoint(
      "BuyToken",
      "https://api.buytoken.work",
      grooRouteProModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    ...partner("buytoken"),
  },
  {
    name: "TokenFactory",
    nameKey: "providerForm.presets.tokenfactory",
    providerKey: "cc-switch-tokenfactory",
    ...providerLinks["TokenFactory"],
    settingsConfig: {
      name: "TokenFactory",
      // 官方 Pi 文档（docs.tokenfactory.cn/tools/pi，2026-10-15 核对）；
      // 平台入口最大输出 128K，低于目录里的 131072，须覆盖
      baseUrl: "https://api.tokenfactory.cn/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        piModel("zai/glm-5.3", { id: "glm-5.3", maxTokens: 128_000 }),
        piModel("moonshotai/kimi-k3", { id: "kimi-k3" }),
        // V4.1 Flash 1017 为较新的带日期构建，窗口与最大输出取站点目录
        piModel("deepseek/deepseek-flash", {
          id: "deepseek-v4.1-flash-1017",
          name: "DeepSeek V4.1 Flash 1017",
          contextWindow: 1_000_000,
          maxTokens: 384_000,
        }),
        // V4.1 Flash 平台标注可看图，目录里的 V4 Flash 只收文本
        piModel("deepseek/deepseek-v4-flash", {
          id: "deepseek-v4.1-flash",
          name: "DeepSeek V4.1 Flash",
          input: ["text", "image"],
          contextWindow: 1_048_576,
        }),
        piModel("zai/glm-5.3-flash", {
          id: "glm-5.3-flash",
          maxTokens: 128_000,
        }),
        piModel("qwen/qwen3.8-flash", {
          id: "qwen3.8-flash",
          maxTokens: 128_000,
        }),
      ],
    },
    category: "aggregator",
    icon: "tokenfactory",
  },
  // FluxA AgentMarket 以合作价转售的百度智能云 TokenPlan：产品页写明
  // "purchase it through AgentMarket, then use Baidu AI Cloud's endpoint and
  // API key directly"，端点取其所链的百度国际站 Token Plan Enterprise 文档
  // （2026-09-16 版）team 专属基址 —— 与国内个人版 qianfan.baidubce.com/
  // .../personal 是两套部署，勿合并。阵容与 claude/codex/opencode/openclaw/
  // hermes 五 app 的 FluxA 预设同源：七款取 FluxA 产品页模型表（排除标
  // Coming soon 的 deepseek-v4-pro-0813 / glm-5.3），kimi-k2.6 是定稿赞助
  // 文案点名补的。deepseek-v4-flash-0731 无独立目录键，按 v4-flash 同款
  // 能力取用、id 写真实 wire 名。思考档位（thinkingProfile）不填：国内版
  // 有、国际 team 部署未实测，与 Codex 侧不声明 codexChatReasoning 同理
  {
    name: "FluxA Token Plan",
    providerKey: "cc-switch-fluxa-token-plan",
    ...providerLinks["FluxA Token Plan"],
    settingsConfig: piEndpoint(
      "FluxA Token Plan",
      "https://api.baiduqianfan.ai/v2/tokenplan/team",
      [
        piModel("deepseek/deepseek-v4-flash", {
          id: "deepseek-v4-flash-0731",
          name: "DeepSeek V4 Flash 0731",
        }),
        piModel("deepseek/deepseek-flash", { id: "deepseek-v4.1-flash" }),
        piModel("deepseek/deepseek-v3.2", { id: "deepseek-v3.2" }),
        piModel("zai/glm-5.3", { id: "glm-5.3" }),
        piModel("zai/glm-5.1", { id: "glm-5.1" }),
        piModel("zai/glm-5", { id: "glm-5" }),
        piModel("moonshotai/kimi-k3", { id: "kimi-k3" }),
      ],
    ),
    category: "aggregator",
    ...partner("fluxa"),
  },
  {
    name: "SudoCode.chat",
    family: "sudocode",
    providerKey: "cc-switch-sudo-code-chat",
    ...providerLinks["SudoCode.chat"],
    settingsConfig: piEndpoint(
      "SudoCode.chat",
      "https://api.sudocode.chat/v1",
      [
        piModel("openai/gpt-6.1-sol", {
          id: "gpt-6.1-sol",
        }),
        piModel("openai/gpt-6-sol", { id: "gpt-6-sol" }),
        piModel("openai/gpt-6-astra", { id: "gpt-6-astra" }),
        piModel("openai/gpt-6-luna", { id: "gpt-6-luna" }),
      ],
      "openai-responses",
    ),
    category: "third_party",
    ...partner("sudocode"),
  },
  {
    name: "SudoCode.us",
    family: "sudocode",
    providerKey: "cc-switch-sudo-code-us",
    ...providerLinks["SudoCode.us"],
    settingsConfig: piEndpoint(
      "SudoCode.us",
      "https://sudocode.us/v1",
      [
        piModel("openai/gpt-6.1-sol", {
          id: "gpt-6.1-sol",
        }),
        piModel("openai/gpt-6-sol", { id: "gpt-6-sol" }),
        piModel("openai/gpt-6-astra", { id: "gpt-6-astra" }),
      ],
      "openai-responses",
    ),
    category: "third_party",
    isPartner: true,
    icon: "sudocode-us",
  },
  {
    name: "AIGoCode",
    providerKey: "cc-switch-aigo-code",
    ...providerLinks["AIGoCode"],
    settingsConfig: piEndpoint(
      "AIGoCode",
      "https://api.aigocode.dev",
      packyCodeModels(),
      "anthropic-messages",
    ),
    category: "third_party",
    ...partner("aigocode", "aigocode", "#5B7FFF"),
  },
  {
    name: "Qiniu",
    nameKey: "providerForm.presets.qiniu",
    providerKey: "cc-switch-qiniu",
    ...providerLinks["Qiniu"],
    settingsConfig: piEndpoint(
      "Qiniu",
      "https://api.qnaigc.com/v1",
      [
        piModel("openai/gpt-6-astra", { id: "gpt-6-astra" }),
        piModel("moonshotai/kimi-k3", {
          id: "moonshotai/kimi-k3",
        }),
        piModel("zai/glm-5.3", { id: "z-ai/glm-5.3" }),
        piModel("zai/glm-5.3-flash", { id: "z-ai/glm-5.3-flash" }),
      ],
    ),
    category: "aggregator",
    ...partner("qiniu"),
  },
  {
    name: "AICoding",
    providerKey: "cc-switch-aicoding",
    ...providerLinks["AICoding"],
    settingsConfig: piEndpoint(
      "AICoding",
      "https://api.aicoding.inc",
      aiCodeMirrorModels(),
      "anthropic-messages",
    ),
    category: "third_party",
    ...partner("aicoding", "aicoding", "#000000"),
  },
  {
    name: "SubRouter",
    providerKey: "cc-switch-sub-router",
    ...providerLinks["SubRouter"],
    settingsConfig: piEndpoint("SubRouter", "https://subrouter.ai/v1", apiNebulaModels()),
    category: "aggregator",
    ...partner("subrouter"),
  },
  {
    name: "OspreyAI",
    providerKey: "cc-switch-ospreyai",
    ...providerLinks["OspreyAI"],
    settingsConfig: piEndpoint(
      "OspreyAI",
      "https://open.ospreyai.cn",
      claudeDashIdModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    ...partner("ospreyai"),
  },
  {
    name: "Shengsuanyun",
    nameKey: "providerForm.presets.shengsuanyun",
    providerKey: "cc-switch-shengsuanyun",
    ...providerLinks["Shengsuanyun"],
    settingsConfig: piEndpoint(
      "Shengsuanyun",
      "https://router.shengsuanyun.com/api",
      shengsuanyunModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    ...partner("shengsuanyun"),
  },
  {
    name: "88API",
    providerKey: "cc-switch-88api",
    ...providerLinks["88API"],
    settingsConfig: piEndpoint(
      "88API",
      "https://api.88api.ai",
      openModelModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    ...partner("88api"),
  },
  {
    name: "APIKEY.FUN",
    providerKey: "cc-switch-apikey-fun",
    ...providerLinks["APIKEY.FUN"],
    settingsConfig: piEndpoint(
      "APIKEY.FUN",
      "https://api.apikey.fan",
      runApiModels(),
      "anthropic-messages",
    ),
    category: "third_party",
    ...partner("apikeyfun"),
  },
  {
    name: "9527CODE",
    providerKey: "cc-switch-9527-code",
    ...providerLinks["9527CODE"],
    settingsConfig: piEndpoint(
      "9527CODE",
      "https://9527.codes",
      runApiModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    ...partner("9527code"),
  },
  {
    name: "Code0",
    providerKey: "cc-switch-code0",
    ...providerLinks["Code0"],
    settingsConfig: piEndpoint("Code0", "https://code0.ai/v1", apiNebulaModels()),
    category: "aggregator",
    icon: "code0",
  },
  {
    name: "TeamoRouter",
    providerKey: "cc-switch-teamo-router",
    ...providerLinks["TeamoRouter"],
    settingsConfig: piEndpoint(
      "TeamoRouter",
      "https://api.teamorouter.com/v1",
      [
        piModel("openai/gpt-6.1-sol", { id: "gpt-6.1-sol" }),
        piModel("openai/gpt-6-astra", { id: "gpt-6-astra" }),
        piModel("openai/gpt-5.6-sol", {
          id: "gpt-5.6-sol",
        }),
      ],
    ),
    category: "aggregator",
    ...partner("teamorouter"),
  },
  {
    name: "TeamoRouter Claude",
    providerKey: "cc-switch-teamo-router-claude",
    ...providerLinks["TeamoRouter"],
    settingsConfig: piEndpoint(
      "TeamoRouter Claude",
      "https://api.teamorouter.com",
      claudeDashIdModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    ...partner("teamorouter"),
  },
  {
    name: "PPIO",
    providerKey: "cc-switch-ppio",
    ...providerLinks["PPIO"],
    settingsConfig: piEndpoint(
      "PPIO",
      "https://api.ppio.com/openai/v1",
      [
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek/deepseek-v4.1-flash",
            name: "DeepSeek V4.1 Flash",
            contextWindow: 1_048_576,
            maxTokens: 393_216,
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...DEEPSEEK_THINKING_COMPAT },
        },
        piModel("moonshotai/kimi-k3.1-pro", { id: "moonshotai/kimi-k3.1-pro" }),
        piModel("zai/glm-5.3", { id: "zai-org/glm-5.3" }),
      ],
    ),
    category: "aggregator",
    ...partner("ppio", "ppio", "#2874FF"),
  },
  {
    name: "ClaudeCN",
    providerKey: "cc-switch-claude-cn",
    ...providerLinks["ClaudeCN"],
    settingsConfig: piEndpoint(
      "ClaudeCN",
      "https://claudecn.top",
      runApiModels(),
      "anthropic-messages",
    ),
    category: "third_party",
    ...partner("claudecn"),
  },
  {
    name: "火山 Agent Plan",
    family: "volcengine",
    planKey: "agentPlan",
    providerKey: "cc-switch-agentplan",
    ...providerLinks["火山 Agent Plan"],
    settingsConfig: piEndpoint(
      "火山 Agent Plan",
      "https://ark.cn-beijing.volces.com/api/plan/v3",
      volcengineAgentPlanModels(),
    ),
    category: "cn_official",
    ...partner("volcengine_agentplan", "huoshan", "#3370FF"),
  },
  {
    name: "火山 Coding Plan",
    family: "volcengine",
    planKey: "codingPlan",
    providerKey: "cc-switch-codingplan",
    ...providerLinks["火山 Coding Plan"],
    settingsConfig: piEndpoint(
      "火山 Coding Plan",
      "https://ark.cn-beijing.volces.com/api/coding/v3",
      volcengineAgentPlanModels(),
    ),
    category: "cn_official",
    ...partner("volcengine_codingplan", "huoshan", "#3370FF"),
  },
  {
    name: "BytePlus",
    providerKey: "cc-switch-byte-plus",
    ...providerLinks["BytePlus"],
    settingsConfig: piEndpoint(
      "BytePlus",
      "https://ark.ap-southeast.bytepluses.com/api/coding/v3",
      volcengineAgentPlanModels(),
    ),
    category: "cn_official",
    ...partner("byteplus", "byteplus", "#3370FF"),
  },
  {
    name: "Volcengine Doubao",
    family: "volcengine",
    planKey: "payg",
    nameKey: "providerForm.presets.doubaoseed",
    providerKey: "cc-switch-dou-bao-seed",
    ...providerLinks["Volcengine Doubao"],
    settingsConfig: piEndpoint(
      "Volcengine Doubao",
      "https://ark.cn-beijing.volces.com/api/v3",
      [
        piModel("volcengine/doubao-seed-2.1-pro", {
          id: "doubao-seed-2-1-pro-260915",
        }),
      ],
    ),
    category: "cn_official",
    ...partner("doubaoseed", "doubao", "#3370FF"),
  },
  {
    name: "A6API",
    providerKey: "cc-switch-a6-api",
    ...providerLinks["A6API"],
    settingsConfig: piEndpoint("A6API", "https://api.a6api.vip/v1", apiNebulaModels()),
    category: "aggregator",
    ...partner("a6api"),
  },
  {
    name: "CCSub",
    providerKey: "cc-switch-ccsub",
    ...providerLinks["CCSub"],
    settingsConfig: piEndpoint(
      "CCSub",
      "https://www.ccsub.net/v1",
      [
        piModel("openai/gpt-6.1-sol", { id: "gpt-6.1-sol" }),
        piModel("openai/gpt-6-astra", {
          id: "gpt-6-astra",
        }),
        piModel("openai/gpt-6-luna", { id: "gpt-6-luna" }),
      ],
    ),
    category: "aggregator",
    isPartner: true,
    icon: "ccsub",
  },
  {
    name: "SSSAiCode",
    providerKey: "cc-switch-sssai-code",
    ...providerLinks["SSSAiCode"],
    settingsConfig: piEndpoint(
      "SSSAiCode",
      "https://node-hk.sssaicodeapi.com/api",
      aiCodeMirrorModels(),
      "anthropic-messages",
    ),
    category: "third_party",
    ...partner("sssaicode", "sssaicode", "#000000"),
  },
  {
    name: "SoleAPI",
    providerKey: "cc-switch-sole-api",
    ...providerLinks["SoleAPI"],
    settingsConfig: piEndpoint(
      "SoleAPI",
      "https://soleapi.com",
      [
        piModel("anthropic/claude-opus-5.5", {
          id: "claude-opus-5-5",
        }),
        piModel("anthropic/claude-sonnet-5.5", {
          id: "claude-sonnet-5-5",
        }),
        piModel("anthropic/claude-haiku-5.5", {
          id: "claude-haiku-5-5",
        }),
      ],
      "anthropic-messages",
    ),
    category: "aggregator",
    ...partner("soleapi"),
  },
  {
    name: "Micu",
    providerKey: "cc-switch-micu",
    ...providerLinks["Micu"],
    settingsConfig: piEndpoint(
      "Micu",
      "https://www.micuapi.ai",
      packyCodeModels(),
      "anthropic-messages",
    ),
    category: "third_party",
    ...partner("micu", "micu", "#000000"),
  },
  {
    name: "RightCode",
    providerKey: "cc-switch-right-code",
    ...providerLinks["RightCode"],
    settingsConfig: piEndpoint(
      "RightCode",
      "https://www.rightapi.ai/codex/v1",
      fennoAiModels(),
      "openai-responses",
    ),
    category: "third_party",
    ...partner("rightcode", "rc", "#E96B2C"),
  },
  {
    name: "Cubence",
    providerKey: "cc-switch-cubence",
    ...providerLinks["Cubence"],
    settingsConfig: piEndpoint(
      "Cubence",
      "https://api.cubence.com",
      aiCodeMirrorModels(),
      "anthropic-messages",
    ),
    category: "third_party",
    ...partner("cubence", "cubence", "#000000"),
  },
  {
    name: "CrazyRouter",
    providerKey: "cc-switch-crazy-router",
    ...providerLinks["CrazyRouter"],
    settingsConfig: piEndpoint(
      "CrazyRouter",
      "https://cn.crazyrouter.com",
      packyCodeModels(),
      "anthropic-messages",
    ),
    category: "third_party",
    ...partner("crazyrouter", "crazyrouter", "#000000"),
  },
  {
    name: "DMXAPI",
    providerKey: "cc-switch-dmxapi",
    ...providerLinks["DMXAPI"],
    settingsConfig: piEndpoint(
      "DMXAPI",
      "https://www.dmxapi.cn",
      aiCodeMirrorModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    ...partner("dmxapi"),
  },
  {
    name: "Modelflare",
    providerKey: "cc-switch-modelflare",
    ...providerLinks["Modelflare"],
    // Responses + /v1（docs.modelflare.dev/guides/endpoints，2026-10-15
    // 核对）；阵容同 OpenCode
    settingsConfig: piEndpoint(
      "Modelflare",
      "https://modelflare.dev/v1",
      modelflareModels(),
      "openai-responses",
    ),
    category: "aggregator",
    ...partner("modelflare"),
  },
  {
    name: "AllTokens",
    providerKey: "cc-switch-alltokens",
    ...providerLinks["AllTokens"],
    // Sub2API 网关：Key 绑定单个分组，须用 GPT 分组的 Key；GPT 账号池原生走
    // Responses（分组与模型见 alltokens.cc/api/v1/model-plaza，2026-10-17 核对）
    settingsConfig: piEndpoint(
      "AllTokens",
      "https://alltokens.cc/v1",
      modelflareModels(),
      "openai-responses",
    ),
    category: "aggregator",
    ...partner("alltokens"),
  },
  {
    name: "AllTokens SI",
    providerKey: "cc-switch-alltokens-si",
    websiteUrl: "https://alltokens.si",
    // 站点关闭了个人注册（/api/status 的 register_enabled=false），只能企业注册
    apiKeyUrl: "https://alltokens.si/enterprise-register",
    // new-api 网关，目录见 alltokens.si/api/pricing（2026-10-19 核对）：GPT 分组
    // 只声明 Chat Completions，窗口按中转口径封顶 272K
    settingsConfig: piEndpoint(
      "AllTokens SI",
      "https://alltokens.si/v1",
      [
        piModel("openai/gpt-6.1-sol", { id: "gpt-6.1-sol" }),
        piModel("openai/gpt-6-astra", { id: "gpt-6-astra" }),
      ],
    ),
    category: "aggregator",
    ...partner("alltokens_si", "alltokens-si"),
  },
  {
    name: "APIONE",
    providerKey: "cc-switch-apione",
    ...providerLinks["APIONE"],
    // 文档 apione.ai/docs/guides/codex.md：base_url=https://api.apione.ai/v1、wire_api=responses；
    // gpt-6.2-sol 见模型广场 apione.ai/zh/models（2026-11-28），/v1/models 要 Key，未用真 Key 验证
    settingsConfig: piEndpoint(
      "APIONE",
      "https://api.apione.ai/v1",
      [piModel("openai/gpt-6.2-sol", { id: "gpt-6.2-sol" })],
      "openai-responses",
    ),
    category: "aggregator",
    ...partner("apione"),
  },
  {
    name: "FastAIToken",
    providerKey: "cc-switch-fastaitoken",
    ...providerLinks["FastAIToken"],
    // Sub2API 网关：Key 绑定分组，GPT 要用 OpenAI 分组的 Key（docs.fastaitoken.com/docs/api-manual）；
    // 模型列表要登录才能看，模型 ID 取自官方文档示例 gpt-6.1-sol，未用真 Key 验证
    settingsConfig: piEndpoint(
      "FastAIToken",
      "https://www.fastaitoken.com/v1",
      [piModel("openai/gpt-6.1-sol", { id: "gpt-6.1-sol" })],
      "openai-responses",
    ),
    category: "aggregator",
    ...partner("fastaitoken"),
  },
  {
    name: "Amux",
    providerKey: "cc-switch-amux",
    ...providerLinks["Amux"],
    settingsConfig: piEndpoint("Amux", "https://api.amux.ai/v1", apiNebulaModels()),
    category: "aggregator",
    icon: "amux",
  },
  {
    name: "AtlasCloud",
    providerKey: "cc-switch-atlas-cloud",
    ...providerLinks["AtlasCloud"],
    settingsConfig: piEndpoint(
      "AtlasCloud",
      "https://api.atlascloud.ai/v1",
      [
        piModel("zai/glm-5.3", { id: "zai-org/glm-5.3" }),
        piModel("zai/glm-5.3-flash", { id: "zai-org/glm-5.3-flash" }),
        piModel("moonshotai/kimi-k3", { id: "moonshotai/kimi-k3" }),
      ],
    ),
    category: "aggregator",
    icon: "atlascloud",
  },
  {
    name: "Soshow",
    providerKey: "cc-switch-soshow",
    ...providerLinks["Soshow"],
    settingsConfig: piEndpoint(
      "Soshow",
      "https://maas.so-show.com",
      [
        piModel("anthropic/claude-sonnet-5", {
          id: "claude-sonnet-5",
        }),
        piModel("anthropic/claude-opus-5", {
          id: "claude-opus-5",
        }),
      ],
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "soshow",
  },
  {
    name: "DeepSeek",
    providerKey: "cc-switch-deep-seek",
    ...providerLinks["DeepSeek"],
    settingsConfig: piEndpoint(
      "DeepSeek",
      "https://api.deepseek.com/v1",
      [
        piModel("deepseek/deepseek-flash", {
          id: "deepseek-flash",
          thinkingProfile: "deepseekV4",
        }),
      ],
    ),
    category: "cn_official",
    icon: "deepseek",
    iconColor: "#1E88E5",
  },
  {
    name: "Zhipu GLM",
    family: "zhipu",
    regionKey: "cn",
    providerKey: "cc-switch-zhipu-glm",
    ...providerLinks["Zhipu GLM"],
    settingsConfig: piEndpoint(
      "Zhipu GLM",
      "https://open.bigmodel.cn/api/coding/paas/v4",
      zhipuGlmModels(),
    ),
    category: "cn_official",
    icon: "zhipu",
    iconColor: "#0F62FE",
  },
  {
    name: "Zhipu GLM en",
    family: "zhipu",
    regionKey: "intl",
    providerKey: "cc-switch-zhipu-glm-en",
    ...providerLinks["Zhipu GLM en"],
    settingsConfig: piEndpoint(
      "Zhipu GLM en",
      "https://api.z.ai/api/coding/paas/v4",
      zhipuGlmModels(),
    ),
    category: "cn_official",
    icon: "zhipu",
    iconColor: "#0F62FE",
  },
  {
    name: "千问AI平台",
    family: "qianwen",
    planKey: "payg",
    providerKey: "cc-switch-qianwenai",
    ...providerLinks["千问AI平台"],
    settingsConfig: piEndpoint(
      "千问AI平台",
      "https://maas.qianwenaiapi.com/compatible-mode/v1",
      [
        {
          ...piModel("qwen/qwen3.8-max", {
            id: "qwen3.8-max",
          }),
          compat: { ...QWEN_THINKING_COMPAT },
        },
      ],
    ),
    category: "cn_official",
    icon: "qianwenai",
    iconColor: "#624AFF",
  },
  {
    name: "千问AI平台 Token Plan",
    family: "qianwen",
    planKey: "tokenPlan",
    providerKey: "cc-switch-qianwenai-token-plan",
    ...providerLinks["千问AI平台 Token Plan"],
    settingsConfig: piEndpoint(
      "千问AI平台 Token Plan",
      "https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1",
      [
        {
          ...piModel("qwen/qwen3.8-max", { id: "qwen3.8-max" }),
          compat: { ...QWEN_THINKING_COMPAT },
        },
        {
          ...piModel("qwen/qwen3.8-flash", { id: "qwen3.8-flash" }),
          compat: { ...QWEN_THINKING_COMPAT },
        },
      ],
    ),
    category: "cn_official",
    icon: "qianwenai",
    iconColor: "#624AFF",
  },
  // ===== QwenCloud（DashScope 国际站）=====
  // 与上面国内条目是两套独立站点：域名、控制台、密钥互不通用。
  // 按量付费与 Token Plan 都走 OpenAI 兼容层（/compatible-mode/v1）。
  {
    name: "QwenCloud",
    family: "qwencloud",
    planKey: "payg",
    providerKey: "cc-switch-qwencloud",
    ...providerLinks["QwenCloud"],
    settingsConfig: piEndpoint(
      "QwenCloud",
      "https://ap-southeast-1.maas.qwencloudapi.com/compatible-mode/v1",
      qwenCloudModels(),
    ),
    category: "cn_official",
    icon: "qwencloud",
    iconColor: "#6336E7",
  },
  {
    name: "QwenCloud For Coding",
    family: "qwencloud",
    planKey: "coding",
    providerKey: "cc-switch-qwencloud-coding",
    ...providerLinks["QwenCloud For Coding"],
    settingsConfig: piEndpoint(
      "QwenCloud For Coding",
      "https://coding-intl.dashscope.aliyuncs.com/apps/anthropic",
      [
        piModel("qwen/qwen3.7-plus", { id: "qwen3.7-plus" }),
        piModel("qwen/qwen3-coder-plus", {
          id: "qwen3-coder-plus",
          contextWindow: 131_072,
        }),
      ],
      "anthropic-messages",
    ),
    category: "cn_official",
    icon: "qwencloud",
    iconColor: "#6336E7",
  },
  {
    name: "QwenCloud Token Plan",
    family: "qwencloud",
    planKey: "tokenPlan",
    providerKey: "cc-switch-qwencloud-token-plan",
    ...providerLinks["QwenCloud Token Plan"],
    settingsConfig: piEndpoint(
      "QwenCloud Token Plan",
      "https://token-plan.maas.qwencloudapi.com/compatible-mode/v1",
      qwenCloudModels(),
    ),
    category: "cn_official",
    icon: "qwencloud",
    iconColor: "#6336E7",
  },
  {
    name: "StepFun",
    family: "stepfun",
    regionKey: "cn",
    providerKey: "cc-switch-step-fun",
    ...providerLinks["StepFun"],
    settingsConfig: piEndpoint("StepFun", "https://api.stepfun.com/step_plan/v1", stepFunModels()),
    category: "cn_official",
    icon: "stepfun",
    iconColor: "#16D6D2",
  },
  {
    name: "StepFun en",
    family: "stepfun",
    regionKey: "intl",
    providerKey: "cc-switch-step-fun-en",
    ...providerLinks["StepFun en"],
    settingsConfig: piEndpoint(
      "StepFun en",
      "https://api.stepfun.ai/step_plan/v1",
      stepFunModels(),
    ),
    category: "cn_official",
    icon: "stepfun",
    iconColor: "#16D6D2",
  },
  {
    name: "StepFun Step Plan",
    providerKey: "cc-switch-step-fun-step-plan",
    websiteUrl: "https://platform.stepfun.com/docs/zh/step-plan/overview",
    apiKeyUrl: "https://platform.stepfun.com/interface-key",
    settingsConfig: piEndpoint(
      "StepFun Step Plan",
      "https://api.stepfun.com/step_plan/v1",
      [
        piModel("stepfun/step-3.5-flash", {
          id: "step-3.5-flash",
        }),
        piModel("stepfun/step-3.7-flash", { id: "step-3.7-flash" }),
        piModel("stepfun/step-5-preview", { id: "step-5-preview" }),
      ],
    ),
    category: "cn_official",
    icon: "stepfun",
    iconColor: "#005AFF",
  },
  {
    name: "ModelScope",
    providerKey: "cc-switch-model-scope",
    ...providerLinks["ModelScope"],
    settingsConfig: piEndpoint(
      "ModelScope",
      "https://api-inference.modelscope.cn/v1",
      [
        piModel("zai/glm-5.2", {
          id: "ZhipuAI/GLM-5.2",
        }),
      ],
    ),
    category: "aggregator",
    icon: "modelscope",
    iconColor: "#624AFF",
  },
  {
    name: "StreamLake",
    family: "streamlake",
    regionKey: "cn",
    providerKey: "cc-switch-streamlake",
    ...providerLinks["StreamLake"],
    settingsConfig: piEndpoint(
      "StreamLake",
      "https://wanqing.streamlakeapi.com/api/gateway/v1/endpoints",
      streamLakeModels(),
    ),
    category: "cn_official",
    icon: "streamlake",
  },
  {
    name: "StreamLake en",
    family: "streamlake",
    regionKey: "intl",
    providerKey: "cc-switch-kat-coder",
    ...providerLinks["StreamLake en"],
    settingsConfig: piEndpoint(
      "StreamLake en",
      "https://vanchin.streamlake.ai/api/gateway/v1/endpoints",
      streamLakeModels(),
    ),
    category: "cn_official",
    icon: "streamlake",
  },
  {
    name: "Longcat",
    providerKey: "cc-switch-longcat",
    ...providerLinks["Longcat"],
    settingsConfig: piEndpoint(
      "Longcat",
      "https://api.longcat.chat/openai/v1",
      [
        piModel("longcat/longcat-2.0", {
          id: "LongCat-2.0",
        }),
      ],
    ),
    category: "cn_official",
    icon: "longcat",
    iconColor: "#29E154",
  },
  {
    name: "TeleAI",
    providerKey: "cc-switch-teleai",
    ...providerLinks["TeleAI"],
    settingsConfig: piEndpoint(
      "TeleAI",
      "https://api-maas.teleai.com.cn/v1",
      [
        piModel("teleai/xing4.1-preview", {
          id: "Xing4.1-Preview",
        }),
      ],
    ),
    category: "cn_official",
    icon: "teleai",
  },
  {
    name: "MiniMax",
    family: "minimax",
    regionKey: "cn",
    providerKey: "cc-switch-mini-max",
    ...providerLinks["MiniMax"],
    settingsConfig: piEndpoint("MiniMax", "https://api.minimax.cn/v1", miniMaxModels()),
    category: "cn_official",
    theme: {
      backgroundColor: "#f64551",
      textColor: "#FFFFFF",
    },
    icon: "minimax",
    iconColor: "#FF6B6B",
  },
  {
    name: "MiniMax en",
    family: "minimax",
    regionKey: "intl",
    providerKey: "cc-switch-mini-max-en",
    ...providerLinks["MiniMax en"],
    settingsConfig: piEndpoint("MiniMax en", "https://api.minimax.io/v1", miniMaxModels()),
    category: "cn_official",
    theme: {
      backgroundColor: "#f64551",
      textColor: "#FFFFFF",
    },
    icon: "minimax",
    iconColor: "#FF6B6B",
  },
  {
    name: "BaiLing",
    providerKey: "cc-switch-bai-ling",
    ...providerLinks["BaiLing"],
    settingsConfig: piEndpoint(
      "BaiLing",
      "https://api.ant-ling.com/v1",
      [
        piModel("inclusionai/ling-2.6-1t", {
          id: "Ling-2.6-1T",
        }),
      ],
    ),
    category: "cn_official",
    icon: "bailing",
  },
  {
    name: "Xiaomi MiMo",
    family: "xiaomi-mimo",
    planKey: "payg",
    providerKey: "cc-switch-xiaomi-mi-mo",
    ...providerLinks["Xiaomi MiMo"],
    settingsConfig: piEndpoint(
      "Xiaomi MiMo",
      "https://api.xiaomimimo.com/v1",
      [
        {
          ...piModel("xiaomi/mimo-v2.6-pro", { id: "mimo-v2.6-pro" }),
          compat: XIAOMI_THINKING_COMPAT,
        },
        {
          ...piModel("xiaomi/mimo-v2.6-flash", { id: "mimo-v2.6-flash" }),
          compat: XIAOMI_THINKING_COMPAT,
        },
        {
          ...piModel("xiaomi/mimo-v2.6-pro-ultraspeed", {
            id: "mimo-v2.6-pro-ultraspeed",
          }),
          compat: XIAOMI_THINKING_COMPAT,
        },
      ],
    ),
    category: "cn_official",
    icon: "xiaomimimo",
    iconColor: "#000000",
  },
  {
    name: "Xiaomi MiMo Token Plan (China)",
    family: "xiaomi-mimo",
    planKey: "tokenPlan",
    providerKey: "cc-switch-xiaomi-mi-mo-token-plan-china",
    ...providerLinks["Xiaomi MiMo Token Plan (China)"],
    settingsConfig: piEndpoint(
      "Xiaomi MiMo Token Plan (China)",
      "https://token-plan-cn.xiaomimimo.com/v1",
      [
        {
          ...piModel("xiaomi/mimo-v2.6-pro", { id: "mimo-v2.6-pro" }),
          compat: XIAOMI_THINKING_COMPAT,
        },
        {
          ...piModel("xiaomi/mimo-v2.6-flash", { id: "mimo-v2.6-flash" }),
          compat: XIAOMI_THINKING_COMPAT,
        },
      ],
    ),
    category: "cn_official",
    icon: "xiaomimimo",
    iconColor: "#000000",
  },
  {
    name: "OpenCode Go",
    providerKey: "cc-switch-open-code-go",
    ...providerLinks["OpenCode Go"],
    settingsConfig: piEndpoint(
      "OpenCode Go",
      "https://opencode.ai/zen/go/v1",
      [
        {
          ...piModel("zai/glm-5.3", {
            id: "glm-5.3",
            thinkingProfile: "openCodeGoGlm52",
          }),
          compat: { ...OPENAI_COMPLETIONS_COMPAT },
        },
        {
          ...piModel("zai/glm-5.3-flash", { id: "glm-5.3-flash" }),
          compat: { ...OPENAI_COMPLETIONS_COMPAT },
        },
        {
          ...piModel("moonshotai/kimi-k3.1-pro", {
            id: "kimi-k3.1-pro",
          }),
          compat: { ...OPENAI_COMPLETIONS_COMPAT },
        },
        {
          ...piModel("deepseek/deepseek-flash", {
            id: "deepseek-v4.1-flash",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...DEEPSEEK_THINKING_COMPAT },
        },
        {
          ...piModel("xiaomi/mimo-v2.6-pro", {
            id: "mimo-v2.6-pro",
          }),
          compat: { ...OPENAI_COMPLETIONS_COMPAT },
        },
        {
          ...piModel("qwen/qwen3.8-max", { id: "qwen3.8-max" }),
          compat: { ...OPENAI_COMPLETIONS_COMPAT },
        },
        {
          ...piModel("minimax/minimax-m3.1-flash", {
            id: "minimax-m3.1-flash",
          }),
          compat: { ...OPENAI_COMPLETIONS_COMPAT },
        },
      ],
    ),
    category: "third_party",
    partnerPromotionKey: "opencode_go",
    icon: "opencode",
    iconColor: "#211E1E",
  },
  {
    name: "AiHubMix",
    providerKey: "cc-switch-ai-hub-mix",
    ...providerLinks["AiHubMix"],
    settingsConfig: piEndpoint(
      "AiHubMix",
      "https://aihubmix.com",
      [
        piModel("anthropic/claude-opus-5.5", {
          id: "claude-opus-5-5",
        }),
        piModel("anthropic/claude-sonnet-5.5", {
          id: "claude-sonnet-5-5",
        }),
        piModel("anthropic/claude-haiku-5.5", { id: "claude-haiku-5-5" }),
        piModel("anthropic/claude-fable-5.1", { id: "claude-fable-5-1" }),
      ],
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "aihubmix",
    iconColor: "#006FFB",
  },
  {
    name: "Genesis",
    providerKey: "cc-switch-genesis",
    websiteUrl: "https://genesis.moi.matrixorigin.cn/taas/",
    apiKeyUrl: "https://uc.moi.matrixorigin.cn/account/credentials?app=genesis",
    // 矩阵起源 TaaS 走 Chat Completions，Pi 1.2.0 实测 kimi-k3 可用。Kimi Code /
    // MiniMax Code / DeepSeek Harness / Oh My Pi 由这条派生，未逐个实测（#9269）
    settingsConfig: piEndpoint(
      "Genesis",
      "https://token.moi.matrixorigin.cn/v1",
      [
        {
          ...piModel("moonshotai/kimi-k3", { id: "kimi-k3" }),
          compat: { ...OPENAI_COMPLETIONS_COMPAT },
        },
      ],
    ),
    category: "aggregator",
    icon: "genesis",
  },
  {
    name: "CherryIN",
    providerKey: "cc-switch-cherry-in",
    ...providerLinks["CherryIN"],
    settingsConfig: piEndpoint(
      "CherryIN",
      "https://open.cherryin.net",
      shengsuanyunModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "cherryin",
  },
  {
    name: "OpenRouter",
    providerKey: "cc-switch-open-router",
    ...providerLinks["OpenRouter"],
    settingsConfig: piEndpoint(
      "OpenRouter",
      "https://openrouter.ai/api",
      [
        piModel("anthropic/claude-opus-5.5", {
          id: "anthropic/claude-opus-5.5",
        }),
        piModel("anthropic/claude-sonnet-5.5", {
          id: "anthropic/claude-sonnet-5.5",
        }),
        piModel("anthropic/claude-haiku-5.5", {
          id: "anthropic/claude-haiku-5.5",
        }),
        piModel("anthropic/claude-fable-5.1", {
          id: "anthropic/claude-fable-5.1",
        }),
      ],
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "openrouter",
    iconColor: "#6566F1",
  },
  {
    name: "TheRouter",
    providerKey: "cc-switch-the-router",
    ...providerLinks["TheRouter"],
    settingsConfig: piEndpoint(
      "TheRouter",
      "https://api.therouter.ai/v1",
      [
        piModel("anthropic/claude-sonnet-5.5", {
          id: "anthropic/claude-sonnet-5-5",
        }),
        piModel("anthropic/claude-fable-5.1", {
          id: "anthropic/claude-fable-5-1",
        }),
        piModel("openai/gpt-6.1-sol", {
          id: "openai/gpt-6.1-sol",
        }),
        piModel("openai/gpt-6-astra", {
          id: "openai/gpt-6-astra",
        }),
        piModel("google/gemini-3.8-flash", {
          id: "google/gemini-3.8-flash",
        }),
        piModel("qwen/qwen3.8-max", {
          id: "qwen/qwen3.8-max",
        }),
      ],
    ),
    category: "aggregator",
    icon: "therouter",
  },
  {
    name: "Baseten",
    // Pi 运行时内置了 baseten，用 cc-switch- 前缀避免同名遮蔽内置定义
    providerKey: "cc-switch-baseten",
    ...providerLinks["Baseten"],
    settingsConfig: {
      name: "Baseten",
      // 官方编程工具接入文档 Pi 直连 /v1 Chat（docs.baseten.co/inference/
      // model-apis/coding-agents，2026-10-14 核对）。窗口、最大输出与输入模态取
      // docs.baseten.co/development/model-apis/overview 同日模型表：目录里
      // glm-5.3 记为纯文本、131072，DeepSeek Flash 记为 1000000 / 384000，
      // 与平台声明不同，故覆盖
      baseUrl: "https://inference.baseten.co/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        piModel("zai/glm-5.3", {
          id: "zai-org/GLM-5.3",
          input: ["text", "image"],
          maxTokens: 262_144,
        }),
        piModel("moonshotai/kimi-k3", {
          id: "moonshotai/Kimi-K3",
          maxTokens: 262_144,
        }),
        piModel("zai/glm-5.3-flash", {
          id: "zai-org/GLM-5.3-Flash",
          maxTokens: 262_144,
        }),
        piModel("deepseek/deepseek-flash", {
          id: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
          name: "DeepSeek V4.1 Flash 1017",
          contextWindow: 1_048_576,
          maxTokens: 262_144,
        }),
        piModel("zai/glm-5.3", {
          id: "zai-org/GLM-5.3-Fast",
          name: "GLM-5.3 Fast",
          input: ["text", "image"],
          maxTokens: 262_144,
        }),
      ],
    },
    category: "aggregator",
    icon: "baseten",
  },
  {
    name: "Novita AI",
    providerKey: "cc-switch-novita-ai",
    ...providerLinks["Novita AI"],
    settingsConfig: piEndpoint(
      "Novita AI",
      "https://api.novita.ai/openai",
      [
        piModel("zai/glm-5.3", { id: "zai-org/glm-5.3" }),
        piModel("zai/glm-5.3-flash", { id: "zai-org/glm-5.3-flash" }),
        piModel("moonshotai/kimi-k3.1-pro", { id: "moonshotai/kimi-k3.1-pro" }),
        piModel("deepseek/deepseek-flash", {
          id: "deepseek/deepseek-v4.1-flash",
        }),
        piModel("minimax/minimax-m3.1-flash", {
          id: "minimax/minimax-m3.1-flash",
        }),
        piModel("qwen/qwen3.8-max", { id: "qwen/qwen3.8-max" }),
        piModel("xiaomi/mimo-v2.6-pro", { id: "xiaomimimo/mimo-v2.6-pro" }),
      ],
    ),
    category: "aggregator",
    icon: "novita",
    iconColor: "#000000",
  },
  {
    name: "Nvidia",
    providerKey: "cc-switch-nvidia",
    ...providerLinks["Nvidia"],
    settingsConfig: piEndpoint(
      "Nvidia",
      "https://integrate.api.nvidia.com/v1",
      [
        piModel("moonshotai/kimi-k2.6", {
          id: "moonshotai/kimi-k2.6",
        }),
        piModel("zai/glm-5.3", { id: "z-ai/glm-5.3" }),
        piModel("zai/glm-5.3-flash", { id: "z-ai/glm-5.3-flash" }),
      ],
    ),
    category: "aggregator",
    icon: "nvidia",
    iconColor: "#000000",
  },
  {
    // Pi 运行时没有内置 Ollama provider（pi-mono models.generated.ts 搜不到），
    // 不违反「勿写内置节点」契约
    name: "Ollama Cloud",
    providerKey: "cc-switch-ollama-cloud",
    ...providerLinks["Ollama Cloud"],
    settingsConfig: {
      name: "Ollama Cloud",
      // 云端 OpenAI 兼容 base（docs.ollama.com/api/openai-compatibility，
      // 2026-10-14 核对）；窗口取 https://ollama.com/api/show
      baseUrl: "https://ollama.com/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        piModel("zai/glm-5.3", { id: "glm-5.3" }),
        piModel("zai/glm-5.3-flash", { id: "glm-5.3-flash" }),
        piModel("moonshotai/kimi-k3", { id: "kimi-k3" }),
        // 2026-10-25 起 DeepSeek 一律用 Flash（Pro 贵且效果不如 Flash），
        // id 与 Codex / Hermes 的 Ollama Cloud 预设一致
        piModel("deepseek/deepseek-flash", {
          id: "deepseek-v4.1-flash",
          contextWindow: 1_048_576,
        }),
        // 目录默认 1M，Ollama 云端只开 512K，必须覆盖
        piModel("minimax/minimax-m3", {
          id: "minimax-m3",
          contextWindow: 512_000,
        }),
      ],
    },
    category: "cloud_provider",
    icon: "ollama",
  },
  {
    // Pi 运行时没有内置本机 Ollama provider，Pi 文档自己就用 models.json 写它
    name: "Ollama",
    providerKey: "cc-switch-ollama",
    websiteUrl: "https://ollama.com",
    settingsConfig: {
      name: "Ollama",
      // Pi 文档（pi-mono packages/coding-agent/docs/models.md，2026-10-14
      // 核对）的本机写法：openai-completions + http://localhost:11434/v1。
      // 服务端不校验 Key，但 Pi 文档说要填一个占位 Key 模型才会出现在列表里，
      // 添加后手填 ollama。模型换成自己已下载的
      baseUrl: "http://localhost:11434/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        piModel("qwen/qwen3.5", { id: "qwen3.5" }),
        piModel("openai/gpt-oss-20b", { id: "gpt-oss:20b" }),
      ],
    },
    category: "local",
    icon: "ollama",
  },
  {
    // Pi 运行时没有内置 LM Studio provider（pi-mono models.generated.ts 搜不到），
    // Pi 文档自己就用 models.json 写它，不违反「勿写内置节点」契约
    name: "LM Studio",
    providerKey: "cc-switch-lmstudio",
    websiteUrl: "https://lmstudio.ai",
    settingsConfig: {
      name: "LM Studio",
      // 本机 OpenAI Chat base http://localhost:1234/v1（lmstudio.ai/docs/
      // developer/openai-compat、pi-mono packages/coding-agent/docs/models.md，
      // 2026-10-14 核对）。默认不鉴权，但 Pi 要填一个占位 Key 模型才会出现在
      // 列表里，添加后手填 lmstudio。Chat 上的 reasoning_effort 未证实，同 Groq
      // 先例不写 thinkingProfile，compat 按通用 OpenAI Completions 写；最大输出
      // 取 models.dev 的 lmstudio 条目（目录里的 65536 来自 Groq）。模型换成
      // 自己已下载的；实际窗口受 LM Studio 加载时的 context length 限制
      baseUrl: "http://localhost:1234/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        {
          ...piModel("openai/gpt-oss-20b", {
            id: "openai/gpt-oss-20b",
            maxTokens: 32_768,
          }),
          compat: { ...OPENAI_COMPLETIONS_COMPAT },
        },
      ],
    },
    category: "local",
    icon: "lmstudio",
  },
  {
    // Pi 运行时没有内置 vLLM provider（pi-mono models.generated.ts 搜不到），
    // Pi 文档把 vLLM 列为用 models.json 配置兼容端点的场景，不违反「勿写内置
    // 节点」契约
    name: "vLLM",
    providerKey: "cc-switch-vllm",
    websiteUrl: "https://vllm.ai",
    settingsConfig: {
      name: "vLLM",
      // 本机 vllm serve 的 OpenAI Chat base http://localhost:8000/v1
      //（docs.vllm.ai/en/latest/serving/online_serving/openai_compatible_server、
      // pi-mono packages/coding-agent/docs/models.md，2026-10-14 核对）。不带
      // --api-key 时不校验，但 Pi 要填一个非空占位 Key 模型才会出现在列表里，
      // 添加后手填 dummy（带了 --api-key 就填那个值）。工具调用要启动时加
      // --enable-auto-tool-choice --tool-call-parser qwen3_coder。档位映射没有
      // 逐模型证据，不写 thinkingProfile。默认模型须与 /v1/models 的 id 一致，
      // 换成自己已下载的；实际窗口受 --max-model-len 限制
      baseUrl: "http://localhost:8000/v1",
      api: "openai-completions",
      apiKey: "",
      models: [piModel("qwen/qwen3.6-27b", { id: "Qwen/Qwen3.6-27B" })],
    },
    category: "local",
    icon: "vllm",
  },
  {
    name: "Meta Model API",
    providerKey: "cc-switch-meta",
    ...providerLinks["Meta Model API"],
    settingsConfig: {
      name: "Meta Model API",
      // OpenAI Chat 端点 /v1/chat/completions（dev.meta.ai/docs/coding-agents.md，
      // 2026-10-14 核对），Bearer 鉴权。两款常开思考（none 返回 400），关闭档
      // 隐藏；xhigh/max 原样发（dev.meta.ai/docs/reasoning.md）。Chat 参数表只
      // 列到 xhigh，max 是否被 Chat 接受未实测
      baseUrl: "https://api.meta.ai/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        piModel("meta/muse-wonder-1.0", {
          id: "muse-wonder-1.0",
          thinkingProfile: "offUnsupportedXhighAndMax",
        }),
        piModel("meta/muse-spark-1.3", {
          id: "muse-spark-1.3",
          thinkingProfile: "offUnsupportedXhighAndMax",
        }),
      ],
    },
    category: "cn_official",
    icon: "meta",
  },
  {
    name: "DeepInfra",
    providerKey: "cc-switch-deepinfra",
    ...providerLinks["DeepInfra"],
    settingsConfig: {
      name: "DeepInfra",
      // 官方 Pi 接入文档（docs.deepinfra.com/integrations/pi.md，2026-10-14
      // 核对）：Pi 未内置 DeepInfra，base 为 /v1/openai Chat。DeepSeek 两款须带
      // supportsDeveloperRole: false（否则 developer 角色报 422）与
      // thinkingFormat: "deepseek"，其余模型不加。目录里没有带日期的 DeepSeek
      // key，用不带日期的条目覆盖 id；窗口取 https://api.deepinfra.com/models/<id>
      // 同日元数据，GLM-5.2 最大输出按平台 163840 覆盖
      baseUrl: "https://api.deepinfra.com/v1/openai",
      api: "openai-completions",
      apiKey: "",
      models: [
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
            name: "DeepSeek V4.1 Flash 1017",
            contextWindow: 1_048_576,
            thinkingProfile: "deepseekV4",
          }),
          compat: { supportsDeveloperRole: false, thinkingFormat: "deepseek" },
        },
        // KIMI_K3_COMPAT 是 Moonshot 官方端点的口径，DeepInfra 未证实，不抄
        piModel("moonshotai/kimi-k3", {
          id: "moonshotai/Kimi-K3",
          thinkingProfile: "kimi3",
        }),
        piModel("zai/glm-5.3", { id: "zai-org/GLM-5.3" }),
        piModel("zai/glm-5.3-flash", { id: "zai-org/GLM-5.3-Flash" }),
      ],
    },
    category: "aggregator",
    icon: "deepinfra",
  },
  {
    name: "Vercel AI Gateway",
    // vercel-ai-gateway 是 Pi 内置供应商 ID，同名节点会遮蔽内置定义，故加前缀
    providerKey: "cc-switch-vercel-ai-gateway",
    ...providerLinks["Vercel AI Gateway"],
    settingsConfig: {
      name: "Vercel AI Gateway",
      // 走 /coding-agent/v1 Chat（vercel.com/docs/ai-gateway/coding-agents/pi 与
      // vercel.com/docs/cli/ai-gateway，2026-10-14 核对）。Gemini 3.8 Flash 按
      // GET https://ai-gateway.vercel.sh/v1/models 同日元数据覆盖窗口与最大输出；
      // GPT 按 API 计费、窗口 1.05M，不用 catalog 的订阅窗口；Haiku 5.5、GPT-6.1 Sol 目录里还没有条目，暂不收
      baseUrl: "https://ai-gateway.vercel.sh/coding-agent/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        piModel("anthropic/claude-opus-5.5", {
          id: "anthropic/claude-opus-5.5",
        }),
        piModel("anthropic/claude-sonnet-5.5", {
          id: "anthropic/claude-sonnet-5.5",
        }),
        piModel("anthropic/claude-fable-5.1", {
          id: "anthropic/claude-fable-5.1",
        }),
        piModel("openai/gpt-6-astra", {
          id: "openai/gpt-6-astra",
          contextWindow: 1_050_000,
        }),
        piModel("openai/gpt-6-luna", {
          id: "openai/gpt-6-luna",
          contextWindow: 1_050_000,
        }),
        piModel("google/gemini-3.8-flash", {
          id: "google/gemini-3.8-flash",
          contextWindow: 1_000_000,
          maxTokens: 65_535,
        }),
      ],
    },
    category: "aggregator",
    icon: "vercel",
  },
  {
    name: "Nebius Token Factory",
    // models.dev 已有 nebius 供应商，加前缀以免撞上可能的内置同名 ID
    providerKey: "cc-switch-nebius-token-factory",
    ...providerLinks["Nebius Token Factory"],
    settingsConfig: {
      name: "Nebius Token Factory",
      // OpenAI Chat 端点 base 为 /v1（docs.tokenfactory.nebius.com/switch.md，
      // 2026-10-14 核对）。窗口与模态按官方公开目录
      // tokenfactory.nebius.com/api/public/models_info 同日快照覆盖；同 Novita /
      // Nvidia，聚合平台不假定厂商私有参数，不写 thinkingProfile / compat
      baseUrl: "https://api.tokenfactory.nebius.com/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        piModel("zai/glm-5.3", {
          id: "zai-org/GLM-5.3",
          contextWindow: 1_024_000,
        }),
        piModel("zai/glm-5.3-flash", {
          id: "zai-org/GLM-5.3-Flash",
          contextWindow: 1_024_000,
        }),
        piModel("moonshotai/kimi-k3", {
          id: "moonshotai/Kimi-K3",
          contextWindow: 1_024_000,
        }),
        piModel("deepseek/deepseek-flash", {
          id: "deepseek-ai/DeepSeek-V4.1-Flash",
        }),
        piModel("minimax/minimax-m3", { id: "MiniMaxAI/MiniMax-M3" }),
        piModel("minimax/minimax-m3.1-flash", {
          id: "MiniMaxAI/MiniMax-M3.1-Flash",
        }),
        piModel("moonshotai/kimi-k2.7-code", {
          id: "moonshotai/Kimi-K2.7-Code",
          input: ["text"],
        }),
      ],
    },
    category: "aggregator",
    icon: "nebius",
  },
  {
    name: "ClinePass",
    // models.dev 已有 cline-pass 供应商，加前缀以免撞上可能的内置同名 ID
    providerKey: "cc-switch-clinepass",
    ...providerLinks["ClinePass"],
    settingsConfig: {
      name: "ClinePass",
      // 官方只有 OpenAI Chat 端点（docs.cline.bot/getting-started/clinepass）。
      // 阵容取 2026-10-26 官方公开列表 api.cline.bot/api/v1/ai/cline/
      // recommended-models 的 clinePass 段；同 Novita / Nebius，聚合式套餐不
      // 假定厂商私有参数，不写 thinkingProfile / compat。窗口按 models.dev 的
      // cline-pass 供应商覆盖
      baseUrl: "https://api.cline.bot/api/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        piModel("moonshotai/kimi-k3.1-pro", { id: "cline-pass/kimi-k3.1-pro" }),
        piModel("zai/glm-5.3", {
          id: "cline-pass/glm-5.3",
          contextWindow: 1_000_000,
        }),
        piModel("zai/glm-5.3-flash", {
          id: "cline-pass/glm-5.3-flash",
          contextWindow: 1_000_000,
        }),
        piModel("moonshotai/kimi-k3", { id: "cline-pass/kimi-k3" }),
        piModel("deepseek/deepseek-v4-pro", {
          id: "cline-pass/deepseek-v4-pro",
        }),
        piModel("deepseek/deepseek-flash", {
          id: "cline-pass/deepseek-v4.1-flash",
        }),
        piModel("qwen/qwen3.8-max", {
          id: "cline-pass/qwen3.8-max",
          contextWindow: 1_000_000,
        }),
        piModel("qwen/qwen3.7-plus", { id: "cline-pass/qwen3.7-plus" }),
        piModel("minimax/minimax-m3", {
          id: "cline-pass/minimax-m3",
          contextWindow: 1_048_576,
        }),
        piModel("minimax/minimax-m3.1-flash", {
          id: "cline-pass/minimax-m3.1-flash",
        }),
        piModel("xiaomi/mimo-v2.6-pro", { id: "cline-pass/mimo-v2.6-pro" }),
        piModel("xiaomi/mimo-v2.6-flash", { id: "cline-pass/mimo-v2.6-flash" }),
      ],
    },
    category: "third_party",
    icon: "cline",
  },
  {
    name: "Mistral AI",
    // Pi 内置的 mistral provider 用同名 ID，加前缀避免遮蔽内置定义
    providerKey: "cc-switch-mistral",
    websiteUrl: "https://mistral.ai",
    // Vibe（原 Le Chat）订阅额度与 API 共用，Key 在 Code > Vibe CLI 页创建，
    // 免费 / 订阅 / 按量付费通用（同其他应用的 Mistral 预设）
    apiKeyUrl: "https://chat.mistral.ai/code/extensions",
    settingsConfig: {
      name: "Mistral AI",
      // 走 Pi 原生的 mistral-conversations 协议（Pi 1.5.0 内置 mistral provider
      // 同此写法，base 不带 /v1，由 Pi 自拼 /v1/chat/completions）。Pi 的
      // openai-completions 通道没有 Mistral 专用处理，推理时流式 content 是
      // thinking/text 分块数组，走那条路会丢正文，故不用。档位映射照 Pi 内置
      // 目录：Large 4 只收 low / medium / high，Small 4 只收 none / high。
      // 2026-11-08 用真 Key 经 Pi 1.5.0 冒烟：两模型对话、各思考档位（越界档位
      // 由 Pi 收拢到可用档）、流式 thinking、并行工具调用与多轮回传均正常
      baseUrl: "https://api.mistral.ai",
      api: "mistral-conversations",
      apiKey: "",
      models: [
        piModel("mistral/mistral-large-4", {
          id: "mistral-large-4",
          thinkingProfile: "lowMediumHighOnly",
        }),
        piModel("mistral/mistral-small-2603", {
          id: "mistral-small-2603",
          thinkingProfile: "noneOrHigh",
        }),
      ],
    },
    category: "cn_official",
    icon: "mistral",
  },
  {
    name: "Groq",
    // Pi 是否内置 groq provider 未证实，加前缀两种情况都不会遮蔽内置定义
    providerKey: "cc-switch-groq",
    ...providerLinks["Groq"],
    settingsConfig: {
      name: "Groq",
      // OpenAI Chat 端点 base 为 /openai/v1（console.groq.com/docs/openai，
      // 2026-10-14 核对），只收自助可用的 Production 模型 gpt-oss 两款。Groq
      // 是否接受 developer role / store 未证实，compat 按保守的通用 OpenAI
      // Completions 写；同 Novita / Nvidia，不写 thinkingProfile
      baseUrl: "https://api.groq.com/openai/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        {
          ...piModel("openai/gpt-oss-120b", { id: "openai/gpt-oss-120b" }),
          compat: { ...OPENAI_COMPLETIONS_COMPAT },
        },
        {
          ...piModel("openai/gpt-oss-20b", { id: "openai/gpt-oss-20b" }),
          compat: { ...OPENAI_COMPLETIONS_COMPAT },
        },
      ],
    },
    category: "aggregator",
    icon: "groq",
  },
  {
    name: "SambaNova",
    providerKey: "cc-switch-sambanova",
    ...providerLinks["SambaNova"],
    settingsConfig: {
      name: "SambaNova",
      // OpenAI Chat 端点 base 为 /v1（docs.sambanova.ai/docs/en/integrations/
      // opencode，2026-10-14 核对）。OpenAPI 的 Chat 请求没有 developer 角色与
      // store 字段，compat 按通用 OpenAI Completions 写。MiniMax-M3 在 SambaCloud
      // 上只收文字，须覆盖 catalog 的 text+image；窗口取公开 /v1/models 同日值，
      // maxTokens 同 MiniMax en 预设写 131072，不写 thinkingProfile。gpt-oss-120b
      // 的 reasoning_effort 枚举为 low/medium/high（OpenAPI 声明）
      baseUrl: "https://api.sambanova.ai/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        {
          ...piModel("minimax/minimax-m3", {
            id: "MiniMax-M3",
            input: ["text"],
            contextWindow: 1048576,
            maxTokens: 131072,
          }),
          compat: { ...OPENAI_COMPLETIONS_COMPAT },
        },
        {
          ...piModel("openai/gpt-oss-120b", {
            id: "gpt-oss-120b",
            thinkingProfile: "lowMediumHighOnly",
          }),
          compat: { ...OPENAI_COMPLETIONS_COMPAT },
        },
      ],
    },
    category: "cloud_provider",
    icon: "sambanova",
  },
  {
    name: "DigitalOcean",
    providerKey: "cc-switch-digitalocean",
    ...providerLinks["DigitalOcean"],
    settingsConfig: {
      name: "DigitalOcean",
      // OpenAI Chat 端点 base 为 /v1（docs.digitalocean.com/products/inference/
      // how-to/use-with-coding-agents，2026-10-14 核对），Bearer 鉴权，不加
      // compat（同 Novita 等聚合平台）。Pi 内置供应商里没有 DigitalOcean。
      // DeepSeek 用平台表所列 V4.1 Flash 1017（2026-10-25 起 DeepSeek 一律用 Flash（Pro 贵且效果不如 Flash）），
      // 借目录 V4.1 Flash 的能力值。Sonnet 5.5 须 Tier 3+
      // 账号，首行用所有等级可用的 GLM-5.3
      baseUrl: "https://inference.do-ai.run/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        piModel("zai/glm-5.3", { id: "glm-5.3" }),
        piModel("moonshotai/kimi-k3", { id: "kimi-k3" }),
        piModel("deepseek/deepseek-flash", {
          id: "deepseek-v4.1-flash-1017",
          name: "DeepSeek V4.1 Flash 1017",
          contextWindow: 1_048_576,
        }),
        piModel("anthropic/claude-sonnet-5.5", {
          id: "anthropic-claude-sonnet-5.5",
        }),
      ],
    },
    category: "cloud_provider",
    icon: "digitalocean",
  },
  {
    name: "Hugging Face",
    // Pi 运行时内置了 huggingface，用 cc-switch- 前缀避免同名遮蔽内置定义
    providerKey: "cc-switch-hugging-face",
    ...providerLinks["Hugging Face"],
    settingsConfig: {
      name: "Hugging Face",
      // OpenAI Chat 端点 base 为 https://router.huggingface.co/v1
      //（huggingface.co/docs/inference-providers/integrations/pi，2026-10-14
      // 核对），Bearer 鉴权，不加 compat（同 Novita 等聚合平台）。上游钉
      // :baseten（同 Claude Code 预设）；公开 /v1/models 对 Baseten 的同日声明
      // 窗口均为 1048576，目录里记为 1000000，故覆盖。DeepSeek 2026-10-25 起
      // 只留 V4.1 Flash 1017（Pro 贵且效果不如 Flash）
      baseUrl: "https://router.huggingface.co/v1",
      api: "openai-completions",
      apiKey: "",
      models: [
        piModel("zai/glm-5.3", { id: "zai-org/GLM-5.3:baseten" }),
        piModel("zai/glm-5.3-flash", { id: "zai-org/GLM-5.3-Flash:baseten" }),
        piModel("moonshotai/kimi-k3", { id: "moonshotai/Kimi-K3:baseten" }),
        piModel("deepseek/deepseek-flash", {
          id: "deepseek-ai/DeepSeek-V4.1-Flash-1017:baseten",
          name: "DeepSeek V4.1 Flash 1017",
          contextWindow: 1_048_576,
          maxTokens: 262_144,
        }),
      ],
    },
    category: "aggregator",
    icon: "huggingface",
  },
  {
    name: "Microsoft Foundry",
    providerKey: "cc-switch-microsoft-foundry",
    websiteUrl: "https://azure.microsoft.com/en-us/products/ai-foundry",
    apiKeyUrl: "https://ai.azure.com/",
    settingsConfig: {
      name: "Microsoft Foundry",
      // 同 Claude Code 预设：Anthropic 端点 base 为 https://<资源名>.services.ai.azure.com/
      // anthropic、不带 /v1，API Key 发 x-api-key（learn.microsoft.com/en-us/azure/
      // foundry/foundry-models/how-to/use-foundry-models-claude，2026-10-14 核对）；
      // pi-ai 对普通 Key 走 Anthropic SDK 的 apiKey，发的正是 x-api-key。Pi 内置的
      // azure-openai-responses 只管 GPT，Claude 须自定义节点。资源名用字面占位符；
      // 模型 ID 填默认部署名，自定义了须同步改。Haiku 5.5 为 1M / 128K、支持思考
      //（learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/
      // claude-models 同日），目录里原先没有，已补
      baseUrl: "https://YOUR_RESOURCE_NAME.services.ai.azure.com/anthropic",
      api: "anthropic-messages",
      apiKey: "",
      models: claude55Models(),
    },
    category: "cloud_provider",
    icon: "azure",
    iconColor: "#0078D4",
  },
  {
    name: "PIPELLM",
    providerKey: "cc-switch-pipellm",
    ...providerLinks["PIPELLM"],
    settingsConfig: piEndpoint(
      "PIPELLM",
      "https://cc-api.pipellm.ai",
      claude55Models(),
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "pipellm",
  },
  {
    name: "AICodeWith",
    providerKey: "cc-switch-aicode-with",
    ...providerLinks["AICodeWith"],
    settingsConfig: piEndpoint(
      "AICodeWith",
      "https://api.aicodewith.ai/v1",
      gpt6Models(),
      "openai-responses",
    ),
    category: "aggregator",
    icon: "aicodewith",
    iconColor: "#3A3B40",
  },
  {
    name: "E-FlowCode",
    providerKey: "cc-switch-e-flow-code",
    ...providerLinks["E-FlowCode"],
    settingsConfig: piEndpoint(
      "E-FlowCode",
      "https://e-flowcode.cc/v1",
      gpt6Models(),
      "openai-responses",
    ),
    category: "third_party",
    icon: "eflowcode",
    iconColor: "#000000",
  },
  {
    name: "AWS Bedrock",
    providerKey: "cc-switch-aws-bedrock",
    websiteUrl: "https://aws.amazon.com/bedrock/",
    settingsConfig: piEndpoint(
      "AWS Bedrock",
      "https://bedrock-runtime.us-east-1.amazonaws.com",
      [
        piModel("anthropic/claude-opus-5", {
          id: "global.anthropic.claude-opus-5",
          thinkingProfile: "xhighAndMax",
        }),
        piModel("anthropic/claude-sonnet-5", {
          id: "global.anthropic.claude-sonnet-5",
          thinkingProfile: "xhighAndMax",
        }),
        piModel("anthropic/claude-haiku-4.5-20251001", {
          id: "global.anthropic.claude-haiku-4-5-20251001-v1:0",
        }),
        piModel("amazon/nova-pro", {
          id: "us.amazon.nova-pro-v1:0",
        }),
        piModel("meta/llama-4-maverick", {
          id: "us.meta.llama4-maverick-17b-instruct-v1:0",
        }),
        piModel("deepseek/deepseek-r1", {
          id: "us.deepseek.r1-v1:0",
        }),
      ],
      "bedrock-converse-stream",
    ),
    category: "cloud_provider",
    icon: "aws",
    iconColor: "#FF9900",
  },
  // ===== 腾讯云 Token Plan（订阅套餐，产品线 1823/1300）=====
  // 与 claude/codex/opencode/hermes/openclaw 六 app 的腾讯预设同源：
  // 个人版国内走 api.lkeap.cloud.tencent.com/plan，其余走 tencentmaas.com/plan
  // 域族；两站 Key 不互通，双地域候选（国内→新加坡、国际→广州）仅在企业
  // 套餐存在。Pi 预设只携带默认地域 baseUrl（PiProviderPreset 无
  // endpointCandidates 字段），需要第二地域的用户在 UI 中手动改 baseUrl。
  {
    name: "Tencent Token Plan",
    family: "tencent",
    planKey: "tokenPlan",
    regionKey: "cn",
    providerKey: "cc-switch-tencent-token-plan",
    ...providerLinks["Tencent Token Plan"],
    settingsConfig: piEndpoint(
      "Tencent Token Plan",
      "https://api.lkeap.cloud.tencent.com/plan/v3",
      [
        piModel("tencent/tokenplan-auto", { id: "tc-code-latest" }),
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash-202605",
            name: "DeepSeek V4 Flash Official",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        piModel("minimax/minimax-m2.7", { id: "minimax-m2.7" }),
        piModel("zai/glm-5", { id: "glm-5" }),
        piModel("zai/glm-5.1", { id: "glm-5.1" }),
        piModel("zai/glm-5.2", { id: "glm-5.2" }),
        piModel("tencent/hy3", { id: "hy3" }),
        piModel("tencent/hy3-preview", { id: "hy3-preview" }),
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#00A4FF",
  },
  {
    name: "Tencent Token Plan (Intl)",
    family: "tencent",
    planKey: "tokenPlan",
    regionKey: "intl",
    providerKey: "cc-switch-tencent-token-plan-intl",
    ...providerLinks["Tencent Token Plan (Intl)"],
    settingsConfig: piEndpoint(
      "Tencent Token Plan (Intl)",
      "https://tokenhub-intl.tencentcloudmaas.com/plan/v3",
      [
        piModel("tencent/tokenplan-auto", { id: "auto" }),
        piModel("zai/glm-5.2", { id: "glm-5.2" }),
        piModel("moonshotai/kimi-k2.6", { id: "kimi-k2.6" }),
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash-202605",
            name: "DeepSeek V4 Flash Official",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        piModel("minimax/minimax-m3", { id: "minimax-m3" }),
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#00A4FF",
  },
  {
    name: "Tencent Token Plan Enterprise Pro",
    family: "tencent",
    planKey: "enterprisePro",
    regionKey: "cn",
    providerKey: "cc-switch-tencent-token-plan-enterprise-pro",
    ...providerLinks["Tencent Token Plan Enterprise Pro"],
    settingsConfig: piEndpoint(
      "Tencent Token Plan Enterprise Pro",
      "https://tokenhub.tencentmaas.com/plan/v3",
      [
        piModel("tencent/tokenplan-auto", { id: "auto" }),
        piModel("zai/glm-5.3", { id: "glm-5.3" }),
        piModel("zai/glm-5.2", { id: "glm-5.2" }),
        piModel("zai/glm-5", { id: "glm-5" }),
        piModel("zai/glm-5.1", { id: "glm-5.1" }),
        piModel("zai/glm-5-turbo", { id: "glm-5-turbo" }),
        piModel("moonshotai/kimi-k2.7-code", {
          id: "kimi-k2.7-code",
          thinkingProfile: "offUnsupported",
        }),
        piModel("moonshotai/kimi-k2.7-code-highspeed", {
          id: "kimi-k2.7-code-highspeed",
          thinkingProfile: "offUnsupported",
        }),
        piModel("moonshotai/kimi-k2.6", { id: "kimi-k2.6" }),
        piModel("minimax/minimax-m3", { id: "minimax-m3" }),
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash-0731",
            name: "DeepSeek V4 Flash 0731 GA",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash-202605",
            name: "DeepSeek V4 Flash Official",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#00A4FF",
  },
  {
    name: "Tencent Token Plan Enterprise Pro (Intl)",
    family: "tencent",
    planKey: "enterprisePro",
    regionKey: "intl",
    providerKey: "cc-switch-tencent-token-plan-enterprise-pro-intl",
    ...providerLinks["Tencent Token Plan Enterprise Pro (Intl)"],
    settingsConfig: piEndpoint(
      "Tencent Token Plan Enterprise Pro (Intl)",
      "https://tokenhub-intl.tencentcloudmaas.com/plan/v3",
      [
        piModel("tencent/tokenplan-auto", { id: "auto" }),
        piModel("zai/glm-5.3", { id: "glm-5.3" }),
        piModel("zai/glm-5.2", { id: "glm-5.2" }),
        piModel("minimax/minimax-m3", { id: "minimax-m3" }),
        piModel("moonshotai/kimi-k2.7-code", {
          id: "kimi-k2.7-code",
          thinkingProfile: "offUnsupported",
        }),
        piModel("moonshotai/kimi-k2.7-code-highspeed", {
          id: "kimi-k2.7-code-highspeed",
          thinkingProfile: "offUnsupported",
        }),
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash-0731",
            name: "DeepSeek V4 Flash 0731 GA",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash-202605",
            name: "DeepSeek V4 Flash Official",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#00A4FF",
  },
  {
    name: "Tencent Token Plan Enterprise Lite",
    family: "tencent",
    planKey: "enterpriseLite",
    regionKey: "cn",
    providerKey: "cc-switch-tencent-token-plan-enterprise-lite",
    ...providerLinks["Tencent Token Plan Enterprise Pro"],
    settingsConfig: piEndpoint(
      "Tencent Token Plan Enterprise Lite",
      "https://tokenhub.tencentmaas.com/plan/v3",
      [piModel("tencent/tokenplan-auto", { id: "auto" })],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#00A4FF",
  },
  {
    name: "Tencent Token Plan Enterprise Lite (Intl)",
    family: "tencent",
    planKey: "enterpriseLite",
    regionKey: "intl",
    providerKey: "cc-switch-tencent-token-plan-enterprise-lite-intl",
    ...providerLinks["Tencent Token Plan Enterprise Pro (Intl)"],
    settingsConfig: piEndpoint(
      "Tencent Token Plan Enterprise Lite (Intl)",
      "https://tokenhub-intl.tencentcloudmaas.com/plan/v3",
      [piModel("tencent/tokenplan-auto", { id: "auto" })],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#00A4FF",
  },
  // ===== 腾讯云 TokenHub（按量付费 API 市场，产品线 1823/1300，/v1 端点）=====
  // 与 Token Plan 订阅线（/plan 端点）是两条独立产品线：Key 不互通、端点不同。
  // 模型清单取自官方「语言模型」列表（国内 130051 / 国际 78934），只收录支持
  // Function Calling 的通用语言模型；翻译（hy-mt2）、角色扮演（hy-role）等
  // 专用模型不收录（无法用于编码 agent）。
  {
    name: "Tencent TokenHub",
    family: "tencent",
    planKey: "payg",
    regionKey: "cn",
    providerKey: "cc-switch-tencent-tokenhub",
    websiteUrl: "https://cloud.tencent.com/product/tokenhub",
    apiKeyUrl: "https://console.cloud.tencent.com/tokenhub/apikey",
    settingsConfig: piEndpoint(
      "Tencent TokenHub",
      "https://tokenhub.tencentmaas.com/v1",
      [
        piModel("tencent/hy4-preview", { id: "hy4-preview" }),
        piModel("tencent/hy3", { id: "hy3" }),
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash-202605",
            name: "DeepSeek V4 Flash Official",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        {
          ...piModel("deepseek/deepseek-v4-flash-vision-exp", {
            id: "deepseek/deepseek-v4-flash-vision-exp",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash-0731",
            name: "DeepSeek V4 Flash 0731 GA",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        piModel("zai/glm-5.3-flash", { id: "glm-5.3-flash" }),
        piModel("zai/glm-5.3", { id: "glm-5.3" }),
        piModel("zai/glm-5.2", { id: "glm-5.2" }),
        piModel("zai/glm-5.1", { id: "glm-5.1" }),
        piModel("zai/glm-5v-turbo", { id: "glm-5v-turbo" }),
        piModel("zai/glm-5-turbo", { id: "glm-5-turbo" }),
        piModel("zai/glm-5", { id: "glm-5" }),
        piModel("moonshotai/kimi-k2.7-code-highspeed", {
          id: "kimi-k2.7-code-highspeed",
          thinkingProfile: "offUnsupported",
        }),
        piModel("moonshotai/kimi-k3", { id: "kimi-k3" }),
        piModel("moonshotai/kimi-k2.7-code", {
          id: "kimi-k2.7-code",
          thinkingProfile: "offUnsupported",
        }),
        piModel("moonshotai/kimi-k2.6", { id: "kimi-k2.6" }),
        piModel("moonshotai/kimi-k2.5", { id: "kimi-k2.5" }),
        piModel("minimax/minimax-m3", { id: "minimax-m3" }),
        piModel("minimax/minimax-m2.7", { id: "minimax-m2.7" }),
        piModel("xiaomi/mimo-v2.5-pro", { id: "mimo-v2.5-pro" }),
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#00A4FF",
  },
  {
    name: "Tencent TokenHub (Intl)",
    family: "tencent",
    planKey: "payg",
    regionKey: "intl",
    providerKey: "cc-switch-tencent-tokenhub-intl",
    websiteUrl: "https://www.tencentcloud.com/products/tokenhub",
    apiKeyUrl: "https://console.tencentcloud.com/tokenhub/apikey",
    settingsConfig: piEndpoint(
      "Tencent TokenHub (Intl)",
      "https://tokenhub-intl.tencentcloudmaas.com/v1",
      [
        piModel("tencent/hy4-preview", { id: "hy4-preview" }),
        piModel("tencent/hy3", { id: "hy3" }),
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash-202605",
            name: "DeepSeek V4 Flash Official",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        {
          ...piModel("deepseek/deepseek-v4-flash-vision-exp", {
            id: "deepseek/deepseek-v4-flash-vision-exp",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash-0731",
            name: "DeepSeek V4 Flash 0731 GA",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        {
          ...piModel("deepseek/deepseek-v4-flash", {
            id: "deepseek-v4-flash",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        {
          ...piModel("deepseek/deepseek-v3.2", {
            id: "deepseek-v3.2",
            thinkingProfile: "deepseekV4",
          }),
          compat: { ...TENCENT_DEEPSEEK_THINKING_COMPAT },
        },
        piModel("zai/glm-5.3", { id: "glm-5.3" }),
        piModel("zai/glm-5.3-flash", { id: "glm-5.3-flash" }),
        piModel("zai/glm-5.2", { id: "glm-5.2" }),
        piModel("zai/glm-5", { id: "glm-5" }),
        piModel("zai/glm-5-turbo", { id: "glm-5-turbo" }),
        piModel("zai/glm-5v-turbo", { id: "glm-5v-turbo" }),
        piModel("zai/glm-5.1", { id: "glm-5.1" }),
        piModel("moonshotai/kimi-k3", { id: "kimi-k3" }),
        piModel("moonshotai/kimi-k2.7-code-highspeed", {
          id: "kimi-k2.7-code-highspeed",
          thinkingProfile: "offUnsupported",
        }),
        piModel("moonshotai/kimi-k2.7-code", {
          id: "kimi-k2.7-code",
          thinkingProfile: "offUnsupported",
        }),
        piModel("moonshotai/kimi-k2.6", { id: "kimi-k2.6" }),
        piModel("moonshotai/kimi-k2.5", { id: "kimi-k2.5" }),
        piModel("minimax/minimax-m3", { id: "minimax-m3" }),
        piModel("minimax/minimax-m2.7", { id: "minimax-m2.7" }),
        piModel("xiaomi/mimo-v2.5-pro", { id: "mimo-v2.5-pro" }),
      ],
    ),
    category: "cn_official",
    icon: "tencent",
    iconColor: "#00A4FF",
  },
  {
    name: "Tu-zi",
    nameKey: "providerForm.presets.tuzi",
    providerKey: "cc-switch-tuzi",
    ...providerLinks["Tu-zi"],
    settingsConfig: piEndpoint(
      "Tu-zi",
      "https://api.tu-zi.com",
      runApiModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "tuzi",
  },
  {
    name: "模力方舟",
    providerKey: "cc-switch-moark",
    ...providerLinks["模力方舟"],
    settingsConfig: {
      name: "模力方舟",
      baseUrl: "https://api.moark.com/v1",
      api: "openai-completions",
      apiKey: "",
      // 聚合网关，上游思考档位语义未逐一核对，交给 Pi 原生默认行为（{}）
      models: [
        piModel("deepseek/deepseek-flash", {
          id: "deepseek-v4.1-flash",
        }),
        piModel("zai/glm-5.3", { id: "GLM-5.3" }),
        piModel("zai/glm-5.3-flash", { id: "GLM-5.3-Flash" }),
        piModel("moonshotai/kimi-k3.1-pro", { id: "kimi-k3.1-pro" }),
        piModel("qwen/qwen3.8-max", { id: "qwen3.8-max" }),
        piModel("qwen/qwen3.8-flash", { id: "qwen3.8-flash" }),
        piModel("minimax/minimax-m3", { id: "MiniMax-M3" }),
        piModel("stepfun/step-3.7-flash", { id: "Step-3.7-Flash" }),
      ],
    },
    category: "aggregator",
    icon: "moark",
  },
  {
    name: "SoruxGPT",
    providerKey: "cc-switch-sorux-gpt",
    ...providerLinks["SoruxGPT"],
    settingsConfig: piEndpoint(
      "SoruxGPT",
      "https://ai.soruxgpt.com",
      openModelModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "soruxgpt",
  },
  {
    name: "IKunCode",
    providerKey: "cc-switch-ikun-code",
    ...providerLinks["IKunCode"],
    settingsConfig: piEndpoint(
      "IKunCode",
      "https://api.ikuncode.ai",
      openModelModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "ikuncode",
  },
  {
    name: "RunToken",
    providerKey: "cc-switch-run-token",
    ...providerLinks["RunToken"],
    settingsConfig: piEndpoint(
      "RunToken",
      "https://www.runtoken.ai",
      openModelModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "runtoken",
  },
  {
    name: "BotCF",
    providerKey: "cc-switch-bot-cf",
    ...providerLinks["BotCF"],
    settingsConfig: piEndpoint(
      "BotCF",
      "https://botcf.com",
      openModelModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "botcf",
  },
  {
    name: "YYLX",
    nameKey: "providerForm.presets.yylx",
    providerKey: "cc-switch-yylx",
    ...providerLinks["YYLX"],
    settingsConfig: piEndpoint(
      "YYLX",
      "https://app.yylx.io",
      openModelModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "yylx",
  },
  {
    name: "TokenFlux",
    providerKey: "cc-switch-token-flux",
    ...providerLinks["TokenFlux"],
    settingsConfig: piEndpoint(
      "TokenFlux",
      "https://tokenflux.com",
      openModelModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "tokenflux",
  },
  {
    name: "NekoCode",
    providerKey: "cc-switch-neko-code",
    ...providerLinks["NekoCode"],
    settingsConfig: {
      name: "NekoCode",
      baseUrl: "https://nekoapi.ai",
      api: "anthropic-messages",
      apiKey: "",
      headers: {
        "User-Agent": "claude-cli/2.1.161 (external, cli)",
      },
      models: [
        piModel("anthropic/claude-opus-5.5", { id: "claude-opus-5-5" }),
        piModel("anthropic/claude-sonnet-5.5", { id: "claude-sonnet-5-5" }),
        piModel("anthropic/claude-haiku-5.5", {
          id: "claude-haiku-5-5",
        }),
      ],
    },
    category: "aggregator",
    icon: "nekocode",
  },
  {
    name: "AIComing",
    providerKey: "cc-switch-aicoming",
    ...providerLinks["AIComing"],
    settingsConfig: piEndpoint(
      "AIComing",
      "https://api.aicoming.top",
      openModelModels(),
      "anthropic-messages",
    ),
    category: "aggregator",
    icon: "aicoming",
  },
];

function materializeVerifiedThinkingProfiles(
  preset: PiProviderPreset,
): PiProviderPreset {
  return {
    ...preset,
    settingsConfig: {
      ...preset.settingsConfig,
      models: preset.settingsConfig.models.map((model) => {
        const reference = getPiModelCatalogReference(model);
        if (!reference) return model;
        const resolved = reference.presetThinkingProfileId
          ? getPiThinkingProfile(reference.presetThinkingProfileId)
          : resolvePiThinkingProfile({
              catalogKey: reference.catalogKey,
              api: preset.settingsConfig.api,
            });
        return {
          ...model,
          ...(model.reasoning ? { thinkingLevelMap: resolved?.map ?? {} } : {}),
          ...(resolved?.modelCompat
            ? {
                compat: {
                  ...model.compat,
                  ...resolved.modelCompat,
                },
              }
            : {}),
        };
      }),
    },
  };
}

export const piProviderPresets = piProviderPresetDefinitions.map(
  materializeVerifiedThinkingProfiles,
);
