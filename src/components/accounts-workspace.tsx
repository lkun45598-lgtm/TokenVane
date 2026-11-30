import {ClaudeQuotaPanel} from "./claude-quota-panel";
import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {invoke} from "@tauri-apps/api/core";
import {Button} from "./ui/button";
import {AccountsPage} from "./accounts-page";
import {AntigravityPage} from "./antigravity-page";
import type {CodexAccounts} from "@/hooks/use-codex-accounts";

type Balance={kind:string;checkedAt:string;items:{currency:string;label:string;amount:string}[]};
export function AccountsWorkspace({accounts}:{accounts:CodexAccounts}){
  const {i18n}=useTranslation(),zh=i18n.language.startsWith("zh");
  const [tab,setTab]=useState("codex");
  return <section className="workspace-page space-y-5" data-testid="accounts-workspace"><header className="workspace-page-header"><div><h1>{zh?"账号与额度":"Accounts & quotas"}</h1><p className="workspace-page-subtitle">{zh?"订阅额度、账户余额与重置时间":"Subscription limits, account balances and reset times"}</p></div></header><div role="tablist" aria-label={zh?"账号平台":"Account provider"} className="workspace-client-tabs">{[["codex","Codex"],["claude-code","Claude Code"],["antigravity","Antigravity"],["harness","DeepSeek Harness"],["api","DeepSeek API"]].map(([key,label])=><button key={key} role="tab" aria-selected={tab===key} data-testid={`quota-tab-${key}`} onClick={()=>setTab(key)}>{label}</button>)}</div><div role="tabpanel">{tab==="codex"?<AccountsPage {...accounts}/>:tab==="antigravity"?<AntigravityPage quotaOnly/>:tab==="claude-code"?<ClaudeQuotaPanel/>:<DeepSeekBalance key={tab} kind={tab as "api"|"harness"}/>}</div></section>;
}

function DeepSeekBalance({kind}:{kind:"api"|"harness"}){
  const {i18n}=useTranslation(),zh=i18n.language.startsWith("zh");
  const [snapshot,setSnapshot]=useState<Balance|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [key,setKey]=useState(""),[remember,setRemember]=useState(true),[configured,setConfigured]=useState(false);
  useEffect(()=>{if(kind==="api")void invoke<boolean>("deepseek_api_configured").then(setConfigured).catch(e=>setError(String(e)));},[kind]);
  const refresh=async()=>{
    if(busy)return;
    setBusy(true);setError("");if(key)setSnapshot(null);
    try{const result=await invoke<Balance>("fetch_deepseek_balance",{kind,apiKey:key||null,remember:kind==="api"&&remember&&!!key});setSnapshot(result);setKey("");setConfigured(await invoke<boolean>("deepseek_api_configured"));}
    catch(e){setError(String(e));}finally{setBusy(false);}
  };
  return <section className="workspace-panel space-y-5 p-5" data-testid={`deepseek-${kind}-quota`}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-semibold">{kind==="api"?"DeepSeek API":"DeepSeek Harness"} · {zh?"账户余额":"Account balance"}</h2><p className="mt-2 text-xs leading-relaxed text-muted-foreground">{kind==="harness"?(zh?"使用本机 Harness 已登录账号查询。充值与赠金按原始币种分别显示。":"Uses your local Harness sign-in. Recharge and bonus wallets retain their currencies."):(zh?"使用你自己的 DeepSeek 官方 API Key 查询，支持 DEEPSEEK_API_KEY 环境变量。":"Use your official DeepSeek API key or DEEPSEEK_API_KEY environment variable.")}</p></div><Button size="sm" disabled={busy||kind==="api"&&!key&&!configured} onClick={()=>void refresh()}>{busy?(zh?"查询中…":"Checking…"):(zh?"刷新余额":"Refresh balance")}</Button></div>{kind==="api"?<div className="space-y-3"><label className="block max-w-xl text-xs text-muted-foreground">API Key<input aria-label="DeepSeek API Key" type="password" autoComplete="off" spellCheck={false} value={key} onChange={e=>setKey(e.target.value)} className="mt-2 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground" placeholder={configured?(zh?"已配置；留空使用已有密钥":"Configured; leave blank to reuse"):"sk-…"}/></label><label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>{zh?"查询成功后由系统安全保存":"Save securely using the operating system after a successful query"}</label>{configured?<Button variant="ghost" size="sm" disabled={busy} onClick={()=>void invoke("forget_deepseek_api_key").then(()=>{setConfigured(false);setSnapshot(null);}).catch(e=>setError(String(e)))}>{zh?"移除本机保存的密钥":"Remove saved key"}</Button>:null}</div>:<p className="text-xs text-muted-foreground">{zh?"未登录时，请先在 DeepSeek Harness 完成登录，再回来刷新；本软件不会修改该登录状态。":"Sign in using DeepSeek Harness, then refresh here."}</p>}{error?<p role="alert" className="text-sm text-error-foreground">{error}{snapshot?(zh?"；以下为上次成功查询的结果。":"; showing the last successful result."):""}</p>:null}{snapshot?<><p className="text-xs text-muted-foreground">{zh?"查询时间":"Checked"} · {new Date(snapshot.checkedAt).toLocaleString(i18n.language)}</p><div className="grid gap-3 content-md:grid-cols-3">{snapshot.items.map((item,i)=><div key={i} className="rounded-lg border border-border p-4"><p className="text-xs text-muted-foreground">{item.label}</p><p className="mt-3 break-all text-xl font-semibold tabular-nums">{item.amount} <span className="text-sm">{item.currency}</span></p></div>)}</div>{!snapshot.items.length?<p className="text-sm text-muted-foreground">{zh?"服务返回了空钱包列表，未提供余额数值。":"The service returned an empty wallet list."}</p>:null}</>:<p className="text-sm text-muted-foreground">{zh?"尚未查询余额。":"Balance has not been checked."}</p>}<p className="text-xs leading-relaxed text-muted-foreground">{zh?"账户余额与日志估价分别统计；不同平台、不同币种的余额不合并。":"Balances and log estimates are separate. Providers and currencies are not added together."}</p></section>;
}
