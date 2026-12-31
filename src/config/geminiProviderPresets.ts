import { namedProvider, providerLinks, partner } from "./providerLinks";
import type { ProviderCategory } from "@/types";
import type { PresetFamilyFields } from "./presetFamilies";

/**
 * Gemini 预设供应商的视觉主题配置
 */
export interface GeminiPresetTheme {
  /** 图标类型：'gemini' | 'generic' */
  icon?: "gemini" | "generic";
  /** 背景色（选中状态），支持 hex 颜色 */
  backgroundColor?: string;
  /** 文字色（选中状态），支持 hex 颜色 */
  textColor?: string;
}

export interface GeminiProviderPreset extends PresetFamilyFields {
  name: string;
  nameKey?: string; // i18n key for localized display name
  websiteUrl: string;
  apiKeyUrl?: string;
  settingsConfig: object;
  baseURL?: string;
  model?: string;
  description?: string;
  category?: ProviderCategory;
  isPartner?: boolean;
  primePartner?: boolean; // 旧版的置顶合作伙伴标记；v7 起界面不再读取，新预设不写
  partnerPromotionKey?: string;
  endpointCandidates?: string[];
  theme?: GeminiPresetTheme;
  // 图标配置
  icon?: string; // 图标名称
  iconColor?: string; // 图标颜色
}

function geminiEndpoint(baseURL: string, model: string, includeApiKey = false) {
  const env = includeApiKey
    ? { GOOGLE_GEMINI_BASE_URL: baseURL, GEMINI_API_KEY: "", GEMINI_MODEL: model }
    : { GOOGLE_GEMINI_BASE_URL: baseURL, GEMINI_MODEL: model };
  return { settingsConfig: { env }, baseURL, model };
}

export const geminiProviderPresets: GeminiProviderPreset[] = [
  {
    name: "Google Official",
    websiteUrl: "https://ai.google.dev/",
    apiKeyUrl: "https://aistudio.google.com/apikey",
    settingsConfig: {
      env: {},
    },
    description: "Google 官方 Gemini API (OAuth)",
    category: "official",
    partnerPromotionKey: "google-official",
    theme: {
      icon: "gemini",
      backgroundColor: "#4285F4",
      textColor: "#FFFFFF",
    },
    icon: "gemini",
    iconColor: "#4285F4",
  },
  // ===== 赞助商预设：文件顺序与 README 赞助商表对齐（仅维护约定；应用内一律按显示名排序，不置顶）=====
  {
    ...namedProvider("PackyCode"),
    ...geminiEndpoint("https://www.packyapi.ai", "gemini-3.8-flash"),
    description: "PackyCode",
    category: "third_party",
    isPartner: true,
    partnerPromotionKey: "packycode",
    endpointCandidates: [
      "https://www.packyapi.ai",
      "https://cf.api.fan",
      "https://slb-v1.api.fan",
      "https://www.packyapi.com",
    ],
    icon: "packycode",
  },
  {
    ...namedProvider("APINebula"),
    ...geminiEndpoint("https://apinebula.ai", "gemini-3.8-flash", true),
    description: "APINebula",
    category: "third_party",
    isPartner: true,
    partnerPromotionKey: "apinebula",
    endpointCandidates: ["https://apinebula.ai"],
    icon: "apinebula",
  },
  {
    ...namedProvider("AICodeMirror"),
    ...geminiEndpoint("https://api.aicodemirror.ai/api/gemini", "gemini-3.8-flash"),
    description: "AICodeMirror",
    category: "third_party",
    isPartner: true,
    partnerPromotionKey: "aicodemirror",
    endpointCandidates: ["https://api.aicodemirror.ai/api/gemini"],
    icon: "aicodemirror",
    iconColor: "#000000",
  },
  {
    name: "PatewayAI",
    websiteUrl: "https://pateway.ai",
    apiKeyUrl: "https://pateway.ai/?ch=etzpm8&aff=WB6M6F67#/",
    // /v1beta 用假 Key 探测为 401、乱写路径 404（2026-10-31）；模型列表要登录才能看，模型 ID 按官方最新填写，未用真 Key 验证
    ...geminiEndpoint("https://api.pateway.ai", "gemini-3.8-flash", true),
    description: "PatewayAI",
    category: "aggregator",
    ...partner("patewayai", "pateway"),
  },
  {
    ...namedProvider("hao.ai"),
    // Gemini 原生接口在 /gemini 前缀下（2026-10-31 假 Key 探测：/gemini/v1beta 401、
    // 乱写路径 404）。目录里的 ID 带 provider/ 前缀，原生路由用不带前缀的 ID，未用真 Key 验证
    ...geminiEndpoint("https://api.hao.ai/gemini", "gemini-3.8-flash", true),
    description: "hao.ai",
    category: "aggregator",
    ...partner("haoai"),
  },
  {
    ...namedProvider("StringAI"),
    // 原生 /v1beta 回 Google 格式的 401（2026-11-23）；可用的 Gemini 型号随
    // Key 所属分组而定，未用真 Key 验证
    ...geminiEndpoint("https://www.string.ink", "gemini-3.8-flash", true),
    description: "StringAI",
    category: "aggregator",
    ...partner("stringai"),
  },
  {
    ...namedProvider("FennoAI"),
    // /v1beta 回 Google 格式的 401（2026-10-31）；当天定价接口里最新的 Flash 是
    // gemini-3-flash-preview，没有 3.8，未用真 Key 验证
    ...geminiEndpoint("https://api.fenno.ai", "gemini-3-flash-preview", true),
    description: "FennoAI",
    category: "aggregator",
    ...partner("fenno"),
  },
  {
    ...namedProvider("RunAPI"),
    // runapi.host/api/pricing（2026-10-31）：Gemini 模型带 gemini 端点类型，原生 /v1beta 在站点根
    ...geminiEndpoint("https://runapi.host", "gemini-3.8-flash", true),
    description: "RunAPI",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "runapi",
    endpointCandidates: ["https://runapi.host", "https://runapi.co"],
    icon: "runapi",
  },
  {
    ...namedProvider("OpenModel"),
    ...geminiEndpoint("https://api.openmodel.ai", "gemini-4-argon"),
    description: "OpenModel",
    category: "aggregator",
    ...partner("openmodel"),
  },
  {
    ...namedProvider("GrooRoute Pro"),
    // grooroute.pro/api/pricing（2026-10-31）：gemini-3.8-flash / gemini-4-argon 带 gemini 端点类型
    ...geminiEndpoint("https://grooroute.pro", "gemini-3.8-flash", true),
    description: "GrooRoute Pro",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "grooroute",
    endpointCandidates: ["https://grooroute.pro", "https://grooroute.xyz"],
    icon: "grooroute",
  },
  {
    ...namedProvider("BuyToken"),
    // 官网定价页列出 gemini-3.8-flash / gemini-4-argon；/v1beta 用假 Key 探测为 401、乱写路径 404
    // （2026-10-31）。Key 按分组发，要用 Gemini 分组的 Key
    ...geminiEndpoint("https://api.buytoken.work", "gemini-3.8-flash", true),
    description: "BuyToken",
    category: "aggregator",
    ...partner("buytoken"),
  },
  {
    name: "Shengsuanyun",
    nameKey: "providerForm.presets.shengsuanyun",
    ...providerLinks["Shengsuanyun"],
    ...geminiEndpoint(
      "https://router.shengsuanyun.com/api",
      "google/gemini-3.8-flash",
    ),
    description: "Shengsuanyun",
    category: "aggregator",
    ...partner("shengsuanyun"),
  },
  {
    ...namedProvider("SudoCode.chat"),
    // /v1beta 用假 Key 探测为 401、乱写路径 404（2026-10-31）；模型列表要登录才能看，模型 ID 按官方最新填写，未用真 Key 验证
    ...geminiEndpoint("https://api.sudocode.chat", "gemini-3.8-flash", true),
    description: "SudoCode.chat",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "sudocode",
    endpointCandidates: [
      "https://api.sudocode.chat",
      "https://api.sudorelay.com",
    ],
    icon: "sudocode",
  },
  {
    ...namedProvider("SudoCode.us"),
    ...geminiEndpoint("https://sudocode.us", "gemini-3.8-flash", true),
    description: "SudoCode.us",
    category: "third_party",
    isPartner: true,
    endpointCandidates: ["https://sudocode.us", "https://sudocode.run"],
    icon: "sudocode-us",
  },
  {
    ...namedProvider("AIGoCode"),
    ...geminiEndpoint("https://api.aigocode.dev", "gemini-3.8-flash"),
    description: "AIGoCode",
    category: "third_party",
    isPartner: true,
    partnerPromotionKey: "aigocode",
    endpointCandidates: [
      "https://api.aigocode.dev",
      "https://api.aigocode.app",
    ],
    icon: "aigocode",
    iconColor: "#5B7FFF",
  },
  {
    name: "Qiniu",
    nameKey: "providerForm.presets.qiniu",
    ...providerLinks["Qiniu"],
    ...geminiEndpoint("https://api.qnaigc.com/bypass/vertex", "gemini-3.8-flash"),
    description: "Qiniu",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "qiniu",
    endpointCandidates: [
      "https://api.qnaigc.com/bypass/vertex",
      "https://api.modelink.ai/bypass/vertex",
    ],
    icon: "qiniu",
  },
  {
    ...namedProvider("AICoding"),
    ...geminiEndpoint("https://api.aicoding.inc", "gemini-3.8-flash"),
    description: "AICoding",
    category: "third_party",
    isPartner: true,
    partnerPromotionKey: "aicoding",
    endpointCandidates: ["https://api.aicoding.inc"],
    icon: "aicoding",
    iconColor: "#000000",
  },
  {
    ...namedProvider("SubRouter"),
    ...geminiEndpoint("https://subrouter.ai/v1beta", "gemini-3.8-flash"),
    description: "SubRouter",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "subrouter",
    endpointCandidates: ["https://subrouter.ai/v1beta"],
    icon: "subrouter",
  },
  {
    ...namedProvider("OspreyAI"),
    // open.ospreyai.cn/api/pricing（2026-10-31）：只有 gemini-4-argon 带 gemini 端点类型，
    // gemini-3.5-flash / 3.1-pro-preview 只标 openai，走不了原生 /v1beta
    ...geminiEndpoint("https://open.ospreyai.cn", "gemini-4-argon", true),
    description: "OspreyAI",
    category: "aggregator",
    ...partner("ospreyai"),
  },
  {
    ...namedProvider("88API"),
    ...geminiEndpoint("https://api.88api.ai", "gemini-3.8-flash", true),
    description: "88API",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "88api",
    endpointCandidates: ["https://api.88api.ai", "https://88api.ai"],
    icon: "88api",
  },
  {
    ...namedProvider("APIKEY.FUN"),
    ...geminiEndpoint("https://api.apikey.fan", "gemini-3.8-flash", true),
    description: "APIKEY.FUN",
    category: "third_party",
    isPartner: true,
    partnerPromotionKey: "apikeyfun",
    endpointCandidates: [
      "https://api.apikey.fan",
      "https://api.apikey.fun",
      "https://slb.apikey.fun",
    ],
    icon: "apikeyfun",
  },
  {
    ...namedProvider("9527CODE"),
    ...geminiEndpoint("https://9527.codes", "gemini-3.8-flash", true),
    description: "9527CODE",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "9527code",
    endpointCandidates: [
      "https://9527.codes",
      "https://api.9527.codes",
      "https://cdn.9527.codes",
    ],
    icon: "9527code",
  },
  {
    ...namedProvider("TeamoRouter"),
    // 接入文档 teamorouter.com/zh/docs/install-gemini-cli（2026-10-31）：Key 以 Bearer 发送
    settingsConfig: {
      env: {
        GOOGLE_GEMINI_BASE_URL: "https://api.teamorouter.com",
        GEMINI_API_KEY: "",
        GEMINI_API_KEY_AUTH_MECHANISM: "bearer",
        GEMINI_MODEL: "gemini-3.8-flash",
      },
    },
    baseURL: "https://api.teamorouter.com",
    model: "gemini-3.8-flash",
    description: "TeamoRouter",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "teamorouter",
    endpointCandidates: ["https://api.teamorouter.com"],
    icon: "teamorouter",
  },
  {
    ...namedProvider("Code0"),
    ...geminiEndpoint("https://code0.ai", "gemini-3.8-flash"),
    description: "Code0",
    category: "aggregator",
    icon: "code0",
  },
  {
    ...namedProvider("A6API"),
    ...geminiEndpoint("https://api.a6api.vip", "gemini-3.8-flash"),
    description: "A6API",
    category: "aggregator",
    ...partner("a6api"),
  },
  {
    name: "Compshare",
    nameKey: "providerForm.presets.ucloud",
    ...providerLinks["Compshare"],
    // api.modelverse.cn/v1beta/models（2026-10-31）公开列出 gemini-3.8-flash 等原生模型；
    // 编程套餐地址 cp.compshare.cn 没有 /v1beta，所以只收按量版
    ...geminiEndpoint("https://api.modelverse.cn", "gemini-3.8-flash", true),
    description: "Compshare",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "ucloud",
    endpointCandidates: ["https://api.modelverse.cn"],
    icon: "ucloud",
    iconColor: "#000000",
  },
  {
    ...namedProvider("CCSub"),
    // www.ccsub.net/v1/models（2026-10-31）：Gemini 最新只有 gemini-3.5-flash；/v1beta 回 Google 格式的 401
    ...geminiEndpoint("https://www.ccsub.net", "gemini-3.5-flash", true),
    description: "CCSub",
    category: "aggregator",
    isPartner: true,
    icon: "ccsub",
  },
  {
    ...namedProvider("SSSAiCode"),
    ...geminiEndpoint("https://node-hk.sssaicodeapi.com/api", "gemini-3.8-flash"),
    description: "SSSAiCode",
    category: "third_party",
    isPartner: true,
    partnerPromotionKey: "sssaicode",
    endpointCandidates: [
      "https://node-hk.sssaicodeapi.com/api",
      "https://node-hk.sssaiapi.com/api",
      "https://node-cf.sssaicodeapi.com/api",
    ],
    icon: "sssaicode",
    iconColor: "#000000",
  },
  {
    ...namedProvider("SoleAPI"),
    ...geminiEndpoint("https://soleapi.com", "gemini-3.8-flash", true),
    description: "SoleAPI",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "soleapi",
    endpointCandidates: ["https://soleapi.com"],
    icon: "soleapi",
  },
  {
    ...namedProvider("Micu"),
    // /v1beta 用假 Key 探测为 401、乱写路径 404（2026-10-31）；模型列表要登录才能看，模型 ID 按官方最新填写，未用真 Key 验证
    ...geminiEndpoint("https://www.micuapi.ai", "gemini-3.8-flash", true),
    description: "Micu",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "micu",
    endpointCandidates: ["https://www.micuapi.ai"],
    icon: "micu",
    iconColor: "#000000",
  },
  {
    ...namedProvider("Cubence"),
    ...geminiEndpoint("https://api.cubence.com", "gemini-3.8-flash"),
    description: "Cubence",
    category: "third_party",
    isPartner: true,
    partnerPromotionKey: "cubence",
    endpointCandidates: [
      "https://api.cubence.com/v1",
      "https://api-cf.cubence.com/v1",
      "https://api-dmit.cubence.com/v1",
      "https://api-bwg.cubence.com/v1",
    ],
    icon: "cubence",
    iconColor: "#000000",
  },
  {
    ...namedProvider("CrazyRouter"),
    ...geminiEndpoint("https://cn.crazyrouter.com", "gemini-3.8-flash"),
    description: "CrazyRouter",
    category: "third_party",
    isPartner: true,
    partnerPromotionKey: "crazyrouter",
    endpointCandidates: ["https://cn.crazyrouter.com"],
    icon: "crazyrouter",
    iconColor: "#000000",
  },
  {
    ...namedProvider("DMXAPI"),
    // /v1beta 用假 Key 探测为 401、乱写路径 404（2026-10-31）；模型列表要登录才能看，模型 ID 按官方最新填写，未用真 Key 验证
    ...geminiEndpoint("https://www.dmxapi.cn", "gemini-3.8-flash", true),
    description: "DMXAPI",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "dmxapi",
    endpointCandidates: ["https://www.dmxapi.cn", "https://api.dmxapi.cn"],
    icon: "dmxapi",
  },
  {
    ...namedProvider("XycAi"),
    ...geminiEndpoint("https://apicdn.xycai.us", "gemini-3.8-flash", true),
    description: "XycAi",
    category: "aggregator",
    isPartner: true,
    partnerPromotionKey: "xycai",
    endpointCandidates: ["https://apicdn.xycai.us", "https://apicdn.xyc.ai"],
    icon: "xycai",
  },
  {
    ...namedProvider("Modelflare"),
    // 官方 Gemini CLI 文档（docs.modelflare.dev/guides/clients/gemini-cli，
    // 2026-10-15 核对）：base 用站点根。Gemini CLI 走 /v1beta，只有
    // modelflare.dev 提供，origin 子域不提供，故不加备用端点
    ...geminiEndpoint("https://modelflare.dev", "gemini-3.8-flash", true),
    description: "Modelflare",
    category: "aggregator",
    ...partner("modelflare"),
  },
  {
    ...namedProvider("AllTokens"),
    // Sub2API 网关：Key 绑定单个分组，须用 Gemini 分组的 Key（分组与模型见
    // alltokens.cc/api/v1/model-plaza，2026-10-17 核对）
    ...geminiEndpoint("https://alltokens.cc", "gemini-3.8-flash", true),
    description: "AllTokens",
    category: "aggregator",
    ...partner("alltokens"),
  },
  {
    name: "AllTokens SI",
    websiteUrl: "https://alltokens.si",
    // 站点关闭了个人注册（/api/status 的 register_enabled=false），只能企业注册
    apiKeyUrl: "https://alltokens.si/enterprise-register",
    // Gemini 分组不在默认自动分组里，须用 Gemini 分组的 Key；目录里唯一
    // 规范的 3.8 Flash ID 是 gemini-3.8-flash-high（alltokens.si/api/pricing，
    // 2026-10-19 核对）
    ...geminiEndpoint("https://alltokens.si", "gemini-3.8-flash-high", true),
    description: "AllTokens SI",
    category: "aggregator",
    ...partner("alltokens_si", "alltokens-si"),
  },
  {
    ...namedProvider("APIONE"),
    // 文档 apione.ai/docs/guides/gemini-cli.md：GOOGLE_GEMINI_BASE_URL 填根域名（CLI 自己拼 /v1beta）；
    // gemini-3.8-flash 见模型广场 apione.ai/zh/models（2026-11-28），未用真 Key 验证
    ...geminiEndpoint("https://api.apione.ai", "gemini-3.8-flash", true),
    description: "APIONE",
    category: "aggregator",
    ...partner("apione"),
  },
  {
    ...namedProvider("FastAIToken"),
    // 需 Gemini 分组的 Key，Gemini 原生格式走站点根的 /v1beta（docs.fastaitoken.com/docs/api-manual）；
    // 模型列表要登录才能看，模型 ID 按官方最新填写，未用真 Key 验证
    ...geminiEndpoint("https://www.fastaitoken.com", "gemini-3.8-flash", true),
    description: "FastAIToken",
    category: "aggregator",
    ...partner("fastaitoken"),
  },
  // ===== 非赞助商预设：应用内展示按显示名排序，此处文件顺序不影响展示 =====
  {
    name: "Tu-zi",
    nameKey: "providerForm.presets.tuzi",
    ...providerLinks["Tu-zi"],
    ...geminiEndpoint("https://api.tu-zi.com", "gemini-3.8-flash", true),
    description: "Tu-zi",
    category: "aggregator",
    endpointCandidates: [
      "https://api.tu-zi.com",
      "https://api.ourzhishi.top",
      "https://api.sydney-ai.com",
      "https://apicdn.tu-zi.com",
    ],
    icon: "tuzi",
  },
  {
    ...namedProvider("E-FlowCode"),
    settingsConfig: {
      env: {
        GOOGLE_GEMINI_BASE_URL: "https://e-flowcode.cc",
        GEMINI_API_KEY: "",
        GEMINI_MODEL: "gemini-3.8-flash",
      },
      config: {
        general: {
          previewFeatures: true,
          sessionRetention: {
            enabled: true,
            maxAge: "30d",
            warningAcknowledged: true,
          },
        },
        mcpServers: {},
        security: {
          auth: {
            selectedType: "gemini-api-key",
          },
        },
      },
    },
    baseURL: "https://e-flowcode.cc",
    model: "gemini-3.8-flash",
    description: "E-FlowCode",
    category: "third_party",
    endpointCandidates: ["https://e-flowcode.cc"],
    icon: "eflowcode",
    iconColor: "#000000",
  },
  {
    ...namedProvider("CherryIN"),
    ...geminiEndpoint("https://open.cherryin.net", "google/gemini-3.8-flash", true),
    description: "CherryIN",
    category: "aggregator",
    endpointCandidates: ["https://open.cherryin.net"],
    icon: "cherryin",
  },
  {
    ...namedProvider("OpenRouter"),
    ...geminiEndpoint("https://openrouter.ai/api", "gemini-3.8-flash"),
    description: "OpenRouter",
    category: "aggregator",
    icon: "openrouter",
    iconColor: "#6566F1",
  },
  {
    ...namedProvider("TheRouter"),
    ...geminiEndpoint("https://api.therouter.ai", "gemini-3.8-flash"),
    description: "TheRouter",
    category: "aggregator",
    endpointCandidates: ["https://api.therouter.ai"],
    icon: "therouter",
  },
  {
    ...namedProvider("AICodeWith"),
    ...geminiEndpoint("https://api.aicodewith.ai/gemini_cli", "gemini-4-argon"),
    description: "AICodeWith",
    category: "aggregator",
    endpointCandidates: ["https://api.aicodewith.ai/gemini_cli"],
    icon: "aicodewith",
    iconColor: "#3A3B40",
  },
  {
    ...namedProvider("SoruxGPT"),
    ...geminiEndpoint("https://ai.soruxgpt.com", "gemini-4-argon"),
    description: "SoruxGPT",
    category: "aggregator",
    endpointCandidates: [
      "https://ai.soruxgpt.com",
      "https://api-cf.soruxgpt.com",
      "https://api-host.soruxgpt.com",
      "https://api-node6.soruxgpt.com",
      "https://api-node3.soruxgpt.com",
    ],
    icon: "soruxgpt",
  },
  {
    ...namedProvider("IKunCode"),
    ...geminiEndpoint("https://api.ikuncode.ai", "gemini-4-argon"),
    description: "IKunCode",
    category: "aggregator",
    endpointCandidates: ["https://api.ikuncode.ai", "https://api.ikuncode.cc"],
    icon: "ikuncode",
  },
  {
    ...namedProvider("RunToken"),
    ...geminiEndpoint("https://www.runtoken.ai", "gemini-4-argon"),
    description: "RunToken",
    category: "aggregator",
    endpointCandidates: ["https://www.runtoken.ai", "https://fast.runtoken.ai"],
    icon: "runtoken",
  },
  {
    name: "YYLX",
    nameKey: "providerForm.presets.yylx",
    ...providerLinks["YYLX"],
    ...geminiEndpoint("https://app.yylx.io", "gemini-3.8-flash"),
    description: "YYLX",
    category: "aggregator",
    endpointCandidates: [
      "https://app.yylx.io",
      "https://global.yylx.io",
      "https://cn.yylx.io",
    ],
    icon: "yylx",
  },
  {
    ...namedProvider("TokenFlux"),
    ...geminiEndpoint("https://tokenflux.com", "gemini-3.8-flash"),
    description: "TokenFlux",
    category: "aggregator",
    endpointCandidates: ["https://tokenflux.com", "https://tokenflux.dev"],
    icon: "tokenflux",
  },
  {
    ...namedProvider("AIComing"),
    ...geminiEndpoint("https://api.aicoming.top", "gemini-4-argon"),
    description: "AIComing",
    category: "aggregator",
    icon: "aicoming",
  },
];
