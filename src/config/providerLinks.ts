// These pages are shared by several clients. Keep API endpoints and model choices client-specific.
function links(websiteUrl: string, apiKeyUrl = websiteUrl) {
  return { websiteUrl, apiKeyUrl };
}

export const providerLinks = {
  "88API": links("https://88api.ai", "https://88api.ai/sign-up?aff=HSGY"),
  "9527CODE": links("https://9527.codes/register?channel=ccs"),
  "A6API": links("https://www.a6api.vip", "https://a6api.vip/register?aff=AqNr"),
  "AICodeMirror": links(
    "https://www.aicodemirror.ai",
    "https://www.aicodemirror.ai/register?invitecode=9915W3",
  ),
  "AICodeWith": links("https://aicodewith.ai", "https://aicodewith.ai/login?tab=register"),
  "AICoding": links("https://aicoding.inc", "https://aicoding.inc/i/CCSWITCH"),
  "AIComing": links("https://aicoming.top", "https://aicoming.top/console#keys"),
  "AIGoCode": links("https://aigocode.net", "https://aigocode.net/invite/CC-SWITCH"),
  "APIKEY.FUN": links("https://apikey.fan", "https://apikey.fan/register?aff=CCSwitch"),
  "APINebula": links("https://apinebula.ai", "https://apinebula.ai/VjM74M"),
  "APIONE": links("https://apione.ai", "https://apione.ai/zh?source=ccswitch"),
  "AiHubMix": links("https://aihubmix.com"),
  "AllTokens SI": links("https://alltokens.si", "https://alltokens.si/enterprise-register"),
  "AllTokens": links("https://alltokens.cc", "https://alltokens.cc/register"),
  "Amux": links("https://amux.ai"),
  "AtlasCloud": links("https://www.atlascloud.ai/console/coding-plan"),
  "BaiLing": links("https://developer.ant-ling.com/zh-CN/docs/", "https://chat.ant-ling.com/open"),
  "Baidu Qianfan Token Plan": links(
    "https://cloud.baidu.com/product/codingplan.html",
    "https://console.bce.baidu.com/qianfan/resource/token-plan",
  ),
  "Baidu Qianfan": links(
    "https://cloud.baidu.com/product/qianfan_modelbuilder",
    "https://console.bce.baidu.com/qianfan/ais/console/applicationConsole/application",
  ),
  "Baseten": links("https://www.baseten.co", "https://app.baseten.co/settings/api_keys"),
  "BotCF": links("https://botcf.com", "https://botcf.com/console/token"),
  "BuyToken": links("https://buytoken.work", "https://buytoken.work/sign-up?aff=cc-switch"),
  "BytePlus": links(
    "https://www.byteplus.com/en/product/modelark?utm_campaign=hw&utm_content=ccswitch&utm_medium=devrel_tool_web&utm_source=OWO&utm_term=ccswitch",
  ),
  "CCSub": links("https://www.ccsub.net", "https://www.ccsub.net/register?ref=Y6Z8DXEA"),
  "CherryIN": links("https://open.cherryin.ai", "https://open.cherryin.ai/console/token"),
  "ClaudeCN": links("https://claudecn.top", "https://claudecn.ai/register?aff=HEL9"),
  "ClinePass": links("https://docs.cline.bot/getting-started/clinepass", "https://app.cline.bot"),
  "Cloudflare AI Gateway": links(
    "https://developers.cloudflare.com/ai-gateway/",
    "https://dash.cloudflare.com/profile/api-tokens",
  ),
  "Code0": links("https://code0.ai", "https://code0.ai/agent/register/B2XHxGjGmRvqgznY"),
  "Compshare": links(
    "https://www.compshare.cn",
    "https://www.compshare.cn/coding-plan?ytag=GPU_YY_YX_git_cc-switch",
  ),
  "CrazyRouter": links(
    "https://www.crazyrouter.com",
    "https://www.crazyrouter.com/register?aff=OZcm&ref=cc-switch",
  ),
  "Cubence": links("https://cubence.com", "https://cubence.com/signup?code=CCSWITCH&source=ccs"),
  "DMXAPI": links("https://www.dmxapi.cn"),
  "DeepInfra": links("https://deepinfra.com", "https://deepinfra.com/dash/api_keys"),
  "DeepSeek": links("https://platform.deepseek.com", "https://platform.deepseek.com/api_keys"),
  "DigitalOcean": links(
    "https://www.digitalocean.com/products/ai-platform",
    "https://cloud.digitalocean.com/model-studio/manage-keys",
  ),
  "E-FlowCode": links("https://e-flowcode.cc"),
  "FastAIToken": links(
    "https://www.fastaitoken.com",
    "https://www.fastaitoken.com/register?promo=CC-SWITCH&utm=ccs",
  ),
  "FennoAI": links(
    "https://api.fenno.ai",
    "https://api.fenno.ai/register?redirect=/purchase?tab=subscription%26group=16&aff=P9MR3D3PLCNL",
  ),
  "Fireworks AI": links("https://fireworks.ai", "https://app.fireworks.ai/settings/users/api-keys"),
  "FluxA Token Plan": links(
    "https://agentmarket.fluxapay.xyz/",
    "https://agentmarket.fluxapay.xyz/marketplace/tokenplans",
  ),
  "GrooRoute Pro": links("https://grooroute.pro", "https://grooroute.pro/sign-up?aff=qqm9"),
  "Groq": links("https://groq.com", "https://console.groq.com/keys"),
  "Hugging Face": links(
    "https://huggingface.co/inference/models",
    "https://huggingface.co/settings/tokens/new?ownUserPermissions=inference.serverless.write&tokenType=fineGrained",
  ),
  "IKunCode": links("https://api.ikuncode.ai", "https://api.ikuncode.ai/console/token"),
  "JieKou AI": links("https://jiekou.ai/#model-library", "https://jiekou.ai/settings/key-management"),
  "Kimi For Coding Global": links("https://www.kimi.ai/code?aff=cc-switch"),
  "Kimi For Coding": links(
    "https://www.kimi.com/code/?aff=cc-switch",
    "https://platform.kimi.com/console/api-keys?aff=cc-switch",
  ),
  "Kimi Global": links(
    "https://platform.kimi.ai?track_id=track-674ed6e2af924a5682a87421f7cf753a&aff=cc-switch",
    "https://platform.kimi.ai/console/api-keys?aff=cc-switch",
  ),
  "Kimi": links(
    "https://platform.kimi.com?track_id=track-7cf2b91dcde043eda6ef9a95951a042c&aff=cc-switch",
    "https://platform.kimi.com/console/api-keys?aff=cc-switch",
  ),
  "Longcat": links("https://longcat.chat/platform", "https://longcat.chat/platform/api_keys"),
  "Meta Model API": links("https://dev.meta.ai"),
  "Micu": links("https://www.micuapi.ai", "https://www.micuapi.ai/register?aff=aOYQ"),
  "MiniMax en": links("https://platform.minimax.io", "https://platform.minimax.io/subscribe/coding-plan"),
  "MiniMax": links("https://platform.minimax.cn", "https://platform.minimax.cn/subscribe/token-plan"),
  "Mistral AI": links("https://mistral.ai", "https://chat.mistral.ai/code/extensions"),
  "ModelScope": links("https://modelscope.cn", "https://modelscope.cn/my/myaccesstoken"),
  "Modelflare": links(
    "https://modelflare.dev",
    "https://modelflare.dev/sign-up?utm_medium=referral&utm_source=ccswitch",
  ),
  "Nebius Token Factory": links(
    "https://nebius.com/token-factory",
    "https://tokenfactory.nebius.com/project/api-keys",
  ),
  "NekoCode": links("https://nekoapi.ai", "https://nekoapi.ai/token"),
  "Novita AI": links("https://novita.ai"),
  "Nvidia": links("https://build.nvidia.com", "https://build.nvidia.com/settings/api-keys"),
  "Ollama Cloud": links("https://ollama.com", "https://ollama.com/settings/keys"),
  "OpenAI API": links("https://platform.openai.com", "https://platform.openai.com/api-keys"),
  "OpenCode Go": links("https://opencode.ai/go"),
  "OpenModel": links("https://www.openmodel.ai", "https://www.openmodel.ai?ref=cc-switch"),
  "OpenRouter": links("https://openrouter.ai", "https://openrouter.ai/keys"),
  "OspreyAI": links("https://open.ospreyai.cn"),
  "PIPELLM": links("https://code.pipellm.ai", "https://code.pipellm.ai/login?ref=uvw650za"),
  "PPIO": links("https://ppio.com", "https://ppio.com/activity/ccswitch"),
  "PackyCode": links("https://www.packyapi.ai", "https://www.packyapi.ai/register?aff=cc-switch"),
  "Qiniu": links("https://s.qiniu.com/nMvAvy"),
  "QwenCloud For Coding": links("https://www.qwencloud.com", "https://home.qwencloud.com/api-keys"),
  "QwenCloud Token Plan": links(
    "https://www.qwencloud.com/pricing/token-plan?utm_content=g_20000002980",
    "https://home.qwencloud.com/api-keys?utm_content=g_20000002981",
  ),
  "QwenCloud": links(
    "https://home.qwencloud.com/?utm_content=g_20000002974",
    "https://home.qwencloud.com/api-keys?utm_content=g_20000002975",
  ),
  "RightCode": links("https://www.rightapi.ai", "https://www.rightapi.ai/register?aff=CCSWITCH"),
  "RunAPI": links("https://runapi.host", "https://runapi.host/register?aff=iOKB"),
  "RunToken": links("https://www.runtoken.ai", "https://www.runtoken.ai/console/token"),
  "SSSAiCode": links("https://sssaicodeapi.com", "https://sssaicodeapi.com/register?ref=DCP0SM"),
  "SambaNova": links("https://sambanova.ai", "https://cloud.sambanova.ai/apis"),
  "Shengsuanyun": links("https://www.shengsuanyun.com/?from=CH_4HHXMRYF"),
  "SiliconFlow en": links("https://siliconflow.com", "https://cloud.siliconflow.cn/i/YflgU2Ve"),
  "SiliconFlow": links("https://siliconflow.cn", "https://cloud.siliconflow.cn/i/YflgU2Ve"),
  "SoleAPI": links("https://soleapi.com", "https://soleapi.com/r/ccswitch"),
  "SoruxGPT": links("https://ai.soruxgpt.com", "https://ai.soruxgpt.com/console/token"),
  "Soshow": links("https://aimarket.so-show.com", "https://aimarket.so-show.com/workbench/access-key"),
  "StepFun API en": links("https://platform.stepfun.ai", "https://platform.stepfun.ai/interface-key"),
  "StepFun en": links("https://platform.stepfun.ai/step-plan", "https://platform.stepfun.ai/interface-key"),
  "StepFun": links("https://platform.stepfun.com/step-plan", "https://platform.stepfun.com/interface-key"),
  "StreamLake en": links(
    "https://console.streamlake.ai",
    "https://console.streamlake.ai/console/api-key?channel=ccswitch",
  ),
  "StreamLake": links(
    "https://www.streamlake.com",
    "https://console.streamlake.com/console/wanqing/api-key?channel=ccswitch",
  ),
  "StringAI": links("https://www.string.ink", "https://www.string.ink/register?ref=661AE533A60AF110"),
  "SubRouter": links("https://subrouter.ai", "https://subrouter.ai/register?aff=l3ri"),
  "SudoCode.chat": links(
    "https://sudocode.chat",
    "https://sudocode.chat/sign-up?aff=CC-SWITCH&utm_source=cc-switch&utm_medium=sponsor&utm_campaign=ccswitch",
  ),
  "SudoCode.us": links("https://sudocode.us"),
  "TeamoRouter": links(
    "https://teamorouter.com",
    "https://teamorouter.com/?utm_source=cc_switch&utm_medium=referral&utm_campaign=ai_directory",
  ),
  "TeleAI": links(
    "https://www.teleai.com.cn",
    "https://console.teleai.com.cn/model-service-web/system-management/api-key",
  ),
  "Tencent Token Plan (Intl)": links(
    "https://www.tencentcloud.com/products/tokenhub",
    "https://console.tencentcloud.com/tokenhub/tokenplan",
  ),
  "Tencent Token Plan Enterprise Pro (Intl)": links(
    "https://www.tencentcloud.com/products/tokenhub",
    "https://console.tencentcloud.com/tokenhub/tokenplan-e",
  ),
  "Tencent Token Plan Enterprise Pro": links(
    "https://cloud.tencent.com/product/tokenhub",
    "https://console.cloud.tencent.com/tokenhub/tokenplan-e",
  ),
  "Tencent Token Plan": links(
    "https://cloud.tencent.com/product/tokenhub",
    "https://console.cloud.tencent.com/tokenhub/tokenplan",
  ),
  "TheRouter": links("https://therouter.ai", "https://dashboard.therouter.ai"),
  "TokenFactory": links("https://tokenfactory.cn", "https://console.tokenfactory.cn/login"),
  "TokenFlux": links("https://tokenflux.com", "https://tokenflux.com/keys"),
  "TokenPlus": links("https://www.tokenplus.cn/", "https://www.tokenplus.cn/workspace"),
  "Tu-zi": links("https://api.tu-zi.com", "https://api.tu-zi.com/token"),
  "Vercel AI Gateway": links(
    "https://vercel.com/ai-gateway",
    "https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys",
  ),
  "Volcengine Doubao": links(
    "https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey?apikey=%7B%7D&utm_campaign=hw&utm_content=ccswitch&utm_medium=devrel_tool_web&utm_source=OWO&utm_term=ccswitch",
  ),
  "Xiaomi MiMo Token Plan (China)": links(
    "https://platform.xiaomimimo.com/#/token-plan",
    "https://platform.xiaomimimo.com/#/console/plan-manage",
  ),
  "Xiaomi MiMo": links(
    "https://platform.xiaomimimo.com",
    "https://platform.xiaomimimo.com/#/console/api-keys",
  ),
  "XycAi": links("https://xycai.us", "https://xycai.us/register?aff=Uhu9"),
  "YYLX": links("https://yylx.io", "https://app.yylx.io/keys"),
  "Zhipu GLM en": links("https://z.ai", "https://z.ai/subscribe"),
  "Zhipu GLM": links("https://open.bigmodel.cn", "https://www.bigmodel.cn/claude-code"),
  "hao.ai": links("https://hao.ai", "https://hao.ai/invite/DTBZS3OR"),
  "千问AI平台 Token Plan": links(
    "https://platform.qianwenai.com/pricing/token-plan?utm_content=g_20000002977",
    "https://platform.qianwenai.com/home/api-keys?utm_content=g_20000002978",
  ),
  "千问AI平台": links(
    "https://platform.qianwenai.com/?utm_content=g_20000002971",
    "https://platform.qianwenai.com/home/api-keys?utm_content=g_20000002972",
  ),
  "模力方舟": links("https://moark.com", "https://moark.com/dashboard/tokens"),
  "火山 Agent Plan": links(
    "https://www.volcengine.com/activity/agentplan?ac=MMAP8JTTCAQ2&rc=6J6FV5N2&utm_source=OWO&utm_medium=devrel-1&utm_campaign=hw&utm_term=ccswitch&utm_content=hw",
  ),
  "火山 Coding Plan": links(
    "https://www.volcengine.com/activity/codingplan?ac=MMAP8JTTCAQ2&rc=6J6FV5N2&utm_campaign=hw&utm_content=ccswitch&utm_medium=devrel_tool_web&utm_source=OWO&utm_term=ccswitch",
  ),
};

export function namedProvider(name: keyof typeof providerLinks) {
  return { name, ...providerLinks[name] };
}

export function partner(partnerPromotionKey: string, icon = partnerPromotionKey, iconColor?: string) {
  const badge = { isPartner: true, partnerPromotionKey, icon };
  return iconColor === undefined ? badge : { ...badge, iconColor };
}
